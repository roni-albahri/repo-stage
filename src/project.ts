import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { parseConfig } from "./config.js";
import { createTimeline } from "./player.js";
import { writePreview } from "./preview.js";
import { renderMovie } from "./render.js";
import type { MovieConfig, OutputFormat } from "./types.js";

type RawObject = Record<string, unknown>;

export interface ProjectTarget {
  variant?: "light" | "dark";
  outputBase: string;
  config: MovieConfig;
}

export interface ProjectDemo {
  id: string;
  alt: string;
  link?: string;
  formats: OutputFormat[];
  poster: boolean;
  preview: boolean;
  targets: ProjectTarget[];
}

export interface MovieProject {
  name: string;
  sourcePath: string;
  readmePath?: string;
  demos: ProjectDemo[];
}

const objectValue = (value: unknown, name: string): RawObject => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${name} must be an object`);
  return value as RawObject;
};

function applyComponent(value: RawObject, components: RawObject, context: string): RawObject {
  if (value.use === undefined) return { ...value };
  if (typeof value.use !== "string") throw new Error(`${context}.use must be a component name`);
  const component = components[value.use];
  if (!component) throw new Error(`${context} references unknown component "${value.use}"`);
  const expanded = { ...objectValue(component, `components.${value.use}`), ...value };
  delete expanded.use;
  return expanded;
}

function formatsValue(value: unknown): OutputFormat[] {
  if (value === undefined) return ["gif", "mp4"];
  if (!Array.isArray(value) || value.length === 0) throw new Error("output.formats must be a non-empty array");
  const valid = new Set(["gif", "mp4", "webm"]);
  if (!value.every((item) => typeof item === "string" && valid.has(item))) throw new Error("output.formats may contain gif, mp4, and webm");
  return [...new Set(value)] as OutputFormat[];
}

export async function loadProject(projectPath: string): Promise<MovieProject> {
  const sourcePath = path.resolve(projectPath);
  const directory = path.dirname(sourcePath);
  let raw: unknown;
  try {
    raw = YAML.parse(await readFile(sourcePath, "utf8"));
  } catch (error) {
    throw new Error(`Could not load project ${sourcePath}: ${(error as Error).message}`);
  }
  const input = objectValue(raw, "project file");
  const components = input.components === undefined ? {} : objectValue(input.components, "components");
  const defaults = input.defaults === undefined ? {} : applyComponent(objectValue(input.defaults, "defaults"), components, "defaults");
  if (!Array.isArray(input.demos) || input.demos.length === 0) throw new Error("demos must be a non-empty array");
  const seen = new Set<string>();

  const demos = input.demos.map((value, index): ProjectDemo => {
    const expanded = applyComponent(objectValue(value, `demos[${index}]`), components, `demos[${index}]`);
    if (typeof expanded.id !== "string" || !/^[a-z0-9][a-z0-9_-]*$/i.test(expanded.id)) {
      throw new Error(`demos[${index}].id must contain only letters, numbers, underscores, and hyphens`);
    }
    if (seen.has(expanded.id)) throw new Error(`Duplicate demo id: ${expanded.id}`);
    seen.add(expanded.id);
    const output = typeof expanded.output === "string"
      ? { path: expanded.output }
      : expanded.output === undefined ? { path: `docs/${expanded.id}` } : objectValue(expanded.output, `demos[${index}].output`);
    if (typeof output.path !== "string" || !output.path) throw new Error(`demos[${index}].output.path must be a path`);
    if (output.poster !== undefined && typeof output.poster !== "boolean") throw new Error(`demos[${index}].output.poster must be a boolean`);
    if (output.preview !== undefined && typeof output.preview !== "boolean") throw new Error(`demos[${index}].output.preview must be a boolean`);
    const link = output.link ?? expanded.link;
    if (link !== undefined && typeof link !== "string") throw new Error(`demos[${index}].link must be a string`);
    const alt = output.alt ?? expanded.alt ?? expanded.title ?? expanded.id;
    if (typeof alt !== "string") throw new Error(`demos[${index}].alt must be a string`);

    const rawSteps = expanded.steps;
    if (!Array.isArray(rawSteps)) throw new Error(`demos[${index}].steps must be an array`);
    const steps = rawSteps.map((step, stepIndex) => applyComponent(objectValue(step, `demos[${index}].steps[${stepIndex}]`), components, `demos[${index}].steps[${stepIndex}]`));
    const configInput: RawObject = { ...defaults, ...expanded, steps };
    for (const key of ["id", "output", "link", "alt", "variants", "use"]) delete configInput[key];
    const baseOutput = path.resolve(directory, output.path);
    const variants = expanded.variants;
    const targets: ProjectTarget[] = [];
    if (variants !== undefined) {
      const variantObject = objectValue(variants, `demos[${index}].variants`);
      for (const variant of ["light", "dark"] as const) {
        if (variantObject[variant] === undefined) continue;
        const override = typeof variantObject[variant] === "string" ? { theme: variantObject[variant] } : objectValue(variantObject[variant], `demos[${index}].variants.${variant}`);
        targets.push({
          variant,
          outputBase: `${baseOutput}-${variant}`,
          config: parseConfig({ ...configInput, ...override, steps }, sourcePath),
        });
      }
      if (targets.length === 0) throw new Error(`demos[${index}].variants must define light or dark`);
    } else {
      targets.push({ outputBase: baseOutput, config: parseConfig(configInput, sourcePath) });
    }
    return {
      id: expanded.id,
      alt,
      ...(link === undefined ? {} : { link }),
      formats: formatsValue(output.formats),
      poster: output.poster !== false,
      preview: output.preview === true,
      targets,
    };
  });

  return {
    name: typeof input.project === "string" ? input.project : path.basename(sourcePath, path.extname(sourcePath)),
    sourcePath,
    ...(typeof input.readme === "string" ? { readmePath: path.resolve(directory, input.readme) } : {}),
    demos,
  };
}

const escapeAlt = (value: string): string => value.replaceAll("]", "\\]").replaceAll("[", "\\[");
const posixRelative = (from: string, to: string): string => path.relative(from, to).split(path.sep).join("/");
const htmlAttribute = (value: string): string => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const markdownTarget = (value: string): string => value.replaceAll(" ", "%20").replaceAll("(", "%28").replaceAll(")", "%29");

export function demoSnippet(demo: ProjectDemo, readmePath: string): string {
  const directory = path.dirname(readmePath);
  const light = demo.targets.find((target) => target.variant === "light");
  const dark = demo.targets.find((target) => target.variant === "dark");
  const format = demo.formats.includes("gif") ? "gif" : demo.formats[0];
  let media: string;
  if (light || dark) {
    const fallback = light ?? dark!;
    const fallbackPath = posixRelative(directory, `${fallback.outputBase}.${format}`);
    const darkSource = dark ? `\n  <source media="(prefers-color-scheme: dark)" srcset="${htmlAttribute(posixRelative(directory, `${dark.outputBase}.${format}`))}">` : "";
    media = `<picture>${darkSource}\n  <img src="${htmlAttribute(fallbackPath)}" alt="${htmlAttribute(demo.alt)}">\n</picture>`;
    const link = demo.link ?? (demo.preview ? posixRelative(directory, `${fallback.outputBase}-preview.html`) : undefined);
    if (link) media = `<a href="${htmlAttribute(link)}">${media}</a>`;
  } else {
    const target = demo.targets[0];
    const mediaPath = posixRelative(directory, `${target.outputBase}.${format}`);
    const link = demo.link ?? (demo.preview ? posixRelative(directory, `${target.outputBase}-preview.html`) : undefined);
    media = link ? `[![${escapeAlt(demo.alt)}](${markdownTarget(mediaPath)})](${markdownTarget(link)})` : `![${escapeAlt(demo.alt)}](${markdownTarget(mediaPath)})`;
  }
  return `${media}\n`;
}

export async function updateProjectReadme(project: MovieProject): Promise<string> {
  if (!project.readmePath) throw new Error("The project file must define readme before --update-readme can be used");
  let source: string;
  try { source = await readFile(project.readmePath, "utf8"); }
  catch (error) { throw new Error(`Could not read README ${project.readmePath}: ${(error as Error).message}`); }
  for (const demo of project.demos) {
    const start = `<!-- repo-stage:${demo.id}:start -->`;
    const end = `<!-- repo-stage:${demo.id}:end -->`;
    const startIndex = source.indexOf(start);
    const endIndex = source.indexOf(end);
    const duplicated = startIndex >= 0 && source.indexOf(start, startIndex + start.length) >= 0
      || endIndex >= 0 && source.indexOf(end, endIndex + end.length) >= 0;
    if (startIndex < 0 || endIndex < 0 || endIndex < startIndex || duplicated) throw new Error(`README markers are missing, duplicated, or invalid for demo "${demo.id}"`);
    const before = source.slice(0, startIndex + start.length);
    const after = source.slice(endIndex);
    source = `${before}\n${demoSnippet(demo, project.readmePath)}${after}`;
  }
  await writeFile(project.readmePath, source, "utf8");
  return project.readmePath;
}

export async function buildProject(project: MovieProject, log: (message: string) => void): Promise<string[]> {
  const outputs: string[] = [];
  for (const demo of project.demos) {
    for (const target of demo.targets) {
      log(`Building ${demo.id}${target.variant ? ` (${target.variant})` : ""}`);
      const frames = await createTimeline(target.config);
      outputs.push(...await renderMovie(frames, target.config, {
        outputBase: target.outputBase,
        formats: demo.formats,
        poster: demo.poster,
        keepFrames: false,
      }));
      if (demo.preview) outputs.push(await writePreview(frames, target.config, `${target.outputBase}-preview.html`));
    }
  }
  return outputs;
}
