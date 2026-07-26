import type { Theme } from "./types.js";

export const themes: Record<string, Theme> = {
  night: {
    background: "#0b1020",
    foreground: "#e6edf7",
    muted: "#8290a8",
    prompt: "#7dd3fc",
    accent: "#a7f3d0",
    error: "#fca5a5",
    chrome: "#151d31",
    shadow: "#020617",
  },
  dracula: {
    background: "#282a36",
    foreground: "#f8f8f2",
    muted: "#6272a4",
    prompt: "#8be9fd",
    accent: "#50fa7b",
    error: "#ff5555",
    chrome: "#343746",
    shadow: "#191a21",
  },
  github: {
    background: "#0d1117",
    foreground: "#e6edf3",
    muted: "#7d8590",
    prompt: "#58a6ff",
    accent: "#3fb950",
    error: "#f85149",
    chrome: "#161b22",
    shadow: "#010409",
  },
};

export const defaultTheme = themes.night;
