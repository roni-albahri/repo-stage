import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import type { MovieConfig, OutputFormat, RenderOptions, TerminalFrame } from "./types.js";
import { renderSvg } from "./svg.js";

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], {
      stdio: ["ignore", "ignore", "pipe"],
    });
    let errorOutput = "";
    child.stderr.on("data", (chunk: Buffer) => { errorOutput += chunk.toString(); });
    child.once("error", (error) => reject(new Error(`Could not start FFmpeg: ${error.message}. Is FFmpeg installed?`)));
    child.once("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg failed with code ${code}: ${errorOutput.trim()}`));
    });
  });
}

function outputArguments(format: OutputFormat, input: string, output: string, fps: number): string[] {
  const base = ["-framerate", String(fps), "-i", input];
  if (format === "mp4") {
    return [...base, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output];
  }
  if (format === "webm") {
    return [...base, "-c:v", "libvpx-vp9", "-crf", "34", "-b:v", "0", output];
  }
  return [
    ...base,
    "-filter_complex",
    "[0:v]split[a][b];[b]palettegen=stats_mode=diff[p];[a][p]paletteuse=dither=bayer:bayer_scale=3",
    "-loop", "0",
    output,
  ];
}

export async function renderMovie(
  frames: TerminalFrame[],
  config: MovieConfig,
  options: RenderOptions,
): Promise<string[]> {
  const outputBase = path.resolve(options.outputBase);
  await mkdir(path.dirname(outputBase), { recursive: true });
  const frameDirectory = options.keepFrames
    ? `${outputBase}-frames`
    : await mkdtemp(path.join(tmpdir(), "repo-stage-"));
  await mkdir(frameDirectory, { recursive: true });

  try {
    for (let index = 0; index < frames.length; index += 1) {
      const filename = `${String(index + 1).padStart(6, "0")}.svg`;
      await writeFile(path.join(frameDirectory, filename), renderSvg(frames[index], config, index), "utf8");
    }

    const inputPattern = path.join(frameDirectory, "%06d.svg");
    const outputs: string[] = [];
    for (const format of options.formats) {
      const output = `${outputBase}.${format}`;
      await runFfmpeg(outputArguments(format, inputPattern, output, config.fps));
      outputs.push(output);
    }

    if (options.poster) {
      const poster = `${outputBase}-poster.png`;
      const lastFrame = path.join(frameDirectory, `${String(frames.length).padStart(6, "0")}.svg`);
      await runFfmpeg(["-i", lastFrame, "-frames:v", "1", poster]);
      outputs.push(poster);
    }

    if (options.snippet !== false) {
      const preferred = options.formats.includes("gif") ? `${path.basename(outputBase)}.gif` : `${path.basename(outputBase)}.${options.formats[0]}`;
      const snippet = `![${config.title}](${preferred})\n`;
      const snippetPath = `${outputBase}-README.md`;
      await writeFile(snippetPath, snippet, "utf8");
      outputs.push(snippetPath);
    }
    return outputs;
  } finally {
    if (!options.keepFrames) await rm(frameDirectory, { recursive: true, force: true });
  }
}
