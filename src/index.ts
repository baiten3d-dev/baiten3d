import "./styles/main.css";

export {
  ArchiveIndexView,
  type ArchiveIndexViewProps,
  NewspaperViewer,
  type NewspaperViewerProps,
  NewsstandView,
  type NewsstandViewProps,
} from "./adapters/react";
export {
  type ComposeSiteOptions,
  composeSite,
  type PublicationSource,
} from "./application/composeSite";
export { composePublication } from "./domain/layout";
export {
  computeMastheadTitleSizePx,
  type NormalizedOverlayTone,
  normalizeOverlayTone,
  publicationStyleToCssVars,
  type ResolvedMastheadStyle,
  type ResolvedPublicationStyle,
  resolvePublicationStyle,
} from "./domain/publicationStyle";
export type {
  Article,
  ArticleFigure,
  ArticleHeading,
  ArticleRoute,
  BlockRole,
  BlockSpec,
  ComposedEdition,
  ComposedPublication,
  ComposedSheet,
  ComposedSite,
  EditionKind,
  EditionRoute,
  EditionSpec,
  FigureKind,
  KioskPreviewVariant,
  MastheadPattern,
  MastheadSpec,
  MastheadVariant,
  NewspaperTheme,
  OverlayTone,
  PhotoTreatment,
  PlacedBlock,
  PublicationConfig,
  PublicationFormat,
  ReadingDirection,
  ReadingScene,
  SheetSpec,
  SiteEntryView,
  TypographyTone,
  WritingMode,
} from "./domain/types";
