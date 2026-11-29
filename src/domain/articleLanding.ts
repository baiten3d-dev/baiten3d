/**
 * 個別記事 URL（`/{pub}/{slug}/`）へ直接着地した際の初期表示モード決定ロジック。
 *
 * - PC × 新聞: 紙面の対象記事を拡大フォーカス（周辺記事の視認性と切り抜き導線を両立）
 * - PC × 雑誌: 該当見開き・単ページを通常表示（拡大ロックなし・即スクロール可能）
 * - モバイル × 新聞: 該当面を背景に、最初から横書き切り抜きモーダルを開いて着地
 * - モバイル × 雑誌: 該当ページを背景に、最初から全文リーダー（切り抜きモーダル）を開いて着地
 *   ただし `full-bleed-image`（漫画・写真集などの全面1画像ページ）はそのまま画像ページに着地
 */

export const MOBILE_VIEWPORT_BREAKPOINT = 768;

export type InitialArticleLandingMode = "none" | "focus" | "clipping" | "page";

export interface ResolveInitialArticleLandingOptions {
  readonly publicationKind: "newspaper" | "magazine";
  readonly isMobile: boolean;
  readonly articleSlug: string | null | undefined;
  readonly sheetTemplate?: string | null;
}

export function resolveInitialArticleLanding({
  publicationKind,
  isMobile,
  articleSlug,
  sheetTemplate,
}: ResolveInitialArticleLandingOptions): InitialArticleLandingMode {
  if (!articleSlug) return "none";

  if (publicationKind === "newspaper") {
    return isMobile ? "clipping" : "focus";
  }

  if (sheetTemplate === "full-bleed-image") {
    return "page";
  }

  return isMobile ? "clipping" : "page";
}

export interface PreserveLandedSlugOptions {
  readonly landedSlug: string | null;
  readonly isCoverView: boolean;
  readonly visibleArticleSlugs: readonly string[];
}

/**
 * 雑誌の通常ページ着地後、現在の見開き／単ページに対象記事が含まれている間は
 * 正規URL `/{pub}/{slug}/` を維持し、ページめくりや表紙復帰で `?p=N` 等へ戻す。
 */
export function shouldPreserveLandedArticleSlug({
  landedSlug,
  isCoverView,
  visibleArticleSlugs,
}: PreserveLandedSlugOptions): boolean {
  if (!landedSlug || isCoverView) return false;
  return visibleArticleSlugs.includes(landedSlug);
}
