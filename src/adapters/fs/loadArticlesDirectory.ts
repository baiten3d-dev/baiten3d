import { access, readdir, readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import YAML from "yaml";
import {
  type ComposeSiteOptions,
  composeSite,
  type PublicationSource,
} from "../../application/composeSite";
import { isSafeNavigationHref } from "../../domain/rack";
import type {
  Article,
  BindingStyle,
  BlockRole,
  BlockSpec,
  ComposedSite,
  CoverLogoStyle,
  EditionKind,
  EditionSpec,
  KioskPreviewVariant,
  MagazineCoverSpec,
  MastheadPattern,
  MastheadSpec,
  MastheadVariant,
  NewspaperTheme,
  PaperFinish,
  PhotoTreatment,
  PublicationConfig,
  PublicationFormat,
  ReadingDirection,
  ReadingScene,
  SheetSpec,
  SiteFooterConfig,
  SiteLink,
  SiteNavigationConfig,
  TypographyTone,
  WritingMode,
} from "../../domain/types";
import {
  MarkdownParseError,
  parseMarkdownArticle,
  splitFrontMatter,
} from "../markdown/renderMarkdown";

export interface ReferencedAsset {
  readonly publicationId: string;
  readonly relativePath: string;
  readonly absolutePath: string;
}

export interface LoadedSiteBundle {
  readonly site: ComposedSite;
  readonly assets: readonly ReferencedAsset[];
}

export interface BaitenConfigFile {
  readonly title?: string;
  readonly description?: string;
  readonly siteUrl?: string;
  readonly headFile?: string;
  readonly articlesDir?: string;
  readonly outDir?: string;
  readonly entryView?: "stand" | "front-page";
  readonly entryZoomAnimation?: boolean | "subtle";
  readonly navigation?: SiteNavigationConfig;
}

const VALID_THEMES = new Set<NewspaperTheme>([
  "classic",
  "bold",
  "ledger",
  "editorial",
  "it-broadsheet",
  "sports",
  "economic",
  "culture",
]);
const VALID_MASTHEAD_VARIANTS = new Set<MastheadVariant>([
  "classic-frame",
  "solid-banner",
  "minimal-rule",
]);
const VALID_MASTHEAD_PATTERNS = new Set<MastheadPattern>([
  "none",
  "diagonal",
  "dots",
  "lattice",
]);
const VALID_PHOTO_TREATMENTS = new Set<PhotoTreatment>([
  "monochrome",
  "color",
  "warm",
]);
const VALID_TYPOGRAPHY_TONES = new Set<TypographyTone>(["serif", "sans"]);
const VALID_KIOSK_PREVIEWS = new Set<KioskPreviewVariant>([
  "broadsheet",
  "impact",
  "ledger",
]);
const VALID_WRITING_MODES = new Set<WritingMode>([
  "vertical-rl",
  "horizontal-tb",
]);
const VALID_READING_DIRECTIONS = new Set<ReadingDirection>(["rtl", "ltr"]);
const VALID_PAPER_FINISHES = new Set<PaperFinish>([
  "matte",
  "glossy",
  "uncoated",
]);
const VALID_BINDINGS = new Set<BindingStyle>(["perfect", "saddle"]);
const VALID_COVER_LOGO_STYLES = new Set<CoverLogoStyle>([
  "bold-banner",
  "editorial-serif",
  "vertical-stamp",
]);
const VALID_SCENES = new Set<ReadingScene>([
  "morning-table",
  "cafe-table",
  "night-desk",
]);
const VALID_FORMATS = new Set<PublicationFormat>(["newspaper", "magazine"]);
const VALID_ROLES = new Set<BlockRole>([
  "lead",
  "feature",
  "standard",
  "column-box",
]);

/**
 * プロジェクトルートの `baiten.yml` を読み込む（任意ファイル）。
 */
export async function loadBaitenConfig(
  projectDir: string
): Promise<BaitenConfigFile> {
  const configPath = join(projectDir, "baiten.yml");
  try {
    await access(configPath);
  } catch {
    return {};
  }

  const raw = await readFile(configPath, "utf8");
  const parsed = YAML.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new MarkdownParseError(
      configPath,
      "baiten.yml はキー・値のマップ形式で記述してください"
    );
  }
  const obj = parsed as Record<string, unknown>;
  const navigation = parseNavigationConfig(obj.navigation, configPath);
  return {
    ...(obj as BaitenConfigFile),
    navigation,
  };
}

function parseSiteLink(
  raw: unknown,
  filePath: string,
  field: string
): SiteLink {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new MarkdownParseError(
      filePath,
      `${field} は { label, href } のオブジェクト形式で指定してください`
    );
  }
  const obj = raw as Record<string, unknown>;
  const label = typeof obj.label === "string" ? obj.label.trim() : "";
  const href = typeof obj.href === "string" ? obj.href.trim() : "";
  if (!label || !href) {
    throw new MarkdownParseError(
      filePath,
      `${field} には label と href の両方が必須です`
    );
  }
  if (!isSafeNavigationHref(href)) {
    throw new MarkdownParseError(
      filePath,
      `${field}.href に安全な URL または相対パスを指定してください: ${href}`
    );
  }
  return {
    label,
    href,
    external: typeof obj.external === "boolean" ? obj.external : undefined,
  };
}

function parseNavigationConfig(
  raw: unknown,
  filePath: string
): SiteNavigationConfig | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new MarkdownParseError(
      filePath,
      "navigation はオブジェクト形式で指定してください"
    );
  }
  const obj = raw as Record<string, unknown>;
  const parentLink =
    obj.parentLink !== undefined && obj.parentLink !== null
      ? parseSiteLink(obj.parentLink, filePath, "navigation.parentLink")
      : undefined;
  const headerLinks = Array.isArray(obj.headerLinks)
    ? obj.headerLinks.map((item, idx) =>
        parseSiteLink(item, filePath, `navigation.headerLinks[${idx}]`)
      )
    : undefined;

  let footer: SiteFooterConfig | undefined;
  if (obj.footer !== undefined && obj.footer !== null) {
    if (typeof obj.footer !== "object" || Array.isArray(obj.footer)) {
      throw new MarkdownParseError(
        filePath,
        "navigation.footer はオブジェクト形式で指定してください"
      );
    }
    const fObj = obj.footer as Record<string, unknown>;
    footer = {
      text:
        typeof fObj.text === "string" && fObj.text.trim()
          ? fObj.text.trim()
          : undefined,
      links: Array.isArray(fObj.links)
        ? fObj.links.map((item, idx) =>
            parseSiteLink(item, filePath, `navigation.footer.links[${idx}]`)
          )
        : undefined,
    };
  }

  if (!parentLink && (!headerLinks || headerLinks.length === 0) && !footer) {
    return undefined;
  }
  return { parentLink, headerLinks, footer };
}

/**
 * `articles/` 配下の各新聞社ディレクトリ（トップディレクトリ＝新聞社）と
 * `index.md`・記事 Markdown・参照ローカル画像を読み込んで ComposedSite を生成する。
 */
export async function loadArticlesDirectory(
  articlesDir: string,
  options: ComposeSiteOptions = {}
): Promise<LoadedSiteBundle> {
  const rootDir = resolve(articlesDir);
  const entries = await readDirectoryOrThrow(rootDir);
  const pubDirs = entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith(".") &&
        entry.name !== "assets"
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  if (pubDirs.length === 0) {
    throw new Error(
      `新聞社ディレクトリが見つかりません: ${rootDir}（例: articles/it-news/index.md を作成してください）`
    );
  }

  const sources: PublicationSource[] = [];
  const assets: ReferencedAsset[] = [];

  for (const dirEntry of pubDirs) {
    const pubId = dirEntry.name;
    const pubDir = join(rootDir, pubId);
    const { source, pubAssets } = await loadPublicationDirectory(pubId, pubDir);
    sources.push(source);
    assets.push(...pubAssets);
  }

  const site = composeSite(
    sources.sort((a, b) => {
      const orderDiff = (a.config.order ?? 999) - (b.config.order ?? 999);
      if (orderDiff !== 0) return orderDiff;
      return a.config.id.localeCompare(b.config.id);
    }),
    options
  );
  return { site, assets };
}

async function readDirectoryOrThrow(dirPath: string) {
  try {
    return await readdir(dirPath, { withFileTypes: true });
  } catch {
    throw new Error(`記事ディレクトリを読み込めません: ${dirPath}`);
  }
}

async function loadPublicationDirectory(
  pubId: string,
  pubDir: string
): Promise<{
  source: PublicationSource;
  pubAssets: ReferencedAsset[];
}> {
  const entries = await readdir(pubDir, { withFileTypes: true });
  const mdFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const indexFile = mdFiles.includes("index.md") ? "index.md" : null;
  const config = indexFile
    ? await parsePublicationIndex(pubId, join(pubDir, indexFile))
    : defaultPublicationConfig(pubId);

  const articleFiles = mdFiles.filter((name) => name !== "index.md");
  const articles: Article[] = [];
  const pubAssets: ReferencedAsset[] = [];
  const seenAssets = new Set<string>();

  // 雑誌表紙など媒体設定で参照するローカルアセットも存在検証・コピー対象へ登録する
  if (config.cover?.heroImage && isLocalAssetPath(config.cover.heroImage)) {
    const absPath = resolve(pubDir, config.cover.heroImage);
    await assertAssetExists(
      absPath,
      indexFile ? join(pubDir, indexFile) : pubDir,
      config.cover.heroImage
    );
    seenAssets.add(absPath);
    pubAssets.push({
      publicationId: pubId,
      relativePath: config.cover.heroImage.replace(/^\.\//, ""),
      absolutePath: absPath,
    });
  }

  for (const fileName of articleFiles) {
    const fullPath = join(pubDir, fileName);
    const raw = await readFile(fullPath, "utf8");
    const article = await parseMarkdownArticle(raw, fileName, fullPath);
    articles.push(article);

    const localRefs = collectLocalImageRefs(article);
    for (const relPath of localRefs) {
      const absPath = resolve(pubDir, relPath);
      await assertAssetExists(absPath, fullPath, relPath);
      if (!seenAssets.has(absPath)) {
        seenAssets.add(absPath);
        pubAssets.push({
          publicationId: pubId,
          relativePath: relPath.replace(/^\.\//, ""),
          absolutePath: absPath,
        });
      }
    }
  }

  return {
    source: { config, articles },
    pubAssets,
  };
}

async function parsePublicationIndex(
  pubId: string,
  indexPath: string
): Promise<PublicationConfig> {
  const raw = await readFile(indexPath, "utf8");
  const { data } = splitFrontMatter(raw, indexPath);

  const format = parseEnum(
    data.format,
    VALID_FORMATS,
    "newspaper",
    indexPath,
    "format"
  );
  const theme = parseEnum(
    data.theme,
    VALID_THEMES,
    "it-broadsheet",
    indexPath,
    "theme"
  );
  const scene = parseEnum(
    data.scene,
    VALID_SCENES,
    "morning-table",
    indexPath,
    "scene"
  );

  return {
    id: pubId,
    title:
      typeof data.title === "string" && data.title.trim()
        ? data.title.trim()
        : pubId,
    category:
      typeof data.category === "string" && data.category.trim()
        ? data.category.trim()
        : pubId,
    format,
    theme,
    scene,
    writingMode:
      data.writingMode !== undefined
        ? parseEnum(
            data.writingMode,
            VALID_WRITING_MODES,
            "horizontal-tb",
            indexPath,
            "writingMode"
          )
        : undefined,
    readingDirection:
      data.readingDirection !== undefined
        ? parseEnum(
            data.readingDirection,
            VALID_READING_DIRECTIONS,
            "ltr",
            indexPath,
            "readingDirection"
          )
        : undefined,
    paperFinish:
      data.paperFinish !== undefined
        ? parseEnum(
            data.paperFinish,
            VALID_PAPER_FINISHES,
            "matte",
            indexPath,
            "paperFinish"
          )
        : undefined,
    binding:
      data.binding !== undefined
        ? parseEnum(
            data.binding,
            VALID_BINDINGS,
            "perfect",
            indexPath,
            "binding"
          )
        : undefined,
    cover: parseMagazineCoverSpec(data.cover, indexPath),
    displayOnRack:
      typeof data.displayOnRack === "boolean" ? data.displayOnRack : undefined,
    order: typeof data.order === "number" ? data.order : undefined,
    description:
      typeof data.description === "string"
        ? data.description.trim()
        : undefined,
    accentColor:
      typeof data.accentColor === "string"
        ? data.accentColor.trim()
        : undefined,
    paperTint:
      typeof data.paperTint === "string" ? data.paperTint.trim() : undefined,
    masthead: parseMastheadSpec(data.masthead, indexPath),
    photoTreatment:
      data.photoTreatment !== undefined
        ? parseEnum(
            data.photoTreatment,
            VALID_PHOTO_TREATMENTS,
            "monochrome",
            indexPath,
            "photoTreatment"
          )
        : undefined,
    headlineFont:
      data.headlineFont !== undefined
        ? parseEnum(
            data.headlineFont,
            VALID_TYPOGRAPHY_TONES,
            "serif",
            indexPath,
            "headlineFont"
          )
        : undefined,
    kioskPreview:
      data.kioskPreview !== undefined
        ? parseEnum(
            data.kioskPreview,
            VALID_KIOSK_PREVIEWS,
            "broadsheet",
            indexPath,
            "kioskPreview"
          )
        : undefined,
    startingIssueNumber:
      typeof data.startingIssueNumber === "number"
        ? data.startingIssueNumber
        : undefined,
    articlesPerEdition:
      typeof data.articlesPerEdition === "number"
        ? data.articlesPerEdition
        : undefined,
    sheets: parseSheetSpecs(data.sheets, indexPath),
    editions: parseEditionSpecs(data.editions, indexPath),
  };
}

function parseMagazineCoverSpec(
  raw: unknown,
  filePath: string
): MagazineCoverSpec | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new MarkdownParseError(
      filePath,
      "cover はオブジェクト形式で記述してください"
    );
  }
  const obj = raw as Record<string, unknown>;
  const imagePath =
    typeof obj.image === "string" && obj.image.trim()
      ? obj.image.trim()
      : typeof obj.heroImage === "string" && obj.heroImage.trim()
        ? obj.heroImage.trim()
        : undefined;
  return {
    heroImage: imagePath,
    overlay: typeof obj.overlay === "boolean" ? obj.overlay : undefined,
    logoStyle:
      obj.logoStyle !== undefined
        ? parseEnum(
            obj.logoStyle,
            VALID_COVER_LOGO_STYLES,
            "bold-banner",
            filePath,
            "cover.logoStyle"
          )
        : undefined,
    tagline:
      typeof obj.tagline === "string" && obj.tagline.trim()
        ? obj.tagline.trim()
        : undefined,
    sublines: Array.isArray(obj.sublines)
      ? obj.sublines
          .filter((x): x is string => typeof x === "string" && x.trim() !== "")
          .map((x) => x.trim())
      : undefined,
    badge:
      typeof obj.badge === "string" && obj.badge.trim()
        ? obj.badge.trim()
        : undefined,
    overlayColor:
      typeof obj.overlayColor === "string" && obj.overlayColor.trim()
        ? obj.overlayColor.trim()
        : undefined,
  };
}

function parseMastheadSpec(
  raw: unknown,
  filePath: string
): MastheadSpec | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new MarkdownParseError(
      filePath,
      "masthead はオブジェクト形式で記述してください"
    );
  }
  const obj = raw as Record<string, unknown>;
  return {
    variant:
      obj.variant !== undefined
        ? parseEnum(
            obj.variant,
            VALID_MASTHEAD_VARIANTS,
            "classic-frame",
            filePath,
            "masthead.variant"
          )
        : undefined,
    pattern:
      obj.pattern !== undefined
        ? parseEnum(
            obj.pattern,
            VALID_MASTHEAD_PATTERNS,
            "none",
            filePath,
            "masthead.pattern"
          )
        : undefined,
    font:
      obj.font !== undefined
        ? parseEnum(
            obj.font,
            VALID_TYPOGRAPHY_TONES,
            "serif",
            filePath,
            "masthead.font"
          )
        : undefined,
    showPageLabel:
      typeof obj.showPageLabel === "boolean" ? obj.showPageLabel : undefined,
    backgroundColor:
      typeof obj.backgroundColor === "string"
        ? obj.backgroundColor.trim()
        : undefined,
    textColor:
      typeof obj.textColor === "string" ? obj.textColor.trim() : undefined,
    borderColor:
      typeof obj.borderColor === "string" ? obj.borderColor.trim() : undefined,
  };
}

function defaultPublicationConfig(pubId: string): PublicationConfig {
  return {
    id: pubId,
    title: pubId,
    category: pubId,
    format: "newspaper",
    theme: "it-broadsheet",
    scene: "morning-table",
  };
}

function parseEnum<T extends string>(
  raw: unknown,
  allowed: ReadonlySet<T>,
  fallback: T,
  filePath: string,
  field: string
): T {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === "string" && allowed.has(raw as T)) {
    return raw as T;
  }
  throw new MarkdownParseError(
    filePath,
    `${field} の値が不正です: ${String(raw)}（許可: ${Array.from(allowed).join(", ")}）`
  );
}

function parseSheetSpecs(
  raw: unknown,
  filePath: string
): SheetSpec[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) {
    throw new MarkdownParseError(filePath, "sheets は配列で指定してください");
  }
  return raw.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new MarkdownParseError(
        filePath,
        `sheets[${idx}] はオブジェクトで指定してください`
      );
    }
    const obj = item as Record<string, unknown>;
    const page = typeof obj.page === "number" ? obj.page : idx + 1;
    const rawBlocks = Array.isArray(obj.blocks) ? obj.blocks : [];
    const blocks: BlockSpec[] = rawBlocks.map((b, bIdx) =>
      parseBlockSpec(b, filePath, `sheets[${idx}].blocks[${bIdx}]`)
    );
    return {
      page,
      template: typeof obj.template === "string" ? obj.template : undefined,
      sectionLabel:
        typeof obj.sectionLabel === "string" && obj.sectionLabel.trim()
          ? obj.sectionLabel.trim()
          : undefined,
      columns:
        typeof obj.columns === "number" && obj.columns >= 1 && obj.columns <= 12
          ? Math.round(obj.columns)
          : undefined,
      rows:
        typeof obj.rows === "number" && obj.rows >= 1 && obj.rows <= 12
          ? Math.round(obj.rows)
          : undefined,
      blocks,
    };
  });
}

function parseBlockSpec(
  raw: unknown,
  filePath: string,
  label: string
): BlockSpec {
  if (!raw || typeof raw !== "object") {
    throw new MarkdownParseError(filePath, `${label} が不正です`);
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.file !== "string" || !obj.file.trim()) {
    throw new MarkdownParseError(filePath, `${label}.file は必須です`);
  }
  const role =
    obj.role === undefined || obj.role === null
      ? undefined
      : parseEnum(obj.role, VALID_ROLES, "standard", filePath, `${label}.role`);
  let span: readonly [number, number] | undefined;
  if (Array.isArray(obj.span) && obj.span.length === 2) {
    const [cols, rows] = obj.span;
    if (typeof cols === "number" && typeof rows === "number") {
      span = [cols, rows];
    }
  }
  const headlineOrientation =
    obj.headlineOrientation === "horizontal" ||
    obj.headlineOrientation === "vertical"
      ? obj.headlineOrientation
      : undefined;
  const headlineStyle =
    obj.headlineStyle === "plain" ||
    obj.headlineStyle === "solid" ||
    obj.headlineStyle === "ruled" ||
    obj.headlineStyle === "photo-overlay" ||
    obj.headlineStyle === "horizontal-banner"
      ? obj.headlineStyle
      : undefined;
  const overlayPosition =
    obj.overlayPosition === "right" ||
    obj.overlayPosition === "left" ||
    obj.overlayPosition === "top-ribbon"
      ? obj.overlayPosition
      : undefined;
  const overlayTone =
    obj.overlayTone === "accent" ||
    obj.overlayTone === "highlight" ||
    obj.overlayTone === "sports-impact" ||
    obj.overlayTone === "sports-yellow" ||
    obj.overlayTone === "ink" ||
    obj.overlayTone === "paper"
      ? obj.overlayTone
      : undefined;
  const boxStyle =
    obj.boxStyle === "none" ||
    obj.boxStyle === "framed" ||
    obj.boxStyle === "double-frame" ||
    obj.boxStyle === "tinted"
      ? obj.boxStyle
      : undefined;
  const imagePlacement =
    obj.imagePlacement === "top" ||
    obj.imagePlacement === "side" ||
    obj.imagePlacement === "full-bleed" ||
    obj.imagePlacement === "none"
      ? obj.imagePlacement
      : undefined;
  return {
    file: obj.file.trim(),
    role,
    span,
    colSpan: typeof obj.colSpan === "number" ? obj.colSpan : undefined,
    rowSpan: typeof obj.rowSpan === "number" ? obj.rowSpan : undefined,
    col: typeof obj.col === "number" ? obj.col : undefined,
    row: typeof obj.row === "number" ? obj.row : undefined,
    imageSpan: typeof obj.imageSpan === "number" ? obj.imageSpan : undefined,
    imagePlacement,
    headlineStyle,
    headlineOrientation,
    overlayPosition,
    overlayTone,
    overlayBadge:
      typeof obj.overlayBadge === "string" && obj.overlayBadge.trim()
        ? obj.overlayBadge.trim()
        : undefined,
    boxStyle,
    tiers:
      typeof obj.tiers === "number" && obj.tiers >= 1 && obj.tiers <= 4
        ? Math.round(obj.tiers)
        : undefined,
  };
}

function parseEditionSpecs(
  raw: unknown,
  filePath: string
): EditionSpec[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) {
    throw new MarkdownParseError(filePath, "editions は配列で指定してください");
  }
  return raw.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new MarkdownParseError(
        filePath,
        `editions[${idx}] はオブジェクトで指定してください`
      );
    }
    const obj = item as Record<string, unknown>;
    const id =
      typeof obj.id === "string" && obj.id.trim()
        ? obj.id.trim()
        : `edition-${idx + 1}`;
    const kind: EditionKind =
      obj.kind === "extra" || obj.kind === "special" || obj.kind === "regular"
        ? obj.kind
        : "special";
    return {
      id,
      kind,
      number: typeof obj.number === "number" ? obj.number : undefined,
      title:
        typeof obj.title === "string" && obj.title.trim()
          ? obj.title.trim()
          : id,
      publishedAt:
        typeof obj.publishedAt === "string" ? obj.publishedAt : "2026-11-28",
      displayOnRack:
        typeof obj.displayOnRack === "boolean" ? obj.displayOnRack : undefined,
      articles: Array.isArray(obj.articles)
        ? obj.articles.filter((x): x is string => typeof x === "string")
        : undefined,
      sheets: parseSheetSpecs(obj.sheets, filePath),
    };
  });
}

function collectLocalImageRefs(article: Article): string[] {
  const refs: string[] = [];
  if (article.heroImage && isLocalAssetPath(article.heroImage)) {
    refs.push(article.heroImage);
  }
  for (const page of article.pages ?? []) {
    if (page.src && isLocalAssetPath(page.src)) {
      refs.push(page.src);
    }
  }
  for (const figure of article.figures ?? []) {
    if (figure.src && isLocalAssetPath(figure.src)) {
      refs.push(figure.src);
    }
  }
  return refs;
}

function isLocalAssetPath(src: string): boolean {
  return !/^(https?:\/\/|data:|\/)/i.test(src);
}

async function assertAssetExists(
  absPath: string,
  articlePath: string,
  relPath: string
): Promise<void> {
  try {
    await access(absPath);
  } catch {
    throw new MarkdownParseError(
      articlePath,
      `参照されている画像が見つかりません: ${relPath}（探索先: ${basename(absPath)}）`
    );
  }
}
