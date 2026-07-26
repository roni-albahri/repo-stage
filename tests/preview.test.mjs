import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createPreviewHtml, writePreview } from "../dist/preview.js";
import { defaultTheme } from "../dist/themes.js";

const config = {
  title: "Local preview", width: 640, height: 360, fps: 10, fontSize: 18,
  lineHeight: 1.5, typingSpeed: 0, prompt: "$ ", shell: "/bin/sh",
  timeout: 5000, cwd: process.cwd(), theme: defaultTheme, steps: [],
};
const frames = [{ lines: [{ text: "hello", color: "foreground" }] }];

test("creates a self-contained preview with controls and a no-network policy", () => {
  const html = createPreviewHtml(frames, config);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /id="scrubber"/);
  assert.match(html, /const frames = \[/);
  assert.doesNotMatch(html, /<(?:script|img)[^>]+src=["']https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href=["']https?:/i);
  assert.doesNotMatch(html, /\b(?:fetch|XMLHttpRequest)\s*\(/);
});

test("writes the preview to a nested output directory", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-preview-"));
  const output = path.join(directory, "nested", "preview.html");
  try {
    assert.equal(await writePreview(frames, config, output), output);
    assert.match(await readFile(output, "utf8"), /Local preview/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
