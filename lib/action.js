import {
  main
} from "./chunk-LA2HPGT5.js";
import "./chunk-HVZNIV2L.js";

// src/action.ts
var input = (name) => process.env[`INPUT_${name.toUpperCase()}`]?.trim() ?? "";
process.env.GITHUB_TOKEN ||= input("token");
process.chdir(input("in") || ".");
var options = ["url", "start", "folder", "live", "mode"].flatMap(
  (name) => input(name) ? [`--${name}=${input(name)}`] : []
);
process.exitCode = await main(["check", ...options]);
