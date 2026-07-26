import type { TerminalSegment } from "./types.js";

const ANSI_SOURCE = "[\\u001B\\u009B][[\\]()#;?]*(?:(?:(?:[a-zA-Z\\d]*(?:;[-a-zA-Z\\d\\/#&.:=?%@~_]+)*)?\\u0007)|(?:(?:\\d{1,4}(?:[;:]\\d{0,4})*)?[\\dA-PR-TZcf-nq-uy=><~]))";
const basicColors = [
  "#1f2937", "#ef4444", "#22c55e", "#eab308", "#3b82f6", "#d946ef", "#06b6d4", "#d1d5db",
  "#6b7280", "#f87171", "#4ade80", "#facc15", "#60a5fa", "#e879f9", "#22d3ee", "#f9fafb",
];

function xtermColor(index: number): string | undefined {
  if (!Number.isInteger(index) || index < 0 || index > 255) return undefined;
  if (index < 16) return basicColors[index];
  if (index < 232) {
    const offset = index - 16;
    const values = [0, 95, 135, 175, 215, 255];
    const red = values[Math.floor(offset / 36)];
    const green = values[Math.floor((offset % 36) / 6)];
    const blue = values[offset % 6];
    return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
  }
  const gray = 8 + (index - 232) * 10;
  const hex = gray.toString(16).padStart(2, "0");
  return `#${hex}${hex}${hex}`;
}

export const stripAnsi = (value: string): string => value
  .replace(new RegExp(ANSI_SOURCE, "g"), "")
  .replace(/\r/g, "");

export interface ParsedAnsi {
  text: string;
  segments?: TerminalSegment[];
}

export function parseAnsi(value: string): ParsedAnsi {
  const input = value.replace(/\r/g, "");
  const pattern = new RegExp(ANSI_SOURCE, "g");
  const segments: TerminalSegment[] = [];
  let color: string | undefined;
  let bold = false;
  let cursor = 0;
  let sawStyle = false;

  const push = (text: string) => {
    if (!text) return;
    const previous = segments.at(-1);
    if (previous && previous.color === color && previous.bold === bold) previous.text += text;
    else segments.push({ text, ...(color ? { color } : {}), ...(bold ? { bold: true } : {}) });
  };

  for (const match of input.matchAll(pattern)) {
    push(input.slice(cursor, match.index));
    const sgr = /^\u001b\[([0-9;:]*)m$/.exec(match[0]);
    if (sgr) {
      sawStyle = true;
      const codes = (sgr[1] ? sgr[1].split(/[;:]/).map(Number) : [0]);
      for (let index = 0; index < codes.length; index += 1) {
        const code = codes[index];
        if (code === 0) { color = undefined; bold = false; }
        else if (code === 1) bold = true;
        else if (code === 22) bold = false;
        else if (code === 39) color = undefined;
        else if (code >= 30 && code <= 37) color = basicColors[code - 30];
        else if (code >= 90 && code <= 97) color = basicColors[code - 90 + 8];
        else if (code === 38 && codes[index + 1] === 5) {
          color = xtermColor(codes[index + 2]);
          index += 2;
        } else if (code === 38 && codes[index + 1] === 2 && codes.length > index + 4) {
          const rgb = codes.slice(index + 2, index + 5).map((part) => Math.max(0, Math.min(255, part)));
          color = `#${rgb.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
          index += 4;
        }
      }
    }
    cursor = (match.index ?? 0) + match[0].length;
  }
  push(input.slice(cursor));
  const text = segments.map((segment) => segment.text).join("");
  return { text, ...(sawStyle ? { segments } : {}) };
}
