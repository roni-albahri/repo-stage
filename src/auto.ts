import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseConfig } from "./config.js";
import { createTimeline } from "./player.js";
import { renderMovie } from "./render.js";
import type { MovieConfig, OutputFormat, Step } from "./types.js";

const START = "<!-- repo-stage:auto:start -->";
const END = "<!-- repo-stage:auto:end -->";

export interface AutoStoryboard {
  title: string;
  description?: string;
  features: string[];
  image?: string;
  commands: number;
  config: MovieConfig;
}

export interface AutoBuildOptions {
  readmePath: string;
  outputBase?: string;
  formats?: OutputFormat[];
  writeReadme?: boolean;
}

export interface AutoBuildResult extends AutoStoryboard {
  outputs: string[];
  readmePath: string;
}

const blank = (value: string): string => value.replace(/[^\n]/g, " ");
const maskFences = (source: string): string => source.replace(/^(```+|~~~+)[^\n]*\n[\s\S]*?^\1\s*$/gm, blank);

function markerRange(source: string): { start: number; end: number } | undefined {
  const visible = maskFences(source);
  const start = visible.indexOf(START);
  const end = visible.indexOf(END);
  const duplicate = start >= 0 && visible.indexOf(START, start + START.length) >= 0
    || end >= 0 && visible.indexOf(END, end + END.length) >= 0;
  if (duplicate || (start >= 0) !== (end >= 0) || (start >= 0 && end < start)) {
    throw new Error("README auto markers are missing, duplicated, or invalid");
  }
  return start < 0 ? undefined : { start, end };
}

const removeGenerated = (source: string): string => {
  const range = markerRange(source);
  return range ? `${source.slice(0, range.start)}${blank(source.slice(range.start, range.end + END.length))}${source.slice(range.end + END.length)}` : source;
};

const plainText = (value: string): string => value
  .replace(/<[^>]+>/g, " ")
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  .replace(/[`*_~]/g, "")
  .replace(/&amp;/g, "&")
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/\s+/g, " ")
  .trim();

const displayPackageName = async (directory: string): Promise<string | undefined> => {
  try {
    const pkg = JSON.parse(await readFile(path.join(directory, "package.json"), "utf8")) as Record<string, unknown>;
    if (typeof pkg.displayName === "string") return pkg.displayName;
    if (typeof pkg.name === "string") return pkg.name.split(/[-_]/).map((part) => part ? part[0].toUpperCase() + part.slice(1) : "").join(" ");
  } catch { /* package.json is optional */ }
  return undefined;
};

function extractDescription(source: string, titleMatch?: RegExpMatchArray): string | undefined {
  const strong = /<strong>([^<]{12,240})<\/strong>/i.exec(source)?.[1];
  if (strong && plainText(strong).length >= 40) return plainText(strong);
  for (const match of source.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = plainText(match[1]);
    if (text.length >= 40 && !/^(?:offline|zero config|no ai|mit)(?:\s*[·|]\s*|$)/i.test(text)) return text.slice(0, 180);
  }
  if (strong) return plainText(strong);
  const start = titleMatch?.index === undefined ? 0 : titleMatch.index + titleMatch[0].length;
  const tail = source.slice(start);
  for (const paragraph of tail.split(/\n\s*\n/)) {
    const text = plainText(paragraph);
    if (text.length >= 18 && !text.startsWith("#") && !text.startsWith("---") && !text.startsWith("<!--")) return text.slice(0, 180);
  }
  return undefined;
}

function extractFeatures(masked: string): string[] {
  const heading = /^##\s+(?:Features|Highlights|Why[^\n]*)\s*$/im.exec(masked);
  let featureSection = masked;
  if (heading?.index !== undefined) {
    const start = heading.index + heading[0].length;
    const following = /^##\s+/m.exec(masked.slice(start));
    featureSection = masked.slice(start, following?.index === undefined ? undefined : start + following.index);
  }
  const found: string[] = [];
  for (const match of featureSection.matchAll(/^\s*[-*]\s+(?:\[[ xX]\]\s*)?(.+)$/gm)) {
    const text = plainText(match[1]);
    if (text && !found.includes(text)) found.push(text.slice(0, 70));
    if (found.length === 4) break;
  }
  return found;
}

function shellSteps(source: string): { steps: Step[]; commands: number } {
  const steps: Step[] = [];
  let commands = 0;
  const commandPattern = /^(?:npm|npx|pnpm|yarn|node|bun|deno|git|docker|cargo|go|python\d*|pip\d*|make|cmake|cd|\.\/|[\w-]+\s+--?\w)/;
  for (const block of source.matchAll(/^```(?:bash|sh|shell|console|zsh)\s*\n([\s\S]*?)^```\s*$/gim)) {
    const lines = block[1].split("\n");
    for (let index = 0; index < lines.length && commands < 2; index += 1) {
      const raw = lines[index].trim();
      if (!raw || raw.startsWith("#")) continue;
      const command = raw.startsWith("$ ") ? raw.slice(2) : raw;
      if (!raw.startsWith("$ ") && !commandPattern.test(command)) continue;
      steps.push({ type: command, run: false, typingSpeed: 24, pause: 120 });
      commands += 1;
      if (raw.startsWith("$ ")) {
        const output: string[] = [];
        while (index + 1 < lines.length && !lines[index + 1].trim().startsWith("$ ") && output.length < 3) {
          const next = lines[index + 1].trimEnd();
          index += 1;
          if (next.trim()) output.push(next);
        }
        if (output.length) steps.push({ output, lineDelay: 70 });
      }
    }
    if (commands >= 2) break;
  }
  return { steps, commands };
}

async function findUsefulImage(masked: string, directory: string, outputBase: string): Promise<string | undefined> {
  const candidates: string[] = [];
  for (const match of masked.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) candidates.push(match[1]);
  for (const match of masked.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) candidates.push(match[1]);
  for (const raw of candidates) {
    if (/^(?:https?:|data:)/i.test(raw)) continue;
    let decoded: string;
    try { decoded = decodeURIComponent(raw.replace(/^<|>$/g, "").split(/[?#]/, 1)[0]); } catch { continue; }
    const absolute = path.resolve(directory, decoded);
    const basename = path.basename(absolute).toLowerCase();
    if (!/\.(?:png|jpe?g|webp|svg)$/i.test(absolute)) continue;
    if (/(?:logo|icon|badge|avatar)/i.test(basename)) continue;
    if (absolute.startsWith(path.resolve(outputBase))) continue;
    try { if ((await stat(absolute)).isFile()) return decoded; } catch { /* skip broken README images */ }
  }
  return undefined;
}

export async function extractReadmeStoryboard(readmePath: string, outputBase?: string): Promise<AutoStoryboard> {
  const absolutePath = path.resolve(readmePath);
  const directory = path.dirname(absolutePath);
  let source: string;
  try { source = await readFile(absolutePath, "utf8"); }
  catch (error) { throw new Error(`Could not read README ${absolutePath}: ${(error as Error).message}`); }
  const clean = removeGenerated(source);
  const masked = maskFences(clean);
  const markdownTitle = masked.match(/^#\s+(.+)$/m);
  const htmlTitle = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(masked);
  const title = plainText(markdownTitle?.[1] ?? htmlTitle?.[1] ?? "")
    || await displayPackageName(directory)
    || path.basename(directory);
  const description = extractDescription(masked, markdownTitle ?? undefined);
  const features = extractFeatures(masked);
  const shell = shellSteps(clean);
  const resolvedOutput = path.resolve(outputBase ?? path.join(directory, "docs", "repo-stage"));
  const image = await findUsefulImage(masked, directory, resolvedOutput);
  const conciseFeatures = features.slice(0, 3).map((feature) => feature.split(/\s+(?:—|–|-)\s+|:\s+/, 1)[0].trim());
  const intro = [`# ${title}`, description ?? "A project worth seeing."].join("\n\n");
  const steps: unknown[] = [
    { markdown: intro, layout: "hero", reveal: "all", duration: 1600 },
  ];
  if (image) steps.push({ image, fit: "contain", background: "#0b1020", duration: 1500, zoom: { scale: 1.035 } });
  if (conciseFeatures.length) {
    steps.push({ markdown: [`# ${title}`, ...conciseFeatures.map((feature) => `- ${feature}`)].join("\n"), layout: "features", reveal: "all", duration: 1700 });
  }
  if (shell.commands) steps.push(...shell.steps);
  const config = parseConfig({
    title, theme: "night", width: 800, height: 450, fps: 15,
    font_size: 18, typing_speed: 24, steps,
  }, absolutePath);
  return { title, ...(description ? { description } : {}), features, ...(image ? { image } : {}), commands: shell.commands, config };
}

function insertPoint(source: string): number {
  const earlyRule = /^---\s*$/m.exec(source.slice(0, 2400));
  if (earlyRule?.index !== undefined) return earlyRule.index + earlyRule[0].length;
  const heading = /^#\s+.+$/m.exec(source);
  if (!heading?.index && heading?.index !== 0) return 0;
  let position = heading.index + heading[0].length;
  const tail = source.slice(position);
  const paragraph = /^\s*\n(?:\s*\n)*([^\n#<][^\n]*(?:\n(?!\s*\n|#)[^\n]+)*)/.exec(tail);
  if (paragraph) position += (paragraph.index ?? 0) + paragraph[0].length;
  return position;
}

export function updateAutoReadme(source: string, snippet: string): string {
  const block = `${START}\n${snippet.trim()}\n${END}`;
  const range = markerRange(source);
  if (range) return `${source.slice(0, range.start)}${block}${source.slice(range.end + END.length)}`;
  const position = insertPoint(source);
  return `${source.slice(0, position)}\n\n${block}\n${source.slice(position).replace(/^\n+/, "\n")}`;
}

const markdownPath = (value: string): string => value.split(path.sep).join("/").replaceAll(" ", "%20").replaceAll("(", "%28").replaceAll(")", "%29");

export async function buildFromReadme(options: AutoBuildOptions): Promise<AutoBuildResult> {
  const readmePath = path.resolve(options.readmePath);
  const directory = path.dirname(readmePath);
  const outputBase = path.resolve(options.outputBase ?? path.join(directory, "docs", "repo-stage"));
  const formats = options.formats ?? ["gif", "mp4"];
  if (options.writeReadme !== false && !formats.includes("gif")) throw new Error("Zero-config README insertion requires GIF output");
  const storyboard = await extractReadmeStoryboard(readmePath, outputBase);
  const frames = await createTimeline(storyboard.config);
  const outputs = await renderMovie(frames, storyboard.config, {
    outputBase, formats, poster: false, keepFrames: false, snippet: false,
  });
  if (options.writeReadme !== false) {
    const source = await readFile(readmePath, "utf8");
    const gif = markdownPath(path.relative(directory, `${outputBase}.gif`));
    const mp4 = formats.includes("mp4") ? markdownPath(path.relative(directory, `${outputBase}.mp4`)) : undefined;
    const alt = storyboard.title.replaceAll("[", "\\[").replaceAll("]", "\\]");
    const snippet = mp4 ? `[![${alt} demonstration](${gif})](${mp4})` : `![${alt} demonstration](${gif})`;
    await writeFile(readmePath, updateAutoReadme(source, snippet), "utf8");
  }
  return { ...storyboard, outputs, readmePath };
}
