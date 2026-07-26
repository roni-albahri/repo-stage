import type { MovieConfig, TerminalFrame, TerminalLine } from "./types.js";

const escapeXml = (value: string): string => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&apos;");

function lineSvg(line: TerminalLine, x: number, y: number, config: MovieConfig): string {
  const color = config.theme[line.color];
  if (line.segments) {
    const spans = line.segments.map((segment) => `<tspan fill="${segment.color ?? color}"${segment.bold ? ' font-weight="700"' : ""}>${escapeXml(segment.text)}</tspan>`).join("");
    return `<text x="${x}" y="${y}">${spans}</text>`;
  }
  if (!line.promptLength) {
    return `<text x="${x}" y="${y}" fill="${color}">${escapeXml(line.text)}</text>`;
  }
  const prompt = line.text.slice(0, line.promptLength);
  const command = line.text.slice(line.promptLength);
  return `<text x="${x}" y="${y}"><tspan fill="${config.theme.prompt}">${escapeXml(prompt)}</tspan><tspan fill="${config.theme.foreground}">${escapeXml(command)}</tspan></text>`;
}

const plainMarkdown = (value: string): string => value
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, "[Image: $1]")
  .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1 ↗")
  .replace(/[*_~`]/g, "");

function markdownSvg(frame: TerminalFrame, config: MovieConfig): string {
  if (!frame.markdown) return "";
  const sourceLines = frame.markdown.source.split("\n").slice(0, frame.markdown.visibleLines);
  if (frame.markdown.layout === "hero") {
    const meaningful = sourceLines.map((line) => line.trim()).filter(Boolean);
    const heading = meaningful.find((line) => line.startsWith("# "))?.slice(2) ?? "Project showcase";
    const paragraph = meaningful.find((line) => !line.startsWith("#") && !/^[-*] /.test(line));
    const bullets = meaningful.filter((line) => /^[-*] /.test(line)).map((line) => plainMarkdown(line.slice(2))).slice(0, 4);
    const headingSize = heading.length > 30 ? 38 : heading.length > 20 ? 44 : 50;
    const subtitle = paragraph ? plainMarkdown(paragraph).slice(0, 92) : "";
    const cardWidth = (config.width - 112) / 2;
    const cards = bullets.map((bullet, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = 44 + column * (cardWidth + 24);
      const y = 238 + row * 68;
      return `<g><rect x="${x}" y="${y}" width="${cardWidth}" height="52" rx="13" fill="${config.theme.chrome}" stroke="#2b3b59"/><circle cx="${x + 23}" cy="${y + 26}" r="9" fill="${config.theme.accent}" opacity=".18"/><path d="M ${x + 18} ${y + 26} l4 4 7 -9" fill="none" stroke="${config.theme.accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><text x="${x + 43}" y="${y + 32}" fill="${config.theme.foreground}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" font-weight="620">${escapeXml(bullet.slice(0, 38))}</text></g>`;
    }).join("\n");
    return `<g clip-path="url(#content-clip)">
      <rect x="18" y="60" width="${config.width - 36}" height="${config.height - 78}" fill="url(#hero-bg)"/>
      <circle cx="${config.width - 90}" cy="105" r="155" fill="${config.theme.accent}" opacity=".045"/>
      <circle cx="${config.width - 60}" cy="82" r="86" fill="none" stroke="${config.theme.prompt}" stroke-width="2" opacity=".08"/>
      <text x="44" y="104" fill="${config.theme.prompt}" font-family="ui-monospace, monospace" font-size="13" font-weight="750" letter-spacing="2">PROJECT SHOWCASE</text>
      <rect x="44" y="119" width="52" height="4" rx="2" fill="${config.theme.accent}"/>
      <text x="44" y="178" fill="${config.theme.foreground}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="${headingSize}" font-weight="800" letter-spacing="-1.5">${escapeXml(plainMarkdown(heading).slice(0, 42))}</text>
      ${subtitle ? `<text x="46" y="216" fill="${config.theme.muted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18">${escapeXml(subtitle)}</text>` : ""}
      ${cards}
    </g>`;
  }
  const items: string[] = [];
  let y = 92;
  let inCode = false;
  for (const raw of sourceLines) {
    if (raw.trim().startsWith("```")) { inCode = !inCode; y += 7; continue; }
    if (!raw.trim()) { y += 14; continue; }
    let text = raw.trim();
    let size = 20;
    let weight = 450;
    let color = config.theme.foreground;
    let prefix = "";
    if (text.startsWith("### ")) { text = text.slice(4); size = 23; weight = 700; color = config.theme.accent; }
    else if (text.startsWith("## ")) { text = text.slice(3); size = 28; weight = 750; color = config.theme.accent; }
    else if (text.startsWith("# ")) { text = text.slice(2); size = 34; weight = 780; color = config.theme.accent; }
    else if (/^[-*] /.test(text)) { text = text.slice(2); prefix = "• "; color = config.theme.foreground; }
    else if (/^\d+\. /.test(text)) { const match = /^(\d+\. )/.exec(text)!; prefix = match[1]; text = text.slice(match[1].length); }
    text = plainMarkdown(text);
    if (inCode) {
      size = 17;
      color = config.theme.foreground;
      items.push(`<rect x="34" y="${y - 22}" width="${config.width - 68}" height="30" rx="5" fill="${config.theme.chrome}"/>`);
    }
    items.push(`<text x="44" y="${y}" fill="${color}" font-family="${inCode ? "ui-monospace, SFMono-Regular, Menlo, monospace" : "ui-sans-serif, system-ui, sans-serif"}" font-size="${size}" font-weight="${weight}">${escapeXml(prefix + text)}</text>`);
    y += Math.max(31, size * 1.35);
    if (y > config.height - 28) break;
  }
  return `<g>${items.join("\n")}</g>`;
}

function imageSceneSvg(frame: TerminalFrame, config: MovieConfig): string {
  if (!frame.image) return "";
  const x = 18;
  const y = 60;
  const width = config.width - 36;
  const height = config.height - 78;
  const aspect = frame.image.fit === "stretch" ? "none" : frame.image.fit === "cover" ? "xMidYMid slice" : "xMidYMid meet";
  const transform = frame.image.scale === 1 ? "" : ` transform="translate(${frame.image.focusX} ${frame.image.focusY}) scale(${frame.image.scale.toFixed(4)}) translate(${-frame.image.focusX} ${-frame.image.focusY})"`;
  return `<g clip-path="url(#content-clip)"><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${frame.image.background}"/><g${transform}><image x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="${aspect}" href="${frame.image.dataUrl}"/></g></g>`;
}

export function renderSvg(frame: TerminalFrame, config: MovieConfig, frameNumber: number): string {
  const padding = 30;
  const top = 76;
  const linePixels = config.fontSize * config.lineHeight;
  const allLines = frame.activeInput ? [...frame.lines, frame.activeInput] : frame.lines;
  const renderedLines = allLines.map((line, index) => lineSvg(line, padding, top + index * linePixels, config)).join("\n");
  const cursorVisible = frame.activeInput && Math.floor(frameNumber / Math.max(1, Math.round(config.fps / 2))) % 2 === 0;
  const charWidth = config.fontSize * 0.61;
  const cursorX = frame.activeInput ? padding + frame.activeInput.text.length * charWidth : 0;
  const cursorY = top + (allLines.length - 1) * linePixels - config.fontSize + 4;
  const cursor = cursorVisible
    ? `<rect x="${cursorX.toFixed(1)}" y="${cursorY.toFixed(1)}" width="${Math.max(2, config.fontSize * 0.1).toFixed(1)}" height="${config.fontSize + 3}" rx="1" fill="${config.theme.accent}"/>`
    : "";
  let highlight = "";
  if (frame.highlight) {
    let lineIndex = -1;
    for (let index = allLines.length - 1; index >= 0; index -= 1) {
      if (allLines[index].text.includes(frame.highlight.text)) {
        lineIndex = index;
        break;
      }
    }
    if (lineIndex >= 0) {
      const matchIndex = allLines[lineIndex].text.indexOf(frame.highlight.text);
      const highlightX = padding + matchIndex * charWidth - 4;
      const highlightY = top + lineIndex * linePixels - config.fontSize - 3;
      const highlightWidth = frame.highlight.text.length * charWidth + 8;
      highlight = `<rect x="${highlightX.toFixed(1)}" y="${highlightY.toFixed(1)}" width="${highlightWidth.toFixed(1)}" height="${(config.fontSize + 10).toFixed(1)}" rx="5" fill="${frame.highlight.color}" opacity="0.22" stroke="${frame.highlight.color}" stroke-width="2"/>`;
    }
  }
  let callout = "";
  if (frame.callout) {
    const boxWidth = Math.min(config.width - 48, Math.max(170, frame.callout.text.length * 8.5 + 34));
    const boxHeight = 46;
    const isRight = frame.callout.position.endsWith("right");
    const isBottom = frame.callout.position.startsWith("bottom");
    const boxX = isRight ? config.width - boxWidth - 24 : 24;
    const boxY = isBottom ? config.height - boxHeight - 24 : 68;
    const naturalTextWidth = frame.callout.text.length * 8.5;
    const fitText = naturalTextWidth > boxWidth - 34
      ? ` textLength="${boxWidth - 34}" lengthAdjust="spacingAndGlyphs"`
      : "";
    callout = `<g><rect x="${boxX}" y="${boxY}" width="${boxWidth}" height="${boxHeight}" rx="10" fill="${config.theme.chrome}" stroke="${config.theme.accent}" stroke-width="2"/><text x="${boxX + 17}" y="${boxY + 29}" fill="${config.theme.foreground}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" font-weight="650"${fitText}>${escapeXml(frame.callout.text)}</text></g>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${config.width}" height="${config.height}" viewBox="0 0 ${config.width} ${config.height}">
  <defs>
    <clipPath id="content-clip"><rect x="18" y="60" width="${config.width - 36}" height="${config.height - 78}" rx="8"/></clipPath>
    <linearGradient id="hero-bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${config.theme.background}"/><stop offset="1" stop-color="${config.theme.chrome}"/></linearGradient>
  </defs>
  <rect width="100%" height="100%" rx="18" fill="${config.theme.shadow}"/>
  <rect x="6" y="6" width="${config.width - 12}" height="${config.height - 12}" rx="14" fill="${config.theme.background}"/>
  <path d="M 20 6 H ${config.width - 20} Q ${config.width - 6} 6 ${config.width - 6} 20 V 52 H 6 V 20 Q 6 6 20 6" fill="${config.theme.chrome}"/>
  <circle cx="28" cy="29" r="6" fill="#ff5f57"/>
  <circle cx="48" cy="29" r="6" fill="#febc2e"/>
  <circle cx="68" cy="29" r="6" fill="#28c840"/>
  <text x="${config.width / 2}" y="35" text-anchor="middle" fill="${config.theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="14" font-weight="600">${escapeXml(config.title)}</text>
  ${imageSceneSvg(frame, config)}
  ${markdownSvg(frame, config)}
  <g font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace" font-size="${config.fontSize}" xml:space="preserve">
    ${highlight}
    ${frame.image || frame.markdown ? "" : renderedLines}
    ${frame.image || frame.markdown ? "" : cursor}
  </g>
  ${callout}
</svg>`;
}
