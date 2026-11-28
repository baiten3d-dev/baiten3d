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
  NewspaperTheme,
  PlacedBlock,
  PublicationConfig,
  PublicationFormat,
  ReadingDirection,
  ReadingScene,
  SheetSpec,
  SiteEntryView,
  WritingMode,
} from "./domain/types";
