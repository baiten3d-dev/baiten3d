import { createRoot } from "react-dom/client";
import "../styles/main.css";
import { type InitialViewDescriptor, SiteApp } from "./App";

async function bootstrap(): Promise<void> {
  const container = document.getElementById("baiten-root");
  if (!container) return;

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
    if (rawHref && !rawHref.startsWith("/") && !/^https?:\/\//i.test(rawHref)) {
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

  const res = await fetch(`${normalizedBase}site-data.json`);
  if (!res.ok) return;
  const siteData = await res.json();

  createRoot(container).render(
    <SiteApp
      assetBase={normalizedBase}
      initialView={initialView}
      site={siteData}
    />
  );
}

void bootstrap();
