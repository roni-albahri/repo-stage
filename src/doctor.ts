import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

export interface DoctorIssue {
  severity: "error" | "warning";
  message: string;
  line: number;
}

export interface DoctorReport {
  file: string;
  issues: DoctorIssue[];
  images: number;
  links: number;
}

const lineAt = (source: string, index: number): number => source.slice(0, index).split("\n").length;
const isRemote = (target: string): boolean => /^(?:https?:|mailto:|data:)/i.test(target);
const cleanTarget = (target: string): string => target.replace(/^<|>$/g, "").split(/[?#]/, 1)[0];
const slug = (heading: string): string => heading.toLowerCase().trim().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s+/g, "-").replace(/-+/g, "-");

async function pathIssue(target: string, readmeDirectory: string): Promise<string | undefined> {
  let decoded: string;
  try { decoded = decodeURIComponent(cleanTarget(target)); }
  catch { return `Invalid URL encoding in local path: ${target}`; }
  const absolute = path.resolve(readmeDirectory, decoded);
  try { await stat(absolute); return undefined; }
  catch { /* inspect case below */ }
  try {
    const entries = await readdir(path.dirname(absolute));
    const match = entries.find((entry) => entry.toLowerCase() === path.basename(absolute).toLowerCase());
    if (match) return `Path has incorrect filename casing: ${target} (found ${match})`;
  } catch { /* parent is also missing */ }
  return `Missing local target: ${target}`;
}

export async function doctorReadme(readmePath: string): Promise<DoctorReport> {
  const file = path.resolve(readmePath);
  const directory = path.dirname(file);
  let source: string;
  try { source = await readFile(file, "utf8"); }
  catch (error) { throw new Error(`Could not read README ${file}: ${(error as Error).message}`); }
  const scanSource = source.replace(/^(```+|~~~+)[^\n]*\n[\s\S]*?^\1\s*$/gm, (block) => block.replace(/[^\n]/g, " "));
  const issues: DoctorIssue[] = [];
  const headings = new Map<string, number>();
  for (const match of scanSource.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const anchor = slug(match[1]);
    if (headings.has(anchor)) issues.push({ severity: "warning", line: lineAt(source, match.index ?? 0), message: `Duplicate heading anchor: #${anchor}` });
    headings.set(anchor, (headings.get(anchor) ?? 0) + 1);
  }

  let images = 0;
  const imageRanges: Array<[number, number]> = [];
  const definitions = new Map<string, { target: string; index: number }>();
  for (const match of scanSource.matchAll(/^\s*\[([^\]]+)\]:\s*(\S+)/gm)) {
    definitions.set(match[1].toLowerCase(), { target: match[2].replace(/^<|>$/g, ""), index: match.index ?? 0 });
  }
  for (const match of scanSource.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
    images += 1;
    imageRanges.push([match.index ?? 0, (match.index ?? 0) + match[0].length]);
    const line = lineAt(source, match.index ?? 0);
    const alt = match[1].trim();
    const target = match[2];
    if (!alt) issues.push({ severity: "warning", line, message: `Image is missing alt text: ${target}` });
    if (!isRemote(target)) {
      const problem = await pathIssue(target, directory);
      if (problem) issues.push({ severity: "error", line, message: problem });
      else {
        const clean = path.resolve(directory, decodeURIComponent(cleanTarget(target)));
        const info = await stat(clean);
        if (/\.gif$/i.test(clean) && info.size > 5 * 1024 * 1024) issues.push({ severity: "warning", line, message: `GIF is ${(info.size / 1024 / 1024).toFixed(1)} MB; consider MP4/WebM or fewer frames: ${target}` });
        if (/\.png$/i.test(clean) && info.size > 2 * 1024 * 1024) issues.push({ severity: "warning", line, message: `PNG is ${(info.size / 1024 / 1024).toFixed(1)} MB; consider WebP: ${target}` });
      }
    }
  }
  for (const match of scanSource.matchAll(/!\[([^\]]*)\]\[([^\]]+)\]/g)) {
    images += 1;
    const line = lineAt(source, match.index ?? 0);
    const definition = definitions.get(match[2].toLowerCase());
    if (!match[1].trim()) issues.push({ severity: "warning", line, message: `Reference image is missing alt text: [${match[2]}]` });
    if (!definition) issues.push({ severity: "error", line, message: `Missing reference definition: [${match[2]}]` });
    else if (!isRemote(definition.target)) {
      const problem = await pathIssue(definition.target, directory);
      if (problem) issues.push({ severity: "error", line, message: problem });
    }
  }

  let links = 0;
  for (const match of scanSource.matchAll(/(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
    const index = match.index ?? 0;
    if (imageRanges.some(([start, end]) => index >= start && index < end)) continue;
    links += 1;
    const target = match[2];
    const line = lineAt(source, index);
    if (target.startsWith("#")) {
      if (!headings.has(target.slice(1).toLowerCase())) issues.push({ severity: "error", line, message: `Broken README anchor: ${target}` });
    } else if (isRemote(target)) {
      if (/^https?:/i.test(target)) {
        try { new URL(target); } catch { issues.push({ severity: "error", line, message: `Malformed remote URL: ${target}` }); }
      }
    } else {
      const problem = await pathIssue(target, directory);
      if (problem) issues.push({ severity: "error", line, message: problem });
    }
  }
  for (const match of scanSource.matchAll(/(?<!!)\[([^\]]+)\]\[([^\]]+)\]/g)) {
    links += 1;
    const line = lineAt(source, match.index ?? 0);
    const definition = definitions.get(match[2].toLowerCase());
    if (!definition) issues.push({ severity: "error", line, message: `Missing reference definition: [${match[2]}]` });
    else if (definition.target.startsWith("#")) {
      if (!headings.has(definition.target.slice(1).toLowerCase())) issues.push({ severity: "error", line, message: `Broken README anchor: ${definition.target}` });
    } else if (!isRemote(definition.target)) {
      const problem = await pathIssue(definition.target, directory);
      if (problem) issues.push({ severity: "error", line, message: problem });
    }
  }

  for (const match of scanSource.matchAll(/<img\b[^>]*>/gi)) {
    images += 1;
    const line = lineAt(source, match.index ?? 0);
    if (!/\balt\s*=\s*["'][^"']+["']/i.test(match[0])) issues.push({ severity: "warning", line, message: "HTML image is missing non-empty alt text" });
    const sourceMatch = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(match[0]);
    if (sourceMatch && !isRemote(sourceMatch[1])) {
      const problem = await pathIssue(sourceMatch[1], directory);
      if (problem) issues.push({ severity: "error", line, message: problem });
    }
  }
  for (const match of scanSource.matchAll(/<source\b[^>]*\bsrcset\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const target = match[1].trim().split(/\s+/)[0];
    if (!isRemote(target)) {
      const problem = await pathIssue(target, directory);
      if (problem) issues.push({ severity: "error", line: lineAt(source, match.index ?? 0), message: problem });
    }
  }
  for (const match of scanSource.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    links += 1;
    const target = match[1];
    const line = lineAt(source, match.index ?? 0);
    if (target.startsWith("#")) {
      if (!headings.has(target.slice(1).toLowerCase())) issues.push({ severity: "error", line, message: `Broken README anchor: ${target}` });
    } else if (!isRemote(target)) {
      const problem = await pathIssue(target, directory);
      if (problem) issues.push({ severity: "error", line, message: problem });
    }
  }
  return { file, issues, images, links };
}
