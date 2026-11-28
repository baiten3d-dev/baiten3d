import { type JSX, useState } from "react";
import { NewspaperViewer } from "../adapters/react/NewspaperViewer";
import { NewsstandView } from "../adapters/react/NewsstandView";
import type { ComposedSite } from "../domain/types";

export type InitialViewDescriptor =
  | { readonly kind: "stand" }
  | {
      readonly kind: "edition";
      readonly publicationId: string;
      readonly editionId?: string;
    }
  | {
      readonly kind: "article";
      readonly publicationId: string;
      readonly editionId?: string;
      readonly articleSlug: string;
      readonly page?: number;
    }
  | {
      readonly kind: "archive";
      readonly publicationId: string;
    };

export interface SiteAppProps {
  readonly site: ComposedSite;
  readonly assetBase: string;
  readonly initialView: InitialViewDescriptor;
}

export function SiteApp({
  site,
  assetBase,
  initialView,
}: SiteAppProps): JSX.Element {
  const [view, setView] = useState<InitialViewDescriptor>(initialView);

  if (view.kind === "stand") {
    return (
      <NewsstandView
        assetBase={assetBase}
        onSelectArticle={(pubId, slug) => {
          window.history.pushState(null, "", `${assetBase}${pubId}/${slug}/`);
          setView({
            kind: "article",
            publicationId: pubId,
            articleSlug: slug,
          });
        }}
        onSelectPublication={(pubId) => {
          window.history.pushState(null, "", `${assetBase}${pubId}/`);
          setView({ kind: "edition", publicationId: pubId });
        }}
        site={site}
      />
    );
  }

  const pub =
    site.publications.find((p) => p.config.id === view.publicationId) ??
    site.publications[0];

  if (!pub) {
    return <NewsstandView assetBase={assetBase} site={site} />;
  }

  return (
    <NewspaperViewer
      assetBase={assetBase}
      initialArticleSlug={
        view.kind === "article" ? view.articleSlug : undefined
      }
      initialEditionId={
        view.kind === "edition" || view.kind === "article"
          ? view.editionId
          : undefined
      }
      onBackToStand={() => {
        window.history.pushState(null, "", assetBase);
        setView({ kind: "stand" });
      }}
      onSelectArticle={(slug) => {
        window.history.pushState(
          null,
          "",
          `${assetBase}${pub.config.id}/${slug}/`
        );
      }}
      publication={pub}
    />
  );
}
