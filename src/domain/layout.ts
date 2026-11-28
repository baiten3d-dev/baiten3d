import type {
  Article,
  BlockRole,
  BlockSpec,
  ComposedPublication,
  ComposedSheet,
  PlacedBlock,
  PublicationConfig,
  ReadingDirection,
  WritingMode,
} from "./types";

const DEFAULT_BLOCKS_PER_SHEET = 4;

/**
 * 媒体設定と記事一覧から、紙面（面・ブロック配置）を編成する。
 *
 * `index.md` の `sheets` に明示されたブロック配置を優先し、
 * 未配置の残記事は公開日の新しい順で既定グリッドへ自動配置する。
 */
export function composePublication(
  config: PublicationConfig,
  articles: readonly Article[]
): ComposedPublication {
  const articlesByFile = new Map(
    articles.map((article) => [article.file, article])
  );
  const placedFiles = new Set<string>();
  const sheets: ComposedSheet[] = [];

  for (const sheetSpec of config.sheets ?? []) {
    const blocks = resolveExplicitBlocks(
      sheetSpec.blocks,
      articlesByFile,
      placedFiles
    );
    if (blocks.length > 0) {
      sheets.push({
        page: sheetSpec.page,
        template: sheetSpec.template ?? "front-lead",
        blocks,
      });
    }
  }

  const remaining = sortArticlesNewestFirst(
    articles.filter((article) => !placedFiles.has(article.file))
  );
  const autoSheets = composeRemainingSheets(remaining, nextPageNumber(sheets));

  return {
    config,
    writingMode: resolveWritingMode(config),
    readingDirection: resolveReadingDirection(config),
    sheets: [...sheets, ...autoSheets].sort((a, b) => a.page - b.page),
  };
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
  };
}

function defaultSpanForRole(role: BlockRole): readonly [number, number] {
  if (role === "lead") return [2, 2];
  if (role === "feature") return [2, 1];
  return [1, 1];
}

function sortArticlesNewestFirst(articles: readonly Article[]): Article[] {
  return [...articles].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt)
  );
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

function resolveWritingMode(config: PublicationConfig): WritingMode {
  return config.format === "newspaper" ? "vertical-rl" : "horizontal-tb";
}

function resolveReadingDirection(config: PublicationConfig): ReadingDirection {
  return config.format === "newspaper" ? "rtl" : "ltr";
}
