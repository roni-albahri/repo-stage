import assert from "node:assert/strict";
import test from "node:test";
import { createTimeline, stripAnsi } from "../dist/player.js";
import { defaultTheme } from "../dist/themes.js";

const baseConfig = {
  title: "Test",
  width: 640,
  height: 360,
  fps: 10,
  fontSize: 18,
  lineHeight: 1.5,
  typingSpeed: 0,
  prompt: "$ ",
  shell: "/bin/sh",
  timeout: 5_000,
  cwd: process.cwd(),
  theme: defaultTheme,
  steps: [],
};

test("removes ANSI control codes", () => {
  assert.equal(stripAnsi("\u001b[31mred\u001b[0m"), "red");
});

test("types commands and includes literal output", async () => {
  const frames = await createTimeline({
    ...baseConfig,
    steps: [
      { type: "hello" },
      { output: ["world", "done"], color: "accent" },
    ],
  });
  const final = frames.at(-1);
  assert.ok(final);
  assert.deepEqual(final.lines.map((line) => line.text), ["$ hello", "world", "done"]);
});

test("captures a real command", async () => {
  const frames = await createTimeline({
    ...baseConfig,
    steps: [{ type: "printf hello", run: true }],
  });
  assert.ok(frames.at(-1)?.lines.some((line) => line.text === "hello"));
});

test("preserves ANSI segments and emits annotation frames", async () => {
  const frames = await createTimeline({
    ...baseConfig,
    steps: [
      { output: "\u001b[1;32msuccess\u001b[0m" },
      { highlight: "success", duration: 200 },
      { callout: "Offline", position: "bottom-left", duration: 200 },
    ],
  });
  assert.equal(frames.at(-1)?.lines[0].segments?.[0].color, "#22c55e");
  assert.ok(frames.some((frame) => frame.highlight?.text === "success"));
  assert.ok(frames.some((frame) => frame.callout?.text === "Offline"));
});

test("fails when highlighted text is not visible", async () => {
  await assert.rejects(
    () => createTimeline({ ...baseConfig, steps: [{ highlight: "missing" }] }),
    /not visible/,
  );
});
