import {
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Article,
  ComposedEdition,
  ComposedPublication,
} from "../../domain/types";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";

export interface ArticleFocusViewProps {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly article: Article;
  readonly neighborArticle?: Article | null;
  readonly assetBase: string;
  readonly zoomPercent: number;
  readonly entryZoomAnimation?: "subtle" | "none";
  readonly tocOpen: boolean;
  readonly onCloseToc: () => void;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}

interface HeadingItem {
  readonly id: string;
  readonly text: string;
  readonly level: number;
}

/**
 * 記事フォーカス拡大ビュー（3Dカメラ180%ズーム＋ブロック内縦書きスクロール熟読）。
 *
 * 実写古紙テクスチャの新聞紙面をわずかに斜めから覗き込む構図で、
 * 右上端に木目テーブルと重なり紙エッジ、左端に隣接記事のボケた見出しを残し、
 * 縦書き長文熟読・横組み図表ライトボックス・目次ジャンプ・倍率切替を提供する。
 */
export function ArticleFocusView({
  publication,
  edition,
  article,
  neighborArticle,
  assetBase,
  zoomPercent,
  entryZoomAnimation = "subtle",
  tocOpen,
  onCloseToc,
  onFigureClick,
  onFigureKeyDown,
}: ArticleFocusViewProps): JSX.Element {
  const scrollerRef = useRef<HTMLElement | null>(null);
  const [animating, setAnimating] = useState(entryZoomAnimation === "subtle");

  // 直流入／遷移時の微細なカメラ寄りアニメーション（入力があれば即座に解除）
  useEffect(() => {
    if (entryZoomAnimation !== "subtle" || !article.slug) {
      setAnimating(false);
      return;
    }
    setAnimating(true);
    const timer = window.setTimeout(() => setAnimating(false), 380);
    const cancel = () => setAnimating(false);
    window.addEventListener("wheel", cancel, { once: true, passive: true });
    window.addEventListener("pointerdown", cancel, { once: true });
    window.addEventListener("keydown", cancel, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("wheel", cancel);
      window.removeEventListener("pointerdown", cancel);
      window.removeEventListener("keydown", cancel);
    };
  }, [article.slug, entryZoomAnimation]);

  // 縦書きブロック上で縦ホイールを自然な右→左スクロールへ変換
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        el.scrollLeft -= event.deltaY;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const headings = useMemo<HeadingItem[]>(() => {
    if (article.headings && article.headings.length > 0) {
      return article.headings.map((h) => ({
        id: h.id,
        text: h.text,
        level: h.level,
      }));
    }
    if (!article.bodyHtml) return [];
    const found: HeadingItem[] = [];
    const regex = /<h([23])[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/h[23]>/gi;
    let match = regex.exec(article.bodyHtml);
    while (match) {
      const id = match[2];
      const rawText = match[3];
      if (id && rawText) {
        found.push({
          level: Number(match[1] ?? 2),
          id,
          text: rawText.replace(/<[^>]+>/g, "").trim(),
        });
      }
      match = regex.exec(article.bodyHtml);
    }
    return found;
  }, [article.headings, article.bodyHtml]);

  const scaleFactor = zoomPercent / 180;
  const fontSizePx = Math.round(18.5 * scaleFactor * 10) / 10;

  const handleJumpHeading = (id: string) => {
    const container = scrollerRef.current;
    if (!container) return;
    const target = container.querySelector(`#${CSS.escape(id)}`);
    if (target && "scrollIntoView" in target) {
      target.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
    onCloseToc();
  };

  return (
    <div
      className={`baiten-focus-camera baiten-focus-camera--${publication.config.theme}${animating ? " is-entering" : ""}`}
      data-mode="article-focus"
      data-zoom={zoomPercent}
    >
      {/* 紙面の物理シート（dir="ltr"で縦書きの上→下・左に隣接記事プレビューを正しく配置） */}
      <div
        className="baiten-focus-paper"
        dir="ltr"
        style={{ backgroundImage: `url(${newsprintTileUrl})` }}
      >
        <div aria-hidden="true" className="baiten-focus-paper__edges" />

        {/* 左端：隣接記事の控えめなぼかしプレビュー（紙面の中にいる空間文脈を保つ） */}
        {neighborArticle ? (
          <aside aria-hidden="true" className="baiten-focus-neighbor">
            <h3 className="baiten-focus-neighbor__title">
              {neighborArticle.title}
            </h3>
            <p className="baiten-focus-neighbor__body">
              {neighborArticle.summary}
            </p>
          </aside>
        ) : null}

        {/* 中央〜右：フォーカス記事の縦書きスクロール熟読エリア */}
        <article
          aria-label={article.title}
          className="baiten-article-focus"
          onClick={(event) => onFigureClick(event, article.title)}
          onKeyDown={(event) => onFigureKeyDown(event, article.title)}
          ref={scrollerRef}
          style={{ fontSize: `${fontSizePx}px` }}
        >
          {/* 右端のミニ題字＋一面表示 */}
          <div className="baiten-focus-masthead-col">
            <div className="baiten-focus-running-folio">1</div>
            <div
              className={`baiten-masthead-box baiten-masthead-box--${publication.config.theme} baiten-focus-masthead`}
            >
              <span className="baiten-masthead-box__title">
                {publication.config.title}
              </span>
              <span className="baiten-masthead-box__page">
                {edition?.kind === "extra"
                  ? "号外"
                  : edition?.kind === "special"
                    ? "特集"
                    : "一面"}
              </span>
            </div>
            <div className="baiten-focus-date">
              <time>{formatJapaneseDate(article.publishedAt)}</time>
              {article.author ? <span>{article.author}</span> : null}
            </div>
          </div>

          {/* 黒帯縦書き大見出し＋副題 */}
          <header className="baiten-focus-headline-col">
            {article.kicker ? (
              <span className="baiten-kicker">{article.kicker}</span>
            ) : null}
            <h1 className="baiten-focus-title">{article.title}</h1>
            {article.subtitle ? (
              <p className="baiten-focus-subtitle">{article.subtitle}</p>
            ) : null}
          </header>

          {/* 記事写真（クリックでライトボックス拡大） */}
          {article.heroImage ? (
            <figure
              className="baiten-figure baiten-figure--image baiten-focus-hero"
              data-figure-kind="image"
            >
              <img
                alt={article.heroCaption ?? article.title}
                decoding="async"
                fetchPriority="high"
                height={600}
                src={`${assetBase}${publication.config.id}/${article.heroImage}`}
                width={800}
              />
              {article.heroCaption ? (
                <figcaption>{article.heroCaption}</figcaption>
              ) : null}
            </figure>
          ) : null}

          {/* 本文（サニタイズ済みHTMLを縦書き熟読、横組み図表ボックス対応） */}
          {article.bodyHtml ? (
            <div
              className="baiten-article-focus__body"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: サニタイズ済みMarkdown HTMLを表示
              dangerouslySetInnerHTML={{
                __html: rewriteArticleImgs(
                  article.bodyHtml,
                  `${assetBase}${publication.config.id}/`
                ),
              }}
            />
          ) : (
            <div className="baiten-article-focus__body">
              <p>{article.body}</p>
            </div>
          )}
        </article>
      </div>

      {/* 目次ジャンプポップオーバー（右上「目次」ボタンで開閉） */}
      {tocOpen ? (
        <nav
          aria-label="記事の目次"
          className="baiten-toc-popover"
          dir="ltr"
          style={{ backgroundImage: `url(${newsprintTileUrl})` }}
        >
          <div className="baiten-toc-popover__head">
            <span>この記事の目次</span>
            <button
              aria-label="目次を閉じる"
              className="baiten-toc-popover__close"
              onClick={onCloseToc}
              type="button"
            >
              ×
            </button>
          </div>
          {headings.length === 0 ? (
            <p className="baiten-toc-popover__empty">見出しはありません</p>
          ) : (
            <ol className="baiten-toc-popover__list">
              {headings.map((h) => (
                <li
                  className={`baiten-toc-popover__item is-lv-${h.level}`}
                  key={h.id}
                >
                  <button onClick={() => handleJumpHeading(h.id)} type="button">
                    {h.text}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </nav>
      ) : null}
    </div>
  );
}

function formatJapaneseDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
}

function rewriteArticleImgs(html: string, basePrefix: string): string {
  return html.replace(
    /(<img\s+[^>]*src=")(?!https?:\/\/|data:|\/)([^"]+)(")/gi,
    (_m, before: string, src: string, after: string) =>
      `${before}${basePrefix}${src.replace(/^\.\//, "")}${after}`
  );
}
