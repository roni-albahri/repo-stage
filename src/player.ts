import { spawn } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { MovieConfig, OutputStep, TerminalFrame, TerminalLine, TypeStep } from "./types.js";
import { parseAnsi, stripAnsi } from "./ansi.js";

export { stripAnsi } from "./ansi.js";

interface CommandResult {
  output: string[];
  code: number;
}

const imageMimes: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml",
};

async function imageDataUrl(filename: string): Promise<string> {
  const mime = imageMimes[path.extname(filename).toLowerCase()];
  if (!mime) throw new Error(`Unsupported image format: ${filename}. Use PNG, JPEG, WebP, GIF, or SVG.`);
  let info;
  try {
    info = await stat(filename);
  } catch (error) {
    throw new Error(`Could not read image ${filename}: ${(error as Error).message}`);
  }
  if (!info.isFile()) throw new Error(`Image path is not a file: ${filename}`);
  if (info.size > 25 * 1024 * 1024) throw new Error(`Image is larger than the 25 MB safety limit: ${filename}`);
  return `data:${mime};base64,${(await readFile(filename)).toString("base64")}`;
}

function executeCommand(command: string, config: MovieConfig): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(config.shell, ["-lc", command], {
      cwd: config.cwd,
      env: { ...process.env, TERM: "xterm-256color" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks: Buffer[] = [];
    let size = 0;
    const maxSize = 2 * 1024 * 1024;
    const collect = (chunk: Buffer) => {
      size += chunk.length;
      if (size <= maxSize) chunks.push(chunk);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);

    const timer = setTimeout(() => child.kill("SIGTERM"), config.timeout);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(new Error(`Could not run "${command}": ${error.message}`));
    });
    child.once("close", (code, signal) => {
      clearTimeout(timer);
      const text = Buffer.concat(chunks).toString("utf8").replace(/\r/g, "").trimEnd();
      const output = text ? text.split("\n") : [];
      if (size > maxSize) output.push("… output truncated at 2 MB");
      if (signal) output.push(`Process ended with ${signal}`);
      resolve({ output, code: code ?? 1 });
    });
  });
}

export async function createTimeline(config: MovieConfig): Promise<TerminalFrame[]> {
  const frames: TerminalFrame[] = [];
  const lines: TerminalLine[] = [];
  let activeInput: TerminalLine | undefined;
  let highlight: TerminalFrame["highlight"];
  let callout: TerminalFrame["callout"];
  let image: TerminalFrame["image"];
  let markdown: TerminalFrame["markdown"];
  const bodyHeight = config.height - 96;
  const maxLines = Math.max(1, Math.floor(bodyHeight / (config.fontSize * config.lineHeight)));

  const snapshot = () => {
    const visibleLines = lines.slice(-(maxLines - (activeInput ? 1 : 0)));
    frames.push({
      lines: visibleLines.map((line) => ({
        ...line,
        segments: line.segments?.map((segment) => ({ ...segment })),
      })),
      activeInput: activeInput ? { ...activeInput } : undefined,
      highlight: highlight ? { ...highlight } : undefined,
      callout: callout ? { ...callout } : undefined,
      image: image ? { ...image } : undefined,
      markdown: markdown ? { ...markdown } : undefined,
    });
  };

  const hold = (milliseconds: number) => {
    const count = Math.max(1, Math.round((milliseconds / 1000) * config.fps));
    for (let i = 0; i < count; i += 1) snapshot();
  };

  const appendOutput = (step: OutputStep) => {
    const output = Array.isArray(step.output) ? step.output : step.output.split("\n");
    for (const rawLine of output) {
      const parsed = parseAnsi(rawLine);
      lines.push({ text: parsed.text, color: step.color ?? "foreground", segments: parsed.segments });
      hold(step.lineDelay ?? 90);
    }
  };

  const opensCinematically = config.steps[0] && "markdown" in config.steps[0] && config.steps[0].layout === "hero";
  if (!opensCinematically) hold(450);

  for (const step of config.steps) {
    if ("wait" in step) {
      hold(step.wait);
      continue;
    }
    if ("clear" in step) {
      lines.length = 0;
      activeInput = undefined;
      highlight = undefined;
      callout = undefined;
      image = undefined;
      markdown = undefined;
      hold(250);
      continue;
    }
    if ("output" in step) {
      image = undefined;
      markdown = undefined;
      appendOutput(step);
      continue;
    }
    if ("highlight" in step) {
      if (!lines.some((line) => line.text.includes(step.highlight)) && !activeInput?.text.includes(step.highlight)) {
        throw new Error(`Cannot highlight "${step.highlight}" because it is not visible in the terminal`);
      }
      highlight = { text: step.highlight, color: step.color ?? config.theme.accent };
      hold(step.duration ?? 900);
      highlight = undefined;
      snapshot();
      continue;
    }
    if ("callout" in step) {
      callout = { text: step.callout, position: step.position ?? "top-right" };
      hold(step.duration ?? 1_200);
      callout = undefined;
      snapshot();
      continue;
    }
    if ("image" in step) {
      lines.length = 0;
      activeInput = undefined;
      markdown = undefined;
      highlight = undefined;
      const dataUrl = await imageDataUrl(step.image);
      const targetScale = step.zoom?.scale ?? 1;
      image = {
        dataUrl,
        fit: step.fit ?? "contain",
        background: step.background ?? config.theme.background,
        scale: 1,
        focusX: step.zoom?.x ?? config.width / 2,
        focusY: step.zoom?.y ?? config.height / 2,
      };
      const count = Math.max(1, Math.round(((step.duration ?? 1600) / 1000) * config.fps));
      for (let index = 0; index < count; index += 1) {
        const progress = count === 1 ? 1 : index / (count - 1);
        image.scale = 1 + (targetScale - 1) * (progress * progress * (3 - 2 * progress));
        snapshot();
      }
      continue;
    }
    if ("markdown" in step) {
      lines.length = 0;
      activeInput = undefined;
      image = undefined;
      highlight = undefined;
      const sourceLines = step.markdown.split("\n");
      markdown = { source: step.markdown, visibleLines: step.reveal === "line-by-line" ? 0 : sourceLines.length, layout: step.layout ?? "document" };
      if (step.reveal === "line-by-line") {
        const perLine = (step.duration ?? 1600) / Math.max(1, sourceLines.length);
        for (let index = 1; index <= sourceLines.length; index += 1) {
          markdown.visibleLines = index;
          hold(perLine);
        }
      } else {
        hold(step.duration ?? 1600);
      }
      continue;
    }

    const typed = step as TypeStep;
    image = undefined;
    markdown = undefined;
    const prompt = typed.prompt ?? config.prompt;
    const speed = typed.typingSpeed ?? config.typingSpeed;
    activeInput = { text: prompt, color: "foreground", promptLength: prompt.length };
    snapshot();
    for (const character of typed.type) {
      activeInput.text += character;
      hold(speed);
    }
    hold(typed.pause ?? 180);

    if (typed.enter !== false) {
      lines.push(activeInput);
      activeInput = undefined;
      hold(120);
      if (typed.run) {
        const result = await executeCommand(typed.type, config);
        for (const rawLine of result.output) {
          const parsed = parseAnsi(rawLine);
          lines.push({
            text: parsed.text,
            color: result.code === 0 ? "foreground" : "error",
            segments: parsed.segments,
          });
          hold(70);
        }
        if (result.code !== 0) {
          lines.push({ text: `Command exited with code ${result.code}`, color: "error" });
          hold(150);
        }
      }
    }
  }

  hold(1_100);
  return frames;
}
