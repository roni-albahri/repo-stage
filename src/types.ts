export type OutputFormat = "gif" | "mp4" | "webm";
export type ThemeTextColor = "foreground" | "muted" | "prompt" | "accent" | "error";

export interface Theme {
  background: string;
  foreground: string;
  muted: string;
  prompt: string;
  accent: string;
  error: string;
  chrome: string;
  shadow: string;
}

export interface MovieConfig {
  title: string;
  width: number;
  height: number;
  fps: number;
  fontSize: number;
  lineHeight: number;
  typingSpeed: number;
  prompt: string;
  shell: string;
  timeout: number;
  cwd: string;
  theme: Theme;
  steps: Step[];
}

export interface TypeStep {
  type: string;
  prompt?: string;
  enter?: boolean;
  run?: boolean;
  typingSpeed?: number;
  pause?: number;
}

export interface OutputStep {
  output: string | string[];
  color?: "foreground" | "muted" | "accent" | "error";
  lineDelay?: number;
}

export interface WaitStep {
  wait: number;
}

export interface ClearStep {
  clear: true;
}

export interface HighlightStep {
  highlight: string;
  color?: string;
  duration?: number;
}

export interface CalloutStep {
  callout: string;
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  duration?: number;
}

export interface ImageStep {
  image: string;
  fit?: "contain" | "cover" | "stretch";
  background?: string;
  duration?: number;
  zoom?: {
    scale: number;
    x?: number;
    y?: number;
  };
}

export interface MarkdownStep {
  markdown: string;
  duration?: number;
  reveal?: "all" | "line-by-line";
  layout?: "document" | "hero" | "features";
}

export type Step = TypeStep | OutputStep | WaitStep | ClearStep | HighlightStep | CalloutStep | ImageStep | MarkdownStep;

export interface TerminalSegment {
  text: string;
  color?: string;
  bold?: boolean;
}

export interface TerminalLine {
  text: string;
  color: ThemeTextColor;
  promptLength?: number;
  segments?: TerminalSegment[];
}

export interface HighlightOverlay {
  text: string;
  color: string;
}

export interface CalloutOverlay {
  text: string;
  position: NonNullable<CalloutStep["position"]>;
}

export interface ImageScene {
  dataUrl: string;
  fit: NonNullable<ImageStep["fit"]>;
  background: string;
  scale: number;
  focusX: number;
  focusY: number;
}

export interface MarkdownScene {
  source: string;
  visibleLines: number;
  layout: NonNullable<MarkdownStep["layout"]>;
}

export interface TerminalFrame {
  lines: TerminalLine[];
  activeInput?: TerminalLine;
  highlight?: HighlightOverlay;
  callout?: CalloutOverlay;
  image?: ImageScene;
  markdown?: MarkdownScene;
}

export interface RenderOptions {
  outputBase: string;
  formats: OutputFormat[];
  poster: boolean;
  keepFrames: boolean;
  snippet?: boolean;
}
