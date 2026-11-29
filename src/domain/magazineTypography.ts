export type MagazineTextSize = "compact" | "standard" | "large";

export interface MagazineTextSizePreset {
  readonly id: MagazineTextSize;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly scale: number;
}

export const MAGAZINE_TEXT_SIZE_STORAGE_KEY = "baiten3d:magazine-text-size";

/**
 * モバイル縦画面向けの新書・ムック判論理ページ寸法。
 * 390×844 前後の端末で上下 HUD を避けつつ、実画面 13px 前後・26〜29文字/行と
 * 本らしい版面額縁（柱・ノンブル・紙端影）を両立する。
 */
export const MOBILE_MAGAZINE_PAGE_W = 460;
export const MOBILE_MAGAZINE_PAGE_H = 780;
export const MOBILE_MAGAZINE_COVER_W = 480;
export const MOBILE_MAGAZINE_COVER_H = 640;

const STANDARD_PRESET: MagazineTextSizePreset = {
  id: "standard",
  label: "標準",
  shortLabel: "中",
  description: "バランス",
  scale: 1,
};

export const MAGAZINE_TEXT_SIZE_PRESETS: readonly MagazineTextSizePreset[] = [
  {
    id: "compact",
    label: "小",
    shortLabel: "小",
    description: "版面重視",
    scale: 0.84,
  },
  STANDARD_PRESET,
  {
    id: "large",
    label: "大",
    shortLabel: "大",
    description: "読書重視",
    scale: 1.18,
  },
] as const;

export function parseMagazineTextSize(
  raw: string | null | undefined
): MagazineTextSize {
  if (raw === "compact" || raw === "standard" || raw === "large") {
    return raw;
  }
  return "standard";
}

export function getMagazineTextSizePreset(
  size: MagazineTextSize
): MagazineTextSizePreset {
  return (
    MAGAZINE_TEXT_SIZE_PRESETS.find((preset) => preset.id === size) ??
    STANDARD_PRESET
  );
}

export function getMagazineTextScale(size: MagazineTextSize): number {
  return getMagazineTextSizePreset(size).scale;
}

/**
 * モバイル用 1 タップ循環順: 標準 → 大 → 小 → 標準
 */
export function cycleMagazineTextSize(
  current: MagazineTextSize
): MagazineTextSize {
  if (current === "standard") return "large";
  if (current === "large") return "compact";
  return "standard";
}
