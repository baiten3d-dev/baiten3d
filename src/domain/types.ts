export type PublicationFormat = "newspaper" | "magazine";

export type EditionKind = "regular" | "special" | "extra";

export type WritingMode = "vertical-rl" | "horizontal-tb";

export type ReadingDirection = "rtl" | "ltr";

/**
 * 紙面の基本スタイルプリセット（任意。どのジャンルでも `accentColor` / `paperTint` /
 * `masthead` / `photoTreatment` で個別に上書きして表現できる）。
 * 旧ジャンル名（`it-broadsheet` / `sports` / `economic` / `culture`）は互換エイリアスとして維持。
 */
export type NewspaperTheme =
  | "classic"
  | "bold"
  | "ledger"
  | "editorial"
  | "it-broadsheet"
  | "sports"
  | "economic"
  | "culture";

export type MastheadVariant = "classic-frame" | "solid-banner" | "minimal-rule";

export type MastheadPattern = "none" | "diagonal" | "dots" | "lattice";

export type PhotoTreatment = "monochrome" | "color" | "warm";

export type KioskPreviewVariant = "broadsheet" | "impact" | "ledger";

export type TypographyTone = "serif" | "sans";

export interface MastheadSpec {
  readonly variant?: MastheadVariant;
  readonly pattern?: MastheadPattern;
  readonly font?: TypographyTone;
  readonly showPageLabel?: boolean;
  readonly backgroundColor?: string;
  readonly textColor?: string;
  readonly borderColor?: string;
}

export type PaperFinish = "matte" | "glossy" | "uncoated";

export type BindingStyle = "perfect" | "saddle";

export type CoverLogoStyle =
  | "bold-banner"
  | "editorial-serif"
  | "vertical-stamp";

export interface MagazineCoverSpec {
  /** 表紙1枚絵のローカル画像パス（`cover.image` でも指定可能） */
  readonly heroImage?: string;
  /**
   * 表紙画像の上にタイトル／帯などの HTML テキストを重ねるか。
   * 表紙1枚絵がある場合の既定は `false`（1枚絵をそのまま表示）。画像未指定時は自動でフォールバック表示。
   */
  readonly overlay?: boolean;
  readonly logoStyle?: CoverLogoStyle;
  readonly tagline?: string;
  readonly sublines?: readonly string[];
  readonly badge?: string;
  readonly overlayColor?: string;
}

export interface ImagePageItem {
  readonly src: string;
  readonly alt?: string;
  readonly caption?: string;
}

export type ReadingScene = "morning-table" | "cafe-table" | "night-desk";

export type BlockRole = "lead" | "feature" | "standard" | "column-box";

export type HeadlineOrientation = "vertical" | "horizontal";

export type HeadlineStyle =
  | "plain"
  | "solid"
  | "ruled"
  | "photo-overlay"
  | "horizontal-banner";

export type OverlayPosition = "right" | "left" | "top-ribbon";

export type OverlayTone =
  | "accent"
  | "highlight"
  | "ink"
  | "paper"
  | "sports-impact"
  | "sports-yellow";

export type BoxStyle = "none" | "framed" | "double-frame" | "tinted";

export type ImagePlacement = "top" | "side" | "full-bleed" | "none";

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

/**
 * 記事 Markdown の frontmatter (`layout:`) または `index.md` の `sheets[].blocks[]` で
 * 1ブロックのグリッド占有（列×段）と見出し・写真・囲み表現を宣言する仕様。
 */
export interface ArticleLayoutSpec {
  readonly role?: BlockRole;
  readonly colSpan?: number;
  readonly rowSpan?: number;
  readonly col?: number;
  readonly row?: number;
  readonly imageSpan?: number;
  readonly imagePlacement?: ImagePlacement;
  readonly headlineStyle?: HeadlineStyle;
  readonly headlineOrientation?: HeadlineOrientation;
  readonly overlayPosition?: OverlayPosition;
  readonly overlayTone?: OverlayTone;
  readonly overlayBadge?: string;
  readonly boxStyle?: BoxStyle;
  readonly tiers?: number;
}

export interface BlockSpec extends ArticleLayoutSpec {
  readonly file: string;
  readonly span?: readonly [columns: number, rows: number];
}

export interface SheetSpec {
  readonly page: number;
  readonly template?: string;
  readonly sectionLabel?: string;
  readonly columns?: number;
  readonly rows?: number;
  readonly blocks: readonly BlockSpec[];
}

export interface EditionSpec {
  readonly id: string;
  readonly kind: EditionKind;
  readonly number?: number;
  readonly title: string;
  readonly publishedAt: string;
  /** 売店ラックへこの号を個別に陳列するか（未指定は最新号のみ陳列、過去号はバックナンバーのみ） */
  readonly displayOnRack?: boolean;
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
  /** 1ページ1画像（漫画・写真集・グラビア等）を自動ページ展開するための画像ページ配列 */
  readonly pages?: readonly ImagePageItem[];
  /** 長編記事を H2 見出し単位で自動改ページするオプトイン指定（既定は1記事1ページ＋ページ内スクロール） */
  readonly paginateBy?: "none" | "h2";
  readonly editionId?: string;
  readonly editionKind?: EditionKind;
  readonly pinned?: boolean;
  readonly tags?: readonly string[];
  readonly layout?: ArticleLayoutSpec;
}

export interface PublicationConfig {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly format: PublicationFormat;
  readonly theme: NewspaperTheme;
  readonly scene: ReadingScene;
  readonly writingMode?: WritingMode;
  readonly readingDirection?: ReadingDirection;
  readonly paperFinish?: PaperFinish;
  readonly binding?: BindingStyle;
  readonly cover?: MagazineCoverSpec;
  /**
   * 売店ラックへ陳列するか（既定 `true`）。
   * `false` にしても一覧・検索・バックナンバー・直URLからは常に閲覧可能。
   * 同一カテゴリーの全冊が `false` の場合、そのカテゴリーの最新1冊は自動で陳列される。
   */
  readonly displayOnRack?: boolean;
  readonly order?: number;
  readonly description?: string;
  readonly accentColor?: string;
  readonly paperTint?: string;
  readonly masthead?: MastheadSpec;
  readonly photoTreatment?: PhotoTreatment;
  readonly headlineFont?: TypographyTone;
  readonly kioskPreview?: KioskPreviewVariant;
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
  readonly colStart?: number;
  readonly rowStart?: number;
  readonly imageSpan: number;
  readonly imagePlacement?: ImagePlacement;
  readonly headlineStyle?: HeadlineStyle;
  readonly headlineOrientation?: HeadlineOrientation;
  readonly overlayPosition?: OverlayPosition;
  readonly overlayTone?: OverlayTone;
  readonly overlayBadge?: string;
  readonly boxStyle?: BoxStyle;
  readonly tiers?: number;
  /** `full-bleed-image` テンプレート時に全面表示する対象ページ画像 */
  readonly pageImage?: ImagePageItem;
}

export interface ComposedSheet {
  readonly page: number;
  readonly template: string;
  readonly sectionLabel?: string;
  readonly columns?: number;
  readonly rows?: number;
  readonly blocks: readonly PlacedBlock[];
}

export type LayoutWarningCode =
  | "COL_SPAN_CLAMPED"
  | "ROW_SPAN_CLAMPED"
  | "CELL_COLLISION"
  | "SHEET_OVERFLOW";

export interface LayoutWarning {
  readonly code: LayoutWarningCode;
  readonly publicationId: string;
  readonly page: number;
  readonly file: string;
  readonly message: string;
}

export interface ComposedEdition {
  readonly id: string;
  readonly kind: EditionKind;
  readonly number?: number;
  readonly label: string;
  readonly title: string;
  readonly publishedAt: string;
  readonly displayOnRack?: boolean;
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
  readonly layoutWarnings?: readonly LayoutWarning[];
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

export interface SiteLink {
  readonly label: string;
  readonly href: string;
  readonly external?: boolean;
}

export interface SiteFooterConfig {
  readonly text?: string;
  readonly links?: readonly SiteLink[];
}

/**
 * サブパス配置や親サイト（ブログ・ポータル・3D空間等）との行き来を定義する汎用ナビゲーション設定。
 * 未設定時は一切表示しない。
 */
export interface SiteNavigationConfig {
  /** 親サイトへ戻る動線（売店ヘッダー左端・アーカイブ等へ表示） */
  readonly parentLink?: SiteLink;
  /** ヘッダー補助リンク（外部・親サイト内の別セクション等） */
  readonly headerLinks?: readonly SiteLink[];
  /** 任意フッター（テキストとリンク一覧） */
  readonly footer?: SiteFooterConfig;
}

export interface ComposedSite {
  readonly title: string;
  readonly description?: string;
  readonly entryView: SiteEntryView;
  readonly defaultPublicationId: string | null;
  readonly navigation?: SiteNavigationConfig;
  readonly publications: readonly ComposedPublication[];
  readonly routes: readonly ArticleRoute[];
  readonly editionRoutes: readonly EditionRoute[];
}
