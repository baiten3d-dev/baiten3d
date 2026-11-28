import { type JSX, useState } from "react";
import type { ComposedPublication, PlacedBlock } from "../../domain/types";

export interface NewspaperViewerProps {
  readonly publication: ComposedPublication;
  readonly initialArticleSlug?: string;
}

/**
 * Baiten3D の新聞ビューアコンポーネント（Walking Skeleton）。
 *
 * 完全縦書き・右開きの紙面俯瞰と、記事クリックによる記事フォーカス拡大の
 * 基本状態遷移を提供する。
 */
export function NewspaperViewer({
  publication,
  initialArticleSlug,
}: NewspaperViewerProps): JSX.Element {
  const [focusedSlug, setFocusedSlug] = useState<string | null>(
    initialArticleSlug ?? null
  );

  const focusedBlock = findBlockBySlug(publication, focusedSlug);
  const firstSheet = publication.sheets[0];

  return (
    <section
      aria-label={publication.config.title}
      className="baiten-viewer"
      data-scene={publication.config.scene}
      data-theme={publication.config.theme}
      data-writing-mode={publication.writingMode}
      dir={publication.readingDirection}
    >
      <header className="baiten-topbar">
        <h1>{publication.config.title}</h1>
        {focusedBlock ? (
          <button onClick={() => setFocusedSlug(null)} type="button">
            紙面全体へ戻る
          </button>
        ) : null}
      </header>

      {focusedBlock ? (
        <article
          aria-label={focusedBlock.article.title}
          className="baiten-article-focus"
          data-mode="article-focus"
        >
          <h2>{focusedBlock.article.title}</h2>
          <p>{focusedBlock.article.body}</p>
        </article>
      ) : (
        <div className="baiten-spread" data-mode="overview">
          {(firstSheet?.blocks ?? []).map((block) => (
            <article
              className="baiten-block"
              data-col-span={block.colSpan}
              data-role={block.role}
              data-row-span={block.rowSpan}
              key={block.article.slug}
            >
              <button
                onClick={() => setFocusedSlug(block.article.slug)}
                type="button"
              >
                <h2>{block.article.title}</h2>
                <p>{block.article.summary}</p>
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function findBlockBySlug(
  publication: ComposedPublication,
  slug: string | null
): PlacedBlock | null {
  if (!slug) return null;
  for (const sheet of publication.sheets) {
    for (const block of sheet.blocks) {
      if (block.article.slug === slug) return block;
    }
  }
  return null;
}
