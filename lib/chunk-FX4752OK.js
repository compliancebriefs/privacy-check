import {
  CHECK_SIGNALS,
  COMMAND,
  COMMAND_LINE,
  LOOKS_TO_RECORD,
  NEXT,
  SETTINGS_FILE,
  SettingsError,
  acceptSignal,
  commitCommand,
  count,
  defaultSettings,
  findBrowser,
  headline,
  isCheckSignalId,
  isLive,
  isLiveAt,
  isLocal,
  isProject,
  isSameCopy,
  junitReport,
  listOf,
  liveAt,
  lookAt,
  makeBrief,
  markdownReport,
  nothingTested,
  onlyPlace,
  placesIn,
  prepareBrowser,
  readSettings,
  recordSignals,
  remember,
  runCheck,
  setUp,
  siteAt,
  terminalReport,
  unseen,
  vercelAccess,
  version,
  wasOpened,
  writeSettings
} from "./chunk-PINWBX4F.js";

// src/cli.ts
import { existsSync as existsSync2 } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve as resolve2 } from "node:path";
import { parseArgs } from "node:util";

// src/github.ts
import { appendFile, readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

// src/previews.ts
var PREVIEW_HOSTS = /\.(vercel\.app|netlify\.app|pages\.dev|workers\.dev|onrender\.com|amplifyapp\.com|herokuapp\.com|fly\.dev|web\.app|firebaseapp\.com|azurestaticapps\.net|ondigitalocean\.app|surge\.sh|up\.railway\.app|render\.com)$/;
var DASHBOARDS = /^((www\.)?(github|gitlab|vercel|railway|npmjs)\.(com|app)|(app|dashboard|dash|console)\..+)$/;
var LIVE = /\bproduction\b|\blive\b|\bgithub-pages\b|^prod$/i;
function fromDeployment(deployment, status) {
  const state = stateOf(status.state);
  if (!state) return null;
  const { environment, production_environment } = deployment;
  const address = [status.environment_url, status.target_url].find(isSite) ?? null;
  return {
    name: environment,
    live: production_environment === true || LIVE.test(environment),
    state,
    url: state === "ready" ? address : null
  };
}
function fromCommitStatus({ context, state, target_url }) {
  const known = stateOf(state);
  const netlify = /^netlify\/(.+)\/deploy-preview$/.test(context);
  const address = isSite(target_url) && PREVIEW_HOSTS.test(new URL(target_url).hostname);
  if (!known || !(netlify || address)) return null;
  return {
    name: context,
    live: false,
    state: known,
    url: known === "ready" && address ? target_url : null
  };
}
var HOST_APPS = /cloudflare|aws-amplify/;
function fromCheckRun({ name, status, conclusion, app, output }) {
  if (!HOST_APPS.test(app?.slug ?? "")) return null;
  const state = status !== "completed" ? "building" : stateOf(conclusion ?? "");
  if (!state) return null;
  const text = `${output?.summary ?? ""} ${output?.text ?? ""}`;
  const addresses = text.match(/https:\/\/[\w.-]+/g) ?? [];
  const address = addresses.find((link) => PREVIEW_HOSTS.test(new URL(link).hostname));
  return { name, live: false, state, url: state === "ready" ? address ?? null : null };
}
async function previewsOf(call, repository, sha) {
  const [deployments, { statuses }, { check_runs }] = await Promise.all([
    call(
      "GET",
      `${repository}/deployments?sha=${sha}&per_page=20`
    ),
    call(
      "GET",
      `${repository}/commits/${sha}/status?per_page=100`
    ),
    call(
      "GET",
      `${repository}/commits/${sha}/check-runs?per_page=100`
    )
  ]);
  const deployed = await Promise.all(
    deployments.map(async (deployment) => {
      const [latest2] = await call(
        "GET",
        `${repository}/deployments/${deployment.id}/statuses?per_page=1`
      );
      return fromDeployment(deployment, latest2 ?? { state: "queued" });
    })
  );
  const all = [...deployed, ...statuses.map(fromCommitStatus), ...check_runs.map(fromCheckRun)];
  const latest = /* @__PURE__ */ new Map();
  for (const preview2 of all) {
    if (preview2 && !preview2.live && !latest.has(preview2.name)) latest.set(preview2.name, preview2);
  }
  return [...latest.values()];
}
async function isPreviewOf(url, liveUrl, accessHeaders2 = {}, get = fetch) {
  const [preview2, live] = await Promise.all([
    openPreview(new URL(url), accessHeaders2, get),
    get(liveUrl, { signal: AbortSignal.timeout(ANSWER_MS) })
  ]);
  return !preview2?.ok || !live.ok || isCopyOf(await preview2.text(), await live.text());
}
var ANSWER_MS = 15e3;
var MAX_REDIRECTS = 5;
async function openPreview(url, headers, get) {
  let address = url;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const signal = AbortSignal.timeout(ANSWER_MS);
    const response = await get(address, { headers, redirect: "manual", signal });
    const next = response.headers.get("location");
    if (!next) return response;
    address = new URL(next, address);
    if (address.host !== url.host) return null;
  }
  return null;
}
function isCopyOf(preview2, live) {
  const [a, b] = [titleIn(preview2), titleIn(live)];
  if (a && a === b) return true;
  const [links, others] = [linksIn(preview2), linksIn(live)];
  const shared = [...links].filter((link) => others.has(link)).length;
  return shared >= 3 && shared >= Math.min(links.size, others.size) / 2;
}
var titleIn = (html) => /<title[^>]*>([^<]*)/i.exec(html)?.[1].trim();
var linksIn = (html) => new Set([...html.matchAll(/href=["']?(\/[a-z][\w/-]*)(?=["'?#\s>])/gi)].map(([, path]) => path));
function stateOf(state) {
  if (["pending", "queued", "in_progress", "waiting"].includes(state)) return "building";
  if (state === "success") return "ready";
  if (["failure", "error", "timed_out"].includes(state)) return "failed";
  return null;
}
function isSite(address) {
  if (!address || !URL.canParse(address)) return false;
  const { protocol, hostname } = new URL(address);
  return /^https?:$/.test(protocol) && !DASHBOARDS.test(hostname);
}

// src/github.ts
var markerFor = (folder) => `<!-- compliancebriefs-privacy-check${folder && ` ${folder}`} -->`;
var MAX_COMMENT = 6e4;
async function reportToGitHub(result, env = process.env, log2 = console.error, folder = "") {
  const report = markdownReport(result, {
    ...COMMAND_LINE,
    access: (host) => host === "Vercel" ? vercelAccess(saveSecret(env)) : COMMAND_LINE.access(host)
  });
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${report}
`);
  if (result.outcome !== "pass") {
    const level = result.outcome === "block" ? "error" : "warning";
    log2(`::${level} title=Privacy check::${escapeCommand(headline(result))}`);
  }
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPOSITORY) return;
  try {
    const api = apiFrom(env);
    const pullRequest = await findPullRequest(api, env);
    if (pullRequest === null) return;
    const issue = { repository: `/repos/${env.GITHUB_REPOSITORY}`, number: pullRequest };
    await comment(api, issue, markerFor(folder), report, result.outcome === "pass");
  } catch (error) {
    log2(
      `The result is in the job summary, but not on the pull request: ${error.message}`
    );
  }
}
var saveSecret = ({ GITHUB_SERVER_URL = "https://github.com", GITHUB_REPOSITORY }) => `In GitHub, [save it as a repository secret](${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/settings/secrets/actions/new) named \`VERCEL_AUTOMATION_BYPASS_SECRET\`. The next push is tested.`;
var PATIENCE = { signMs: 4 * 6e4, readyMs: 25 * 6e4, pauseMs: 1e4 };
async function previewInWorkflow(isThisSite, env = process.env, log2 = console.error, { signMs, readyMs, pauseMs } = PATIENCE) {
  const event = await eventIn(env);
  if (event.deployment && event.deployment_status) {
    const deployed = fromDeployment(event.deployment, event.deployment_status);
    if (deployed?.live) return { none: "This is the live site, and not the preview of a change" };
    if (!deployed?.url) return { none: "The host didn't say where this preview runs" };
    const severalSites = /\s[–-]\s/.test(deployed.name);
    return !severalSites || await isThisSite(deployed.url) ? { url: deployed.url } : { none: "This is the preview of another site in the repository" };
  }
  const sha = event.pull_request?.head?.sha ?? env.GITHUB_SHA;
  if (!sha || !env.GITHUB_TOKEN) return { none: "There is no commit to find a preview for" };
  const api = apiFrom(env);
  const startedAt = Date.now();
  let waiting = false;
  for (; ; ) {
    const previews = await previewsOf(api, `/repos/${env.GITHUB_REPOSITORY}`, sha);
    for (const { url } of previews) {
      if (url && (previews.length === 1 || await isThisSite(url))) return { url };
    }
    const building = previews.some(({ state }) => state === "building");
    if (previews.length > 0 && !building) {
      return { none: "The host didn't put a preview of this site online for this commit" };
    }
    const waited = Date.now() - startedAt;
    if (waited > (building ? readyMs : signMs)) {
      return { none: `No preview of this commit was online after ${minutes(waited)}` };
    }
    if (!waiting) log2("Waiting for the preview of this commit.");
    waiting = true;
    await sleep(pauseMs);
  }
}
var minutes = (ms) => count(Math.max(1, Math.round(ms / 6e4)), "minute");
async function eventIn(env) {
  return env.GITHUB_EVENT_PATH ? JSON.parse(await readFile(env.GITHUB_EVENT_PATH, "utf8")) : {};
}
function apiFrom({ GITHUB_API_URL = "https://api.github.com", GITHUB_TOKEN }) {
  return async (method, path, body) => {
    const response = await fetch(GITHUB_API_URL + path, {
      method,
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${GITHUB_TOKEN}`,
        "user-agent": "privacy-check",
        "x-github-api-version": "2022-11-28"
      },
      body: body === void 0 ? void 0 : JSON.stringify(body),
      signal: AbortSignal.timeout(2e4)
    });
    if (!response.ok) {
      const hint = response.status === 403 ? `. The job needs the "${permissionFor(path)}" permission` : "";
      throw new Error(
        `GitHub answered ${response.status} to ${method} ${path.split("?")[0]}${hint}`
      );
    }
    return await response.json();
  };
}
async function findPullRequest(api, env) {
  const event = await eventIn(env);
  if (event.pull_request) return event.pull_request.number;
  const sha = event.client_payload?.git?.sha ?? event.deployment?.sha ?? env.GITHUB_SHA;
  if (!sha) return null;
  const pulls = await api(
    "GET",
    `/repos/${env.GITHUB_REPOSITORY}/commits/${encodeURIComponent(sha)}/pulls`
  );
  return pulls.find((pull) => pull.state === "open")?.number ?? null;
}
async function comment(api, { repository, number }, marker, report, quiet) {
  const comments = `${repository}/issues/${number}/comments`;
  let previous;
  for (let page = 1; !previous; page++) {
    const batch = await api("GET", `${comments}?per_page=100&page=${page}`);
    previous = batch.find(
      ({ body: body2, user }) => user?.type === "Bot" && Boolean(body2?.startsWith(marker))
    );
    if (batch.length < 100) break;
  }
  if (!previous && quiet) return;
  const text = report.length > MAX_COMMENT ? `${report.slice(0, MAX_COMMENT)}

The rest is in the job summary.` : report;
  const body = { body: `${marker}
${text}` };
  if (previous) await api("PATCH", `${repository}/issues/comments/${previous.id}`, body);
  else await api("POST", comments, body);
}
function permissionFor(path) {
  if (path.includes("/deployments")) return "deployments: read";
  if (path.includes("/check-runs")) return "checks: read";
  if (path.includes("/status")) return "statuses: read";
  return "pull-requests: write";
}
function escapeCommand(text) {
  return text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

// src/start.ts
import { spawn, spawnSync } from "node:child_process";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as sleep2 } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
var USUAL_FOLDERS = ["dist", "build", "out", "_site", ".vitepress/dist", ".output/public"];
function finishedSiteIn(folder) {
  const inside = sitesBelow(folder);
  if (inside.length > 1) {
    throw new Error(`There is more than one site in ${folder}: ${inside.join(", ")}.`);
  }
  const elsewhere = USUAL_FOLDERS.flatMap(sitesBelow).filter(
    (other) => !isInRepository(join(other, "index.html"))
  );
  const found = inside[0] ?? (elsewhere.length === 1 ? elsewhere[0] : void 0);
  if (!found) throw new Error(`There is no index.html in ${folder}.`);
  return found;
}
function sitesBelow(folder) {
  let level = [folder];
  for (let depth = 0; depth <= 3; depth++) {
    const found = level.filter((path) => existsSync(join(path, "index.html")));
    if (found.length > 0) return found;
    level = level.flatMap(foldersIn);
  }
  return [];
}
function foldersIn(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !/^(\.|node_modules$)/.test(entry.name)).map(({ name }) => join(folder, name));
}
var isInRepository = (file) => spawnSync("git", ["ls-files", "--error-unmatch", file], { stdio: "ignore" }).status === 0;
async function withFolder(folder, use) {
  const root = resolve(folder);
  const base = basePathOf(root);
  const server = createServer((request, response) => {
    const asked = new URL(request.url ?? "/", "http://site").pathname;
    const pathname = `${asked}/`.startsWith(`${base}/`) ? asked.slice(base.length) || "/" : asked;
    const file = fileAt(root, pathname) ?? (extname(pathname) ? null : fileAt(root, "/"));
    if (file) send(file, response);
    else response.writeHead(404).end("Not found");
  });
  await new Promise((listening) => server.listen(0, "127.0.0.1", listening));
  try {
    return await use(`http://127.0.0.1:${server.address().port}${base}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
function basePathOf(root) {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const base = /<base\s[^>]*?\bhref=["']?(\/[^"'\s>]*)/i.exec(html)?.[1];
  if (base) return base.replace(/\/+$/, "");
  for (const [, file] of html.matchAll(/\b(?:src|href)=["']?(\/[^/"'\s>][^"'\s>?#]*\.\w+)/gi)) {
    const parts = file.split("/");
    const inside = parts.findIndex((_, n) => n > 0 && fileAt(root, parts.slice(n).join("/")));
    if (inside > 0) return parts.slice(0, inside).join("/");
  }
  return "";
}
function fileAt(root, pathname) {
  let path;
  try {
    path = join(root, decodeURIComponent(pathname));
  } catch {
    return null;
  }
  if (path !== root && !path.startsWith(root + sep)) return null;
  const candidates = [path, `${path}.html`, join(path, "index.html")];
  return candidates.find((file) => existsSync(file) && statSync(file).isFile()) ?? null;
}
var TYPES = {
  ".css": "text/css",
  ".htm": "text/html",
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".mjs": "text/javascript",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm"
};
function send(file, response) {
  response.writeHead(200, {
    "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream"
  });
  createReadStream(file).pipe(response);
}
async function withSite({ command, url, waitSeconds }, use) {
  if (url && await answers(url)) {
    throw new Error(`Something is already running at ${url}. Stop it, or leave out --start.`);
  }
  const site = spawn(command, {
    shell: true,
    // Its own process group, so stopping it also stops what it started.
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
    // Angular's server only answers to names that it was told.
    env: { NG_ALLOWED_HOSTS: "localhost", ...process.env }
  });
  let output = "";
  for (const stream of [site.stdout, site.stderr]) {
    stream.on("data", (chunk) => {
      if (output.length < 1e5) output += chunk;
      process.stderr.write(chunk);
    });
  }
  const onSignal = () => {
    void stop(site);
    process.exit(130);
  };
  process.once("SIGINT", onSignal).once("SIGTERM", onSignal);
  try {
    const addresses = () => url ? [url] : addressesIn(output);
    return await use(await addressWhenReady(site, command, addresses, waitSeconds));
  } finally {
    process.off("SIGINT", onSignal).off("SIGTERM", onSignal);
    await stop(site);
  }
}
function addressesIn(output) {
  const local = /\bhttps?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(:\d+)?(\/[\w./~-]*)?/g;
  const found = stripVTControlCharacters(output).matchAll(local);
  return [...new Set([...found].map(([url]) => url.replace(/0\.0\.0\.0|\[::\]/, "localhost")))];
}
async function addressWhenReady(site, command, addresses, waitSeconds) {
  let deadline = Date.now() + waitSeconds * 1e3;
  let hasEnded = false;
  site.once("exit", (code) => {
    hasEnded = true;
    deadline = code === 0 ? Math.min(deadline, Date.now() + 5e3) : 0;
  });
  while (Date.now() < deadline) {
    for (const url2 of addresses()) if (await answers(url2)) return url2;
    await sleep2(250);
  }
  const [url] = addresses();
  throw new Error(
    hasEnded ? `"${command}" stopped before ${url ?? "the site"} answered. Its output is above.` : url ? `${url} didn't answer within ${waitSeconds} seconds of starting "${command}". Check the port, or raise --wait.` : `"${command}" didn't say where the site runs within ${waitSeconds} seconds. Add --url with the address.`
  );
}
async function answers(url) {
  try {
    await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(2e3) });
    return true;
  } catch {
    return false;
  }
}
async function stop({ pid }) {
  if (pid === void 0) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"]);
    return;
  }
  for (const [signal, patienceMs] of [["SIGTERM", 5e3], ["SIGKILL", 1e3]]) {
    const deadline = Date.now() + patienceMs;
    let isRunning = tell(pid, signal);
    while (isRunning && Date.now() < deadline) {
      await sleep2(50);
      isRunning = tell(pid, 0);
    }
    if (!isRunning) return;
  }
}
function tell(pid, signal) {
  try {
    return process.kill(-pid, signal);
  } catch {
    return false;
  }
}

// src/terminal.ts
import { spawn as spawn2 } from "node:child_process";
import { createInterface } from "node:readline/promises";
function someoneIsThere() {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && !process.env.CI);
}
async function ask(question) {
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return (await terminal.question(question)).trim();
  } finally {
    terminal.close();
  }
}
function openInBrowser(file) {
  const [command, ...args] = process.platform === "darwin" ? ["open", file] : process.platform === "win32" ? ["cmd", "/c", "start", "", file] : ["xdg-open", file];
  const opener = spawn2(command, args, { stdio: "ignore", detached: true });
  opener.on("error", () => {
  });
  opener.unref();
}

// src/cli.ts
var HELP = `Finds the trackers on a site, and tells you when a change adds one.

  ${COMMAND} init              Add the check to this project, and show a first brief
  ${COMMAND} brief <address>   Show what a site does today
  ${COMMAND} check             In a pipeline: report what a change adds
  ${COMMAND} accept <signal>   Put one signal on record, with a reason
  ${COMMAND} record            Put everything that a preview shows by itself on record
  ${COMMAND} mcp               Run as an MCP server for a coding assistant

Options for init and brief
  --no-open            Don't open the brief in the browser

Options for check and record: where the site is
  --url <address>      Where it runs, such as a preview or http://localhost:3000
  --start <command>    Start it first, and stop it afterwards. Needs --url too if it doesn't
                       say where it runs
  --wait <seconds>     How long --start may take to answer (default: 60)
  --folder <folder>    A folder with the finished site in it, instead of an address
  Without any of these, a workflow on GitHub waits for the preview of the change.

Options for check and record: what to test
  --page <path>        A page to test. Repeat it for more (default: the settings file's)
  --live <address>     Where the live site is. What it does already doesn't count as new
  --mode <mode>        "warn" or "block"
  --config <file>      The settings file (default: ${SETTINGS_FILE})
  record saves these in the settings file. check uses them for this run only.

Options for check
  --junit <file>       Also write the result as JUnit XML, which most pipelines can show
  --json <file>        Also write the result as JSON

Options for accept
  --service <name>     The service, as the report names it
  --page <path>        A page it was seen on. Repeat it for more (default: every page)
  --by <name>          Who accepts it
  --reason <text>      Why
  --until <date>       Ask again after this day, such as 2027-06-30

For a site that keeps programs out, such as a protected preview, set PRIVACY_CHECK_HEADERS to
what gets past that, with one "Name: value" per line, or VERCEL_AUTOMATION_BYPASS_SECRET on Vercel.
Set PRIVACY_CHECK_BROWSER to use a Chrome or Chromium in an unusual place.

init ends with 0 when only the last steps that it prints are left to do, and brief when there is
something to show. Otherwise they end with 2, and say what to do.
check ends with 1 only when blocking is on and a signal is certain to be new, and with 2 when the
command or the settings file is wrong. A site that couldn't be tested never fails a pipeline.`;
var UsageError = class extends Error {
};
var SITE = {
  url: { type: "string" },
  start: { type: "string" },
  wait: { type: "string", default: "60" },
  folder: { type: "string" },
  page: { type: "string", multiple: true },
  live: { type: "string" },
  mode: { type: "string" },
  config: { type: "string", default: SETTINGS_FILE }
};
var log = (line) => console.error(line);
async function main(args) {
  const asksForHelp = args.includes("--help") || args.includes("-h");
  const [command, ...rest] = asksForHelp ? ["help"] : args;
  try {
    switch (command) {
      case "init":
        return await init(rest);
      case "brief":
        return await brief(rest);
      case "check":
        return await check(rest);
      case "record":
        return await record(rest);
      case "accept":
        return await accept(rest);
      case "mcp": {
        const { serve } = await import("./mcp-4HBNNCZC.js");
        await serve();
        return 0;
      }
      case void 0:
      case "help":
        console.log(HELP);
        return command === void 0 ? 2 : 0;
      case "--version":
      case "-v":
        console.log(version);
        return 0;
      default:
        if (command.includes(".") && siteAt(command)) return await brief(args);
        throw new UsageError(`Unknown command "${command}". Run ${COMMAND} --help.`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
}
var FIRST = {
  "no-open": { type: "boolean", default: false }
};
async function init(args) {
  const startedAt = Date.now();
  const { values, positionals } = parseArgs({ args, options: FIRST, allowPositionals: true });
  const address = addressFrom(positionals);
  void findBrowser();
  const places = await placesIn(process.cwd(), address);
  const place = onlyPlace(places) ?? await askWhich(places);
  if (!place) {
    log(
      `There are ${places.length} sites here. Run this in the folder of the one you mean:
${places.map(({ project: project2 }) => `  cd ${project2.folder} && ${COMMAND} init`).join("\n")}`
    );
    return 2;
  }
  const { project } = place;
  if (!isProject(project)) {
    throw new UsageError(
      `There is no project in this folder, so nothing was added. Run this in the folder with the site's code.
To only see what a site does today, run: ${COMMAND} brief ${address ?? "<its address>"}`
    );
  }
  if (!place.live && places.length === 1) place.live = await askAddress(project);
  const setup = await setUp(project, place.live);
  console.log(`${setupText(setup, place)}
Set up in ${secondsSince(startedAt)}.`);
  const showLastSteps = async (why) => {
    const command = await commitCommand(project, setup, process.cwd());
    const steps = [...setup.byHand, ...command ? [`Run this:
  ${command}`] : []];
    if (steps.length === 1) console.log(`
Last step, ${why}. ${steps[0]}`);
    if (steps.length > 1) {
      const list = steps.map((step, index) => `${index + 1}. ${step}`);
      console.log(`
Last steps, ${why}:

${list.join("\n\n")}`);
    }
  };
  if (!isLive(place)) {
    console.log(
      `
Nothing was tested yet, because we don't know where the live site is. Run this with its address:
  ${COMMAND} init shop.example.com`
    );
    await showLastSteps("if it isn't live yet");
    return 2;
  }
  const next = setup.automatic ? NEXT.automatic : NEXT.offered;
  const made = await makeBrief(place, {
    next,
    isOurs: true,
    siteHeaders: accessHeaders(),
    log
  });
  show(made, !values["no-open"]);
  if (made.look === "no site") {
    console.log(
      `
Nothing was tested. Run this again with the right address:
  ${COMMAND} init shop.example.com`
    );
    return 2;
  }
  if (made.file) console.log(`
First brief ready after ${secondsSince(startedAt)}.`);
  await remember(place, made, address);
  if (made.look === "not from here") {
    console.log(
      `
${SETTINGS_FILE} says that the live site is ${place.live.url}. If it isn't, run this with its address:
  ${COMMAND} init shop.example.com`
    );
  }
  if (isLocal(place.live.url)) {
    console.log(
      `
A pipeline can't open ${place.live.url}, so it has nothing to compare a change with. Once the site is live, run this with its address:
  ${COMMAND} init shop.example.com`
    );
  }
  await showLastSteps("so that every change is checked from now on");
  return 0;
}
async function brief(args) {
  const { values, positionals } = parseArgs({ args, options: FIRST, allowPositionals: true });
  const address = addressFrom(positionals);
  const places = await placesIn(process.cwd(), address);
  const place = onlyPlace(places) ?? places.find(isLive) ?? places[0];
  place.live ??= await askAddress(place.project);
  if (!isLive(place)) throw new UsageError(`Say which site: ${COMMAND} brief <address>`);
  const isOurs = !address || await isLiveAt(place, address);
  const siteHeaders = isOurs ? accessHeaders() : {};
  const made = await makeBrief(place, { next: NEXT.offered, isOurs, siteHeaders, log });
  show(made, !values["no-open"]);
  return made.look === "opened" ? 0 : 2;
}
function addressFrom(positionals) {
  if (positionals.length === 0) return void 0;
  const address = siteAt(positionals[0]);
  if (!address) throw new UsageError(`"${positionals[0]}" isn't an address like shop.example.com.`);
  return address;
}
async function askWhich(places) {
  if (!someoneIsThere()) return null;
  const list = places.map(
    ({ project, live }, index) => `  ${index + 1}. ${project.folder} (${[project.build?.framework, live?.url].filter(Boolean).join(", ")})`
  );
  const answer = await ask(`Which site is it for?
${list.join("\n")}
Number: `);
  return places[Number(answer) - 1] ?? null;
}
async function askAddress({ addresses: [named] }) {
  const orElse = named ? unseen(named) : null;
  if (!someoneIsThere()) return orElse;
  const answer = await ask(
    `Where is the live site? Its address, or Enter ${named ? `for ${named}` : "to skip"}: `
  );
  if (answer === "") return orElse;
  const url = siteAt(answer);
  return url ? liveAt(url) : null;
}
function setupText({ found, changed }, { live }) {
  const address = live && !live.unseen ? `, live at ${live.url}` : "";
  const wrote = changed.length > 0 ? `Wrote ${listOf(changed)}.` : "Everything is set up already.";
  return `Found ${listOf(found) || "a project"}${address}.
${wrote}`;
}
function show({ text, file }, open) {
  console.log(`
${text}`);
  if (!file) return;
  console.log(`
The same as a page, with how to fix each signal: ${file}`);
  if (open && someoneIsThere()) openInBrowser(file);
}
var secondsSince = (startedAt) => {
  const seconds = Math.round((Date.now() - startedAt) / 1e3);
  return seconds < 1 ? "less than a second" : count(seconds, "second");
};
async function check(args) {
  const { values } = parseArgs({
    args,
    options: { ...SITE, junit: { type: "string" }, json: { type: "string" } }
  });
  const settings = { ...await load(values.config), ...settingsIn(values) };
  const { liveUrl } = settings;
  const workflow = process.env.GITHUB_ACTIONS === "true";
  checkFlags(values, workflow);
  let result;
  try {
    const isGiven = values.url || values.start || values.folder;
    const url = isGiven || !workflow ? values.url : await preview(liveUrl);
    if (typeof url === "object") {
      console.log(`Privacy check: nothing to test. ${url.none}.`);
      return 0;
    }
    result = await run({ ...values, url }, { settings });
  } catch (error) {
    if (error instanceof UsageError || error instanceof SettingsError) throw error;
    result = nothingTested(error instanceof Error ? error.message : String(error), settings);
  }
  console.log(terminalReport(result));
  if (values.junit) await writeReport(values.junit, junitReport(result));
  if (values.json) await writeReport(values.json, `${JSON.stringify(result, null, 2)}
`);
  if (workflow) {
    const { folder } = await lookAt(dirname(resolve2(values.config)));
    await reportToGitHub(result, process.env, log, folder);
  }
  return ENDS_WITH[result.outcome];
}
var ENDS_WITH = { block: 1, warn: 0, incomplete: 0, pass: 0 };
async function preview(liveUrl) {
  const found = await previewInWorkflow(
    async (url) => !liveUrl || isPreviewOf(url, liveUrl, accessHeaders())
  );
  return "url" in found ? found.url : found;
}
async function record(args) {
  const { values } = parseArgs({ args, options: SITE });
  checkFlags(values, false);
  const saved = await load(values.config);
  const settings = { ...saved, ...settingsIn(values) };
  if (existsSync2(values.config)) {
    settings.pages = [.../* @__PURE__ */ new Set([...saved.pages, ...settings.pages])];
  }
  const { liveUrl, mode } = settings;
  if (mode === "block" && !liveUrl) {
    throw new UsageError("Blocking takes the live site to compare with. Say where, with --live.");
  }
  if (values.url && liveUrl && isSameCopy(values.url, liveUrl)) {
    throw new UsageError(
      `${values.url} is the live site, and the check compares every change with that already. Give it the address of a preview, to put on record what previews do by themselves.`
    );
  }
  const everything = { ...settings, mode: "warn", known: [], recorded: void 0 };
  const result = await run(values, { settings: everything, looks: LOOKS_TO_RECORD });
  const opened = result.pages.filter(wasOpened).map(({ page }) => page);
  if (opened.length === 0) {
    throw new UsageError(
      `No page could be tested, so ${values.config} wasn't written. ${result.pages[0].notTested[0].reason}.`
    );
  }
  settings.known = recordSignals(
    settings.known,
    result.pages.flatMap(({ signals }) => signals),
    opened,
    today()
  );
  const from = values.folder ? "http://localhost" : result.site;
  settings.recorded = { on: today(), from, pages: opened };
  await writeSettings(values.config, settings);
  const next = mode === "block" ? "From then on, a change that adds a signal from the blocking list is stopped." : "From then on, the check reports only what is new.";
  console.log(
    `${terminalReport(result, { ...COMMAND_LINE, notCompared: "Everything it saw is listed." })}

${values.config} now has ${count(settings.known.length, "signal")} on record. Being on record doesn't mean a signal is fine, so read through the list above, and then commit the file. ${next}`
  );
  return 0;
}
async function accept(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      service: { type: "string" },
      page: { type: "string", multiple: true },
      by: { type: "string" },
      reason: { type: "string" },
      until: { type: "string" },
      config: SITE.config
    }
  });
  const [signal] = positionals;
  if (!signal || !isCheckSignalId(signal)) {
    throw new UsageError(
      `Name the signal to accept. It is one of:
${CHECK_SIGNALS.map(({ id }) => `  ${id}`).join("\n")}`
    );
  }
  if (!values.by || !values.reason) {
    throw new UsageError("Say who accepts it and why, with --by and --reason.");
  }
  if (values.until && !/^\d{4}-\d{2}-\d{2}$/.test(values.until)) {
    throw new UsageError("--until is a date like 2027-06-30.");
  }
  const settings = await load(values.config);
  settings.known = acceptSignal(
    settings.known,
    {
      signal,
      service: values.service ?? null,
      pages: values.page ?? ["*"],
      acceptedBy: values.by,
      reason: values.reason,
      until: values.until
    },
    today()
  );
  await writeSettings(values.config, settings);
  console.log(`Put on record in ${values.config}. Commit it with your change.`);
  return 0;
}
async function load(file) {
  const saved = await readSettings(file);
  if (!saved && file !== SETTINGS_FILE && !existsSync2(dirname(file))) {
    throw new UsageError(`There is no folder ${dirname(file)} for ${file}.`);
  }
  return saved ?? defaultSettings();
}
function settingsIn({ page, live, mode }) {
  if (mode !== void 0 && mode !== "warn" && mode !== "block") {
    throw new UsageError(`--mode is "warn" or "block", not "${mode}".`);
  }
  const wrong = page?.find((path) => !path.startsWith("/"));
  if (wrong !== void 0) {
    throw new UsageError(`--page is a path that starts with /, not "${wrong}".`);
  }
  return {
    ...page ? { pages: page } : {},
    ...live ? { liveUrl: parseUrl("--live", live) } : {},
    ...mode ? { mode } : {}
  };
}
function checkFlags({ url, start, wait, folder }, findsPreview) {
  if (url) parseUrl("--url", url);
  if (folder && (url || start)) throw new UsageError("Use --folder without --url and --start.");
  if (!url && !start && !folder && !findsPreview) {
    throw new UsageError("Say where the site is, with --url, --start or --folder.");
  }
  if (!(Number(wait) > 0)) throw new UsageError(`--wait is a number of seconds, not "${wait}".`);
}
async function run({ url, start, wait, folder }, what) {
  await prepareBrowser(log);
  const { liveUrl } = what.settings;
  const on = (address2) => runCheck({ ...what, url: address2, liveUrl, siteHeaders: accessHeaders(), onProgress: log });
  if (folder) {
    const found = finishedSiteIn(folder);
    if (found !== folder) log(`Testing ${found}, because ${folder} has no index.html.`);
    return withFolder(found, on);
  }
  const address = url && parseUrl("--url", url);
  if (start) return withSite({ command: start, url: address, waitSeconds: Number(wait) }, on);
  return on(address);
}
function parseUrl(flag, value) {
  try {
    const url = new URL(value);
    if (/^https?:$/.test(url.protocol)) return url.href;
  } catch {
  }
  throw new UsageError(`${flag} is a full address like https://shop.example.com, not "${value}".`);
}
function accessHeaders() {
  const { PRIVACY_CHECK_HEADERS, VERCEL_AUTOMATION_BYPASS_SECRET } = process.env;
  return {
    ...VERCEL_AUTOMATION_BYPASS_SECRET ? { "x-vercel-protection-bypass": VERCEL_AUTOMATION_BYPASS_SECRET } : {},
    ...headersFrom(PRIVACY_CHECK_HEADERS)
  };
}
function headersFrom(text = "") {
  const headers = {};
  for (const line of text.split("\n").filter((candidate) => candidate.trim() !== "")) {
    const colon = line.indexOf(":");
    if (colon < 1) throw new UsageError('PRIVACY_CHECK_HEADERS needs one "Name: value" per line.');
    headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }
  return headers;
}
async function writeReport(file, text) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
}
function today() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}

export {
  main
};
