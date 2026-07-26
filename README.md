<h1 align="center">RepoStage</h1>

<p align="center">
  <strong>Your README is already the script.</strong>
</p>

<p align="center">
  Turn it into a polished GIF + video, insert it back into the page, and rebuild it anytime with one command.
</p>

<p align="center">
  <code>offline</code>&nbsp;&nbsp;·&nbsp;&nbsp;<code>zero config</code>&nbsp;&nbsp;·&nbsp;&nbsp;<code>no AI</code>&nbsp;&nbsp;·&nbsp;&nbsp;<code>no APIs</code>&nbsp;&nbsp;·&nbsp;&nbsp;<code>MIT</code>
</p>

---

<!-- repo-stage:auto:start -->
[![RepoStage demonstration](docs/repo-stage.gif)](docs/repo-stage.mp4)
<!-- repo-stage:auto:end -->

## One command

Install RepoStage in a project that already has a `README.md`, then run it with no arguments:

```bash
npm install --save-dev repo-stage
npx repo-stage
```

RepoStage reads the page, creates `docs/repo-stage.gif` and `docs/repo-stage.mp4`, then inserts the GIF into the README with a link to the video. Run the same command again whenever the README changes.

> The npm package is not published yet. From this repository, use:

```bash
npm install
npm run build
node dist/cli.js
```

Requirements: Node.js 20 or newer and FFmpeg.

## Why RepoStage?

- **No screenplay to maintain** — the title, description, feature list, local screenshots, and shell examples come from the README.
- **Safe by default** — commands found in code blocks are animated as text and are never executed.
- **Made for real READMEs** — local images, links, HTML headings, fenced code, and long pages are handled deliberately.
- **Completely local** — rendering is deterministic and makes no network, API, or model requests.

## How it works

```text
README.md
   │
   ├── title + description ──► opening card
   ├── feature bullets ──────► visual highlights
   ├── local screenshot ─────► image scene
   └── shell examples ───────► terminal scene (not executed)
                                  │
                                  ▼
                     GIF + MP4 + README insertion
```

RepoStage owns only one clearly marked block:

```markdown
<!-- repo-stage:auto:start -->
[![RepoStage demonstration](docs/repo-stage.gif)](docs/repo-stage.mp4)
<!-- repo-stage:auto:end -->
```

Existing content outside those markers is left untouched. Missing, duplicated, or reversed markers stop the update instead of guessing.

## What gets picked up

RepoStage intentionally uses simple, predictable rules:

| README content | Result |
| --- | --- |
| First `# Heading` or `<h1>` | Project title |
| First strong tagline or paragraph | Opening subtitle |
| Bullets under Features, Highlights, or Why | Up to four feature cards |
| First useful local PNG, JPEG, WebP, or SVG | Screenshot scene |
| Shell blocks such as `bash`, `sh`, or `console` | Up to four animated commands |

Remote images are not downloaded. Logos, badges, generated output, and broken local paths are skipped when choosing a screenshot.

## Useful options

```text
repo-stage                         Use ./README.md
repo-stage path/to/README.md       Use another README
repo-stage --no-write              Render without editing the README
repo-stage -o docs/demo            Choose the media path
repo-stage -f gif,mp4,webm         Choose output formats
repo-stage doctor README.md        Check local links and README structure
```

## For precise direction

Zero config is the default, not a limitation. An optional YAML mode can create carefully directed terminal, Markdown, and image scenes; reusable components; light/dark variants; and multi-demo project builds.

```yaml
title: My CLI
theme: night

steps:
  - type: "npm test"
    run: true
  - highlight: "42 tests passed"
    color: "#22c55e"
  - callout: "Ready to ship"
    position: bottom-right
```

```bash
repo-stage preview demo.yml
repo-stage render demo.yml -o docs/demo
```

See the [single-demo example](examples/basic/demo.yml), [showcase](examples/showcase.yml), and [multi-demo project](examples/project/repo-stage.yml).

## Offline and safety

The zero-config command never executes README examples. In advanced YAML, command execution happens only when a scene explicitly contains `run: true`; review untrusted YAML before rendering it.

Image assets stay local, HTML previews are self-contained, and all README diagnostics run without contacting the network.

## Contributing

Issues and focused pull requests are welcome. Before submitting a change:

```bash
npm run check
```

RepoStage is available under the [MIT License](LICENSE).
