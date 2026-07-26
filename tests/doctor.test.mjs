import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { doctorReadme } from "../dist/doctor.js";

test("reports local README asset, anchor, casing, and accessibility problems", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-doctor-"));
  await writeFile(path.join(directory, "Picture.png"), "small");
  await writeFile(path.join(directory, "README.md"), `# Project

## Usage
## Usage

![](picture.png)
![Missing](gone.png)
[Broken anchor](#nowhere)
[Local file](Picture.png)
[Remote syntax only](https://example.com/docs)
`);
  try {
    const report = await doctorReadme(path.join(directory, "README.md"));
    assert.equal(report.images, 2);
    assert.equal(report.links, 3);
    assert.ok(report.issues.some((issue) => issue.message.includes("incorrect filename casing")));
    assert.ok(report.issues.some((issue) => issue.message.includes("Missing local target")));
    assert.ok(report.issues.some((issue) => issue.message.includes("missing alt text")));
    assert.ok(report.issues.some((issue) => issue.message.includes("Broken README anchor")));
    assert.ok(report.issues.some((issue) => issue.message.includes("Duplicate heading anchor")));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("passes a clean README without checking the network", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "repo-stage-doctor-"));
  await writeFile(path.join(directory, "image.gif"), "small");
  await writeFile(path.join(directory, "guide.md"), "# Guide\n");
  await writeFile(path.join(directory, "README.md"), `# Project

![Demo][demo]

[Guide][guide] · [Website](https://example.com)

\`\`\`markdown
![Ignored](missing-from-code.png)
\`\`\`

[demo]: image.gif
[guide]: guide.md
`);
  try {
    const report = await doctorReadme(path.join(directory, "README.md"));
    assert.deepEqual(report.issues, []);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
