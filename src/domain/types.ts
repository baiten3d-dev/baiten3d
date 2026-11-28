export type PublicationFormat = "newspaper" | "magazine";

export type EditionKind = "regular" | "special" | "extra";

export type WritingMode = "vertical-rl" | "horizontal-tb";

export type ReadingDirection = "rtl" | "ltr";

export type NewspaperTheme =
  | "it-broadsheet"
  | "sports"
  | "economic"
  | "culture";

export type ReadingScene = "morning-table" | "cafe-table" | "night-desk";

export type BlockRole = "lead" | "feature" | "standard" | "column-box";

export type HeadlineOrientation = "vertical" | "horizontal";

export type FigureKind = "image" | "code" | "table" | "mermaid";

export interface ArticleHeading {
  readonly id: string;
  readonly level: 2 | 3;
  readonly text: string;
}

export interface ArticleFigure {
  readonly id: string;
  readonly kind: FigureKind;
  readonly caption?: string;
  readonly alt?: string;
  readonly src?: string;
  readonly language?: string;
  readonly html: string;
}

export interface BlockSpec {
  readonly file: string;
  readonly role?: BlockRole;
  readonly span?: readonly [columns: number, rows: number];
  readonly imageSpan?: number;
  readonly headlineOrientation?: HeadlineOrientation;
  readonly tiers?: number;
}

export interface SheetSpec {
  readonly page: number;
  readonly template?: string;
  readonly columns?: number;
  readonly blocks: readonly BlockSpec[];
}

export interface EditionSpec {
  readonly id: string;
  readonly kind: EditionKind;
  readonly number?: number;
  readonly title: string;
  readonly publishedAt: string;
  readonly articles?: readonly string[];
  readonly sheets?: readonly SheetSpec[];
}

export interface Article {
  readonly slug: string;
  readonly file: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly kicker?: string;
  readonly author?: string;
  readonly publishedAt: string;
  readonly updatedAt?: string;
  readonly summary: string;
  readonly body: string;
  readonly bodyHtml?: string;
  readonly headings?: readonly ArticleHeading[];
  readonly figures?: readonly ArticleFigure[];
  readonly heroImage?: string;
  readonly heroCaption?: string;
  readonly editionId?: string;
  readonly editionKind?: EditionKind;
  readonly pinned?: boolean;
  readonly tags?: readonly string[];
}

export interface PublicationConfig {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly format: PublicationFormat;
  readonly theme: NewspaperTheme;
  readonly scene: ReadingScene;
  readonly order?: number;
  readonly description?: string;
  readonly accentColor?: string;
  readonly paperTint?: string;
  readonly startingIssueNumber?: number;
  readonly articlesPerEdition?: number;
  readonly sheets?: readonly SheetSpec[];
  readonly editions?: readonly EditionSpec[];
}

export interface PlacedBlock {
  readonly article: Article;
  readonly role: BlockRole;
  readonly colSpan: number;
  readonly rowSpan: number;
  readonly imageSpan: number;
  readonly headlineOrientation?: HeadlineOrientation;
  readonly tiers?: number;
}

export interface ComposedSheet {
  readonly page: number;
  readonly template: string;
  readonly columns?: number;
  readonly blocks: readonly PlacedBlock[];
}

export interface ComposedEdition {
  readonly id: string;
  readonly kind: EditionKind;
  readonly number?: number;
  readonly label: string;
  readonly title: string;
  readonly publishedAt: string;
  readonly sheets: readonly ComposedSheet[];
  readonly leadArticle: Article | null;
  readonly articleCount: number;
}

export interface ComposedPublication {
  readonly config: PublicationConfig;
  readonly writingMode: WritingMode;
  readonly readingDirection: ReadingDirection;
  readonly editions: readonly ComposedEdition[];
  readonly latestEdition: ComposedEdition | null;
  readonly allArticles: readonly Article[];
  readonly sheets: readonly ComposedSheet[];
}

export type SiteEntryView = "stand" | "front-page";

export interface ArticleRoute {
  readonly publicationId: string;
  readonly articleSlug: string;
  readonly path: string;
  readonly canonicalPath: string;
  readonly editionId: string;
  readonly editionKind: EditionKind;
  readonly page: number;
}

export interface EditionRoute {
  readonly publicationId: string;
  readonly editionId: string;
  readonly editionKind: EditionKind;
  readonly path: string;
}

export interface ComposedSite {
  readonly title: string;
  readonly description?: string;
  readonly entryView: SiteEntryView;
  readonly defaultPublicationId: string | null;
  readonly publications: readonly ComposedPublication[];
  readonly routes: readonly ArticleRoute[];
  readonly editionRoutes: readonly EditionRoute[];
}
