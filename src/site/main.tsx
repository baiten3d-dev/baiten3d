import { createRoot } from "react-dom/client";
import "../styles/main.css";
import {
  type CompactPublicationPayload,
  decodeCompactPublicationPayload,
  type KioskSitePayload,
} from "../domain/siteDataCodec";
import type { ComposedPublication, ComposedSite } from "../domain/types";
import { type InitialViewDescriptor, SiteApp } from "./App";

declare global {
  interface Window {
    __baitenBootTimer?: ReturnType<typeof setTimeout>;
  }
}

function clearBootState(): void {
  if (window.__baitenBootTimer !== undefined) {
    clearTimeout(window.__baitenBootTimer);
    window.__baitenBootTimer = undefined;
  }
  document.documentElement.classList.remove("baiten-js-booting");
}

async function bootstrap(): Promise<void> {
  const container = document.getElementById("baiten-root");
  if (!container) {
    clearBootState();
    return;
  }

  let mounted = false;
  try {
    const rootMeta =
      document
        .querySelector('meta[name="baiten-root"]')
        ?.getAttribute("content") ?? "./";
    // 相対パス（./ や ../../）を初期表示 URL 基準のルート絶対パスへ正規化し、
    // SPA 遷移時の history.pushState / replaceState でパスがズレたり 404 になるのを防ぐ
    const resolvedPath = new URL(rootMeta, window.location.href).pathname;
    const normalizedBase = resolvedPath.endsWith("/")
      ? resolvedPath
      : `${resolvedPath}/`;

    for (const link of document.querySelectorAll<HTMLLinkElement>(
      'link[rel="icon"], link[rel="stylesheet"]'
    )) {
      const rawHref = link.getAttribute("href");
      if (
        rawHref &&
        !rawHref.startsWith("/") &&
        !/^https?:\/\//i.test(rawHref)
      ) {
        link.setAttribute(
          "href",
          new URL(rawHref, window.location.href).pathname
        );
      }
    }

    const initialRaw = container.getAttribute("data-initial-view");
    const initialView: InitialViewDescriptor = initialRaw
      ? (JSON.parse(initialRaw) as InitialViewDescriptor)
      : { kind: "stand" };

    let initialSite: ComposedSite | null = null;
    let initialFullPublication: ComposedPublication | null = null;

    if (initialView.kind === "stand") {
      const res = await fetch(`${normalizedBase}kiosk-data.json`);
      if (!res.ok) return;
      initialSite = (await res.json()) as KioskSitePayload;
    } else {
      const res = await fetch(
        `${normalizedBase}${initialView.publicationId}/pub-data.json`
      );
      if (!res.ok) return;
      const payload = (await res.json()) as CompactPublicationPayload;
      const { siteMeta, publication } =
        decodeCompactPublicationPayload(payload);
      initialFullPublication = publication;
      initialSite = {
        title: siteMeta.title,
        ...(siteMeta.description ? { description: siteMeta.description } : {}),
        entryView: siteMeta.entryView,
        defaultPublicationId: siteMeta.defaultPublicationId,
        ...(siteMeta.navigation ? { navigation: siteMeta.navigation } : {}),
        publications: [publication],
        routes: siteMeta.routes,
        editionRoutes: siteMeta.editionRoutes,
      };
    }

    if (!initialSite) return;

    createRoot(container).render(
      <SiteApp
        assetBase={normalizedBase}
        initialFullPublication={initialFullPublication ?? undefined}
        initialView={initialView}
        site={initialSite}
      />
    );
    mounted = true;
    requestAnimationFrame(() => clearBootState());
  } finally {
    if (!mounted) {
      clearBootState();
    }
  }
}

void bootstrap();
