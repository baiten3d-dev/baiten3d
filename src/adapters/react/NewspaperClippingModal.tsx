import { BookOpen, Scissors, X } from "lucide-react";
import {
  type CSSProperties,
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  publicationStyleToCssVars,
  resolvePublicationStyle,
} from "../../domain/publicationStyle";
import type {
  Article,
  ComposedEdition,
  ComposedPublication,
} from "../../domain/types";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.avif";

export interface NewspaperClippingModalProps {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly article: Article | null;
  readonly assetBase: string;
  readonly onClose: () => void;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}

/**
 * 新聞切り抜き（スクラップ）モーダル。
 *
 * 紙面の1ブロックに収まりきらない長文記事や全図表・コード・Mermaid図を、
 * 本物の新聞紙からハサミで切り抜いたようなギザギザ紙端と古紙テクスチャの上で
 * 最後まで快適に熟読できる。横組み／縦書き（正立英数字）をワンクリックで切替可能。
 */
export function NewspaperClippingModal({
  publication,
  edition,
  article,
  assetBase,
  onClose,
  onFigureClick,
  onFigureKeyDown,
}: NewspaperClippingModalProps): JSX.Element | null {
  const isMagazine = publication.config.format === "magazine";
  const defaultVertical =
    isMagazine && publication.writingMode === "vertical-rl";
  const [verticalMode, setVerticalMode] = useState(defaultVertical);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!article) return;
    setVerticalMode(defaultVertical);
  }, [article, defaultVertical]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 記事切替・縦横切替のたびにスクロール位置を先頭へ戻す
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || !article) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [article, verticalMode]);

  // 縦書きリーダー時、縦ホイールでも右→左へ自然に進めるようにする
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || !verticalMode || !article) return;
    const onWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 2) return;
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        el.scrollLeft -= event.deltaY;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [article, verticalMode]);

  const styleVars = useMemo(
    () =>
      publicationStyleToCssVars(resolvePublicationStyle(publication.config)),
    [publication.config]
  );

  if (!article) return null;

  const assetPrefix = `${assetBase}${publication.config.id}/`;
  const renderedHtml = article.bodyHtml
    ? rewriteClippingImgs(article.bodyHtml, assetPrefix)
    : null;

  const modalTitleLabel = isMagazine ? "記事リーダー" : "新聞切り抜き";

  return (
    <div
      aria-label={`${article.title} — ${modalTitleLabel}`}
      aria-modal="true"
      className={`baiten-clipping-backdrop${isMagazine ? " baiten-clipping-backdrop--magazine" : ""}`}
      dir="ltr"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      role="dialog"
    >
      <div
        className={`baiten-clipping-sheet${isMagazine ? " baiten-clipping-sheet--magazine" : ""}${verticalMode ? " is-vertical" : ""}`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        role="document"
        style={
          {
            ...styleVars,
            ...(isMagazine
              ? {}
              : { backgroundImage: `url(${newsprintTileUrl})` }),
          } as CSSProperties
        }
      >
        {!isMagazine ? (
          <div aria-hidden="true" className="baiten-clipping-sheet__edge-top" />
        ) : null}

        <header className="baiten-clipping-header">
          <div className="baiten-clipping-header__meta">
            <span className="baiten-clipping-stamp">
              {isMagazine ? (
                <BookOpen aria-hidden="true" size={13} />
              ) : (
                <Scissors aria-hidden="true" size={13} />
              )}
              <span>{modalTitleLabel}</span>
            </span>
            <span className="baiten-clipping-pub">
              {publication.config.title}
            </span>
            <span className="baiten-clipping-date">
              {formatJapaneseDate(article.publishedAt)}
              {edition?.label ? `　${edition.label}` : ""}
              {article.author ? `　${article.author}` : ""}
            </span>
          </div>

          <div className="baiten-clipping-header__actions">
            <fieldset
              aria-label="記事の組方向"
              className="baiten-clipping-mode"
            >
              <button
                aria-pressed={!verticalMode}
                className={`baiten-clipping-mode__btn${!verticalMode ? " is-active" : ""}`}
                onClick={() => setVerticalMode(false)}
                type="button"
              >
                横組み
              </button>
              <button
                aria-pressed={verticalMode}
                className={`baiten-clipping-mode__btn${verticalMode ? " is-active" : ""}`}
                onClick={() => setVerticalMode(true)}
                type="button"
              >
                縦書き
              </button>
            </fieldset>
            <button
              aria-label={
                isMagazine ? "記事リーダーを閉じる" : "切り抜きを閉じる"
              }
              className="baiten-clipping-close"
              onClick={onClose}
              type="button"
            >
              <X aria-hidden="true" size={18} />
            </button>
          </div>
        </header>

        <div className="baiten-clipping-body" ref={bodyRef}>
          <article
            className="baiten-clipping-article"
            onClick={(event) => onFigureClick(event, article.title)}
            onKeyDown={(event) => onFigureKeyDown(event, article.title)}
          >
            <div className="baiten-clipping-title-group">
              {article.kicker ? (
                <span className="baiten-clipping-kicker">{article.kicker}</span>
              ) : null}
              <h2 className="baiten-clipping-title">{article.title}</h2>
              {article.subtitle ? (
                <p className="baiten-clipping-subtitle">{article.subtitle}</p>
              ) : null}
            </div>

            {article.heroImage ? (
              <figure
                className="baiten-figure baiten-figure--image baiten-clipping-hero"
                data-figure-kind="image"
              >
                <img
                  alt={article.heroCaption ?? article.title}
                  decoding="async"
                  height={540}
                  src={`${assetPrefix}${article.heroImage}`}
                  width={900}
                />
                {article.heroCaption ? (
                  <figcaption>{article.heroCaption}</figcaption>
                ) : null}
              </figure>
            ) : null}

            {renderedHtml ? (
              <div
                className="baiten-clipping-prose"
                // biome-ignore lint/security/noDangerouslySetInnerHtml: サニタイズ済みMarkdown HTMLを表示
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />
            ) : (
              <div className="baiten-clipping-prose">
                <p>{article.body}</p>
              </div>
            )}
          </article>
        </div>

        <footer className="baiten-clipping-footer">
          <span className="baiten-clipping-footer__hint">
            写真・表・コードをクリックすると拡大表示できます
          </span>
          <button
            className="baiten-clipping-back"
            onClick={onClose}
            type="button"
          >
            {isMagazine ? "誌面へ戻る" : "紙面へ戻る"}
          </button>
        </footer>

        {!isMagazine ? (
          <div
            aria-hidden="true"
            className="baiten-clipping-sheet__edge-bottom"
          />
        ) : null}
      </div>
    </div>
  );
}

function rewriteClippingImgs(html: string, basePrefix: string): string {
  return html.replace(
    /(<img\s+[^>]*src=")(?!https?:\/\/|data:|\/)([^"]+)(")/gi,
    (_m, before: string, src: string, after: string) =>
      `${before}${basePrefix}${src.replace(/^\.\//, "")}${after}`
  );
}

function formatJapaneseDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
}
