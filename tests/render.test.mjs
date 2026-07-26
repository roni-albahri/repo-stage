import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { renderMovie } from "../dist/render.js";
import { defaultTheme } from "../dist/themes.js";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

test("encodes valid GIF, MP4, PNG, and README outputs with FFmpeg", { skip: !hasFfmpeg }, async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-render-"));
  const outputBase = path.join(directory, "demo");
  const config = {
    title: "Integration", width: 480, height: 270, fps: 5, fontSize: 16,
    lineHeight: 1.4, typingSpeed: 0, prompt: "$ ", shell: "/bin/sh",
    timeout: 5000, cwd: directory, theme: defaultTheme, steps: [],
  };
  const frame = { lines: [{ text: "rendered", color: "foreground" }] };
  try {
    const outputs = await renderMovie([frame, frame, frame, frame], config, {
      outputBase, formats: ["gif", "mp4"], poster: true, keepFrames: false,
    });
    assert.equal(outputs.length, 4);
    assert.equal((await readFile(`${outputBase}.gif`)).subarray(0, 6).toString(), "GIF89a");
    assert.equal((await readFile(`${outputBase}.mp4`)).subarray(4, 8).toString(), "ftyp");
    assert.deepEqual([...((await readFile(`${outputBase}-poster.png`)).subarray(0, 8))], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.match(await readFile(`${outputBase}-README.md`, "utf8"), /demo\.gif/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
