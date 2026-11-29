import { Scissors, X } from "lucide-react";
import {
  type CSSProperties,
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  useMemo,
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
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";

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
  const [verticalMode, setVerticalMode] = useState(false);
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

  return (
    <div
      aria-label={`${article.title} — 新聞切り抜き`}
      aria-modal="true"
      className="baiten-clipping-backdrop"
      dir="ltr"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      role="dialog"
    >
      <div
        className={`baiten-clipping-sheet${verticalMode ? " is-vertical" : ""}`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        role="document"
        style={
          {
            ...styleVars,
            backgroundImage: `url(${newsprintTileUrl})`,
          } as CSSProperties
        }
      >
        <div aria-hidden="true" className="baiten-clipping-sheet__edge-top" />

        <header className="baiten-clipping-header">
          <div className="baiten-clipping-header__meta">
            <span className="baiten-clipping-stamp">
              <Scissors aria-hidden="true" size={13} />
              <span>新聞切り抜き</span>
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
              aria-label="切り抜きの組方向"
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
              aria-label="切り抜きを閉じる"
              className="baiten-clipping-close"
              onClick={onClose}
              type="button"
            >
              <X aria-hidden="true" size={18} />
            </button>
          </div>
        </header>

        <div className="baiten-clipping-body">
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
            紙面へ戻る
          </button>
        </footer>

        <div
          aria-hidden="true"
          className="baiten-clipping-sheet__edge-bottom"
        />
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
