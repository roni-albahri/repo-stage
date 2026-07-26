import assert from "node:assert/strict";
import test from "node:test";
import { renderSvg } from "../dist/svg.js";
import { defaultTheme } from "../dist/themes.js";

const config = {
  title: "Test <movie>", width: 640, height: 360, fps: 10, fontSize: 18,
  lineHeight: 1.5, typingSpeed: 0, prompt: "$ ", shell: "/bin/sh",
  timeout: 5000, cwd: process.cwd(), theme: defaultTheme, steps: [],
};

test("renders styled segments, highlights, and escaped callouts", () => {
  const svg = renderSvg({
    lines: [{ text: "green text", color: "foreground", segments: [{ text: "green", color: "#00ff00", bold: true }, { text: " text" }] }],
    highlight: { text: "green", color: "#22c55e" },
    callout: { text: "Safe <local>", position: "bottom-right" },
  }, config, 0);
  assert.match(svg, /fill="#00ff00" font-weight="700"/);
  assert.match(svg, /opacity="0.22"/);
  assert.match(svg, /Safe &lt;local&gt;/);
  assert.doesNotMatch(svg, /Safe <local>/);
});

test("highlights the most recent visible match", () => {
  const svg = renderSvg({
    lines: [
      { text: "$ echo success", color: "foreground" },
      { text: "success", color: "foreground" },
    ],
    highlight: { text: "success", color: "#22c55e" },
  }, config, 0);
  assert.match(svg, /<rect x="26\.0" y="82\.0"[^>]+opacity="0\.22"/);
});

test("renders cinematic README-first hero and feature layouts", () => {
  const hero = renderSvg({
    lines: [],
    markdown: {
      source: "# Pocket Ship\n\nRelease with confidence in one command.",
      visibleLines: 3,
      layout: "hero",
    },
  }, config, 0);
  assert.match(hero, /Pocket Ship/);
  assert.match(hero, /Release with confidence/);
  assert.match(hero, /README → DEMO/);
  assert.doesNotMatch(hero, /PROJECT SHOWCASE|ff5f57/);

  const features = renderSvg({
    lines: [],
    markdown: {
      source: "# Pocket Ship\n- One command\n- Reproducible releases\n- Works offline",
      visibleLines: 4,
      layout: "features",
    },
  }, config, 0);
  assert.match(features, /Highlights/);
  assert.match(features, /One command/);
  assert.match(features, />03<\/text>/);
});
