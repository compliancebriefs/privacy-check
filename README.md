# Compliance Briefs privacy check

Finds the trackers on your website, and says so on the pull request when a change adds one.

```sh
npx compliancebriefs init
```

Run it in your project. It works out your framework, your host, your pipeline and where your site is live, adds one workflow file and one settings file, and shows you what your live site does today. There is no account, and usually nothing to fill in.

```
Privacy brief for www.shop.example, December 27, 2026
3 trackers, and 4 signals that may warrant review. Tested: /, /pricing, /contact

  Trackers          First visit  Opt-out signal on  After Reject all  Comes from
  Meta              data sent    data sent          data sent         src/app/layout.tsx:24
  Google Analytics  data sent    restricted         nothing           Google Tag Manager (GTM-ABC123)
  Hotjar            data sent    nothing            nothing           Google Tag Manager (GTM-ABC123)

1 is in your code and 2 were put there by Google Tag Manager.

Signals that may warrant review:
  Tracking observed with the opt-out signal on: Meta
  Tracking continued after "Reject all": Meta
  Session recording before any consent choice: Hotjar
  Advertising tracking before any consent choice: Meta

In the code or the container, but not seen at work:
  TikTok  GTM-ABC123, version 42, on purchase
```

"Restricted" means that the data went out with a note that the visitor opted out, or that the service says it holds back by itself.

You get the same as a page to forward, with what each signal means, the laws it may relate to, and how to fix it. For any other site, run `npx compliancebriefs brief shop.example.com`.

## On a pull request

The check opens the preview of the change in a real browser, as three visitors:

| Visitor            | What it looks for                                                       |
| ------------------ | ----------------------------------------------------------------------- |
| First visit        | Trackers that run before anyone has made a choice                       |
| Opt-out signal on  | Trackers that still get data from a browser with Global Privacy Control |
| After "Reject all" | Trackers that still run on the next page after someone has clicked it   |

It does the same on your live site, and reports only what the change adds: which tracker it is, which file or tag started it, and how to fix it. When nothing is new, it stays quiet.

### What counts as new

No two visits to a website are the same. Ads rotate, and experiments run for some visitors. So the check looks at both copies in turns, and calls a tracker new when the change brings it:

- the change's own code names the tracker, and the live site's code doesn't, or
- your code starts it in every look at the change, and it never runs on the live site.

Every report says which of the two it was, and in how many looks. The second one only says "may be new" until a preview is on record, because a preview can do that by itself too. What only comes and goes gets one line, and doesn't count.

### Warn or stop

The check only warns, until you let it stop changes:

```sh
npx compliancebriefs record --mode block --url <the address of a preview>
```

That opens a preview, and puts on record what it does by itself. Previews can differ from the live site in ways that no change is to blame for, such as a feedback widget that only they have. So pick one that adds no tracker, read through the list that you get, and commit `privacy-check.json`. If your pipeline builds the site instead, use `--start "npm start"` or `--folder dist` in place of `--url`.

Consent tools such as OneTrust and Cookiebot often run only on the addresses in their settings. Add your previews there first, or the check can't tell which trackers wait for a choice, and says so.

From then on, these signals can stop a change:

- Tracking observed with the opt-out signal on
- Tracking continued after "Reject all"
- Personal identifiers sent to a third party
- Session recording before any consent choice
- Advertising tracking before any consent choice

They do so only when they are certain to be new. That takes at least four looks at both copies, with the signal in every single one at the change. A page that doesn't open, a lack of time or a mistake in the check itself never stops a change.

## Where it runs

`init` writes the right file for you. This is what it adds for a site on Vercel or Render:

```yaml
name: Privacy check
on: deployment_status

permissions:
  contents: read
  pull-requests: write

jobs:
  privacy-check:
    if: github.event.deployment_status.state == 'success' && !startsWith(github.event.deployment.environment, 'Production')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: compliancebriefs/privacy-check@v1
```

- **Netlify and Cloudflare:** it waits for the preview of the pull request.
- **No previews:** it builds the site in the pipeline and tests it there, on GitHub, GitLab, Bitbucket, Azure DevOps and CircleCI.
- **Anywhere else:** run `npx compliancebriefs check --url <the preview's address>`. `--junit <file>` writes a result that most pipelines can show.

## In Claude, Cursor and other assistants

```sh
claude mcp add privacy -- npx -y compliancebriefs mcp
```

In other assistants, add an MCP server with the command `npx` and the arguments `-y compliancebriefs mcp`. Then ask: "Add privacy checks to this project."

## Settings

They are in `privacy-check.json`, next to your code.

| Setting      | What it does                                                                      |
| ------------ | --------------------------------------------------------------------------------- |
| `pages`      | The pages to test                                                                 |
| `liveUrl`    | Where the live site is. What it does already doesn't count as new                 |
| `mode`       | `warn` or `block`                                                                 |
| `ownDomains` | Your other domains. Requests to them count as your own                            |
| `expectTags` | `false` when your previews leave tags out on purpose                              |
| `recorded`   | Which preview `record` put on record, and when                                    |
| `known`      | Signals on record, with who accepted them and why. `accept` and `record` add them |

`npx compliancebriefs --help` lists every option.

## How often it is right

We built 44 pages and 20 changes with a known right answer, and tested them over and over with version 1.0.0. It was right in all 1,280 tests.

Real websites are harder. We took 75 from a list of popular domains, by a fixed rule, and compared each with a copy of itself, where nothing is new:

- 55 stayed quiet, and on 15 the check said what it couldn't test.
- 5 got a warning. One was right, because that site does more on a copy than at its own address. We fixed what caused the other four.
- No change would have been stopped by mistake.

Then we put a preview on record for each, and added a tracker to 70 of the copies. The check stopped 47 of these changes and warned about 20. On 2 sites, the site itself kept the tracker from running. It missed 1, and we fixed what caused that.

## What it can't tell

- It isn't legal advice, and no signals doesn't mean that a site follows every law.
- It sees what a browser sees. What your server passes on by itself stays hidden.
- It tests the pages in the settings file, as a visitor on a desktop computer, from the place where it runs. It doesn't sign in or fill in forms.
- A tracker that runs only now and then can be missed.

## Your data stays with you

Everything runs on your machine or in your pipeline, and nothing about your site or your code is sent to us. Requests to trackers on our list are answered on your machine too, so tests don't show up in your analytics or ad accounts.

## License

Free for any use, also at work, except to offer a competing product. Two years after its release, each version becomes MIT licensed. The details are in [LICENSE](LICENSE).
