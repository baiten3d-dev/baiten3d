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

  it("paginateBy: h2 で同一 slug が複数ページへ分割されても各ページの本文・見出し・画像差分を重複させず復元する", () => {
    const h2Pub = composePublication(
      {
        id: "h2-mag",
        title: "H2分割検証誌",
        category: "特集",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
      },
      [
        {
          slug: "long-report",
          file: "01-long.md",
          title: "長編レポート",
          subtitle: "初回ページ専用サブタイトル",
          publishedAt: "2026-11-30",
          summary: "長編の要約",
          heroImage: "images/hero.avif",
          heroCaption: "表紙写真",
          paginateBy: "h2",
          body: "冒頭リード\n\n## 第一章\n一章の本文\n\n## 第二章\n二章の本文",
          bodyHtml:
            "<p>冒頭リード</p><h2>第一章</h2><p>一章の本文</p><h2>第二章</h2><p>二章の本文</p>",
        },
      ]
    );
    const h2Site: ComposedSite = {
      title: "Baiten3D",
      entryView: "stand",
      defaultPublicationId: "h2-mag",
      publications: [h2Pub],
      routes: [],
      editionRoutes: [],
    };

    const compact = encodeCompactPublicationPayload(h2Site, h2Pub);
    const roundTripped = JSON.parse(JSON.stringify(compact));
    const { publication: decoded } =
      decodeCompactPublicationPayload(roundTripped);

    const contentSheets = decoded.sheets.filter(
      (s) => s.template !== "magazine-toc"
    );
    expect(contentSheets.length).toBeGreaterThanOrEqual(2);
    const bodies = contentSheets.map(
      (s) => s.blocks[0]?.article.bodyHtml ?? ""
    );
    // 各ページの本文が重複せず、ページ固有の H2 セクションを保持する
    expect(new Set(bodies).size).toBe(contentSheets.length);
    expect(bodies[0]).toContain("冒頭リード");
    expect(bodies.some((b) => b.includes("二章の本文"))).toBe(true);
    // 2ページ目以降は先頭ページ専用の heroImage / subtitle が漏れない
    expect(contentSheets[0]?.blocks[0]?.article.heroImage).toBe(
      "images/hero.avif"
    );
    expect(contentSheets[1]?.blocks[0]?.article.heroImage).toBeUndefined();
    expect(contentSheets[1]?.blocks[0]?.article.subtitle).toBeUndefined();
    // 全文配列（記事リーダー・検索用）は完全な全文を保持
    expect(decoded.allArticles[0]?.bodyHtml).toContain("冒頭リード");
    expect(decoded.allArticles[0]?.bodyHtml).toContain("二章の本文");
  });
});
