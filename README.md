<p align="center">
  <img src="docs/logo.svg" width="860" alt="RepoStage — put your repo on stage">
</p>

<p align="center">
  <strong>Build polished terminal, image, and Markdown demos for your README from reproducible YAML.</strong>
</p>

<p align="center">
  <code>offline</code> · <code>no AI</code> · <code>no API keys</code> · <code>deterministic</code> · <code>MIT</code>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#scenes">Scenes</a> ·
  <a href="#large-readmes">Large READMEs</a> ·
  <a href="#readme-doctor">Doctor</a> ·
  <a href="#cli">CLI</a>
</p>

---

![RepoStage showcase](docs/showcase.gif)

> Every animation in this README is rendered from committed YAML by RepoStage itself. See [the showcase script](examples/showcase.yml) and [terminal script](examples/basic/demo.yml).

## Why RepoStage?

Most project demos are recorded manually, become outdated quickly, and are painful to reproduce. RepoStage treats README media like code: describe a scene once, render it anywhere, and rebuild it whenever the project changes.

| | RepoStage |
| --- | --- |
| **Inputs** | Terminal commands, literal output, local images, SVG, and Markdown |
| **Outputs** | GIF, MP4, WebM, PNG posters, and interactive HTML previews |
| **Automation** | Single demos or multi-demo project manifests |
| **Safety** | Explicit command execution, strict YAML validation, local asset checks |
| **Runtime** | Node.js and FFmpeg—no account, cloud service, API, or model |

## Quick start

Requirements: Node.js 20 or newer and FFmpeg.

```bash
# From a clone of this repository:
npm install
npm run build

node dist/cli.js init demo.yml
node dist/cli.js preview demo.yml -o demo-preview.html
node dist/cli.js render demo.yml -o docs/demo
```

Rendering creates:

```text
docs/demo.gif
docs/demo.mp4
docs/demo-poster.png
docs/demo-README.md
```

The preview is one self-contained HTML file with playback, scrubbing, and no remote assets.

## Scenes

One timeline can move naturally between terminal, image, Markdown, and annotation scenes.

### Terminal

```yaml
title: My CLI
theme: dracula

steps:
  - type: "npm test"
    run: true
  - highlight: "42 tests passed"
    color: "#22c55e"
    duration: 900
  - callout: "Ready to ship"
    position: bottom-right
```

`run: true` executes a command and captures its output. Leave it out to animate a command without running it. ANSI basic, bright, 256-color, truecolor, and bold output is preserved.

![RepoStage terminal demonstration](docs/demo.gif)

### Local images

PNG, JPEG, WebP, GIF, and SVG files are embedded directly into frames:

```yaml
- image: screenshots/dashboard.png
  fit: cover
  background: "#0f172a"
  duration: 1400
  zoom:
    scale: 1.2
    x: 620
    y: 260
```

Choose `contain`, `cover`, or `stretch`. Focal zooms use smooth easing, and assets above the 25 MB safety limit are rejected before rendering.

### Markdown

```yaml
- markdown: |
    # Built for developers

    - No cloud account
    - Reproducible output
    - Local assets
  reveal: line-by-line
  duration: 1600
```

Headings, paragraphs, lists, code blocks, and link labels receive presentation-friendly styling.

## Large READMEs

Use a project manifest to generate several focused demos instead of one enormous animation:

```bash
node dist/cli.js init --project repo-stage.yml
node dist/cli.js build repo-stage.yml
```

```yaml
project: My Project
readme: README.md

components:
  compact:
    width: 800
    height: 450
    fps: 15
  screenshot:
    fit: cover
    background: "#0f172a"
    duration: 1200

defaults:
  use: compact

demos:
  - id: dashboard
    title: Dashboard
    output:
      path: docs/dashboard
      formats: [gif, mp4]
      preview: true
      link: ./docs/dashboard.md
      alt: My Project dashboard
    variants:
      light: github
      dark: night
    steps:
      - use: screenshot
        image: screenshots/dashboard.png
      - callout: "Everything in one place"
        position: bottom-right
```

Components are reusable presets for project defaults, demos, or individual steps. Responsive variants generate a `<picture>` element that follows GitHub's light or dark theme.

See the complete [multi-demo project](examples/project/repo-stage.yml).

### Safe README updates

RepoStage changes only content inside exact markers:

```markdown
<!-- repo-stage:dashboard:start -->
This content will be replaced.
<!-- repo-stage:dashboard:end -->
```

```bash
node dist/cli.js build repo-stage.yml --update-readme
```

Missing, duplicated, or reversed markers stop the update before unrelated README content is touched.

## README doctor

Audit an existing README without contacting the network:

```bash
node dist/cli.js doctor README.md
```

It checks:

- Missing local images and linked files
- Incorrect filename casing
- Missing image alt text
- Broken and duplicate heading anchors
- Markdown reference links and fenced-code awareness
- Responsive `<picture>` sources
- Oversized GIF and PNG assets
- Malformed remote URL syntax

## Themes and output

Built-in themes are `night`, `dracula`, and `github`. Custom themes accept safe hex colors:

```yaml
theme:
  background: "#101014"
  accent: "#5eead4"
```

GIF and MP4 are generated by default:

```bash
node dist/cli.js render demo.yml --format gif,webm
```

Use `--no-poster` to skip the PNG poster or `--keep-frames` to retain generated SVG frames for debugging.

## CLI

```text
repo-stage render <demo.yml> [options]
repo-stage preview <demo.yml> [options]
repo-stage init [demo.yml]
repo-stage init --project [project.yml]
repo-stage build <project.yml> [--update-readme]
repo-stage doctor [README.md]
repo-stage themes
```

Until the npm package is published, invoke the compiled CLI with `node dist/cli.js` as shown above.

## Offline and safety model

RepoStage rendering, previews, project builds, and README diagnostics make no network requests. Commands marked `run: true` execute in your local shell and can themselves access the network, exactly as if entered manually. Review untrusted YAML before rendering it.

Image paths remain local, previews enforce a restrictive content security policy, colors are sanitized, and README updates require explicit markers.

## Development

```bash
npm install
npm run check
```

The test suite covers parsing, CLI behavior, ANSI colors, image and Markdown scenes, previews, project variants, marker safety, README diagnostics, and real FFmpeg encoding.

Contributions are welcome. Please keep new features deterministic, offline-first, and testable.

## Roadmap

- Browser scenes powered locally by Playwright
- Before-and-after image comparisons
- Arrow and region annotations
- GitHub Action for automatic regeneration
- Additional Markdown layouts and themes

## License

[MIT](LICENSE)
