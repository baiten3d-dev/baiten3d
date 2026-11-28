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
  const initialRaw = container.getAttribute("data-initial-view");
  const initialView: InitialViewDescriptor = initialRaw
    ? (JSON.parse(initialRaw) as InitialViewDescriptor)
    : { kind: "stand" };

  const res = await fetch(`${rootMeta}site-data.json`);
  if (!res.ok) return;
  const siteData = await res.json();

  createRoot(container).render(
    <SiteApp assetBase={rootMeta} initialView={initialView} site={siteData} />
  );
}

void bootstrap();
