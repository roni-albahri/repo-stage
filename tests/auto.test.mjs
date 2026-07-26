import assert from "node:assert/strict";
import { access, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { buildFromReadme, extractReadmeStoryboard, updateAutoReadme } from "../dist/auto.js";

const fixture = `# Pocket Ship

A tiny release helper that keeps deployments calm and repeatable.

## Features

- Works entirely offline
- Creates deterministic releases
- Keeps the interface pleasantly small

## Install

\`\`\`bash
$ npm install
installed 12 packages
$ touch should-not-exist
\`\`\`
`;

test("derives a deterministic storyboard from README content", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-auto-"));
  const readme = path.join(directory, "README.md");
  await writeFile(readme, fixture);
  const story = await extractReadmeStoryboard(readme);

  assert.equal(story.title, "Pocket Ship");
  assert.match(story.description, /tiny release helper/);
  assert.deepEqual(story.features, [
    "Works entirely offline",
    "Creates deterministic releases",
    "Keeps the interface pleasantly small",
  ]);
  assert.equal(story.commands, 2);
  assert.equal(story.config.steps[0].layout, "hero");
  assert.ok(story.config.steps.some((step) => "markdown" in step && step.layout === "features"));
  assert.ok(story.config.steps.every((step) => !("callout" in step)));
  for (const step of story.config.steps) {
    if ("type" in step) assert.equal(step.run, false);
  }
});

test("selects a useful local README image but skips logos", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-image-"));
  await writeFile(path.join(directory, "logo.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>");
  await writeFile(path.join(directory, "screen.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>");
  const readme = path.join(directory, "README.md");
  await writeFile(readme, "# Images\n\n![Logo](logo.svg)\n\n![Dashboard](screen.svg)\n");

  const story = await extractReadmeStoryboard(readme);
  assert.equal(story.image, "screen.svg");
});

test("inserts one owned block and replaces it idempotently", () => {
  const original = "# Example\n\nAn intro that remains untouched.\n\n## Install\n";
  const first = updateAutoReadme(original, "![Demo](docs/first.gif)");
  const second = updateAutoReadme(first, "![Demo](docs/second.gif)");

  assert.equal((second.match(/repo-stage:auto:start/g) ?? []).length, 1);
  assert.equal((second.match(/repo-stage:auto:end/g) ?? []).length, 1);
  assert.doesNotMatch(second, /first\.gif/);
  assert.match(second, /second\.gif/);
  assert.match(second, /An intro that remains untouched/);
  assert.throws(
    () => updateAutoReadme("<!-- repo-stage:auto:start -->\nmissing end", "demo"),
    /markers are missing, duplicated, or invalid/,
  );
});

test("ignores marker examples inside fenced documentation", () => {
  const source = `# Example\n\n---\n\n\`\`\`markdown\n<!-- repo-stage:auto:start -->\nexample\n<!-- repo-stage:auto:end -->\n\`\`\`\n`;
  const updated = updateAutoReadme(source, "![Live](docs/live.gif)");

  assert.equal((updated.match(/repo-stage:auto:start/g) ?? []).length, 2);
  assert.match(updated, /example/);
  assert.match(updated, /!\[Live\]\(docs\/live\.gif\)/);
  assert.ok(updated.indexOf("![Live]") < updated.indexOf("```markdown"));
});

test("builds GIF and MP4, updates README once, and never executes examples", { timeout: 60_000 }, async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-build-"));
  const readme = path.join(directory, "README.md");
  const output = path.join(directory, "docs", "showcase");
  await writeFile(readme, fixture);
  try {
    const first = await buildFromReadme({ readmePath: readme, outputBase: output });
    assert.equal(first.outputs.length, 2);
    await Promise.all([access(`${output}.gif`), access(`${output}.mp4`)]);
    await assert.rejects(access(path.join(directory, "should-not-exist")));

    await buildFromReadme({ readmePath: readme, outputBase: output });
    const updated = await readFile(readme, "utf8");
    assert.equal((updated.match(/repo-stage:auto:start/g) ?? []).length, 1);
    assert.match(updated, /\[!\[Pocket Ship demonstration\]\(docs\/showcase\.gif\)\]\(docs\/showcase\.mp4\)/);

    const mp4Only = path.join(directory, "docs", "video-only");
    await buildFromReadme({ readmePath: readme, outputBase: mp4Only, formats: ["mp4"], writeReadme: false });
    await access(`${mp4Only}.mp4`);
    await assert.rejects(access(`${mp4Only}.gif`));
    assert.equal(await readFile(readme, "utf8"), updated);
  } catch (error) {
    if (/FFmpeg was not found|spawn ffmpeg ENOENT/.test(String(error))) t.skip("FFmpeg is not installed");
    else throw error;
  }
});
