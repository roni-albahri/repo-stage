import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const starterConfig = `title: My Project
theme: night
width: 800
height: 450
fps: 15
typing_speed: 38

steps:
  - output: "A beautiful, reproducible demo."
    color: accent
  - wait: 400
  - type: "echo 'Hello from RepoStage!'"
    run: true
  - highlight: "Hello from RepoStage!"
    duration: 900
  - callout: "Runs entirely offline"
    position: bottom-right
    duration: 1200
`;

export const starterProjectConfig = `project: My Project
readme: README.md

components:
  compact:
    width: 800
    height: 450
    fps: 15
    typing_speed: 38

defaults:
  use: compact

demos:
  - id: demo
    title: My Project
    alt: My Project demonstration
    output:
      path: docs/demo
      formats: [gif, mp4]
      preview: true
    steps:
      - markdown: |
          # My Project

          - Fast
          - Local
          - Reproducible
        reveal: line-by-line
      - type: "echo 'Ready to ship!'"
        run: true
`;

export async function createStarter(outputPath: string): Promise<string> {
  const absolutePath = path.resolve(outputPath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  try {
    await writeFile(absolutePath, starterConfig, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(`Refusing to overwrite existing file: ${absolutePath}`);
    }
    throw error;
  }
  return absolutePath;
}

export async function createProjectStarter(outputPath: string): Promise<string> {
  const absolutePath = path.resolve(outputPath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  try {
    await writeFile(absolutePath, starterProjectConfig, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error(`Refusing to overwrite existing file: ${absolutePath}`);
    throw error;
  }
  return absolutePath;
}
