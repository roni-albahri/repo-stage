import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { parseConfig } from "../dist/config.js";
import { createTimeline } from "../dist/player.js";
import { renderSvg } from "../dist/svg.js";

test("embeds and animates a local image scene", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-scene-"));
  const asset = path.join(directory, "asset.svg");
  await writeFile(asset, '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="red"/></svg>', "utf8");
  try {
    const config = parseConfig({
      width: 480, height: 270, fps: 5,
      steps: [{ image: "asset.svg", fit: "cover", duration: 200, zoom: { scale: 1.5, x: 300, y: 120 } }],
    }, path.join(directory, "demo.yml"));
    const frames = await createTimeline(config);
    const imageFrames = frames.filter((frame) => frame.image);
    assert.ok(imageFrames.length > 0);
    assert.match(imageFrames[0].image.dataUrl, /^data:image\/svg\+xml;base64,/);
    assert.equal(Math.max(...imageFrames.map((frame) => frame.image.scale)), 1.5);
    const svg = renderSvg(imageFrames.at(-1), config, 1);
    assert.match(svg, /preserveAspectRatio="xMidYMid slice"/);
    assert.match(svg, /scale\(1\.5000\)/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("reveals Markdown scenes line by line", async () => {
  const config = parseConfig({
    width: 480, height: 270, fps: 5,
    steps: [{ markdown: "# Heading\n\n- First\n- Second", reveal: "line-by-line", duration: 400 }],
  }, "/tmp/repo-stage-markdown/demo.yml");
  const frames = await createTimeline(config);
  const counts = new Set(frames.filter((frame) => frame.markdown).map((frame) => frame.markdown.visibleLines));
  assert.ok(counts.has(1));
  assert.ok(counts.has(4));
  const svg = renderSvg(frames.find((frame) => frame.markdown?.visibleLines === 4), config, 1);
  assert.match(svg, /Heading/);
  assert.match(svg, /• First/);
});

test("rejects missing and unsupported image assets", async () => {
  const missing = parseConfig({ steps: [{ image: "missing.bmp" }] }, "/tmp/repo-stage-missing/demo.yml");
  await assert.rejects(() => createTimeline(missing), /Unsupported image format/);
  const absent = parseConfig({ steps: [{ image: "missing.png" }] }, "/tmp/repo-stage-missing/demo.yml");
  await assert.rejects(() => createTimeline(absent), /Could not read image/);
});
