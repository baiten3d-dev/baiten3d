import { composePublication } from "../domain/layout";
import type {
  Article,
  ArticleRoute,
  ComposedPublication,
  ComposedSite,
  PublicationConfig,
  SiteEntryView,
} from "../domain/types";

export interface PublicationSource {
  readonly config: PublicationConfig;
  readonly articles: readonly Article[];
}

export interface ComposeSiteOptions {
  readonly entryViewOverride?: SiteEntryView;
}

/**
 * 複数の媒体ソースからサイト全体（入口ビュー・紙面・SEO固定URL）を組み立てる。
 *
 * 既定では媒体が複数なら駅売店（stand）、1媒体のみなら一面（front-page）を入口にする。
 */
export function composeSite(
  sources: readonly PublicationSource[],
  options: ComposeSiteOptions = {}
): ComposedSite {
  const publications = sources.map((source) =>
    composePublication(source.config, source.articles)
  );
  const entryView =
    options.entryViewOverride ??
    (publications.length === 1 ? "front-page" : "stand");
  const routes = buildArticleRoutes(publications);

  return {
    entryView,
    defaultPublicationId: publications[0]?.config.id ?? null,
    publications,
    routes,
  };
}

function buildArticleRoutes(
  publications: readonly ComposedPublication[]
): ArticleRoute[] {
  const routes: ArticleRoute[] = [];
  for (const publication of publications) {
    for (const sheet of publication.sheets) {
      for (const block of sheet.blocks) {
        const canonicalPath = `/${publication.config.id}/${block.article.slug}/`;
        routes.push({
          publicationId: publication.config.id,
          articleSlug: block.article.slug,
          path: canonicalPath,
          canonicalPath,
          editionKind: "regular",
          page: sheet.page,
        });
      }
    }
  }
  return routes;
}
