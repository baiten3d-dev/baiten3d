import { describe, expect, it } from "vitest";
import { composePublication } from "../../src/domain/layout";
import {
  decodeCompactPublicationPayload,
  encodeCompactPublicationPayload,
  encodeKioskSitePayload,
} from "../../src/domain/siteDataCodec";
import type { ComposedSite } from "../../src/domain/types";

describe("siteDataCodec", () => {
  const pub = composePublication(
    {
      id: "it-news",
      title: "バイテン開発新報",
      category: "IT・技術",
      format: "newspaper",
      theme: "it-broadsheet",
      scene: "morning-table",
    },
    [
      {
        slug: "lead-story",
        file: "01-lead.md",
        title: "一面見出し",
        publishedAt: "2026-11-30",
        summary: "一面要約テキスト",
        body: "あ".repeat(1200),
        bodyHtml: `<p>${"い".repeat(2000)}</p>`,
        heroImage: "images/lead.avif",
      },
      {
        slug: "second-story",
        file: "02-second.md",
        title: "二面見出し",
        publishedAt: "2026-11-29",
        summary: "二面要約テキスト",
        body: "う".repeat(900),
        bodyHtml: `<p>${"え".repeat(1500)}</p>`,
      },
    ]
  );

  const site: ComposedSite = {
    title: "Baiten3D",
    entryView: "stand",
    defaultPublicationId: "it-news",
    publications: [pub],
    routes: [],
    editionRoutes: [],
  };

  it("売店用 kiosk-data ペイロードは本文HTMLや長文本文を除外しつつ見出し・検索情報を保持する", () => {
    const kiosk = encodeKioskSitePayload(site);
    const serialized = JSON.stringify(kiosk);
    expect(serialized).not.toContain("いいいい");
    expect(serialized).not.toContain("ええええ");
    expect(kiosk.publications[0]?.allArticles.map((a) => a.slug)).toEqual([
      "lead-story",
      "second-story",
    ]);
    expect(
      kiosk.publications[0]?.latestEdition?.leadArticle?.body.length
    ).toBeLessThanOrEqual(260);
  });

  it("単一媒体ペイロードは記事辞書で重複排除し、復元後に元の紙面・号・全記事を完全再現する", () => {
    const compact = encodeCompactPublicationPayload(site, pub);
    const fullSize = JSON.stringify(pub).length;
    const compactSize = JSON.stringify(compact).length;
    expect(compactSize).toBeLessThan(fullSize * 0.5);

    const { publication: decoded } = decodeCompactPublicationPayload(compact);
    expect(decoded.config.id).toBe(pub.config.id);
    expect(decoded.allArticles.map((a) => a.slug)).toEqual(
      pub.allArticles.map((a) => a.slug)
    );
    expect(decoded.sheets.length).toBe(pub.sheets.length);
    expect(decoded.latestEdition?.leadArticle?.bodyHtml).toBe(
      pub.latestEdition?.leadArticle?.bodyHtml
    );
    expect(decoded.sheets[0]?.blocks[0]?.article.title).toBe("一面見出し");
  });
});
