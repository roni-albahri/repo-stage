import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { loadConfig } from "../dist/config.js";

test("loads defaults and resolves cwd relative to the YAML file", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-test-"));
  const filename = path.join(directory, "demo.yml");
  await writeFile(filename, "steps:\n  - type: echo hello\n", "utf8");
  try {
    const config = await loadConfig(filename);
    assert.equal(config.title, "Terminal");
    assert.equal(config.cwd, directory);
    assert.equal(config.steps.length, 1);
    assert.equal(config.theme.background, "#0b1020");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects a step with multiple actions", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-test-"));
  const filename = path.join(directory, "demo.yml");
  await writeFile(filename, "steps:\n  - type: hello\n    wait: 100\n", "utf8");
  try {
    await assert.rejects(() => loadConfig(filename), /exactly one/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("normalizes annotation and timing options", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-test-"));
  const filename = path.join(directory, "demo.yml");
  await writeFile(filename, `steps:
  - type: echo hello
    typing_speed: 12
  - highlight: hello
    duration: 500
  - callout: Offline
    position: bottom-right
`, "utf8");
  try {
    const config = await loadConfig(filename);
    assert.equal(config.steps[0].typingSpeed, 12);
    assert.deepEqual(config.steps[1], { highlight: "hello", duration: 500 });
    assert.deepEqual(config.steps[2], { callout: "Offline", position: "bottom-right" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects invalid callout positions", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-test-"));
  const filename = path.join(directory, "demo.yml");
  await writeFile(filename, "steps:\n  - callout: Test\n    position: middle\n", "utf8");
  try {
    await assert.rejects(() => loadConfig(filename), /position must be/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects markup in custom colors", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-test-"));
  const filename = path.join(directory, "demo.yml");
  await writeFile(filename, `steps:
  - output: hello
  - highlight: hello
    color: '\" onload=\"alert(1)'
`, "utf8");
  try {
    await assert.rejects(() => loadConfig(filename), /must be a hex color/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
