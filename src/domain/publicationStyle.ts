import type {
  KioskPreviewVariant,
  MastheadPattern,
  MastheadVariant,
  NewspaperTheme,
  OverlayTone,
  PhotoTreatment,
  PublicationConfig,
  TypographyTone,
} from "./types";

export type NormalizedOverlayTone = "accent" | "highlight" | "ink" | "paper";

export interface ResolvedMastheadStyle {
  readonly variant: MastheadVariant;
  readonly pattern: MastheadPattern;
  readonly font: TypographyTone;
  readonly showPageLabel: boolean;
  readonly backgroundColor: string;
  readonly textColor: string;
  readonly borderColor: string;
  readonly outlineColor: string;
  readonly titleFontSizePx: number;
}

export interface ResolvedPublicationStyle {
  readonly accentColor: string;
  readonly accentDark: string;
  readonly accentSoft: string;
  readonly accentInk: string;
  readonly paperTint: string;
  readonly plateFilter: string;
  readonly photoTreatment: PhotoTreatment;
  readonly headlineFont: TypographyTone;
  readonly kioskPreview: KioskPreviewVariant;
  readonly masthead: ResolvedMastheadStyle;
}

interface PresetDefaults {
  readonly accentColor: string;
  readonly paperTint: string;
  readonly plateFilter: string;
  readonly photoTreatment: PhotoTreatment;
  readonly headlineFont: TypographyTone;
  readonly kioskPreview: KioskPreviewVariant;
  readonly mastheadVariant: MastheadVariant;
  readonly mastheadPattern: MastheadPattern;
  readonly mastheadFont: TypographyTone;
  readonly mastheadShowPageLabel: boolean;
}

const CLASSIC_PRESET: PresetDefaults = {
  accentColor: "#2c4663",
  paperTint: "#ece7dc",
  plateFilter: "none",
  photoTreatment: "monochrome",
  headlineFont: "serif",
  kioskPreview: "broadsheet",
  mastheadVariant: "classic-frame",
  mastheadPattern: "diagonal",
  mastheadFont: "serif",
  mastheadShowPageLabel: true,
};

const BOLD_PRESET: PresetDefaults = {
  accentColor: "#8e2629",
  paperTint: "#efeae0",
  plateFilter: "brightness(1.04) contrast(1.02)",
  photoTreatment: "color",
  headlineFont: "sans",
  kioskPreview: "broadsheet",
  mastheadVariant: "classic-frame",
  mastheadPattern: "diagonal",
  mastheadFont: "sans",
  mastheadShowPageLabel: true,
};

const LEDGER_PRESET: PresetDefaults = {
  accentColor: "#1f4d35",
  paperTint: "#f2ebd8",
  plateFilter: "sepia(0.24) saturate(1.14) brightness(1.01)",
  photoTreatment: "monochrome",
  headlineFont: "serif",
  kioskPreview: "ledger",
  mastheadVariant: "classic-frame",
  mastheadPattern: "dots",
  mastheadFont: "serif",
  mastheadShowPageLabel: true,
};

const EDITORIAL_PRESET: PresetDefaults = {
  accentColor: "#2c345a",
  paperTint: "#eae4d6",
  plateFilter: "none",
  photoTreatment: "warm",
  headlineFont: "serif",
  kioskPreview: "broadsheet",
  mastheadVariant: "classic-frame",
  mastheadPattern: "lattice",
  mastheadFont: "serif",
  mastheadShowPageLabel: true,
};

const THEME_PRESET_MAP: Record<NewspaperTheme, PresetDefaults> = {
  classic: CLASSIC_PRESET,
  bold: BOLD_PRESET,
  ledger: LEDGER_PRESET,
  editorial: EDITORIAL_PRESET,
  // 後方互換エイリアス
  "it-broadsheet": CLASSIC_PRESET,
  sports: BOLD_PRESET,
  economic: LEDGER_PRESET,
  culture: EDITORIAL_PRESET,
};

function parseHexRgb(hex: string): readonly [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const c0 = clean.charAt(0);
    const c1 = clean.charAt(1);
    const c2 = clean.charAt(2);
    const r = Number.parseInt(`${c0}${c0}`, 16);
    const g = Number.parseInt(`${c1}${c1}`, 16);
    const b = Number.parseInt(`${c2}${c2}`, 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0");
}

function darkenHex(hex: string, ratio: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const factor = Math.max(0, Math.min(1, 1 - ratio));
  return `#${toHexByte(rgb[0] * factor)}${toHexByte(rgb[1] * factor)}${toHexByte(rgb[2] * factor)}`;
}

function hexWithAlpha(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return `rgba(27, 26, 24, ${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/**
 * 題字の文字数から、1列×4段（約260px高）の枠に美しく収まる共通フォントサイズを算出する。
 */
export function computeMastheadTitleSizePx(
  title: string,
  showPageLabel: boolean
): number {
  const len = Array.from(title.trim()).length;
  const bonus = showPageLabel ? 0 : 1.5;
  if (len <= 4) return 29 + bonus;
  if (len === 5) return 26.5 + bonus;
  if (len === 6) return 23.5 + bonus;
  if (len === 7) return 21.5 + bonus;
  if (len === 8) return 19.5 + bonus;
  return Math.max(15, 18.5 + bonus - (len - 8) * 1.1);
}

/**
 * 旧ジャンル名を含むオーバーレイ配色名を、ジャンル非依存のセマンティック名へ正規化する。
 */
export function normalizeOverlayTone(
  tone?: OverlayTone
): NormalizedOverlayTone {
  if (tone === "highlight" || tone === "sports-yellow") return "highlight";
  if (tone === "ink") return "ink";
  if (tone === "paper") return "paper";
  return "accent";
}

/**
 * ジャンル固有分岐を排し、PublicationConfig を単一の統一スタイル仕様へ解決する。
 */
export function resolvePublicationStyle(
  config: PublicationConfig
): ResolvedPublicationStyle {
  const preset = THEME_PRESET_MAP[config.theme] ?? CLASSIC_PRESET;
  const accentColor = config.accentColor?.trim() || preset.accentColor;
  const accentDark = darkenHex(accentColor, 0.24);
  const accentInk = darkenHex(accentColor, 0.36);
  const accentSoft = hexWithAlpha(accentColor, 0.13);
  const paperTint = config.paperTint?.trim() || preset.paperTint;
  const photoTreatment = config.photoTreatment ?? preset.photoTreatment;
  const headlineFont = config.headlineFont ?? preset.headlineFont;
  const kioskPreview = config.kioskPreview ?? preset.kioskPreview;

  const mh = config.masthead;
  const variant = mh?.variant ?? preset.mastheadVariant;
  const pattern = mh?.pattern ?? preset.mastheadPattern;
  const font = mh?.font ?? preset.mastheadFont;
  const showPageLabel = mh?.showPageLabel ?? preset.mastheadShowPageLabel;

  const isSolid = variant === "solid-banner";
  const backgroundColor =
    mh?.backgroundColor ??
    (isSolid
      ? `linear-gradient(180deg, ${accentColor} 0%, ${accentDark} 100%)`
      : variant === "minimal-rule"
        ? "rgba(255, 255, 255, 0.28)"
        : accentSoft);
  const textColor = mh?.textColor ?? (isSolid ? "#f9f7f2" : accentInk);
  const borderColor = mh?.borderColor ?? (isSolid ? accentDark : accentInk);
  const outlineColor = isSolid
    ? "rgba(255, 255, 255, 0.54)"
    : hexWithAlpha(accentColor, 0.68);

  return {
    accentColor,
    accentDark,
    accentSoft,
    accentInk,
    paperTint,
    plateFilter: preset.plateFilter,
    photoTreatment,
    headlineFont,
    kioskPreview,
    masthead: {
      variant,
      pattern,
      font,
      showPageLabel,
      backgroundColor,
      textColor,
      borderColor,
      outlineColor,
      titleFontSizePx: computeMastheadTitleSizePx(config.title, showPageLabel),
    },
  };
}

/**
 * 解決済みスタイルを CSS カスタムプロパティ群へ変換する。
 */
export function publicationStyleToCssVars(
  style: ResolvedPublicationStyle
): Record<string, string> {
  const fontStack = (tone: TypographyTone) =>
    tone === "sans" ? "var(--baiten-sans)" : "var(--baiten-serif)";
  return {
    "--baiten-accent": style.accentColor,
    "--baiten-accent-dark": style.accentDark,
    "--baiten-accent-soft": style.accentSoft,
    "--baiten-accent-ink": style.accentInk,
    "--baiten-paper-tint": style.paperTint,
    "--baiten-plate-filter": style.plateFilter,
    "--baiten-headline-font": fontStack(style.headlineFont),
    "--baiten-masthead-bg": style.masthead.backgroundColor,
    "--baiten-masthead-fg": style.masthead.textColor,
    "--baiten-masthead-border": style.masthead.borderColor,
    "--baiten-masthead-outline": style.masthead.outlineColor,
    "--baiten-masthead-font": fontStack(style.masthead.font),
    "--baiten-masthead-title-size": `${style.masthead.titleFontSizePx}px`,
  };
}
