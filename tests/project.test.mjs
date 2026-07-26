import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { buildProject, demoSnippet, loadProject, updateProjectReadme } from "../dist/project.js";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

async function fixture() {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-project-"));
  await writeFile(path.join(directory, "asset.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#22c55e"/></svg>');
  await writeFile(path.join(directory, "README.md"), "# Keep me\n\n<!-- repo-stage:hero:start -->\nold\n<!-- repo-stage:hero:end -->\n\nFooter\n");
  await writeFile(path.join(directory, "project.yml"), `project: Test
readme: README.md
components:
  compact:
    width: 480
    height: 270
    fps: 5
  picture:
    fit: contain
    duration: 200
defaults:
  use: compact
demos:
  - id: hero
    title: Hero
    output:
      path: generated/hero
      formats: [gif]
      poster: false
    variants:
      light: github
      dark: night
    steps:
      - use: picture
        image: asset.svg
`);
  return directory;
}

test("loads components and responsive variants", async () => {
  const directory = await fixture();
  try {
    const project = await loadProject(path.join(directory, "project.yml"));
    assert.equal(project.demos[0].targets.length, 2);
    assert.equal(project.demos[0].targets[0].config.width, 480);
    assert.equal(project.demos[0].targets[0].config.steps[0].fit, "contain");
    const snippet = demoSnippet(project.demos[0], project.readmePath);
    assert.match(snippet, /<picture>/);
    assert.match(snippet, /prefers-color-scheme: dark/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("updates only explicit README marker regions", async () => {
  const directory = await fixture();
  try {
    const project = await loadProject(path.join(directory, "project.yml"));
    await updateProjectReadme(project);
    const readme = await readFile(path.join(directory, "README.md"), "utf8");
    assert.match(readme, /^# Keep me/);
    assert.match(readme, /<picture>/);
    assert.match(readme, /Footer\n$/);
    assert.doesNotMatch(readme, /\nold\n/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("builds every responsive target", { skip: !hasFfmpeg }, async () => {
  const directory = await fixture();
  try {
    const project = await loadProject(path.join(directory, "project.yml"));
    const outputs = await buildProject(project, () => {});
    assert.ok(outputs.some((file) => file.endsWith("hero-light.gif")));
    assert.ok(outputs.some((file) => file.endsWith("hero-dark.gif")));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("rejects missing markers without modifying the README", async () => {
  const directory = await fixture();
  try {
    const project = await loadProject(path.join(directory, "project.yml"));
    await writeFile(project.readmePath, "# Untouched\n");
    await assert.rejects(() => updateProjectReadme(project), /markers are missing/);
    assert.equal(await readFile(project.readmePath, "utf8"), "# Untouched\n");
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("rejects duplicated markers", async () => {
  const directory = await fixture();
  try {
    const project = await loadProject(path.join(directory, "project.yml"));
    const duplicate = "<!-- repo-stage:hero:start -->\n<!-- repo-stage:hero:start -->\n<!-- repo-stage:hero:end -->\n";
    await writeFile(project.readmePath, duplicate);
    await assert.rejects(() => updateProjectReadme(project), /duplicated/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
