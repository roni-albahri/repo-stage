import assert from "node:assert/strict";
import test from "node:test";
import { parseAnsi, stripAnsi } from "../dist/ansi.js";

test("parses basic ANSI colors and bold text", () => {
  const parsed = parseAnsi("plain \u001b[1;31merror\u001b[0m done");
  assert.equal(parsed.text, "plain error done");
  assert.deepEqual(parsed.segments, [
    { text: "plain " },
    { text: "error", color: "#ef4444", bold: true },
    { text: " done" },
  ]);
});

test("parses 256-color and truecolor sequences", () => {
  const parsed = parseAnsi("\u001b[38;5;46mgreen\u001b[0m \u001b[38;2;12;34;56mcustom\u001b[0m");
  assert.equal(parsed.segments?.[0].color, "#00ff00");
  assert.equal(parsed.segments?.[2].color, "#0c2238");
});

test("strips non-SGR terminal control sequences", () => {
  assert.equal(stripAnsi("before\u001b[2Kafter"), "beforeafter");
});
