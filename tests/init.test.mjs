import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createProjectStarter, createStarter } from "../dist/init.js";

test("creates a starter and refuses to overwrite it", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-init-"));
  const output = path.join(directory, "demo.yml");
  try {
    assert.equal(await createStarter(output), output);
    assert.match(await readFile(output, "utf8"), /Runs entirely offline/);
    await assert.rejects(() => createStarter(output), /Refusing to overwrite/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("creates a multi-demo project starter", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-init-"));
  const output = path.join(directory, "repo-stage.yml");
  try {
    await createProjectStarter(output);
    const source = await readFile(output, "utf8");
    assert.match(source, /demos:/);
    assert.match(source, /preview: true/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
