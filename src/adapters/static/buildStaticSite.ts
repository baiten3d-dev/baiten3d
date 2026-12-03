import {
  access,
  copyFile,
  cp,
  mkdir,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import {
  encodeCompactPublicationPayload,
  encodeKioskSitePayload,
} from "../../domain/siteDataCodec";
import type {
  Article,
  ArticleRoute,
  ComposedEdition,
  ComposedPublication,
  ComposedSite,
  EditionKind,
} from "../../domain/types";
import {
  loadArticlesDirectory,
  loadBaitenConfig,
} from "../fs/loadArticlesDirectory";
import { readHeadFile } from "../fs/readHeadFile";

export interface BuildStaticSiteOptions {
  readonly projectDir: string;
  readonly articlesDir?: string;
  readonly outDir?: string;
  readonly siteUrl?: string;
  readonly title?: string;
  readonly description?: string;
  readonly headFile?: string;
  /** ライブプレビュー（serve）時は解析タグ発火を避けるため headFile をスキップする */
  readonly skipHeadFile?: boolean;
  readonly runtimeDistDir?: string;
  readonly liveReload?: boolean;
}

export interface SearchIndexEntry {
  readonly publicationId: string;
  readonly publicationTitle: string;
  readonly category: string;
  readonly slug: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly summary: string;
  readonly publishedAt: string;
  readonly editionId: string;
  readonly editionKind: EditionKind;
  readonly editionLabel: string;
  readonly path: string;
  readonly tags: readonly string[];
}

export interface BuildStaticSiteResult {
  readonly outDir: string;
  readonly site: ComposedSite;
  readonly htmlFileCount: number;
  readonly assetCount: number;
  readonly searchEntryCount: number;
}

interface RuntimeAssets {
  readonly scripts: readonly string[];
  readonly styles: readonly string[];
  readonly kioskBg?: string;
  readonly foldedPlate?: string;
  readonly morningBg?: string;
  readonly spreadPlate?: string;
  readonly mobileSheetPlate?: string;
}

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#18191D"/><rect x="11" y="10" width="42" height="44" rx="3" fill="#EFECE4"/><line x1="17" y1="18" x2="47" y2="18" stroke="#1C1B19" stroke-width="2.5"/><line x1="17" y1="22" x2="47" y2="22" stroke="#1C1B19" stroke-width="1"/><rect x="35" y="27" width="12" height="21" fill="#1C1B19"/><line x1="17" y1="29" x2="31" y2="29" stroke="#1C1B19" stroke-width="2"/><line x1="17" y1="36" x2="31" y2="36" stroke="#1C1B19" stroke-width="1.5"/><line x1="17" y1="43" x2="31" y2="43" stroke="#1C1B19" stroke-width="1.5"/></svg>`;

/**
 * Markdown 記事ディレクトリと `baiten.yml` から、SEO 最適化された静的サイト一式を出力する。
 */
export async function buildStaticSite(
  options: BuildStaticSiteOptions
): Promise<BuildStaticSiteResult> {
  const projectDir = resolve(options.projectDir);
  const config = await loadBaitenConfig(projectDir);
  const articlesDir = resolve(
    projectDir,
    options.articlesDir ?? config.articlesDir ?? "articles"
  );
  const outDir = resolve(projectDir, options.outDir ?? config.outDir ?? "dist");
  const siteUrl = normalizeSiteUrl(options.siteUrl ?? config.siteUrl);

  const { site, assets } = await loadArticlesDirectory(articlesDir, {
    title: options.title ?? config.title ?? "本日の新聞",
    description: options.description ?? config.description,
    entryViewOverride: config.entryView,
    navigation: config.navigation,
  });

  for (const pub of site.publications) {
    for (const warning of pub.layoutWarnings ?? []) {
      console.warn(`[baiten3d layout warning] ${warning.message}`);
    }
  }

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const runtimeAssets = await copySiteRuntimeIfPresent(
    options.runtimeDistDir,
    outDir
  );

  for (const asset of assets) {
    const dest = join(outDir, asset.publicationId, asset.relativePath);
    await mkdir(dirname(dest), { recursive: true });
    await copyFile(asset.absolutePath, dest);
  }

  await writeFile(join(outDir, "favicon.svg"), FAVICON_SVG, "utf8");

  const searchIndex = buildSearchIndex(site);
  await writeFile(
    join(outDir, "search-index.json"),
    JSON.stringify(searchIndex),
    "utf8"
  );
  const kioskPayload = encodeKioskSitePayload(site, {
    siteUrl: siteUrl ?? null,
    entryZoomAnimation: config.entryZoomAnimation ?? false,
  });
  await writeFile(
    join(outDir, "kiosk-data.json"),
    JSON.stringify(kioskPayload),
    "utf8"
  );
  for (const pub of site.publications) {
    const pubPayload = encodeCompactPublicationPayload(site, pub, {
      siteUrl: siteUrl ?? null,
      entryZoomAnimation: config.entryZoomAnimation ?? false,
    });
    const pubDataPath = join(outDir, pub.config.id, "pub-data.json");
    await mkdir(dirname(pubDataPath), { recursive: true });
    await writeFile(pubDataPath, JSON.stringify(pubPayload), "utf8");
  }

  const headMarkup = options.skipHeadFile
    ? ""
    : await readHeadFile(projectDir, options.headFile ?? config.headFile);

  const writtenRoutes: string[] = [];
  const ctx: RenderContext = {
    site,
    siteUrl,
    runtimeAssets,
    headMarkup,
    liveReload: Boolean(options.liveReload),
  };

  // 1. トップページ (/)
  const rootHtml =
    site.entryView === "front-page" && site.publications[0]
      ? renderPublicationLatestPage(ctx, site.publications[0], "/")
      : renderStandHomePage(ctx);
  await writeHtmlRoute(outDir, "/", rootHtml);
  writtenRoutes.push("/");

  // 2. 各新聞社の最新号・全記事アーカイブ・各号・個別記事
  for (const pub of site.publications) {
    const pubPath = `/${pub.config.id}/`;
    await writeHtmlRoute(
      outDir,
      pubPath,
      renderPublicationLatestPage(ctx, pub, pubPath)
    );
    writtenRoutes.push(pubPath);

    const archivePath = `/${pub.config.id}/archive/`;
    await writeHtmlRoute(
      outDir,
      archivePath,
      renderArchivePage(ctx, pub, archivePath)
    );
    writtenRoutes.push(archivePath);

    for (const edition of pub.editions) {
      const editionPath = `/${pub.config.id}/editions/${edition.id}/`;
      const isSameAsLatest = pub.latestEdition?.id === edition.id;
      await writeHtmlRoute(
        outDir,
        editionPath,
        renderEditionPage(
          ctx,
          pub,
          edition,
          editionPath,
          false,
          isSameAsLatest ? pubPath : undefined
        )
      );
      // 最新号と同一内容の /editions/{latestId}/ は HTML 自体は永久URLとして生成しつつ、
      // sitemap.xml での重複インデックスは避ける（canonical も /{pub}/ へ統一）
      if (!isSameAsLatest) {
        writtenRoutes.push(editionPath);
      }
    }

    const articleRouteMap = new Map<string, ArticleRoute>();
    for (const route of site.routes) {
      if (route.publicationId === pub.config.id) {
        articleRouteMap.set(route.articleSlug, route);
      }
    }

    for (const article of pub.allArticles) {
      const route = articleRouteMap.get(article.slug);
      if (!route) continue;
      const edition =
        pub.editions.find((e) => e.id === route.editionId) ?? pub.latestEdition;
      const html = renderArticlePage(ctx, pub, edition, article, route);
      await writeHtmlRoute(outDir, route.canonicalPath, html);
      writtenRoutes.push(route.canonicalPath);
    }
  }

  // 3. sitemap.xml
  if (siteUrl) {
    const sitemap = buildSitemapXml(siteUrl, writtenRoutes);
    await writeFile(join(outDir, "sitemap.xml"), sitemap, "utf8");
  }

  return {
    outDir,
    site,
    htmlFileCount: writtenRoutes.length,
    assetCount: assets.length,
    searchEntryCount: searchIndex.length,
  };
}

interface RenderContext {
  readonly site: ComposedSite;
  readonly siteUrl?: string;
  readonly runtimeAssets: RuntimeAssets;
  readonly headMarkup: string;
  readonly liveReload: boolean;
}

function renderStandHomePage(ctx: RenderContext): string {
  const { site } = ctx;
  const items = site.publications
    .map((pub) => {
      const lead = pub.latestEdition?.leadArticle;
      return `<article class="baiten-ssr-pub" data-pub="${escapeHtml(pub.config.id)}" data-theme="${escapeHtml(pub.config.theme)}">
  <a href="./${escapeHtml(pub.config.id)}/">
    <span class="baiten-ssr-category">${escapeHtml(pub.config.category)}</span>
    <h2>${escapeHtml(pub.config.title)}</h2>
    ${lead ? `<p class="baiten-ssr-headline">${escapeHtml(lead.title)}</p>` : ""}
  </a>
  <p class="baiten-ssr-archive-link"><a href="./${escapeHtml(pub.config.id)}/archive/">全記事アーカイブ</a></p>
</article>`;
    })
    .join("\n");

  const nav = site.navigation;
  const ssrNavLinks = [
    ...(nav?.parentLink ? [nav.parentLink] : []),
    ...(nav?.headerLinks ?? []),
  ];
  const ssrNavHtml =
    ssrNavLinks.length > 0
      ? `<nav class="baiten-ssr-nav">${ssrNavLinks
          .map(
            (l) => `<a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`
          )
          .join(" ")}</nav>`
      : "";
  const ssrFooterHtml =
    nav?.footer?.text || (nav?.footer?.links?.length ?? 0) > 0
      ? `<footer class="baiten-ssr-footer">${nav?.footer?.text ? `<p>${escapeHtml(nav.footer.text)}</p>` : ""}${(nav?.footer?.links?.length ?? 0) > 0 ? `<nav>${(nav?.footer?.links ?? []).map((l) => `<a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`).join(" ")}</nav>` : ""}</footer>`
      : "";

  const jsonLd = buildWebSiteJsonLd(ctx);
  const body = `<main class="baiten-ssr-stand">
  <header>
    ${ssrNavHtml}
    <h1>${escapeHtml(site.title)}</h1>
    ${site.description ? `<p>${escapeHtml(site.description)}</p>` : ""}
  </header>
  <section class="baiten-ssr-rack" aria-label="本日の新聞一覧">
    ${items}
  </section>
  ${ssrFooterHtml}
</main>`;

  return wrapDocument(ctx, {
    title: site.title,
    description: site.description ?? `${site.title} — 3D新聞・売店アーカイブ`,
    routePath: "/",
    ogType: "website",
    jsonLd: [jsonLd],
    initialView: { kind: "stand" },
    body,
  });
}

function renderPublicationLatestPage(
  ctx: RenderContext,
  pub: ComposedPublication,
  routePath: string
): string {
  const edition = pub.latestEdition;
  if (!edition) {
    return renderArchivePage(ctx, pub, routePath);
  }
  return renderEditionPage(ctx, pub, edition, routePath, true);
}

function renderEditionPage(
  ctx: RenderContext,
  pub: ComposedPublication,
  edition: ComposedEdition,
  routePath: string,
  isLatest = false,
  canonicalOverride?: string
): string {
  const prefix = relativeRootPrefix(routePath);
  // 最新号・過去号は重複インデックス防止のため見出しと冒頭抜粋＋個別記事リンクのみ出力する
  // 同一 slug が paginateBy: h2 等で複数ページへ分割されている場合、2ページ目以降は ?p=N 付きで直接着地させる
  const seenArticleSlugs = new Set<string>();
  const sheetHtml = edition.sheets
    .map((sheet) => {
      const blocks = sheet.blocks
        .map((block) => {
          const isContinuation = seenArticleSlugs.has(block.article.slug);
          seenArticleSlugs.add(block.article.slug);
          const articleHref = isContinuation
            ? `${prefix}${pub.config.id}/${block.article.slug}/?p=${sheet.page}`
            : `${prefix}${pub.config.id}/${block.article.slug}/`;
          const img = block.article.heroImage
            ? `<img src="${prefix}${escapeHtml(pub.config.id)}/${escapeHtml(block.article.heroImage)}" alt="${escapeHtml(block.article.heroCaption ?? block.article.title)}" loading="lazy" width="640" height="480">`
            : "";
          return `<article class="baiten-ssr-block" data-role="${escapeHtml(block.role)}" data-col-span="${block.colSpan}" data-row-span="${block.rowSpan}">
  <h3><a href="${escapeHtml(articleHref)}">${escapeHtml(block.article.title)}</a></h3>
  ${block.article.subtitle ? `<p class="baiten-ssr-subtitle">${escapeHtml(block.article.subtitle)}</p>` : ""}
  ${img}
  <p class="baiten-ssr-summary">${escapeHtml(block.article.summary)}</p>
</article>`;
        })
        .join("\n");
      return `<section class="baiten-ssr-sheet" aria-label="${sheet.page}面">
  <h2>${sheet.page}面</h2>
  ${blocks}
</section>`;
    })
    .join("\n");

  const editionNav = pub.editions
    .map(
      (ed) =>
        `<li><a href="${prefix}${escapeHtml(pub.config.id)}/editions/${escapeHtml(ed.id)}/">${escapeHtml(ed.label)} — ${escapeHtml(ed.title)} (${escapeHtml(ed.publishedAt)})</a></li>`
    )
    .join("\n");

  const pageTitle = isLatest
    ? `${pub.config.title} | ${ctx.site.title}`
    : `${pub.config.title} ${edition.label}（${edition.title}） | ${ctx.site.title}`;
  const description =
    pub.config.description ??
    edition.leadArticle?.summary ??
    `${pub.config.title}の紙面`;

  const body = `<main class="baiten-ssr-edition" data-pub="${escapeHtml(pub.config.id)}" data-theme="${escapeHtml(pub.config.theme)}" data-scene="${escapeHtml(pub.config.scene)}">
  <header>
    <nav aria-label="紙面ナビゲーション">
      <a href="${prefix}">売店へ戻る</a>
      <a href="${prefix}${escapeHtml(pub.config.id)}/archive/">全記事アーカイブ</a>
    </nav>
    <h1>${escapeHtml(pub.config.title)} — ${escapeHtml(edition.label)}</h1>
    <p><time datetime="${escapeHtml(edition.publishedAt)}">${escapeHtml(edition.publishedAt)}</time></p>
  </header>
  ${sheetHtml}
  <aside aria-label="バックナンバー">
    <h2>バックナンバー</h2>
    <ul>${editionNav}</ul>
  </aside>
</main>`;

  const canonicalRoutePath = canonicalOverride ?? routePath;
  return wrapDocument(ctx, {
    title: pageTitle,
    description,
    routePath,
    canonicalRoutePath,
    ogType: "website",
    ogImage: edition.leadArticle?.heroImage
      ? `${pub.config.id}/${edition.leadArticle.heroImage}`
      : undefined,
    jsonLd: [
      buildCollectionJsonLd(ctx, pageTitle, description, canonicalRoutePath),
    ],
    initialView: isLatest
      ? {
          kind: "edition",
          publicationId: pub.config.id,
        }
      : {
          kind: "edition",
          publicationId: pub.config.id,
          editionId: edition.id,
        },
    body,
  });
}

function renderArchivePage(
  ctx: RenderContext,
  pub: ComposedPublication,
  routePath: string
): string {
  const prefix = relativeRootPrefix(routePath);
  const routeBySlug = new Map(
    ctx.site.routes
      .filter((r) => r.publicationId === pub.config.id)
      .map((r) => [r.articleSlug, r])
  );
  const editionById = new Map(pub.editions.map((e) => [e.id, e]));

  const rows = pub.allArticles
    .map((article) => {
      const route = routeBySlug.get(article.slug);
      const edition = route ? editionById.get(route.editionId) : undefined;
      const badge = edition?.label ?? "通常号";
      return `<li data-edition-kind="${escapeHtml(edition?.kind ?? "regular")}">
  <time datetime="${escapeHtml(article.publishedAt)}">${escapeHtml(article.publishedAt)}</time>
  <span class="baiten-ssr-badge">${escapeHtml(badge)}</span>
  <a href="${prefix}${escapeHtml(pub.config.id)}/${escapeHtml(article.slug)}/">${escapeHtml(article.title)}</a>
</li>`;
    })
    .join("\n");

  const pageTitle = `全記事アーカイブ — ${pub.config.title} | ${ctx.site.title}`;
  const description = `${pub.config.title}の全${pub.allArticles.length}記事を掲載日・号種別で探せる記事索引アーカイブ`;

  const body = `<main class="baiten-ssr-archive" data-pub="${escapeHtml(pub.config.id)}">
  <header>
    <nav aria-label="アーカイブナビゲーション">
      <a href="${prefix}${escapeHtml(pub.config.id)}/">最新号へ戻る</a>
      <a href="${prefix}">駅売店へ</a>
    </nav>
    <h1>記事索引・全記事アーカイブ（${escapeHtml(pub.config.title)}）</h1>
    <p>全 ${pub.allArticles.length} 記事</p>
  </header>
  <ul class="baiten-ssr-archive-list">
    ${rows}
  </ul>
</main>`;

  return wrapDocument(ctx, {
    title: pageTitle,
    description,
    routePath,
    ogType: "website",
    jsonLd: [buildCollectionJsonLd(ctx, pageTitle, description, routePath)],
    initialView: {
      kind: "archive",
      publicationId: pub.config.id,
    },
    body,
  });
}

function renderArticlePage(
  ctx: RenderContext,
  pub: ComposedPublication,
  edition: ComposedEdition | null,
  article: Article,
  route: ArticleRoute
): string {
  const prefix = relativeRootPrefix(route.canonicalPath);
  const fixedBodyHtml = rewriteRelativeImgPaths(
    article.bodyHtml ?? `<p>${escapeHtml(article.body)}</p>`,
    `${prefix}${pub.config.id}/`
  );
  const heroHtml = article.heroImage
    ? `<figure class="baiten-figure baiten-figure--image"><img src="${prefix}${escapeHtml(pub.config.id)}/${escapeHtml(article.heroImage)}" alt="${escapeHtml(article.heroCaption ?? article.title)}" width="960" height="717">${article.heroCaption ? `<figcaption>${escapeHtml(article.heroCaption)}</figcaption>` : ""}</figure>`
    : "";

  const related = pub.allArticles
    .filter((other) => other.slug !== article.slug)
    .slice(0, 3)
    .map(
      (other) =>
        `<li><a href="${prefix}${escapeHtml(pub.config.id)}/${escapeHtml(other.slug)}/">${escapeHtml(other.title)}</a> <time datetime="${escapeHtml(other.publishedAt)}">${escapeHtml(other.publishedAt)}</time></li>`
    )
    .join("\n");

  const pageTitle = `${article.title} | ${pub.config.title}`;
  const description = article.summary || `${pub.config.title}の記事`;

  const body = `<main class="baiten-ssr-article" data-pub="${escapeHtml(pub.config.id)}" data-slug="${escapeHtml(article.slug)}" data-theme="${escapeHtml(pub.config.theme)}" data-scene="${escapeHtml(pub.config.scene)}">
  <nav aria-label="パンくずリスト">
    <ol>
      <li><a href="${prefix}">売店</a></li>
      <li><a href="${prefix}${escapeHtml(pub.config.id)}/">${escapeHtml(pub.config.title)}</a></li>
      <li aria-current="page">${escapeHtml(article.title)}</li>
    </ol>
  </nav>
  <article>
    <header>
      ${article.kicker ? `<p class="baiten-ssr-kicker">${escapeHtml(article.kicker)}</p>` : ""}
      <h1>${escapeHtml(article.title)}</h1>
      ${article.subtitle ? `<p class="baiten-ssr-subtitle">${escapeHtml(article.subtitle)}</p>` : ""}
      <p class="baiten-ssr-meta">
        ${article.author ? `<span>著者：${escapeHtml(article.author)}</span>` : ""}
        <time datetime="${escapeHtml(article.publishedAt)}">公開：${escapeHtml(article.publishedAt)}</time>
        ${article.updatedAt ? `<time datetime="${escapeHtml(article.updatedAt)}">更新：${escapeHtml(article.updatedAt)}</time>` : ""}
        ${edition ? `<span>${escapeHtml(edition.label)}</span>` : ""}
      </p>
    </header>
    ${heroHtml}
    <div class="baiten-ssr-body">${fixedBodyHtml}</div>
  </article>
  ${related ? `<aside aria-label="あわせて読む"><h2>あわせて読む</h2><ul>${related}</ul></aside>` : ""}
</main>`;

  const jsonLd = [
    buildNewsArticleJsonLd(ctx, pub, article, route),
    buildBreadcrumbJsonLd(ctx, pub, article, route),
  ];

  return wrapDocument(ctx, {
    title: pageTitle,
    description,
    routePath: route.canonicalPath,
    ogType: "article",
    ogImage: article.heroImage
      ? `${pub.config.id}/${article.heroImage}`
      : undefined,
    jsonLd,
    initialView: {
      kind: "article",
      publicationId: pub.config.id,
      editionId: route.editionId,
      articleSlug: article.slug,
      page: route.page,
    },
    body,
  });
}

interface DocumentOptions {
  readonly title: string;
  readonly description: string;
  readonly routePath: string;
  readonly canonicalRoutePath?: string;
  readonly ogType: "website" | "article";
  readonly ogImage?: string;
  readonly jsonLd: readonly Record<string, unknown>[];
  readonly initialView: Record<string, unknown>;
  readonly body: string;
}

function wrapDocument(ctx: RenderContext, doc: DocumentOptions): string {
  const prefix = relativeRootPrefix(doc.routePath);
  const canonicalPath = doc.canonicalRoutePath ?? doc.routePath;
  const canonicalUrl = ctx.siteUrl
    ? new URL(canonicalPath.replace(/^\//, ""), ctx.siteUrl).href
    : undefined;
  const ogImageUrl = doc.ogImage
    ? ctx.siteUrl
      ? new URL(doc.ogImage, ctx.siteUrl).href
      : `${prefix}${doc.ogImage}`
    : undefined;

  const metaTags = [
    `<meta charset="UTF-8">`,
    ctx.headMarkup.trim() ? ctx.headMarkup.trim() : "",
    `<meta name="viewport" content="width=device-width, initial-scale=1.0">`,
    `<title>${escapeHtml(doc.title)}</title>`,
    `<meta name="description" content="${escapeHtml(doc.description)}">`,
    `<meta name="baiten-root" content="${escapeHtml(prefix)}">`,
    `<link rel="icon" type="image/svg+xml" href="${prefix}favicon.svg">`,
    canonicalUrl
      ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`
      : "",
    `<meta property="og:type" content="${doc.ogType}">`,
    `<meta property="og:site_name" content="${escapeHtml(ctx.site.title)}">`,
    `<meta property="og:title" content="${escapeHtml(doc.title)}">`,
    `<meta property="og:description" content="${escapeHtml(doc.description)}">`,
    `<meta property="og:locale" content="ja_JP">`,
    canonicalUrl
      ? `<meta property="og:url" content="${escapeHtml(canonicalUrl)}">`
      : "",
    ogImageUrl
      ? `<meta property="og:image" content="${escapeHtml(ogImageUrl)}">`
      : "",
    `<meta name="twitter:card" content="${ogImageUrl ? "summary_large_image" : "summary"}">`,
    ...doc.jsonLd.map(
      (entry) =>
        `<script type="application/ld+json">${JSON.stringify(entry).replace(/</g, "\\u003c")}</script>`
    ),
    ...ctx.runtimeAssets.scripts.map(
      (src) => `<link rel="modulepreload" href="${prefix}${escapeHtml(src)}">`
    ),
    ctx.runtimeAssets.scripts.length > 0
      ? doc.initialView.kind === "stand" ||
        typeof doc.initialView.publicationId !== "string"
        ? `<link rel="preload" as="fetch" crossorigin="anonymous" href="${prefix}kiosk-data.json">`
        : `<link rel="preload" as="fetch" crossorigin="anonymous" href="${prefix}${escapeHtml(doc.initialView.publicationId)}/pub-data.json">`
      : "",
    doc.initialView.kind === "stand" && ctx.runtimeAssets.foldedPlate
      ? `<link rel="preload" as="image" fetchpriority="high" href="${prefix}${escapeHtml(ctx.runtimeAssets.foldedPlate)}">`
      : "",
    doc.initialView.kind === "stand" && ctx.runtimeAssets.kioskBg
      ? `<link rel="preload" as="image" href="${prefix}${escapeHtml(ctx.runtimeAssets.kioskBg)}">`
      : "",
    doc.initialView.kind !== "stand" && ctx.runtimeAssets.morningBg
      ? `<link rel="preload" as="image" href="${prefix}${escapeHtml(ctx.runtimeAssets.morningBg)}">`
      : "",
    doc.initialView.kind === "edition" && ctx.runtimeAssets.spreadPlate
      ? `<link rel="preload" as="image" media="(min-width: 768px)" fetchpriority="high" href="${prefix}${escapeHtml(ctx.runtimeAssets.spreadPlate)}">`
      : "",
    doc.initialView.kind === "edition" && ctx.runtimeAssets.mobileSheetPlate
      ? `<link rel="preload" as="image" media="(max-width: 767px)" fetchpriority="high" href="${prefix}${escapeHtml(ctx.runtimeAssets.mobileSheetPlate)}">`
      : "",
    ctx.runtimeAssets.styles.length > 0
      ? ctx.runtimeAssets.styles
          .map(
            (href) =>
              `<link rel="stylesheet" href="${prefix}${escapeHtml(href)}">`
          )
          .join("\n  ")
      : "",
  ]
    .filter(Boolean)
    .join("\n  ");

  const initialPayload = JSON.stringify(doc.initialView).replace(
    /</g,
    "\\u003c"
  );
  const scripts = ctx.runtimeAssets.scripts
    .map(
      (src) =>
        `<script type="module" src="${prefix}${escapeHtml(src)}"></script>`
    )
    .join("\n  ");
  const bootGuardScript =
    ctx.runtimeAssets.scripts.length > 0
      ? `<script>document.documentElement.classList.add("baiten-js-booting");window.__baitenBootTimer=setTimeout(function(){document.documentElement.classList.remove("baiten-js-booting");},3000);</script>`
      : "";
  const reloadScript = ctx.liveReload
    ? `<script>new EventSource('/__baiten_reload').onmessage=()=>location.reload();</script>`
    : "";

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  ${metaTags}
  <style>html,body{margin:0;padding:0;background:#141518;color:#efece4;}#baiten-root>main[class^="baiten-ssr-"]{max-width:56rem;margin:0 auto;padding:2rem 1.25rem;color:#efece4;font-family:"Hiragino Mincho ProN","Yu Mincho",serif;line-height:1.85;}#baiten-root>main[class^="baiten-ssr-"] a{color:#e6d7b9;}#baiten-root>main[class^="baiten-ssr-"] img{max-width:100%;height:auto;}#baiten-root>main[class^="baiten-ssr-"] .baiten-figure{margin:1.25rem 0;padding:1rem;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.16);overflow-x:auto;}html.baiten-js-booting #baiten-root>main[class^="baiten-ssr-"]{opacity:0;pointer-events:none;}</style>
  ${bootGuardScript}
</head>
<body>
  <div id="baiten-root" data-initial-view="${escapeHtml(initialPayload)}">
    ${doc.body}
  </div>
  ${scripts}
  ${reloadScript}
</body>
</html>
`;
}

function buildNewsArticleJsonLd(
  ctx: RenderContext,
  pub: ComposedPublication,
  article: Article,
  route: ArticleRoute
): Record<string, unknown> {
  const url = ctx.siteUrl
    ? new URL(route.canonicalPath.replace(/^\//, ""), ctx.siteUrl).href
    : route.canonicalPath;
  const image =
    article.heroImage && ctx.siteUrl
      ? new URL(`${pub.config.id}/${article.heroImage}`, ctx.siteUrl).href
      : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.summary,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt ?? article.publishedAt,
    inLanguage: "ja",
    mainEntityOfPage: url,
    url,
    image,
    author: article.author
      ? { "@type": "Person", name: article.author }
      : { "@type": "Organization", name: pub.config.title },
    publisher: {
      "@type": "NewsMediaOrganization",
      name: pub.config.title,
    },
  };
}

function buildBreadcrumbJsonLd(
  ctx: RenderContext,
  pub: ComposedPublication,
  article: Article,
  route: ArticleRoute
): Record<string, unknown> {
  const toUrl = (p: string) =>
    ctx.siteUrl ? new URL(p.replace(/^\//, ""), ctx.siteUrl).href : p;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: ctx.site.title,
        item: toUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: pub.config.title,
        item: toUrl(`/${pub.config.id}/`),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: article.title,
        item: toUrl(route.canonicalPath),
      },
    ],
  };
}

function buildWebSiteJsonLd(ctx: RenderContext): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: ctx.site.title,
    description: ctx.site.description,
    url: ctx.siteUrl ?? "/",
    inLanguage: "ja",
  };
}

function buildCollectionJsonLd(
  ctx: RenderContext,
  name: string,
  description: string,
  routePath: string
): Record<string, unknown> {
  const url = ctx.siteUrl
    ? new URL(routePath.replace(/^\//, ""), ctx.siteUrl).href
    : routePath;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url,
    inLanguage: "ja",
  };
}

function buildSearchIndex(site: ComposedSite): SearchIndexEntry[] {
  const entries: SearchIndexEntry[] = [];
  const pubMap = new Map(site.publications.map((p) => [p.config.id, p]));

  for (const route of site.routes) {
    const pub = pubMap.get(route.publicationId);
    if (!pub) continue;
    const article = pub.allArticles.find((a) => a.slug === route.articleSlug);
    if (!article) continue;
    const edition = pub.editions.find((e) => e.id === route.editionId);
    entries.push({
      publicationId: pub.config.id,
      publicationTitle: pub.config.title,
      category: pub.config.category,
      slug: article.slug,
      title: article.title,
      subtitle: article.subtitle,
      summary: article.summary,
      publishedAt: article.publishedAt,
      editionId: route.editionId,
      editionKind: route.editionKind,
      editionLabel: edition?.label ?? "通常号",
      path: route.canonicalPath,
      tags: article.tags ?? [],
    });
  }

  return entries;
}

function buildSitemapXml(siteUrl: string, routes: readonly string[]): string {
  const unique = Array.from(new Set(routes)).sort((a, b) => a.localeCompare(b));
  const urls = unique
    .map((route) => {
      const loc = new URL(route.replace(/^\//, ""), siteUrl).href;
      return `  <url><loc>${escapeHtml(loc)}</loc></url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

async function copySiteRuntimeIfPresent(
  runtimeDistDir: string | undefined,
  outDir: string
): Promise<RuntimeAssets> {
  if (!runtimeDistDir) return { scripts: [], styles: [] };
  const assetsDir = join(runtimeDistDir, "assets");
  try {
    await access(assetsDir);
  } catch {
    return { scripts: [], styles: [] };
  }

  const destAssets = join(outDir, "assets");
  await cp(assetsDir, destAssets, { recursive: true });

  const files = await readdir(destAssets);
  const scripts = files
    .filter((file) => file.endsWith(".js") && /^index-/.test(file))
    .map((file) => `assets/${file}`);
  const styles = files
    .filter((file) => file.endsWith(".css"))
    .map((file) => `assets/${file}`);

  const findAsset = (prefixName: string): string | undefined => {
    const found = files.find(
      (f) => f.startsWith(prefixName) && f.endsWith(".avif")
    );
    return found ? `assets/${found}` : undefined;
  };

  return {
    scripts,
    styles,
    kioskBg: findAsset("kiosk-bg-"),
    foldedPlate: findAsset("folded-newsprint-blank-"),
    morningBg: findAsset("morning-table-bg-"),
    spreadPlate: findAsset("spread-newsprint-blank-"),
    mobileSheetPlate: findAsset("mobile-sheet-blank-"),
  };
}

async function writeHtmlRoute(
  outDir: string,
  routePath: string,
  html: string
): Promise<void> {
  const trimmed = routePath.replace(/^\/|\/$/g, "");
  const targetDir = trimmed ? join(outDir, trimmed) : outDir;
  await mkdir(targetDir, { recursive: true });
  await writeFile(join(targetDir, "index.html"), html, "utf8");
}

function relativeRootPrefix(routePath: string): string {
  const depth = routePath
    .replace(/^\/|\/$/g, "")
    .split("/")
    .filter(Boolean).length;
  return depth === 0 ? "./" : "../".repeat(depth);
}

function rewriteRelativeImgPaths(html: string, basePrefix: string): string {
  return html.replace(
    /(<img\s+[^>]*src=")(?!https?:\/\/|data:|\/)([^"]+)(")/gi,
    (_m, before: string, src: string, after: string) =>
      `${before}${basePrefix}${src.replace(/^\.\//, "")}${after}`
  );
}

function normalizeSiteUrl(raw?: string): string | undefined {
  if (!raw?.trim()) return undefined;
  const trimmed = raw.trim();
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch] ?? ch
  );
}
