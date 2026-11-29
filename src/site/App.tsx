import { type JSX, useEffect, useState } from "react";
import { ArchiveIndexView } from "../adapters/react/ArchiveIndexView";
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

  useEffect(() => {
    const onPopState = () => {
      window.location.reload();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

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
        onSelectPublication={(pubId, editionId) => {
          const url = editionId
            ? `${assetBase}${pubId}/editions/${editionId}/`
            : `${assetBase}${pubId}/`;
          window.history.pushState(null, "", url);
          setView({ kind: "edition", publicationId: pubId, editionId });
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

  if (view.kind === "archive") {
    return (
      <ArchiveIndexView
        assetBase={assetBase}
        onBackToLatest={() => {
          window.history.pushState(null, "", `${assetBase}${pub.config.id}/`);
          setView({ kind: "edition", publicationId: pub.config.id });
        }}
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
          setView({
            kind: "article",
            publicationId: pub.config.id,
            articleSlug: slug,
          });
        }}
        publication={pub}
      />
    );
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
        const standUrl =
          pub.config.format === "magazine"
            ? `${assetBase}?bay=magazine`
            : assetBase;
        window.history.pushState(null, "", standUrl);
        setView({ kind: "stand" });
      }}
      onOpenArchive={() => {
        window.history.pushState(
          null,
          "",
          `${assetBase}${pub.config.id}/archive/`
        );
        setView({ kind: "archive", publicationId: pub.config.id });
      }}
      onSelectEdition={(editionId) => {
        const isLatest = pub.latestEdition?.id === editionId;
        const url = isLatest
          ? `${assetBase}${pub.config.id}/`
          : `${assetBase}${pub.config.id}/editions/${editionId}/`;
        window.history.pushState(null, "", url);
        setView({
          kind: "edition",
          publicationId: pub.config.id,
          editionId,
        });
      }}
      publication={pub}
    />
  );
}
