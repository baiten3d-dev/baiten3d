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

export interface BlockSpec {
  readonly file: string;
  readonly role?: BlockRole;
  readonly span?: readonly [columns: number, rows: number];
  readonly imageSpan?: number;
}

export interface SheetSpec {
  readonly page: number;
  readonly template?: string;
  readonly blocks: readonly BlockSpec[];
}

export interface Article {
  readonly slug: string;
  readonly file: string;
  readonly title: string;
  readonly publishedAt: string;
  readonly summary: string;
  readonly body: string;
  readonly heroImage?: string;
}

export interface PublicationConfig {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly format: PublicationFormat;
  readonly theme: NewspaperTheme;
  readonly scene: ReadingScene;
  readonly accentColor?: string;
  readonly paperTint?: string;
  readonly sheets?: readonly SheetSpec[];
}

export interface PlacedBlock {
  readonly article: Article;
  readonly role: BlockRole;
  readonly colSpan: number;
  readonly rowSpan: number;
  readonly imageSpan: number;
}

export interface ComposedSheet {
  readonly page: number;
  readonly template: string;
  readonly blocks: readonly PlacedBlock[];
}

export interface ComposedPublication {
  readonly config: PublicationConfig;
  readonly writingMode: WritingMode;
  readonly readingDirection: ReadingDirection;
  readonly sheets: readonly ComposedSheet[];
}

export type SiteEntryView = "stand" | "front-page";

export interface ArticleRoute {
  readonly publicationId: string;
  readonly articleSlug: string;
  readonly path: string;
  readonly canonicalPath: string;
  readonly editionKind: EditionKind;
  readonly page: number;
}

export interface ComposedSite {
  readonly entryView: SiteEntryView;
  readonly defaultPublicationId: string | null;
  readonly publications: readonly ComposedPublication[];
  readonly routes: readonly ArticleRoute[];
}
