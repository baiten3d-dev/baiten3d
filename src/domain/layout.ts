import type {
  Article,
  BlockRole,
  BlockSpec,
  ComposedEdition,
  ComposedPublication,
  ComposedSheet,
  EditionKind,
  EditionSpec,
  PlacedBlock,
  PublicationConfig,
  ReadingDirection,
  SheetSpec,
  WritingMode,
} from "./types";

const DEFAULT_BLOCKS_PER_SHEET = 4;
const DEFAULT_ARTICLES_PER_EDITION = 8;

/**
 * 媒体設定と記事一覧から、複数号（通常号の自動押し出し＋特集号・号外）と
 * 各号の紙面（面・ブロック配置）を編成する。
 */
export function composePublication(
  config: PublicationConfig,
  articles: readonly Article[]
): ComposedPublication {
  const sortedAll = sortArticlesNewestFirst(articles);
  const articlesByFile = new Map(
    sortedAll.map((article) => [article.file, article])
  );
  const assignedToSpecial = new Set<string>();

  const explicitEditions = composeExplicitEditions(
    config.editions ?? [],
    articlesByFile,
    assignedToSpecial
  );
  const frontMatterEditions = composeFrontMatterSpecialEditions(
    sortedAll,
    assignedToSpecial
  );
  const regularArticles = sortedAll.filter(
    (article) => !assignedToSpecial.has(article.file)
  );
  const regularEditions = composeRegularEditions(config, regularArticles);

  const editions = [
    ...regularEditions,
    ...explicitEditions,
    ...frontMatterEditions,
  ].sort(compareEditionsNewestFirst);

  const latestEdition = regularEditions[0] ?? editions[0] ?? null;

  return {
    config,
    writingMode: resolveWritingMode(config),
    readingDirection: resolveReadingDirection(config),
    editions,
    latestEdition,
    allArticles: sortedAll,
    sheets: latestEdition?.sheets ?? [],
  };
}

function composeExplicitEditions(
  editionSpecs: readonly EditionSpec[],
  articlesByFile: ReadonlyMap<string, Article>,
  assignedToSpecial: Set<string>
): ComposedEdition[] {
  const editions: ComposedEdition[] = [];

  for (const spec of editionSpecs) {
    const editionArticles = collectEditionArticles(
      spec,
      articlesByFile,
      assignedToSpecial
    );
    const sheets = composeSheets(spec.sheets ?? [], editionArticles);
    if (sheets.length === 0) continue;

    editions.push(buildEditionRecord(spec, sheets));
  }

  return editions;
}

function collectEditionArticles(
  spec: EditionSpec,
  articlesByFile: ReadonlyMap<string, Article>,
  assignedToSpecial: Set<string>
): Article[] {
  const collected: Article[] = [];
  const seen = new Set<string>();

  const fileNames = [
    ...(spec.sheets ?? []).flatMap((sheet) =>
      sheet.blocks.map((block) => block.file)
    ),
    ...(spec.articles ?? []),
  ];

  for (const file of fileNames) {
    const article = articlesByFile.get(file);
    if (!article || seen.has(file)) continue;
    seen.add(file);
    collected.push(article);
    if (spec.kind !== "regular") {
      assignedToSpecial.add(file);
    }
  }

  return collected;
}

function composeFrontMatterSpecialEditions(
  articles: readonly Article[],
  assignedToSpecial: Set<string>
): ComposedEdition[] {
  const grouped = new Map<string, Article[]>();

  for (const article of articles) {
    if (assignedToSpecial.has(article.file)) continue;
    if (article.editionKind !== "extra" && article.editionKind !== "special") {
      continue;
    }

    const editionId =
      article.editionId ?? `${article.editionKind}-${article.slug}`;
    const list = grouped.get(editionId) ?? [];
    list.push(article);
    grouped.set(editionId, list);
    assignedToSpecial.add(article.file);
  }

  const editions: ComposedEdition[] = [];
  for (const [editionId, groupArticles] of grouped.entries()) {
    const lead = groupArticles[0];
    if (!lead) continue;
    const kind: EditionKind = lead.editionKind ?? "special";
    const sheets = composeSheets([], groupArticles);
    editions.push({
      id: editionId,
      kind,
      label: kind === "extra" ? "号外" : "特集号",
      title: lead.title,
      publishedAt: lead.publishedAt,
      sheets,
      leadArticle: lead,
      articleCount: countArticlesInSheets(sheets),
    });
  }

  return editions;
}

function composeRegularEditions(
  config: PublicationConfig,
  regularArticles: readonly Article[]
): ComposedEdition[] {
  if (regularArticles.length === 0) return [];

  const capacity = Math.max(
    1,
    config.articlesPerEdition ?? DEFAULT_ARTICLES_PER_EDITION
  );
  const pinned = regularArticles.filter((article) => article.pinned);
  const unpinned = regularArticles.filter((article) => !article.pinned);
  const orderedForLatest = [...pinned, ...unpinned];

  const latestBatch = selectLatestRegularBatch(
    config.sheets ?? [],
    orderedForLatest,
    capacity
  );
  const latestFiles = new Set(latestBatch.map((article) => article.file));
  const archivePool = orderedForLatest.filter(
    (article) => !latestFiles.has(article.file)
  );

  const chunks: Article[][] = [latestBatch];
  for (let i = 0; i < archivePool.length; i += capacity) {
    chunks.push(archivePool.slice(i, i + capacity));
  }

  const topIssueNumber = config.startingIssueNumber ?? 100 + chunks.length;

  return chunks.map((chunk, index) => {
    const issueNumber = Math.max(1, topIssueNumber - index);
    const explicitSheets = index === 0 ? (config.sheets ?? []) : [];
    const sheets = composeSheets(explicitSheets, chunk);
    const lead = sheets[0]?.blocks[0]?.article ?? chunk[0] ?? null;
    const publishedAt =
      chunk[0]?.publishedAt ?? lead?.publishedAt ?? "1970-01-01";

    return {
      id: `issue-${issueNumber}`,
      kind: "regular",
      number: issueNumber,
      label: index === 0 ? `最新 · 第${issueNumber}号` : `第${issueNumber}号`,
      title: lead?.title ?? `${config.title} 第${issueNumber}号`,
      publishedAt,
      sheets,
      leadArticle: lead,
      articleCount: countArticlesInSheets(sheets),
    };
  });
}

function selectLatestRegularBatch(
  explicitSheets: readonly SheetSpec[],
  orderedArticles: readonly Article[],
  capacity: number
): Article[] {
  const byFile = new Map(
    orderedArticles.map((article) => [article.file, article])
  );
  const selected: Article[] = [];
  const seen = new Set<string>();

  for (const sheet of explicitSheets) {
    for (const block of sheet.blocks) {
      const article = byFile.get(block.file);
      if (!article || seen.has(article.file)) continue;
      seen.add(article.file);
      selected.push(article);
    }
  }

  for (const article of orderedArticles) {
    if (selected.length >= capacity) break;
    if (seen.has(article.file)) continue;
    seen.add(article.file);
    selected.push(article);
  }

  return selected;
}

function composeSheets(
  explicitSheets: readonly SheetSpec[],
  articles: readonly Article[]
): ComposedSheet[] {
  const articlesByFile = new Map(
    articles.map((article) => [article.file, article])
  );
  const placedFiles = new Set<string>();
  const sheets: ComposedSheet[] = [];

  for (const sheetSpec of explicitSheets) {
    const blocks = resolveExplicitBlocks(
      sheetSpec.blocks,
      articlesByFile,
      placedFiles
    );
    if (blocks.length > 0) {
      sheets.push({
        page: sheetSpec.page,
        template: sheetSpec.template ?? "front-lead",
        columns: sheetSpec.columns,
        blocks,
      });
    }
  }

  const remaining = sortArticlesNewestFirst(
    articles.filter((article) => !placedFiles.has(article.file))
  );
  const autoSheets = composeRemainingSheets(remaining, nextPageNumber(sheets));

  return [...sheets, ...autoSheets].sort((a, b) => a.page - b.page);
}

function resolveExplicitBlocks(
  specs: readonly BlockSpec[],
  articlesByFile: ReadonlyMap<string, Article>,
  placedFiles: Set<string>
): PlacedBlock[] {
  const blocks: PlacedBlock[] = [];
  for (const spec of specs) {
    const article = articlesByFile.get(spec.file);
    if (!article || placedFiles.has(article.file)) continue;

    placedFiles.add(article.file);
    blocks.push(createPlacedBlock(article, spec));
  }
  return blocks;
}

function createPlacedBlock(article: Article, spec?: BlockSpec): PlacedBlock {
  const role: BlockRole = spec?.role ?? "standard";
  const [colSpan, rowSpan] = spec?.span ?? defaultSpanForRole(role);
  return {
    article,
    role,
    colSpan,
    rowSpan,
    imageSpan: spec?.imageSpan ?? (article.heroImage ? 1 : 0),
    headlineOrientation: spec?.headlineOrientation,
    tiers: spec?.tiers,
  };
}

function defaultSpanForRole(role: BlockRole): readonly [number, number] {
  if (role === "lead") return [2, 2];
  if (role === "feature") return [2, 1];
  return [1, 1];
}

function sortArticlesNewestFirst(articles: readonly Article[]): Article[] {
  return [...articles].sort((a, b) => {
    const dateDiff = b.publishedAt.localeCompare(a.publishedAt);
    if (dateDiff !== 0) return dateDiff;
    return a.slug.localeCompare(b.slug);
  });
}

function compareEditionsNewestFirst(
  a: ComposedEdition,
  b: ComposedEdition
): number {
  const dateDiff = b.publishedAt.localeCompare(a.publishedAt);
  if (dateDiff !== 0) return dateDiff;
  return (b.number ?? 0) - (a.number ?? 0);
}

function nextPageNumber(sheets: readonly ComposedSheet[]): number {
  if (sheets.length === 0) return 1;
  return Math.max(...sheets.map((sheet) => sheet.page)) + 1;
}

function composeRemainingSheets(
  articles: readonly Article[],
  startPage: number
): ComposedSheet[] {
  const sheets: ComposedSheet[] = [];
  let page = startPage;

  for (let i = 0; i < articles.length; i += DEFAULT_BLOCKS_PER_SHEET) {
    const chunk = articles.slice(i, i + DEFAULT_BLOCKS_PER_SHEET);
    const isFrontPage = page === 1;
    const blocks = chunk.map((article, index) => {
      const role: BlockRole = isFrontPage && index === 0 ? "lead" : "standard";
      return createPlacedBlock(article, { file: article.file, role });
    });
    sheets.push({
      page,
      template: isFrontPage ? "front-lead" : "standard-grid",
      blocks,
    });
    page += 1;
  }

  return sheets;
}

function buildEditionRecord(
  spec: EditionSpec,
  sheets: readonly ComposedSheet[]
): ComposedEdition {
  const leadArticle = sheets[0]?.blocks[0]?.article ?? null;
  const label =
    spec.kind === "extra"
      ? "号外"
      : spec.kind === "special"
        ? "特集号"
        : spec.number
          ? `第${spec.number}号`
          : spec.title;

  return {
    id: spec.id,
    kind: spec.kind,
    number: spec.number,
    label,
    title: spec.title,
    publishedAt: spec.publishedAt,
    sheets,
    leadArticle,
    articleCount: countArticlesInSheets(sheets),
  };
}

function countArticlesInSheets(sheets: readonly ComposedSheet[]): number {
  return sheets.reduce((sum, sheet) => sum + sheet.blocks.length, 0);
}

function resolveWritingMode(config: PublicationConfig): WritingMode {
  return config.format === "newspaper" ? "vertical-rl" : "horizontal-tb";
}

function resolveReadingDirection(config: PublicationConfig): ReadingDirection {
  return config.format === "newspaper" ? "rtl" : "ltr";
}
