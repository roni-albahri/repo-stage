import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { renderSvg } from "./svg.js";
import type { MovieConfig, TerminalFrame } from "./types.js";

const safeJson = (value: unknown): string => JSON.stringify(value)
  .replaceAll("<", "\\u003c")
  .replaceAll(">", "\\u003e")
  .replaceAll("&", "\\u0026");

export function createPreviewHtml(frames: TerminalFrame[], config: MovieConfig): string {
  const svgFrames = frames.map((frame, index) => renderSvg(frame, config, index));
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
  <title>${config.title.replaceAll("&", "&amp;").replaceAll("<", "&lt;")} — RepoStage Preview</title>
  <style>
    :root { color-scheme: dark; font-family: ui-sans-serif, system-ui, sans-serif; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #070a12; color: #e6edf7; }
    main { width: min(1100px, 94vw); }
    #stage { width: 100%; aspect-ratio: ${config.width} / ${config.height}; filter: drop-shadow(0 24px 60px #0009); }
    #stage svg { width: 100%; height: 100%; display: block; }
    .controls { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px; margin-top: 18px; padding: 12px 14px; border: 1px solid #25304a; border-radius: 12px; background: #11182a; }
    button { min-width: 72px; padding: 8px 13px; border: 1px solid #35415f; border-radius: 8px; background: #1b2540; color: inherit; cursor: pointer; font-weight: 650; }
    button:hover { background: #263452; }
    input { width: 100%; accent-color: #7dd3fc; }
    output { min-width: 90px; text-align: right; color: #8290a8; font-variant-numeric: tabular-nums; }
    .hint { margin: 10px 4px 0; color: #6f7d96; font-size: 13px; text-align: center; }
  </style>
</head>
<body>
  <main>
    <div id="stage" aria-label="${config.title.replaceAll('"', "&quot;")} preview"></div>
    <div class="controls">
      <button id="toggle" type="button">Pause</button>
      <input id="scrubber" type="range" min="0" max="${Math.max(0, frames.length - 1)}" value="0" aria-label="Timeline">
      <output id="counter">1 / ${frames.length}</output>
    </div>
    <p class="hint">Space: play/pause · Arrow keys: step through frames · Runs entirely from this local file</p>
  </main>
  <script>
    const frames = ${safeJson(svgFrames)};
    const fps = ${config.fps};
    const stage = document.querySelector('#stage');
    const scrubber = document.querySelector('#scrubber');
    const toggle = document.querySelector('#toggle');
    const counter = document.querySelector('#counter');
    let frame = 0;
    let playing = true;
    let lastTime = performance.now();
    let elapsed = 0;
    function draw() {
      stage.innerHTML = frames[frame];
      scrubber.value = String(frame);
      counter.value = (frame + 1) + ' / ' + frames.length;
      toggle.textContent = playing ? 'Pause' : 'Play';
    }
    function tick(now) {
      if (playing) {
        elapsed += now - lastTime;
        const frameTime = 1000 / fps;
        while (elapsed >= frameTime) {
          frame = (frame + 1) % frames.length;
          elapsed -= frameTime;
        }
        draw();
      }
      lastTime = now;
      requestAnimationFrame(tick);
    }
    function setPlaying(value) { playing = value; elapsed = 0; draw(); }
    toggle.addEventListener('click', () => setPlaying(!playing));
    scrubber.addEventListener('input', () => { frame = Number(scrubber.value); setPlaying(false); });
    document.addEventListener('keydown', (event) => {
      if (event.code === 'Space') { event.preventDefault(); setPlaying(!playing); }
      if (event.code === 'ArrowRight') { frame = Math.min(frames.length - 1, frame + 1); setPlaying(false); }
      if (event.code === 'ArrowLeft') { frame = Math.max(0, frame - 1); setPlaying(false); }
    });
    draw();
    requestAnimationFrame(tick);
  </script>
</body>
</html>`;
}

export async function writePreview(frames: TerminalFrame[], config: MovieConfig, outputPath: string): Promise<string> {
  const absolutePath = path.resolve(outputPath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, createPreviewHtml(frames, config), "utf8");
  return absolutePath;
}
