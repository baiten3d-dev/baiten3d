import type {
  Article,
  ArticleRoute,
  ComposedEdition,
  ComposedPublication,
  ComposedSheet,
  ComposedSite,
  EditionRoute,
  PlacedBlock,
  PublicationConfig,
  ReadingDirection,
  SiteEntryView,
  SiteNavigationConfig,
  WritingMode,
} from "./types";

export interface SiteMetaPayload {
  readonly title: string;
  readonly description?: string;
  readonly siteUrl?: string | null;
  readonly entryView: SiteEntryView;
  readonly entryZoomAnimation?: boolean | "subtle";
  readonly defaultPublicationId: string | null;
  readonly navigation?: SiteNavigationConfig;
  readonly routes: readonly ArticleRoute[];
  readonly editionRoutes: readonly EditionRoute[];
}

export interface CompactArticleSliceOverride {
  readonly title?: string;
  readonly subtitle?: string | null;
  readonly heroImage?: string | null;
  readonly heroCaption?: string | null;
  readonly body?: string;
  readonly bodyHtml?: string;
}

export interface CompactPlacedBlock extends Omit<PlacedBlock, "article"> {
  readonly articleSlug: string;
  /** `paginateBy: "h2"` 等で同一 slug の記事が複数ページへ分割された際のページ固有差分 */
  readonly articleOverride?: CompactArticleSliceOverride;
}

export interface CompactSheet extends Omit<ComposedSheet, "blocks"> {
  readonly blocks: readonly CompactPlacedBlock[];
}

export interface CompactEdition
  extends Omit<ComposedEdition, "sheets" | "leadArticle"> {
  readonly leadArticleSlug: string | null;
  readonly sheets: readonly CompactSheet[];
}

export interface CompactPublicationPayload {
  readonly siteMeta: SiteMetaPayload;
  readonly config: PublicationConfig;
  readonly writingMode: WritingMode;
  readonly readingDirection: ReadingDirection;
  readonly articles: Readonly<Record<string, Article>>;
  readonly allArticleSlugs: readonly string[];
  readonly editions: readonly CompactEdition[];
  readonly latestEditionId: string | null;
}

export interface KioskSitePayload extends ComposedSite {
  readonly siteUrl?: string | null;
  readonly entryZoomAnimation?: boolean | "subtle";
}

const KIOSK_LEAD_BODY_PREVIEW_CHARS = 260;

function stripConfigLayoutSpecs(config: PublicationConfig): PublicationConfig {
  const { sheets: _sheets, editions: _editions, ...rest } = config;
  return rest;
}

function toKioskArticleSummary(
  article: Article,
  includeBodyPreview: boolean
): Article {
  return {
    slug: article.slug,
    file: article.file,
    title: article.title,
    ...(article.subtitle ? { subtitle: article.subtitle } : {}),
    ...(article.kicker ? { kicker: article.kicker } : {}),
    ...(article.author ? { author: article.author } : {}),
    publishedAt: article.publishedAt,
    summary: article.summary,
    body: includeBodyPreview
      ? article.body.slice(0, KIOSK_LEAD_BODY_PREVIEW_CHARS)
      : "",
    ...(article.heroImage ? { heroImage: article.heroImage } : {}),
    ...(article.heroCaption ? { heroCaption: article.heroCaption } : {}),
    ...(article.editionId ? { editionId: article.editionId } : {}),
    ...(article.editionKind ? { editionKind: article.editionKind } : {}),
    ...(article.tags && article.tags.length > 0 ? { tags: article.tags } : {}),
  };
}

function toKioskEditionSummary(edition: ComposedEdition): ComposedEdition {
  return {
    id: edition.id,
    kind: edition.kind,
    ...(edition.number !== undefined ? { number: edition.number } : {}),
    label: edition.label,
    title: edition.title,
    publishedAt: edition.publishedAt,
    ...(edition.displayOnRack !== undefined
      ? { displayOnRack: edition.displayOnRack }
      : {}),
    sheets: [],
    leadArticle: edition.leadArticle
      ? toKioskArticleSummary(edition.leadArticle, true)
      : null,
    articleCount: edition.articleCount,
  };
}

/**
 * 売店トップページ（`/`）の初回描画＋全紙横断検索に必要な最小限の軽量ペイロードへ圧縮する。
 * 記事本文HTML・図表・過去号紙面を除外することで転送サイズを約98%削減する。
 */
export function encodeKioskSitePayload(
  site: ComposedSite,
  options?: {
    readonly siteUrl?: string | null;
    readonly entryZoomAnimation?: boolean | "subtle";
  }
): KioskSitePayload {
  const publications: ComposedPublication[] = site.publications.map((pub) => {
    const latestLeadSlug = pub.latestEdition?.leadArticle?.slug;
    const editions = pub.editions.map((ed) => toKioskEditionSummary(ed));
    const latestEdition = pub.latestEdition
      ? (editions.find((e) => e.id === pub.latestEdition?.id) ??
        toKioskEditionSummary(pub.latestEdition))
      : null;
    return {
      config: stripConfigLayoutSpecs(pub.config),
      writingMode: pub.writingMode,
      readingDirection: pub.readingDirection,
      editions,
      latestEdition,
      allArticles: pub.allArticles.map((article, idx) =>
        toKioskArticleSummary(
          article,
          idx === 0 || article.slug === latestLeadSlug
        )
      ),
      sheets: [],
    };
  });

  return {
    title: site.title,
    ...(site.description ? { description: site.description } : {}),
    siteUrl: options?.siteUrl ?? null,
    entryView: site.entryView,
    entryZoomAnimation: options?.entryZoomAnimation ?? false,
    defaultPublicationId: site.defaultPublicationId,
    ...(site.navigation ? { navigation: site.navigation } : {}),
    publications,
    routes: site.routes,
    editionRoutes: site.editionRoutes,
  };
}

function diffArticleSlice(
  base: Article,
  slice: Article
): CompactArticleSliceOverride | undefined {
  let hasDiff = false;
  const override: {
    title?: string;
    subtitle?: string | null;
    heroImage?: string | null;
    heroCaption?: string | null;
    body?: string;
    bodyHtml?: string;
  } = {};

  if (slice.title !== base.title) {
    override.title = slice.title;
    hasDiff = true;
  }
  if (slice.subtitle !== base.subtitle) {
    override.subtitle = slice.subtitle ?? null;
    hasDiff = true;
  }
  if (slice.heroImage !== base.heroImage) {
    override.heroImage = slice.heroImage ?? null;
    hasDiff = true;
  }
  if (slice.heroCaption !== base.heroCaption) {
    override.heroCaption = slice.heroCaption ?? null;
    hasDiff = true;
  }
  if (slice.body !== base.body) {
    override.body = slice.body;
    hasDiff = true;
  }
  if (slice.bodyHtml !== base.bodyHtml) {
    override.bodyHtml = slice.bodyHtml;
    hasDiff = true;
  }

  return hasDiff ? override : undefined;
}

function applyArticleSliceOverride(
  base: Article,
  override?: CompactArticleSliceOverride
): Article {
  if (!override) return base;
  return {
    ...base,
    ...(override.title !== undefined ? { title: override.title } : {}),
    ...(override.subtitle !== undefined
      ? { subtitle: override.subtitle ?? undefined }
      : {}),
    ...(override.heroImage !== undefined
      ? { heroImage: override.heroImage ?? undefined }
      : {}),
    ...(override.heroCaption !== undefined
      ? { heroCaption: override.heroCaption ?? undefined }
      : {}),
    ...(override.body !== undefined ? { body: override.body } : {}),
    ...(override.bodyHtml !== undefined ? { bodyHtml: override.bodyHtml } : {}),
  };
}

/**
 * 単一媒体の紙面・全号・全記事データを記事辞書で重複排除した軽量ペイロードへ変換する。
 */
export function encodeCompactPublicationPayload(
  site: ComposedSite,
  pub: ComposedPublication,
  options?: {
    readonly siteUrl?: string | null;
    readonly entryZoomAnimation?: boolean | "subtle";
  }
): CompactPublicationPayload {
  const articles: Record<string, Article> = {};
  const registerArticle = (article: Article): string => {
    if (!articles[article.slug]) {
      articles[article.slug] = article;
    }
    return article.slug;
  };

  const allArticleSlugs = pub.allArticles.map((article) =>
    registerArticle(article)
  );

  const editions: CompactEdition[] = pub.editions.map((edition) => {
    const leadArticleSlug = edition.leadArticle
      ? registerArticle(edition.leadArticle)
      : null;
    const sheets: CompactSheet[] = edition.sheets.map((sheet) => ({
      page: sheet.page,
      template: sheet.template,
      ...(sheet.sectionLabel ? { sectionLabel: sheet.sectionLabel } : {}),
      ...(sheet.columns !== undefined ? { columns: sheet.columns } : {}),
      ...(sheet.rows !== undefined ? { rows: sheet.rows } : {}),
      blocks: sheet.blocks.map((block) => {
        const { article, ...rest } = block;
        const articleSlug = registerArticle(article);
        const baseArticle = articles[articleSlug];
        const articleOverride = baseArticle
          ? diffArticleSlice(baseArticle, article)
          : undefined;
        return {
          ...rest,
          articleSlug,
          ...(articleOverride ? { articleOverride } : {}),
        };
      }),
    }));

    return {
      id: edition.id,
      kind: edition.kind,
      ...(edition.number !== undefined ? { number: edition.number } : {}),
      label: edition.label,
      title: edition.title,
      publishedAt: edition.publishedAt,
      ...(edition.displayOnRack !== undefined
        ? { displayOnRack: edition.displayOnRack }
        : {}),
      leadArticleSlug,
      sheets,
      articleCount: edition.articleCount,
    };
  });

  return {
    siteMeta: {
      title: site.title,
      ...(site.description ? { description: site.description } : {}),
      siteUrl: options?.siteUrl ?? null,
      entryView: site.entryView,
      entryZoomAnimation: options?.entryZoomAnimation ?? false,
      defaultPublicationId: site.defaultPublicationId,
      ...(site.navigation ? { navigation: site.navigation } : {}),
      routes: site.routes.filter((r) => r.publicationId === pub.config.id),
      editionRoutes: site.editionRoutes.filter(
        (r) => r.publicationId === pub.config.id
      ),
    },
    config: stripConfigLayoutSpecs(pub.config),
    writingMode: pub.writingMode,
    readingDirection: pub.readingDirection,
    articles,
    allArticleSlugs,
    editions,
    latestEditionId: pub.latestEdition?.id ?? null,
  };
}

/**
 * 重複排除された単一媒体ペイロードを `ComposedPublication` へ復元する。
 */
export function decodeCompactPublicationPayload(
  payload: CompactPublicationPayload
): {
  readonly siteMeta: SiteMetaPayload;
  readonly publication: ComposedPublication;
} {
  const { articles } = payload;

  const editions: ComposedEdition[] = payload.editions.map((edition) => {
    const sheets: ComposedSheet[] = edition.sheets.map((sheet) => ({
      page: sheet.page,
      template: sheet.template,
      ...(sheet.sectionLabel ? { sectionLabel: sheet.sectionLabel } : {}),
      ...(sheet.columns !== undefined ? { columns: sheet.columns } : {}),
      ...(sheet.rows !== undefined ? { rows: sheet.rows } : {}),
      blocks: sheet.blocks
        .map((block): PlacedBlock | null => {
          const baseArticle = articles[block.articleSlug];
          if (!baseArticle) return null;
          const { articleSlug: _slug, articleOverride, ...rest } = block;
          return {
            ...rest,
            article: applyArticleSliceOverride(baseArticle, articleOverride),
          };
        })
        .filter((b): b is PlacedBlock => b !== null),
    }));

    return {
      id: edition.id,
      kind: edition.kind,
      ...(edition.number !== undefined ? { number: edition.number } : {}),
      label: edition.label,
      title: edition.title,
      publishedAt: edition.publishedAt,
      ...(edition.displayOnRack !== undefined
        ? { displayOnRack: edition.displayOnRack }
        : {}),
      sheets,
      leadArticle: edition.leadArticleSlug
        ? (articles[edition.leadArticleSlug] ?? null)
        : null,
      articleCount: edition.articleCount,
    };
  });

  const latestEdition =
    (payload.latestEditionId
      ? editions.find((e) => e.id === payload.latestEditionId)
      : undefined) ??
    editions[0] ??
    null;

  const allArticles = payload.allArticleSlugs
    .map((slug) => articles[slug])
    .filter((a): a is Article => Boolean(a));

  return {
    siteMeta: payload.siteMeta,
    publication: {
      config: payload.config,
      writingMode: payload.writingMode,
      readingDirection: payload.readingDirection,
      editions,
      latestEdition,
      allArticles,
      sheets: latestEdition?.sheets ?? [],
    },
  };
}
