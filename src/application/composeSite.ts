import { composePublication } from "../domain/layout";
import type {
  Article,
  ArticleRoute,
  ComposedPublication,
  ComposedSite,
  EditionRoute,
  PublicationConfig,
  SiteEntryView,
  SiteNavigationConfig,
} from "../domain/types";

export interface PublicationSource {
  readonly config: PublicationConfig;
  readonly articles: readonly Article[];
}

export interface ComposeSiteOptions {
  readonly title?: string;
  readonly description?: string;
  readonly entryViewOverride?: SiteEntryView;
  readonly navigation?: SiteNavigationConfig;
}

/**
 * 複数の媒体ソースからサイト全体（入口ビュー・全号紙面・永久不変SEO URL）を組み立てる。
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
  const editionRoutes = buildEditionRoutes(publications);

  return {
    title: options.title ?? "本日の新聞",
    description: options.description,
    entryView,
    defaultPublicationId: publications[0]?.config.id ?? null,
    navigation: options.navigation,
    publications,
    routes,
    editionRoutes,
  };
}

function buildArticleRoutes(
  publications: readonly ComposedPublication[]
): ArticleRoute[] {
  const routes: ArticleRoute[] = [];
  const seenPaths = new Set<string>();

  for (const publication of publications) {
    for (const edition of publication.editions) {
      for (const sheet of edition.sheets) {
        for (const block of sheet.blocks) {
          const canonicalPath = `/${publication.config.id}/${block.article.slug}/`;
          if (seenPaths.has(canonicalPath)) continue;
          seenPaths.add(canonicalPath);

          routes.push({
            publicationId: publication.config.id,
            articleSlug: block.article.slug,
            path: canonicalPath,
            canonicalPath,
            editionId: edition.id,
            editionKind: edition.kind,
            page: sheet.page,
          });
        }
      }
    }
  }
  return routes;
}

function buildEditionRoutes(
  publications: readonly ComposedPublication[]
): EditionRoute[] {
  const routes: EditionRoute[] = [];
  for (const publication of publications) {
    for (const edition of publication.editions) {
      routes.push({
        publicationId: publication.config.id,
        editionId: edition.id,
        editionKind: edition.kind,
        path: `/${publication.config.id}/editions/${edition.id}/`,
      });
    }
  }
  return routes;
}
