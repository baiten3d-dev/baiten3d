/**
 * 閲覧中のページ位置（`?p=N`）および記事正規 URL（`/{pub}/{slug}/`）を
 * ブラウザ履歴へ安全に同期するヘルパー。
 *
 * 埋め込みコンポーネントやテスト環境で別パス上にマウントされている場合は
 * URL を汚染しないよう `pathname` のプレフィックスを必ず検証する。
 */

export function readInitialPageParam(maxPages: number): number | null {
  if (typeof window === "undefined" || maxPages <= 0) return null;
  const raw = new URLSearchParams(window.location.search).get("p");
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return Math.min(maxPages, parsed);
}

export function readInitialHashId(): string | null {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash.replace(/^#/, "").trim();
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export interface SyncReaderUrlOptions {
  readonly assetBase: string;
  readonly publicationId: string;
  readonly latestEditionId?: string;
  readonly activeEditionId?: string;
  /** 1始まりのページ／面番号。閉じた表紙など未指定時は null */
  readonly page: number | null;
  /** 新聞の1面のように p=1 でクエリを省略したい場合は true */
  readonly omitPageOne?: boolean;
  /** 記事拡大・全文リーダーで個別記事を開いている場合のスラッグ */
  readonly articleSlug?: string | null;
  /**
   * 同一スラッグの記事が `paginateBy: "h2"` 等で複数ページへ分割されている場合に、
   * 2ページ目以降でも `/{pub}/{slug}/?p=N` としてページ位置を URL へ保持する。
   */
  readonly preservePageWithArticle?: boolean;
  /** 記事を開く等の明示操作は pushState、ページめくりは replaceState */
  readonly push?: boolean;
}

export function syncReaderUrl({
  assetBase,
  publicationId,
  latestEditionId,
  activeEditionId,
  page,
  omitPageOne = false,
  articleSlug,
  preservePageWithArticle = false,
  push = false,
}: SyncReaderUrlOptions): void {
  if (typeof window === "undefined") return;
  const normalizedBase = assetBase.endsWith("/") ? assetBase : `${assetBase}/`;
  const pubPrefix = `${normalizedBase}${publicationId}/`;

  // 該当媒体のルート配下で動作している場合のみ URL を同期（埋め込みやテストを壊さない）
  if (!window.location.pathname.startsWith(pubPrefix)) return;

  const preserved = new URLSearchParams(window.location.search);
  preserved.delete("p");

  let nextPath: string;
  const currentEditionPath = activeEditionId
    ? `${pubPrefix}editions/${activeEditionId}/`
    : null;
  if (articleSlug) {
    nextPath = `${pubPrefix}${articleSlug}/`;
  } else if (
    currentEditionPath &&
    (activeEditionId !== latestEditionId ||
      window.location.pathname === currentEditionPath)
  ) {
    // 過去号・号外、または既に /editions/{id}/ の固定URL上にいる場合はそのまま維持する
    nextPath = currentEditionPath;
  } else {
    nextPath = pubPrefix;
  }

  if (
    (!articleSlug || preservePageWithArticle) &&
    page !== null &&
    page >= 1 &&
    !(omitPageOne && page === 1)
  ) {
    preserved.set("p", String(page));
  }

  const query = preserved.toString();
  const nextUrl = `${nextPath}${query ? `?${query}` : ""}`;
  const currentUrl = `${window.location.pathname}${window.location.search}`;
  if (nextUrl === currentUrl) return;

  try {
    if (push) {
      window.history.pushState(null, "", nextUrl);
    } else {
      window.history.replaceState(null, "", nextUrl);
    }
  } catch {
    // 一部テスト環境や sandbox では履歴変更を無視
  }
}
