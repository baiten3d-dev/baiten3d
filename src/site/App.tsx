import { type JSX, useCallback, useEffect, useRef, useState } from "react";
import { ArchiveIndexView } from "../adapters/react/ArchiveIndexView";
import { NewspaperViewer } from "../adapters/react/NewspaperViewer";
import { NewsstandView } from "../adapters/react/NewsstandView";
import {
  type CompactPublicationPayload,
  decodeCompactPublicationPayload,
  type KioskSitePayload,
} from "../domain/siteDataCodec";
import type { ComposedPublication, ComposedSite } from "../domain/types";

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
  readonly initialFullPublication?: ComposedPublication;
}

export function SiteApp({
  site,
  assetBase,
  initialView,
  initialFullPublication,
}: SiteAppProps): JSX.Element {
  const [view, setView] = useState<InitialViewDescriptor>(initialView);
  const [standSite, setStandSite] = useState<ComposedSite | null>(() =>
    initialView.kind === "stand" || !initialFullPublication ? site : null
  );

  // 取得済みのフル媒体データ（紙面・全号・本文HTML入り）をメモリキャッシュ
  const pubCacheRef = useRef<Map<string, ComposedPublication>>(
    (() => {
      const cache = new Map<string, ComposedPublication>();
      if (initialFullPublication) {
        cache.set(initialFullPublication.config.id, initialFullPublication);
      } else {
        for (const pub of site.publications) {
          if (pub.sheets.length > 0) {
            cache.set(pub.config.id, pub);
          }
        }
      }
      return cache;
    })()
  );
  const [, setCacheVersion] = useState(0);

  const ensurePublicationLoaded = useCallback(
    async (pubId: string): Promise<ComposedPublication | null> => {
      const cached = pubCacheRef.current.get(pubId);
      if (cached) return cached;
      try {
        const res = await fetch(`${assetBase}${pubId}/pub-data.json`);
        if (!res.ok) return null;
        const payload = (await res.json()) as CompactPublicationPayload;
        const { publication } = decodeCompactPublicationPayload(payload);
        pubCacheRef.current.set(pubId, publication);
        setCacheVersion((v) => v + 1);
        return publication;
      } catch {
        return null;
      }
    },
    [assetBase]
  );

  const ensureStandLoaded = useCallback(async (): Promise<void> => {
    if (standSite) return;
    try {
      const res = await fetch(`${assetBase}kiosk-data.json`);
      if (!res.ok) return;
      const payload = (await res.json()) as KioskSitePayload;
      setStandSite(payload);
    } catch {
      // フォールバックとして初期 site を使う
    }
  }, [assetBase, standSite]);

  useEffect(() => {
    const onPopState = () => {
      window.location.reload();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigateToPublication = useCallback(
    async (nextView: Exclude<InitialViewDescriptor, { kind: "stand" }>) => {
      await ensurePublicationLoaded(nextView.publicationId);
      setView(nextView);
    },
    [ensurePublicationLoaded]
  );

  const navigateToStand = useCallback(
    async (standUrl: string) => {
      window.history.pushState(null, "", standUrl);
      await ensureStandLoaded();
      setView({ kind: "stand" });
    },
    [ensureStandLoaded]
  );

  if (view.kind === "stand") {
    return (
      <NewsstandView
        assetBase={assetBase}
        onSelectArticle={(pubId, slug) => {
          window.history.pushState(null, "", `${assetBase}${pubId}/${slug}/`);
          void navigateToPublication({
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
          void navigateToPublication({
            kind: "edition",
            publicationId: pubId,
            editionId,
          });
        }}
        site={standSite ?? site}
      />
    );
  }

  const pub =
    pubCacheRef.current.get(view.publicationId) ??
    site.publications.find((p) => p.config.id === view.publicationId) ??
    site.publications[0];

  if (!pub) {
    return <NewsstandView assetBase={assetBase} site={standSite ?? site} />;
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
          void navigateToStand(assetBase);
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
        void navigateToStand(standUrl);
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
