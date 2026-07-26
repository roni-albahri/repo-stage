#!/usr/bin/env node
import { realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { buildFromReadme } from "./auto.js";
import { loadConfig } from "./config.js";
import { doctorReadme } from "./doctor.js";
import { createProjectStarter, createStarter } from "./init.js";
import { createTimeline } from "./player.js";
import { buildProject, loadProject, updateProjectReadme } from "./project.js";
import { writePreview } from "./preview.js";
import { renderMovie } from "./render.js";
import { themes } from "./themes.js";
import type { OutputFormat } from "./types.js";

const VERSION = "0.4.0";
type Logger = (message?: unknown, ...optional: unknown[]) => void;

function help(log: Logger): void {
  log(`repo-stage ${VERSION}

Turn an existing README into a polished demo with one command.

Usage:
  repo-stage                         Read README.md, render, and insert
  repo-stage [README.md]             Use a specific README
  repo-stage auto [README.md]        Explicit zero-config mode

Zero-config options:
  -o, --output <path>      Media path without extension (default: docs/repo-stage)
  -f, --format <formats>   Comma-separated: gif,mp4,webm (default: gif,mp4)
      --no-write           Render media without changing the README

Advanced:
  repo-stage render <demo.yml> [options]
  repo-stage preview <demo.yml> [options]
  repo-stage init [demo.yml]
  repo-stage init --project [project.yml]
  repo-stage build <project.yml> [--update-readme]
  repo-stage doctor [README.md]
  repo-stage themes

Options:
  -o, --output <path>      Output path without extension (default: ./demo)
  -f, --format <formats>   Comma-separated: gif,mp4,webm (default: gif,mp4)
      --no-poster          Skip the PNG poster
      --keep-frames        Keep generated SVG frames for debugging
  Preview options:
  -o, --output <file>      Self-contained HTML file (default: ./demo-preview.html)
  -h, --help               Show help
  -v, --version            Show version

Examples:
  repo-stage
  repo-stage README.md
  repo-stage auto docs/README.md -o docs/demo
  repo-stage render demo.yml
  repo-stage render demo.yml -o docs/demo -f gif,webm
  repo-stage preview demo.yml -o demo-preview.html
  repo-stage init demo.yml
  repo-stage init --project repo-stage.yml
  repo-stage build repo-stage.yml --update-readme
  repo-stage doctor README.md`);
}

function valueAfter(args: string[], short: string, long: string): string | undefined {
  const index = args.findIndex((arg) => arg === short || arg === long);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("-")) throw new Error(`${args[index]} requires a value`);
  return value;
}

function assertKnownOptions(args: string[], command: "render" | "preview"): void {
  const valueOptions = command === "render" ? new Set(["-o", "--output", "-f", "--format"]) : new Set(["-o", "--output"]);
  const flags = command === "render" ? new Set(["--no-poster", "--keep-frames"]) : new Set<string>();
  for (let index = 2; index < args.length; index += 1) {
    const argument = args[index];
    if (valueOptions.has(argument)) {
      if (!args[index + 1] || args[index + 1].startsWith("-")) throw new Error(`${argument} requires a value`);
      index += 1;
    } else if (!flags.has(argument)) {
      throw new Error(argument.startsWith("-") ? `Unknown option: ${argument}` : `Unexpected argument: ${argument}`);
    }
  }
}

function assertAutoOptions(args: string[], start: number): void {
  const values = new Set(["-o", "--output", "-f", "--format"]);
  const flags = new Set(["--no-write"]);
  for (let index = start; index < args.length; index += 1) {
    const argument = args[index];
    if (values.has(argument)) {
      if (!args[index + 1] || args[index + 1].startsWith("-")) throw new Error(`${argument} requires a value`);
      index += 1;
    } else if (!flags.has(argument)) {
      throw new Error(argument.startsWith("-") ? `Unknown option: ${argument}` : `Unexpected argument: ${argument}`);
    }
  }
}

function parseFormats(value: string): OutputFormat[] {
  const formats = value.split(",").map((part) => part.trim()).filter(Boolean);
  const valid = new Set(["gif", "mp4", "webm"]);
  if (formats.length === 0 || formats.some((format) => !valid.has(format))) {
    throw new Error("--format must contain gif, mp4, or webm");
  }
  return [...new Set(formats)] as OutputFormat[];
}

export async function runCli(args: string[], log: Logger = console.log): Promise<void> {
  if (args.includes("--version") || args.includes("-v")) {
    log(VERSION);
    return;
  }
  if (args.includes("--help") || args.includes("-h")) {
    help(log);
    return;
  }
  const explicitAuto = args[0] === "auto";
  const readmeShorthand = typeof args[0] === "string" && /(?:^|\/)readme(?:\.[^/]*)?$/i.test(args[0]);
  const autoOptionsOnly = typeof args[0] === "string" && args[0].startsWith("-");
  if (args.length === 0 || explicitAuto || readmeShorthand || autoOptionsOnly) {
    const readme = explicitAuto && args[1] && !args[1].startsWith("-") ? args[1]
      : readmeShorthand ? args[0]
      : "README.md";
    const optionsStart = explicitAuto ? (readme === "README.md" ? 1 : 2) : readmeShorthand ? 1 : 0;
    assertAutoOptions(args, optionsStart);
    const output = valueAfter(args, "-o", "--output");
    const formats = parseFormats(valueAfter(args, "-f", "--format") ?? "gif,mp4");
    log(`Reading ${path.resolve(readme)}`);
    const result = await buildFromReadme({
      readmePath: readme,
      ...(output ? { outputBase: output } : {}),
      formats,
      writeReadme: !args.includes("--no-write"),
    });
    log(`Found ${result.title}: ${result.features.length} feature${result.features.length === 1 ? "" : "s"}, ${result.commands} command${result.commands === 1 ? "" : "s"}${result.image ? ", 1 image" : ""}`);
    log("\nCreated:");
    for (const file of result.outputs) log(`  ${file}`);
    if (!args.includes("--no-write")) log(`Inserted the demo into ${result.readmePath}`);
    return;
  }
  if (args[0] === "themes") {
    log(Object.keys(themes).join("\n"));
    return;
  }
  if (args[0] === "init") {
    const projectMode = args[1] === "--project";
    const output = projectMode ? (args[2] ?? "repo-stage.yml") : (args[1] ?? "demo.yml");
    if (output.startsWith("-") || args.length > (projectMode ? 3 : 2)) throw new Error("Expected: repo-stage init [demo.yml] or init --project [project.yml]");
    const created = projectMode ? await createProjectStarter(output) : await createStarter(output);
    log(`Created ${created}`);
    log(projectMode ? `Next: add README markers, then run repo-stage build ${output}` : `Next: repo-stage preview ${output}`);
    return;
  }
  if (args[0] === "doctor") {
    if (args.length > 2) throw new Error(`Unexpected argument: ${args[2]}`);
    const report = await doctorReadme(args[1] ?? "README.md");
    for (const issue of report.issues) log(`${issue.severity === "error" ? "✗" : "!"} line ${issue.line}: ${issue.message}`);
    const errors = report.issues.filter((issue) => issue.severity === "error").length;
    const warnings = report.issues.length - errors;
    log(`${report.images} images, ${report.links} links, ${errors} errors, ${warnings} warnings`);
    if (errors) throw new Error(`README doctor found ${errors} error${errors === 1 ? "" : "s"}`);
    return;
  }
  if (args[0] === "build") {
    if (!args[1] || args[1].startsWith("-")) throw new Error("Expected: repo-stage build <project.yml>");
    for (const argument of args.slice(2)) if (argument !== "--update-readme") throw new Error(`Unknown option: ${argument}`);
    const project = await loadProject(args[1]);
    const outputs = await buildProject(project, (message) => log(message));
    if (args.includes("--update-readme")) log(`Updated ${await updateProjectReadme(project)}`);
    log(`Created ${outputs.length} files across ${project.demos.length} demo${project.demos.length === 1 ? "" : "s"}`);
    return;
  }
  if (!["render", "preview"].includes(args[0]) || !args[1] || args[1].startsWith("-")) {
    throw new Error("Expected: repo-stage render|preview <demo.yml> or repo-stage init [demo.yml]");
  }
  assertKnownOptions(args, args[0] as "render" | "preview");

  const configPath = args[1];
  log(`Reading ${path.resolve(configPath)}`);
  const config = await loadConfig(configPath);
  log(`Building timeline (${config.width}×${config.height}, ${config.fps} fps)`);
  const frames = await createTimeline(config);
  if (args[0] === "preview") {
    const output = valueAfter(args, "-o", "--output") ?? path.join(process.cwd(), "demo-preview.html");
    const created = await writePreview(frames, config, output);
    log(`Created ${created}`);
    log("Open it in any browser; it has no external dependencies.");
    return;
  }
  const output = valueAfter(args, "-o", "--output") ?? path.join(process.cwd(), "demo");
  const formats = parseFormats(valueAfter(args, "-f", "--format") ?? "gif,mp4");
  log(`Rendering ${frames.length} frames with FFmpeg`);
  const outputs = await renderMovie(frames, config, {
    outputBase: output,
    formats,
    poster: !args.includes("--no-poster"),
    keepFrames: args.includes("--keep-frames"),
  });
  log("\nCreated:");
  for (const file of outputs) log(`  ${file}`);
}

const entryPath = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (entryPath === fileURLToPath(import.meta.url)) {
  runCli(process.argv.slice(2)).catch((error: unknown) => {
    console.error(`\nrepo-stage: ${(error as Error).message}`);
    process.exitCode = 1;
  });
}
