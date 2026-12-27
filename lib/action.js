import {
  main
} from "./chunk-FX4752OK.js";
import "./chunk-PINWBX4F.js";

// src/action.ts
var input = (name) => process.env[`INPUT_${name.toUpperCase()}`]?.trim() ?? "";
process.env.GITHUB_TOKEN ||= input("token");
process.chdir(input("in") || ".");
var options = ["url", "start", "folder", "live", "mode"].flatMap(
  (name) => input(name) ? [`--${name}=${input(name)}`] : []
);
process.exitCode = await main(["check", ...options]);
