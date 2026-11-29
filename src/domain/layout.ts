import type {
  Article,
  BlockRole,
  BlockSpec,
  ComposedEdition,
  ComposedPublication,
  ComposedSheet,
  EditionKind,
  EditionSpec,
  LayoutWarning,
  PlacedBlock,
  PublicationConfig,
  ReadingDirection,
  SheetSpec,
  WritingMode,
} from "./types";

const DEFAULT_BLOCKS_PER_SHEET = 4;
const DEFAULT_ARTICLES_PER_EDITION = 16;
const DEFAULT_BLOCK_GRID_COLS = 6;
const DEFAULT_BLOCK_GRID_ROWS = 6;
const DEFAULT_12DAN_COLS = 6;
const DEFAULT_12DAN_ROWS = 12;

/**
 * 媒体設定と記事一覧から、複数号（通常号の自動押し出し＋特集号・号外）と
 * 各号の紙面（面・ブロック配置・論理整合性検証結果）を編成する。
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
  const layoutWarnings: LayoutWarning[] = [];

  const explicitEditions = composeExplicitEditions(
    config,
    config.editions ?? [],
    articlesByFile,
    assignedToSpecial,
    layoutWarnings
  );
  const frontMatterEditions = composeFrontMatterSpecialEditions(
    config,
    sortedAll,
    assignedToSpecial,
    layoutWarnings
  );
  const regularArticles = sortedAll.filter(
    (article) => !assignedToSpecial.has(article.file)
  );
  const regularEditions = composeRegularEditions(
    config,
    regularArticles,
    layoutWarnings
  );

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
    layoutWarnings,
  };
}

export interface ReservedCellRect {
  readonly col: number; // 1-indexed from right
  readonly row: number; // 1-indexed from top
  readonly colSpan: number;
  readonly rowSpan: number;
}

/**
 * 1紙面のブロック群を 2D グリッド（列×段）へ決定論的に割り付け、
 * 列幅・段数超過や明示座標の衝突、ページ容量超過を検出・安全補正する。
 */
export function validateAndPackSheetBlocks(
  publicationId: string,
  page: number,
  columns: number,
  rows: number,
  blocks: readonly PlacedBlock[],
  reservedRects: readonly ReservedCellRect[] = []
): {
  readonly placed: PlacedBlock[];
  readonly overflow: PlacedBlock[];
  readonly warnings: LayoutWarning[];
} {
  const safeCols = Math.max(1, Math.min(12, Math.round(columns)));
  const safeRows = Math.max(1, Math.min(12, Math.round(rows)));
  const occupied: boolean[][] = Array.from({ length: safeRows }, () =>
    Array.from({ length: safeCols }, () => false)
  );
  for (const res of reservedRects) {
    const c0 = Math.max(0, Math.round(res.col) - 1);
    const r0 = Math.max(0, Math.round(res.row) - 1);
    const cw = Math.min(safeCols - c0, Math.max(1, Math.round(res.colSpan)));
    const rh = Math.min(safeRows - r0, Math.max(1, Math.round(res.rowSpan)));
    markRect(occupied, c0, r0, cw, rh);
  }
  const placed: PlacedBlock[] = [];
  const overflow: PlacedBlock[] = [];
  const warnings: LayoutWarning[] = [];

  for (const block of blocks) {
    let colSpan = Math.max(1, Math.round(block.colSpan));
    let rowSpan = Math.max(1, Math.round(block.rowSpan));

    if (colSpan > safeCols) {
      warnings.push({
        code: "COL_SPAN_CLAMPED",
        publicationId,
        page,
        file: block.article.file,
        message: `${block.article.file}（${page}面）の横幅 ${colSpan}列 が紙面グリッド上限 ${safeCols}列 を超えたため ${safeCols}列 へ補正しました`,
      });
      colSpan = safeCols;
    }

    if (rowSpan > safeRows) {
      warnings.push({
        code: "ROW_SPAN_CLAMPED",
        publicationId,
        page,
        file: block.article.file,
        message: `${block.article.file}（${page}面）の縦段 ${rowSpan}段 が紙面グリッド上限 ${safeRows}段 を超えたため ${safeRows}段 へ補正しました`,
      });
      rowSpan = safeRows;
    }

    // 明示座標 (colStart, rowStart) がある場合は衝突・範囲チェック
    let chosenCol: number | null = null;
    let chosenRow: number | null = null;

    if (block.colStart !== undefined && block.rowStart !== undefined) {
      const c0 = Math.round(block.colStart) - 1;
      const r0 = Math.round(block.rowStart) - 1;
      if (
        canPlaceRect(occupied, safeCols, safeRows, c0, r0, colSpan, rowSpan)
      ) {
        chosenCol = c0;
        chosenRow = r0;
      } else {
        warnings.push({
          code: "CELL_COLLISION",
          publicationId,
          page,
          file: block.article.file,
          message: `${block.article.file}（${page}面）の座標指定 (${block.colStart}列, ${block.rowStart}段 / ${colSpan}×${rowSpan}) が他ブロックと重複または範囲外のため、空き区画へ自動配置しました`,
        });
      }
    }

    // 自動ファーストフィット配置（上から下、右から左＝0始まり）
    if (chosenCol === null || chosenRow === null) {
      const slot = findFirstFitRect(
        occupied,
        safeCols,
        safeRows,
        colSpan,
        rowSpan
      );
      if (slot) {
        chosenCol = slot.col;
        chosenRow = slot.row;
      }
    }

    if (chosenCol !== null && chosenRow !== null) {
      markRect(occupied, chosenCol, chosenRow, colSpan, rowSpan);
      placed.push({
        ...block,
        colSpan,
        rowSpan,
        colStart: chosenCol + 1,
        rowStart: chosenRow + 1,
      });
    } else {
      warnings.push({
        code: "SHEET_OVERFLOW",
        publicationId,
        page,
        file: block.article.file,
        message: `${block.article.file}（${page}面）が ${safeCols}×${safeRows} グリッドへ収まりきらないため次面へ自動押し出ししました`,
      });
      overflow.push({
        ...block,
        colSpan,
        rowSpan,
        colStart: undefined,
        rowStart: undefined,
      });
    }
  }

  return { placed, overflow, warnings };
}

function canPlaceRect(
  occupied: readonly (readonly boolean[])[],
  cols: number,
  rows: number,
  c0: number,
  r0: number,
  colSpan: number,
  rowSpan: number
): boolean {
  if (c0 < 0 || r0 < 0 || c0 + colSpan > cols || r0 + rowSpan > rows) {
    return false;
  }
  for (let r = r0; r < r0 + rowSpan; r++) {
    const rowArr = occupied[r];
    if (!rowArr) return false;
    for (let c = c0; c < c0 + colSpan; c++) {
      if (rowArr[c]) return false;
    }
  }
  return true;
}

function findFirstFitRect(
  occupied: readonly (readonly boolean[])[],
  cols: number,
  rows: number,
  colSpan: number,
  rowSpan: number
): { col: number; row: number } | null {
  for (let r = 0; r <= rows - rowSpan; r++) {
    for (let c = 0; c <= cols - colSpan; c++) {
      if (canPlaceRect(occupied, cols, rows, c, r, colSpan, rowSpan)) {
        return { col: c, row: r };
      }
    }
  }
  return null;
}

function markRect(
  occupied: boolean[][],
  c0: number,
  r0: number,
  colSpan: number,
  rowSpan: number
): void {
  for (let r = r0; r < r0 + rowSpan; r++) {
    const rowArr = occupied[r];
    if (!rowArr) continue;
    for (let c = c0; c < c0 + colSpan; c++) {
      rowArr[c] = true;
    }
  }
}

function composeExplicitEditions(
  config: PublicationConfig,
  editionSpecs: readonly EditionSpec[],
  articlesByFile: ReadonlyMap<string, Article>,
  assignedToSpecial: Set<string>,
  warnings: LayoutWarning[]
): ComposedEdition[] {
  const editions: ComposedEdition[] = [];

  for (const spec of editionSpecs) {
    const editionArticles = collectEditionArticles(
      spec,
      articlesByFile,
      assignedToSpecial
    );
    const sheets = composeSheets(
      config.id,
      config.format,
      spec.sheets ?? [],
      editionArticles,
      warnings
    );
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
  config: PublicationConfig,
  articles: readonly Article[],
  assignedToSpecial: Set<string>,
  warnings: LayoutWarning[]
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
    const sheets = composeSheets(
      config.id,
      config.format,
      [],
      groupArticles,
      warnings
    );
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
  regularArticles: readonly Article[],
  warnings: LayoutWarning[]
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
    const sheets = composeSheets(
      config.id,
      config.format,
      explicitSheets,
      chunk,
      warnings
    );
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
  publicationId: string,
  format: PublicationConfig["format"],
  explicitSheets: readonly SheetSpec[],
  articles: readonly Article[],
  warnings: LayoutWarning[]
): ComposedSheet[] {
  const articlesByFile = new Map(
    articles.map((article) => [article.file, article])
  );
  const placedFiles = new Set<string>();
  const sheets: ComposedSheet[] = [];
  const overflowArticles: Article[] = [];

  for (const sheetSpec of explicitSheets) {
    const template =
      sheetSpec.template ??
      (format === "magazine" ? "magazine-feature" : "front-lead");
    const rawBlocks = resolveExplicitBlocks(
      sheetSpec.blocks,
      articlesByFile,
      placedFiles
    );

    if (template === "magazine-toc") {
      sheets.push({
        page: sheetSpec.page,
        template,
        sectionLabel: sheetSpec.sectionLabel,
        columns: sheetSpec.columns,
        rows: sheetSpec.rows,
        blocks: rawBlocks,
      });
      continue;
    }

    if (rawBlocks.length === 0) continue;

    // 雑誌の単一記事シートで paginateBy: "h2" が指定されている場合も自動改ページ展開する
    if (
      format === "magazine" &&
      rawBlocks.length === 1 &&
      rawBlocks[0]?.article.paginateBy === "h2"
    ) {
      const baseBlock = rawBlocks[0];
      const article = baseBlock.article;
      const h2Pages = splitArticleBodyByH2(article);
      let currentPage = Math.max(sheetSpec.page, nextPageNumber(sheets));
      for (let idx = 0; idx < h2Pages.length; idx += 1) {
        const part = h2Pages[idx];
        if (!part) continue;
        const slicedArticle: Article = {
          ...article,
          title: idx === 0 ? article.title : part.title,
          subtitle: idx === 0 ? article.subtitle : undefined,
          heroImage: idx === 0 ? article.heroImage : undefined,
          heroCaption: idx === 0 ? article.heroCaption : undefined,
          body: part.body,
          bodyHtml: part.bodyHtml,
        };
        sheets.push({
          page: currentPage,
          template:
            idx === 0
              ? template
              : template === "magazine-feature"
                ? "magazine-editorial"
                : template,
          sectionLabel:
            idx === 0
              ? (sheetSpec.sectionLabel ?? part.sectionLabel ?? article.kicker)
              : (part.sectionLabel ?? article.kicker),
          columns: sheetSpec.columns,
          rows: sheetSpec.rows,
          blocks: [{ ...baseBlock, article: slicedArticle }],
        });
        currentPage += 1;
      }
      continue;
    }

    // 1ページ1画像（full-bleed-image）または pages[] を持つ記事はページ単位の全面画像シートへ自動展開する
    if (
      template === "full-bleed-image" ||
      (rawBlocks.length === 1 && (rawBlocks[0]?.article.pages?.length ?? 0) > 0)
    ) {
      let currentPage = sheetSpec.page;
      for (const block of rawBlocks) {
        const pageImages = block.article.pages;
        if (pageImages && pageImages.length > 0) {
          for (const pageImage of pageImages) {
            sheets.push({
              page: currentPage,
              template: "full-bleed-image",
              sectionLabel: sheetSpec.sectionLabel ?? block.article.kicker,
              blocks: [{ ...block, pageImage }],
            });
            currentPage += 1;
          }
        } else if (block.article.heroImage) {
          sheets.push({
            page: currentPage,
            template: "full-bleed-image",
            sectionLabel: sheetSpec.sectionLabel ?? block.article.kicker,
            blocks: [
              {
                ...block,
                pageImage: {
                  src: block.article.heroImage,
                  alt: block.article.heroCaption ?? block.article.title,
                  caption: block.article.heroCaption,
                },
              },
            ],
          });
          currentPage += 1;
        }
      }
      continue;
    }

    const isMagazineTemplate = template.startsWith("magazine-");
    const isGridValidated =
      !isMagazineTemplate &&
      (template !== "front-lead" ||
        sheetSpec.columns !== undefined ||
        sheetSpec.rows !== undefined);

    if (isGridValidated) {
      const cols = resolveSheetColumns(sheetSpec, template);
      const rows = resolveSheetRows(sheetSpec, template, cols, rawBlocks);
      // 12段組みの1面は右上 (col 1, rows 1..6) を題字＋きょうの紙面案内枠として事前確保する
      const reserved: ReservedCellRect[] =
        template === "broadsheet-12dan" && sheetSpec.page === 1
          ? [{ col: 1, row: 1, colSpan: 1, rowSpan: 6 }]
          : [];
      const packed = validateAndPackSheetBlocks(
        publicationId,
        sheetSpec.page,
        cols,
        rows,
        rawBlocks,
        reserved
      );
      warnings.push(...packed.warnings);
      sheets.push({
        page: sheetSpec.page,
        template,
        sectionLabel: sheetSpec.sectionLabel,
        columns: cols,
        rows,
        blocks: packed.placed,
      });
      for (const extra of packed.overflow) {
        overflowArticles.push(extra.article);
      }
    } else {
      sheets.push({
        page: sheetSpec.page,
        template,
        sectionLabel: sheetSpec.sectionLabel,
        columns: sheetSpec.columns,
        rows: sheetSpec.rows,
        blocks: rawBlocks,
      });
    }
  }

  const remaining = [
    ...overflowArticles,
    ...sortArticlesNewestFirst(
      articles.filter((article) => !placedFiles.has(article.file))
    ),
  ];
  const autoSheets = composeRemainingSheets(
    remaining,
    nextPageNumber(sheets),
    format
  );

  return [...sheets, ...autoSheets].sort((a, b) => a.page - b.page);
}

function resolveSheetColumns(sheetSpec: SheetSpec, template: string): number {
  if (sheetSpec.columns !== undefined) return sheetSpec.columns;
  if (template === "broadsheet-12dan") return DEFAULT_12DAN_COLS;
  if (template === "block-grid") return DEFAULT_BLOCK_GRID_COLS;
  if (template === "multi-column") return 3;
  return 2;
}

function resolveSheetRows(
  sheetSpec: SheetSpec,
  template: string,
  cols: number,
  blocks: readonly PlacedBlock[]
): number {
  if (sheetSpec.rows !== undefined) return sheetSpec.rows;
  if (template === "broadsheet-12dan") return DEFAULT_12DAN_ROWS;
  if (template === "block-grid") return DEFAULT_BLOCK_GRID_ROWS;
  const maxRowSpec = blocks.reduce(
    (max, b) => Math.max(max, (b.rowStart ? b.rowStart - 1 : 0) + b.rowSpan),
    2
  );
  const totalArea = blocks.reduce(
    (sum, b) => sum + Math.min(cols, b.colSpan) * b.rowSpan,
    0
  );
  return Math.max(maxRowSpec, Math.ceil(totalArea / Math.max(1, cols)));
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
  const fm = article.layout;
  const role: BlockRole = spec?.role ?? fm?.role ?? "standard";
  const [defaultCol, defaultRow] = defaultSpanForRole(role);
  const colSpan = spec?.span?.[0] ?? spec?.colSpan ?? fm?.colSpan ?? defaultCol;
  const rowSpan = spec?.span?.[1] ?? spec?.rowSpan ?? fm?.rowSpan ?? defaultRow;
  const headlineStyle = spec?.headlineStyle ?? fm?.headlineStyle;
  const headlineOrientation =
    spec?.headlineOrientation ??
    fm?.headlineOrientation ??
    (headlineStyle === "horizontal-banner" ? "horizontal" : undefined);

  return {
    article,
    role,
    colSpan,
    rowSpan,
    colStart: spec?.col ?? fm?.col,
    rowStart: spec?.row ?? fm?.row,
    imageSpan: spec?.imageSpan ?? fm?.imageSpan ?? (article.heroImage ? 1 : 0),
    imagePlacement: spec?.imagePlacement ?? fm?.imagePlacement,
    headlineStyle,
    headlineOrientation,
    overlayPosition: spec?.overlayPosition ?? fm?.overlayPosition,
    overlayTone: spec?.overlayTone ?? fm?.overlayTone,
    overlayBadge: spec?.overlayBadge ?? fm?.overlayBadge,
    boxStyle: spec?.boxStyle ?? fm?.boxStyle,
    tiers: spec?.tiers ?? fm?.tiers,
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
  startPage: number,
  format: PublicationConfig["format"]
): ComposedSheet[] {
  const sheets: ComposedSheet[] = [];
  let page = startPage;

  if (format === "magazine") {
    for (const article of articles) {
      if (article.pages && article.pages.length > 0) {
        const baseBlock = createPlacedBlock(article, {
          file: article.file,
          role: "lead",
        });
        for (const pageImage of article.pages) {
          sheets.push({
            page,
            template: "full-bleed-image",
            sectionLabel: article.kicker,
            blocks: [{ ...baseBlock, pageImage }],
          });
          page += 1;
        }
        continue;
      }

      if (article.paginateBy === "h2") {
        const h2Pages = splitArticleBodyByH2(article);
        for (let idx = 0; idx < h2Pages.length; idx += 1) {
          const part = h2Pages[idx];
          if (!part) continue;
          const slicedArticle: Article = {
            ...article,
            title: idx === 0 ? article.title : part.title,
            subtitle: idx === 0 ? article.subtitle : undefined,
            heroImage: idx === 0 ? article.heroImage : undefined,
            heroCaption: idx === 0 ? article.heroCaption : undefined,
            body: part.body,
            bodyHtml: part.bodyHtml,
          };
          sheets.push({
            page,
            template:
              idx === 0 && article.heroImage
                ? "magazine-feature"
                : "magazine-editorial",
            sectionLabel: part.sectionLabel ?? article.kicker,
            blocks: [
              createPlacedBlock(slicedArticle, {
                file: article.file,
                role: page === 1 ? "lead" : "standard",
              }),
            ],
          });
          page += 1;
        }
        continue;
      }

      sheets.push({
        page,
        template: article.heroImage ? "magazine-feature" : "magazine-editorial",
        sectionLabel: article.kicker,
        blocks: [
          createPlacedBlock(article, {
            file: article.file,
            role: page === 1 ? "lead" : "standard",
          }),
        ],
      });
      page += 1;
    }
    return sheets;
  }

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

function splitArticleBodyByH2(article: Article): {
  readonly title: string;
  readonly sectionLabel?: string;
  readonly body: string;
  readonly bodyHtml?: string;
}[] {
  const lines = article.body.replace(/\r\n/g, "\n").split("\n");
  const sections: { title: string; sectionLabel?: string; lines: string[] }[] =
    [{ title: article.title, sectionLabel: article.kicker, lines: [] }];

  for (const line of lines) {
    const match = line.match(/^##\s+(.+)$/);
    if (match?.[1]) {
      const heading = match[1].replace(/[*_`]/g, "").trim();
      const curr = sections[sections.length - 1];
      if (curr?.lines.some((l) => l.trim().length > 0)) {
        sections.push({ title: heading, sectionLabel: heading, lines: [] });
      } else if (curr) {
        curr.title = heading;
        curr.sectionLabel = heading;
      }
      continue;
    }
    sections[sections.length - 1]?.lines.push(line);
  }

  const htmlChunks = article.bodyHtml
    ? article.bodyHtml
        .split(/(?=<h2\b[^>]*>)/i)
        .map((chunk) => chunk.trim())
        .filter((chunk) => chunk.length > 0)
    : [];

  const nonEmpty = sections
    .map((s, idx) => {
      const rawHtml = htmlChunks[idx];
      const cleanedHtml =
        rawHtml !== undefined
          ? rawHtml.replace(/^<h2\b[^>]*>[\s\S]*?<\/h2>\s*/i, "").trim()
          : undefined;
      return {
        title: s.title,
        sectionLabel: s.sectionLabel,
        body: s.lines.join("\n").trim(),
        bodyHtml: cleanedHtml && cleanedHtml.length > 0 ? cleanedHtml : rawHtml,
      };
    })
    .filter((s) => s.body.length > 0);

  return nonEmpty.length > 0
    ? nonEmpty
    : [
        {
          title: article.title,
          sectionLabel: article.kicker,
          body: article.body,
          bodyHtml: article.bodyHtml,
        },
      ];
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
    displayOnRack: spec.displayOnRack,
    sheets,
    leadArticle,
    articleCount: countArticlesInSheets(sheets),
  };
}

function countArticlesInSheets(sheets: readonly ComposedSheet[]): number {
  return sheets.reduce((sum, sheet) => sum + sheet.blocks.length, 0);
}

/** 縦書き新聞の1段あたり最小論理高さ（8.1px明朝で約10.5文字を確保し、2〜3文字の極端な改行を構造的に防ぐ） */
export const MIN_VERTICAL_TIER_HEIGHT_PX = 86;

/**
 * ブロックの有効本文高さから、2〜3文字改行が生じない安全な最大段数を算出・クランプする。
 * YAML で明示指定された tiers であっても、1段あたり最小文字数を割り込む段数は許可しない。
 */
export function clampSafeTierCount(params: {
  readonly requestedTiers?: number;
  readonly availableHeightPx: number;
  readonly maxTiers?: number;
}): number {
  const tierGapPx = 8;
  const maxFit = Math.max(
    1,
    Math.floor(
      (params.availableHeightPx + tierGapPx) /
        (MIN_VERTICAL_TIER_HEIGHT_PX + tierGapPx)
    )
  );
  const cap = Math.min(params.maxTiers ?? 4, maxFit);
  if (params.requestedTiers !== undefined) {
    return Math.max(1, Math.min(cap, Math.round(params.requestedTiers)));
  }
  return Math.max(1, Math.min(cap, Math.round(params.availableHeightPx / 94)));
}

function resolveWritingMode(config: PublicationConfig): WritingMode {
  if (config.writingMode) return config.writingMode;
  return config.format === "newspaper" ? "vertical-rl" : "horizontal-tb";
}

function resolveReadingDirection(config: PublicationConfig): ReadingDirection {
  if (config.readingDirection) return config.readingDirection;
  if (config.writingMode === "vertical-rl") return "rtl";
  return config.format === "newspaper" ? "rtl" : "ltr";
}
