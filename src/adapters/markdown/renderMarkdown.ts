import rehypeHighlight from "rehype-highlight";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import YAML from "yaml";
import type {
  Article,
  ArticleFigure,
  ArticleHeading,
  ArticleLayoutSpec,
  BlockRole,
  BoxStyle,
  EditionKind,
  HeadlineOrientation,
  HeadlineStyle,
  ImagePageItem,
  ImagePlacement,
  OverlayPosition,
  OverlayTone,
} from "../../domain/types";

export interface FrontMatterResult {
  readonly data: Record<string, unknown>;
  readonly content: string;
}

export class MarkdownParseError extends Error {
  readonly filePath: string;

  constructor(filePath: string, message: string) {
    super(`${filePath}: ${message}`);
    this.name = "MarkdownParseError";
    this.filePath = filePath;
  }
}

const sanitizeSchema: Parameters<typeof rehypeSanitize>[0] = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [
      ...(defaultSchema.attributes?.code ?? []),
      ["className", /^language-./, /^hljs/],
    ],
    span: [...(defaultSchema.attributes?.span ?? []), ["className", /^hljs-/]],
    h2: [...(defaultSchema.attributes?.h2 ?? []), "id"],
    h3: [...(defaultSchema.attributes?.h3 ?? []), "id"],
    figure: ["className", "dataFigureId", "dataFigureKind"],
    figcaption: ["className"],
    div: ["className", "dataMermaid"],
  },
  tagNames: [...(defaultSchema.tagNames ?? []), "figure", "figcaption"],
};

/**
 * Markdown 文字列先頭の YAML front matter と本文を分離する。
 */
export function splitFrontMatter(
  raw: string,
  filePath: string
): FrontMatterResult {
  const normalized = raw.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { data: {}, content: normalized };
  }

  const endIndex = normalized.indexOf("\n---\n", 4);
  const eofEndIndex =
    endIndex === -1 && normalized.endsWith("\n---")
      ? normalized.length - 4
      : endIndex;

  if (eofEndIndex === -1) {
    throw new MarkdownParseError(
      filePath,
      "front matter の終端区切り `---` が見つかりません"
    );
  }

  const yamlSource = normalized.slice(4, eofEndIndex);
  const content = normalized.slice(eofEndIndex + 5).replace(/^\n+/, "");

  try {
    const parsed = YAML.parse(yamlSource);
    if (parsed === null || parsed === undefined) {
      return { data: {}, content };
    }
    if (typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new MarkdownParseError(
        filePath,
        "front matter はキー・値のマップ形式で記述してください"
      );
    }
    return { data: parsed as Record<string, unknown>, content };
  } catch (error) {
    if (error instanceof MarkdownParseError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new MarkdownParseError(
      filePath,
      `front matter の YAML 構文が不正です: ${message}`
    );
  }
}

/**
 * 1 記事の Markdown ファイルを解析し、HTML・見出し・横組み図表ボックスを含む Article へ変換する。
 */
export async function parseMarkdownArticle(
  raw: string,
  fileName: string,
  filePath: string
): Promise<Article> {
  const { data, content } = splitFrontMatter(raw, filePath);
  const slug = deriveSlug(data.slug, fileName);
  const { title, bodyWithoutH1 } = extractTitle(data.title, content, slug);

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeHighlight, { detect: false, ignoreMissing: true })
    .use(rehypeSanitize, sanitizeSchema)
    .use(rehypeStringify);

  const rendered = String(await processor.process(bodyWithoutH1));
  const { html, headings, figures } = enrichEditorialHtml(rendered);

  const summary =
    readOptionalString(data.summary) ??
    readOptionalString(data.description) ??
    extractLeadSummary(bodyWithoutH1);

  return {
    slug,
    file: fileName,
    title,
    subtitle: readOptionalString(data.subtitle),
    kicker: readOptionalString(data.kicker),
    author: readOptionalString(data.author),
    publishedAt: readDateString(data.publishedAt ?? data.date) ?? "2026-11-28",
    updatedAt: readDateString(data.updatedAt),
    summary,
    body: bodyWithoutH1.trim(),
    bodyHtml: html,
    headings,
    figures,
    heroImage: readOptionalString(data.heroImage ?? data.image),
    heroCaption: readOptionalString(data.heroCaption ?? data.imageCaption),
    pages: readImagePages(data.pages),
    paginateBy:
      data.paginateBy === "h2"
        ? "h2"
        : data.paginateBy === "none"
          ? "none"
          : undefined,
    editionId: readOptionalString(data.editionId),
    editionKind: readEditionKind(data.editionKind),
    pinned: data.pinned === true || data.featured === true,
    tags: readStringArray(data.tags),
    layout: readArticleLayout(data.layout),
  };
}

function enrichEditorialHtml(rawHtml: string): {
  html: string;
  headings: ArticleHeading[];
  figures: ArticleFigure[];
} {
  const headings: ArticleHeading[] = [];
  const figures: ArticleFigure[] = [];
  let headingCounter = 0;
  let figureCounter = 0;

  let html = rawHtml.replace(
    /<(h[23])>([\s\S]*?)<\/\1>/g,
    (_full, tag: "h2" | "h3", inner: string) => {
      headingCounter += 1;
      const text = stripHtmlTags(inner).trim();
      const id = `sec-${headingCounter}`;
      headings.push({
        id,
        level: tag === "h2" ? 2 : 3,
        text,
      });
      return `<${tag} id="${id}">${inner}</${tag}>`;
    }
  );

  // コード・Mermaid・表・画像を文書出現順に横組み囲み図表ボックスへ包む
  const blockPattern =
    /<pre><code(?:\s+class="([^"]*)")?>([\s\S]*?)<\/code><\/pre>|<table>([\s\S]*?)<\/table>|<p>\s*(<img\s+[^>]*>)\s*<\/p>/g;

  html = html.replace(
    blockPattern,
    (
      full,
      codeClass: string | undefined,
      codeInner: string | undefined,
      tableInner: string | undefined,
      imgTag: string | undefined
    ) => {
      figureCounter += 1;
      const id = `fig-${figureCounter}`;

      if (codeInner !== undefined) {
        const isMermaid = Boolean(codeClass?.includes("language-mermaid"));
        const language = codeClass
          ?.split(/\s+/)
          .find((token) => token.startsWith("language-"))
          ?.replace("language-", "");
        const kind = isMermaid ? "mermaid" : "code";
        const safeLang = (language ?? "code")
          .replace(/[^a-zA-Z0-9_+#.-]/g, "")
          .toUpperCase();
        const wrapped = isMermaid
          ? `<figure class="baiten-figure baiten-figure--mermaid" data-figure-id="${id}" data-figure-kind="mermaid" data-language="MERMAID"><div class="baiten-mermaid" data-mermaid="true">${codeInner}</div></figure>`
          : `<figure class="baiten-figure baiten-figure--code" data-figure-id="${id}" data-figure-kind="code" data-language="${safeLang || "CODE"}">${full}</figure>`;
        figures.push({ id, kind, language, html: wrapped });
        return wrapped;
      }

      if (tableInner !== undefined) {
        const wrapped = `<figure class="baiten-figure baiten-figure--table" data-figure-id="${id}" data-figure-kind="table">${full}</figure>`;
        figures.push({ id, kind: "table", html: wrapped });
        return wrapped;
      }

      const safeImg = imgTag ?? "";
      const src = safeImg.match(/src="([^"]*)"/)?.[1];
      const alt = safeImg.match(/alt="([^"]*)"/)?.[1];
      const caption = alt ? `<figcaption>${alt}</figcaption>` : "";
      const wrapped = `<figure class="baiten-figure baiten-figure--image" data-figure-id="${id}" data-figure-kind="image">${safeImg}${caption}</figure>`;
      figures.push({
        id,
        kind: "image",
        src,
        alt,
        caption: alt,
        html: wrapped,
      });
      return wrapped;
    }
  );

  return { html, headings, figures };
}

function deriveSlug(explicitSlug: unknown, fileName: string): string {
  if (typeof explicitSlug === "string" && explicitSlug.trim().length > 0) {
    return explicitSlug.trim();
  }
  return fileName
    .replace(/\.md$/i, "")
    .replace(/^\d+[-_]/, "")
    .toLowerCase();
}

function extractTitle(
  frontMatterTitle: unknown,
  content: string,
  fallback: string
): { title: string; bodyWithoutH1: string } {
  const h1Match = content.match(/^#\s+(.+)\n*/);
  if (typeof frontMatterTitle === "string" && frontMatterTitle.trim()) {
    const bodyWithoutH1 = h1Match ? content.slice(h1Match[0].length) : content;
    return { title: frontMatterTitle.trim(), bodyWithoutH1 };
  }
  if (h1Match?.[1]) {
    return {
      title: h1Match[1].trim(),
      bodyWithoutH1: content.slice(h1Match[0].length),
    };
  }
  return { title: fallback, bodyWithoutH1: content };
}

function extractLeadSummary(markdown: string): string {
  const plainLines = markdown
    .split("\n")
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith("#") &&
        !line.startsWith("```") &&
        !line.startsWith("|") &&
        !line.startsWith("![")
    );
  const firstParagraph = plainLines[0] ?? "";
  return firstParagraph.replace(/[*_`[\]()]/g, "").slice(0, 140);
}

function stripHtmlTags(input: string): string {
  return input.replace(/<[^>]+>/g, "");
}

function readOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readDateString(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return readOptionalString(value);
}

function readEditionKind(value: unknown): EditionKind | undefined {
  if (value === "regular" || value === "special" || value === "extra") {
    return value;
  }
  return undefined;
}

function readStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const strings = value.filter(
    (entry): entry is string => typeof entry === "string" && entry.trim() !== ""
  );
  return strings.length > 0 ? strings : undefined;
}

const VALID_ROLES = new Set<BlockRole>([
  "lead",
  "feature",
  "standard",
  "column-box",
]);
const VALID_HEADLINE_STYLES = new Set<HeadlineStyle>([
  "plain",
  "solid",
  "ruled",
  "photo-overlay",
  "horizontal-banner",
]);
const VALID_HEADLINE_ORIENTATIONS = new Set<HeadlineOrientation>([
  "vertical",
  "horizontal",
]);
const VALID_OVERLAY_POSITIONS = new Set<OverlayPosition>([
  "right",
  "left",
  "top-ribbon",
]);
const VALID_OVERLAY_TONES = new Set<OverlayTone>([
  "accent",
  "highlight",
  "sports-impact",
  "sports-yellow",
  "ink",
  "paper",
]);
const VALID_BOX_STYLES = new Set<BoxStyle>([
  "none",
  "framed",
  "double-frame",
  "tinted",
]);
const VALID_IMAGE_PLACEMENTS = new Set<ImagePlacement>([
  "top",
  "side",
  "full-bleed",
  "none",
]);

function readArticleLayout(raw: unknown): ArticleLayoutSpec | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const spanArr =
    Array.isArray(obj.span) &&
    obj.span.length === 2 &&
    typeof obj.span[0] === "number" &&
    typeof obj.span[1] === "number"
      ? (obj.span as [number, number])
      : undefined;

  const colSpan =
    typeof obj.colSpan === "number"
      ? obj.colSpan
      : spanArr
        ? spanArr[0]
        : undefined;
  const rowSpan =
    typeof obj.rowSpan === "number"
      ? obj.rowSpan
      : spanArr
        ? spanArr[1]
        : undefined;

  const spec: ArticleLayoutSpec = {
    role: readAllowed(obj.role, VALID_ROLES),
    colSpan,
    rowSpan,
    col: typeof obj.col === "number" ? obj.col : undefined,
    row: typeof obj.row === "number" ? obj.row : undefined,
    imageSpan: typeof obj.imageSpan === "number" ? obj.imageSpan : undefined,
    imagePlacement: readAllowed(obj.imagePlacement, VALID_IMAGE_PLACEMENTS),
    headlineStyle: readAllowed(obj.headlineStyle, VALID_HEADLINE_STYLES),
    headlineOrientation: readAllowed(
      obj.headlineOrientation,
      VALID_HEADLINE_ORIENTATIONS
    ),
    overlayPosition: readAllowed(obj.overlayPosition, VALID_OVERLAY_POSITIONS),
    overlayTone: readAllowed(obj.overlayTone, VALID_OVERLAY_TONES),
    overlayBadge: readOptionalString(obj.overlayBadge),
    boxStyle: readAllowed(obj.boxStyle, VALID_BOX_STYLES),
    tiers:
      typeof obj.tiers === "number" && obj.tiers >= 1 && obj.tiers <= 4
        ? Math.round(obj.tiers)
        : undefined,
  };

  return Object.values(spec).some((v) => v !== undefined) ? spec : undefined;
}

function readAllowed<T extends string>(
  raw: unknown,
  allowed: ReadonlySet<T>
): T | undefined {
  return typeof raw === "string" && allowed.has(raw as T)
    ? (raw as T)
    : undefined;
}

function readImagePages(raw: unknown): ImagePageItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ImagePageItem[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      out.push({ src: item.trim() });
    } else if (item && typeof item === "object" && !Array.isArray(item)) {
      const obj = item as Record<string, unknown>;
      if (typeof obj.src === "string" && obj.src.trim()) {
        out.push({
          src: obj.src.trim(),
          alt: readOptionalString(obj.alt),
          caption: readOptionalString(obj.caption),
        });
      }
    }
  }
  return out.length > 0 ? out : undefined;
}
