import { readFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { defaultTheme, themes } from "./themes.js";
import type { MovieConfig, OutputStep, Step, Theme } from "./types.js";

const numberBetween = (
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  name: string,
): number => {
  const result = value === undefined ? fallback : Number(value);
  if (!Number.isFinite(result) || result < min || result > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}`);
  }
  return result;
};

const colorString = (value: unknown, name: string): string => {
  if (typeof value !== "string" || !/^#[0-9a-f]{3}(?:[0-9a-f]{1}|[0-9a-f]{3}|[0-9a-f]{5})?$/i.test(value)) {
    throw new Error(`${name} must be a hex color such as #22c55e`);
  }
  return value;
};

function parseTheme(value: unknown): Theme {
  if (value === undefined) return { ...defaultTheme };
  if (typeof value === "string") {
    const selected = themes[value];
    if (!selected) {
      throw new Error(`Unknown theme "${value}". Available themes: ${Object.keys(themes).join(", ")}`);
    }
    return { ...selected };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("theme must be a theme name or a color object");
  }
  const custom = value as Record<string, unknown>;
  const theme = { ...defaultTheme } as Record<string, string>;
  for (const key of Object.keys(theme)) {
    if (custom[key] !== undefined) {
      theme[key] = colorString(custom[key], `theme.${key}`);
    }
  }
  return theme as unknown as Theme;
}

function parseSteps(value: unknown, configDirectory: string): Step[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("steps must be a non-empty array");
  }

  return value.map((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`steps[${index}] must be an object`);
    }
    const step = raw as Record<string, unknown>;
    const kinds = ["type", "output", "wait", "clear", "highlight", "callout", "image", "markdown"].filter((key) => key in step);
    if (kinds.length !== 1) {
      throw new Error(`steps[${index}] must contain exactly one of: type, output, wait, clear, highlight, callout, image, markdown`);
    }
    if ("type" in step) {
      if (typeof step.type !== "string") throw new Error(`steps[${index}].type must be a string`);
      if (step.prompt !== undefined && typeof step.prompt !== "string") throw new Error(`steps[${index}].prompt must be a string`);
      if (step.enter !== undefined && typeof step.enter !== "boolean") throw new Error(`steps[${index}].enter must be a boolean`);
      if (step.run !== undefined && typeof step.run !== "boolean") throw new Error(`steps[${index}].run must be a boolean`);
      const typingSpeedValue = step.typingSpeed ?? step.typing_speed;
      return {
        type: step.type,
        ...(step.prompt === undefined ? {} : { prompt: step.prompt as string }),
        ...(step.enter === undefined ? {} : { enter: step.enter as boolean }),
        ...(step.run === undefined ? {} : { run: step.run as boolean }),
        ...(typingSpeedValue === undefined ? {} : { typingSpeed: numberBetween(typingSpeedValue, 0, 0, 1000, `steps[${index}].typingSpeed`) }),
        ...(step.pause === undefined ? {} : { pause: numberBetween(step.pause, 0, 0, 60_000, `steps[${index}].pause`) }),
      };
    }
    if ("output" in step) {
      if (!(typeof step.output === "string" || (Array.isArray(step.output) && step.output.every((line) => typeof line === "string")))) {
        throw new Error(`steps[${index}].output must be a string or an array of strings`);
      }
      const colors = new Set(["foreground", "muted", "accent", "error"]);
      if (step.color !== undefined && (typeof step.color !== "string" || !colors.has(step.color))) {
        throw new Error(`steps[${index}].color must be foreground, muted, accent, or error`);
      }
      return {
        output: step.output,
        ...(step.color === undefined ? {} : { color: step.color as OutputStep["color"] }),
        ...(step.lineDelay === undefined && step.line_delay === undefined ? {} : {
          lineDelay: numberBetween(step.lineDelay ?? step.line_delay, 0, 0, 60_000, `steps[${index}].lineDelay`),
        }),
      };
    }
    if ("wait" in step) return { wait: numberBetween(step.wait, 0, 0, 60_000, `steps[${index}].wait`) };
    if ("clear" in step) {
      if (step.clear !== true) {
        throw new Error(`steps[${index}].clear must be true`);
      }
      return { clear: true };
    }
    if ("highlight" in step) {
      if (typeof step.highlight !== "string" || !step.highlight) throw new Error(`steps[${index}].highlight must be a non-empty string`);
      const color = step.color === undefined ? undefined : colorString(step.color, `steps[${index}].color`);
      return {
        highlight: step.highlight,
        ...(color === undefined ? {} : { color }),
        ...(step.duration === undefined ? {} : { duration: numberBetween(step.duration, 0, 50, 60_000, `steps[${index}].duration`) }),
      };
    }
    if ("callout" in step) {
      if (typeof step.callout !== "string" || !step.callout) throw new Error(`steps[${index}].callout must be a non-empty string`);
      const positions = new Set(["top-left", "top-right", "bottom-left", "bottom-right"]);
      if (step.position !== undefined && (typeof step.position !== "string" || !positions.has(step.position))) {
        throw new Error(`steps[${index}].position must be top-left, top-right, bottom-left, or bottom-right`);
      }
      return {
        callout: step.callout,
        ...(step.position === undefined ? {} : { position: step.position as "top-left" | "top-right" | "bottom-left" | "bottom-right" }),
        ...(step.duration === undefined ? {} : { duration: numberBetween(step.duration, 0, 50, 60_000, `steps[${index}].duration`) }),
      };
    }
    if ("image" in step) {
      if (typeof step.image !== "string" || !step.image) throw new Error(`steps[${index}].image must be a local file path`);
      const fits = new Set(["contain", "cover", "stretch"]);
      if (step.fit !== undefined && (typeof step.fit !== "string" || !fits.has(step.fit))) {
        throw new Error(`steps[${index}].fit must be contain, cover, or stretch`);
      }
      let zoom: { scale: number; x?: number; y?: number } | undefined;
      if (step.zoom !== undefined) {
        if (!step.zoom || typeof step.zoom !== "object" || Array.isArray(step.zoom)) throw new Error(`steps[${index}].zoom must be an object`);
        const rawZoom = step.zoom as Record<string, unknown>;
        zoom = {
          scale: numberBetween(rawZoom.scale, 1.2, 1, 4, `steps[${index}].zoom.scale`),
          ...(rawZoom.x === undefined ? {} : { x: numberBetween(rawZoom.x, 0, 0, 10_000, `steps[${index}].zoom.x`) }),
          ...(rawZoom.y === undefined ? {} : { y: numberBetween(rawZoom.y, 0, 0, 10_000, `steps[${index}].zoom.y`) }),
        };
      }
      return {
        image: path.resolve(configDirectory, step.image),
        fit: (step.fit as "contain" | "cover" | "stretch" | undefined) ?? "contain",
        background: step.background === undefined ? "#0b1020" : colorString(step.background, `steps[${index}].background`),
        duration: numberBetween(step.duration, 1600, 100, 60_000, `steps[${index}].duration`),
        ...(zoom ? { zoom } : {}),
      };
    }
    if ("markdown" in step) {
      if (typeof step.markdown !== "string" || !step.markdown.trim()) throw new Error(`steps[${index}].markdown must be non-empty text`);
      const reveals = new Set(["all", "line-by-line"]);
      if (step.reveal !== undefined && (typeof step.reveal !== "string" || !reveals.has(step.reveal))) {
        throw new Error(`steps[${index}].reveal must be all or line-by-line`);
      }
      const layouts = new Set(["document", "hero", "features"]);
      if (step.layout !== undefined && (typeof step.layout !== "string" || !layouts.has(step.layout))) {
        throw new Error(`steps[${index}].layout must be document, hero, or features`);
      }
      return {
        markdown: step.markdown,
        duration: numberBetween(step.duration, 1600, 100, 60_000, `steps[${index}].duration`),
        reveal: (step.reveal as "all" | "line-by-line" | undefined) ?? "all",
        layout: (step.layout as "document" | "hero" | "features" | undefined) ?? "document",
      };
    }
    throw new Error(`steps[${index}] is not supported`);
  });
}

export function parseConfig(input: Record<string, unknown>, sourcePath: string): MovieConfig {
  const absolutePath = path.resolve(sourcePath);
  const configDirectory = path.dirname(absolutePath);
  const requestedCwd = typeof input.cwd === "string" ? input.cwd : ".";

  return {
    title: typeof input.title === "string" ? input.title : "Terminal",
    width: numberBetween(input.width, 960, 480, 3840, "width"),
    height: numberBetween(input.height, 540, 270, 2160, "height"),
    fps: numberBetween(input.fps, 20, 5, 60, "fps"),
    fontSize: numberBetween(input.font_size, 21, 10, 48, "font_size"),
    lineHeight: numberBetween(input.line_height, 1.5, 1, 2.5, "line_height"),
    typingSpeed: numberBetween(input.typing_speed, 42, 0, 1000, "typing_speed"),
    prompt: typeof input.prompt === "string" ? input.prompt : "$ ",
    shell: typeof input.shell === "string" ? input.shell : "/bin/sh",
    timeout: numberBetween(input.timeout, 30_000, 100, 300_000, "timeout"),
    cwd: path.resolve(configDirectory, requestedCwd),
    theme: parseTheme(input.theme),
    steps: parseSteps(input.steps, configDirectory),
  };
}

export async function loadConfig(configPath: string): Promise<MovieConfig> {
  const absolutePath = path.resolve(configPath);
  let source: string;
  try {
    source = await readFile(absolutePath, "utf8");
  } catch (error) {
    throw new Error(`Could not read ${absolutePath}: ${(error as Error).message}`);
  }

  let raw: unknown;
  try {
    raw = YAML.parse(source);
  } catch (error) {
    throw new Error(`Invalid YAML in ${absolutePath}: ${(error as Error).message}`);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("The demo file must contain a YAML object");
  }
  return parseConfig(raw as Record<string, unknown>, absolutePath);
}
