import "./styles/main.css";

export {
  NewspaperViewer,
  type NewspaperViewerProps,
} from "./adapters/react";
export {
  type ComposeSiteOptions,
  composeSite,
  type PublicationSource,
} from "./application/composeSite";
export { composePublication } from "./domain/layout";
export type {
  Article,
  ArticleRoute,
  BlockRole,
  BlockSpec,
  ComposedPublication,
  ComposedSheet,
  ComposedSite,
  EditionKind,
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
