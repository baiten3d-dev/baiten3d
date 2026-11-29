import { describe, expect, it } from "vitest";
import { composeSite } from "../../src/application/composeSite";
import {
  composePublication,
  validateAndPackSheetBlocks,
} from "../../src/domain/layout";
import type { Article, PublicationConfig } from "../../src/domain/types";

const sampleArticles: Article[] = [
  {
    slug: "webgpu-era",
    file: "webgpu-era.md",
    title: "次世代Web出版が本格始動",
    publishedAt: "2026-11-28",
    summary: "Markdownから立体紙面を自動組版する。",
    body: "本文テスト1",
    heroImage: "desk.avif",
  },
  {
    slug: "column-denno",
    file: "column-denno.md",
    title: "電脳春秋",
    publishedAt: "2026-11-27",
    summary: "朝の食卓と新聞の手触り。",
    body: "本文テスト2",
  },
  {
    slug: "light-3d-cwv",
    file: "light-3d-cwv.md",
    title: "表示速度百点を維持する設計",
    publishedAt: "2026-11-26",
    summary: "初期DOM優先でLCPを守る。",
    body: "本文テスト3",
  },
];

const itConfig: PublicationConfig = {
  id: "it-news",
  title: "IT情報新聞",
  category: "IT・技術",
  format: "newspaper",
  theme: "it-broadsheet",
  scene: "morning-table",
  sheets: [
    {
      page: 1,
      template: "front-lead",
      blocks: [
        {
          file: "webgpu-era.md",
          role: "lead",
          span: [2, 2],
          imageSpan: 2,
        },
        {
          file: "column-denno.md",
          role: "column-box",
        },
      ],
    },
  ],
};

describe("紙面ブロック組版とサイト編成", () => {
  it("index.md のブロック貫通指定を反映し、未指定記事を自動配置する", () => {
    const composed = composePublication(itConfig, sampleArticles);

    expect(composed.writingMode).toBe("vertical-rl");
    expect(composed.readingDirection).toBe("rtl");
    expect(composed.sheets).toHaveLength(2);

    const leadBlock = composed.sheets[0]?.blocks[0];
    expect(leadBlock?.role).toBe("lead");
    expect(leadBlock?.colSpan).toBe(2);
    expect(leadBlock?.rowSpan).toBe(2);
    expect(leadBlock?.imageSpan).toBe(2);

    const autoSheet = composed.sheets[1];
    expect(autoSheet?.page).toBe(2);
    expect(autoSheet?.blocks[0]?.article.slug).toBe("light-3d-cwv");
  });

  it("1媒体のみなら一面直開き、複数媒体なら駅売店を入口にする", () => {
    const singleSite = composeSite([
      { config: itConfig, articles: sampleArticles },
    ]);
    expect(singleSite.entryView).toBe("front-page");
    expect(singleSite.routes[0]?.path).toBe("/it-news/webgpu-era/");
    expect(singleSite.routes[0]?.canonicalPath).toBe("/it-news/webgpu-era/");
    expect(singleSite.routes[0]?.editionKind).toBe("regular");

    const multiSite = composeSite([
      { config: itConfig, articles: sampleArticles },
      {
        config: {
          ...itConfig,
          id: "sports",
          title: "グリモアスポーツ",
          category: "スポーツ・速報",
          theme: "sports",
          sheets: undefined,
        },
        articles: sampleArticles.slice(0, 1),
      },
    ]);
    expect(multiSite.entryView).toBe("stand");
  });

  it("6列×6段ブロック割付で列幅超過・座標衝突・容量超過を検出して安全にパッキングする", () => {
    const baseArticle = sampleArticles[0];
    if (!baseArticle) throw new Error("sampleArticles[0] missing");

    const a1 = { ...baseArticle, slug: "a1", file: "a1.md" };
    const a2 = { ...baseArticle, slug: "a2", file: "a2.md" };
    const a3 = { ...baseArticle, slug: "a3", file: "a3.md" };

    const result = validateAndPackSheetBlocks("test-pub", 2, 6, 6, [
      {
        article: a1,
        role: "feature",
        colSpan: 8, // 6列超過 -> クランプ警告
        rowSpan: 4,
        colStart: 1,
        rowStart: 1,
        imageSpan: 1,
      },
      {
        article: a2,
        role: "standard",
        colSpan: 6,
        rowSpan: 2,
        colStart: 1, // a1 と (1,1) で衝突 -> 空き (1,5) へ自動配置
        rowStart: 1,
        imageSpan: 0,
      },
      {
        article: a3,
        role: "standard",
        colSpan: 2,
        rowSpan: 2, // 残り0段 -> 次面へ押し出し
        imageSpan: 0,
      },
    ]);

    expect(result.placed).toHaveLength(2);
    expect(result.placed[0]?.colSpan).toBe(6);
    expect(result.placed[1]?.rowStart).toBe(5);
    expect(result.overflow).toHaveLength(1);
    expect(result.overflow[0]?.article.slug).toBe("a3");
    expect(result.warnings.map((w) => w.code)).toEqual([
      "COL_SPAN_CLAMPED",
      "CELL_COLLISION",
      "SHEET_OVERFLOW",
    ]);
  });

  it("記事Markdownのlayout frontmatter（photo-overlay等）を紙面ブロックへ自動継承する", () => {
    const sportsArticle: Article = {
      slug: "walkoff",
      file: "walkoff.md",
      title: "劇的サヨナラ弾！",
      publishedAt: "2026-11-28",
      summary: "概要",
      body: "本文",
      heroImage: "images/pitcher.webp",
      layout: {
        role: "lead",
        colSpan: 5,
        rowSpan: 4,
        headlineStyle: "photo-overlay",
        overlayPosition: "right",
        overlayTone: "sports-impact",
        overlayBadge: "日本シリーズ第4戦",
      },
    };

    const composed = composePublication(
      {
        id: "sports",
        title: "グリモアスポーツ",
        category: "スポーツ",
        format: "newspaper",
        theme: "sports",
        scene: "morning-table",
        sheets: [
          {
            page: 1,
            template: "front-lead",
            blocks: [{ file: "walkoff.md" }],
          },
        ],
      },
      [sportsArticle]
    );

    const block = composed.sheets[0]?.blocks[0];
    expect(block?.headlineStyle).toBe("photo-overlay");
    expect(block?.overlayTone).toBe("sports-impact");
    expect(block?.overlayBadge).toBe("日本シリーズ第4戦");
    expect(block?.colSpan).toBe(5);
  });

  it("broadsheet-12dan一面では右上6セル(題字・きょうの紙面)を予約し、記事ブロックの衝突を自動で回避する", () => {
    const baseArticle = sampleArticles[0];
    if (!baseArticle) throw new Error("sampleArticles[0] missing");

    const composed = composePublication(
      {
        id: "it-news",
        title: "IT情報新聞",
        category: "IT・技術",
        format: "newspaper",
        theme: "it-broadsheet",
        scene: "morning-table",
        sheets: [
          {
            page: 1,
            template: "broadsheet-12dan",
            blocks: [
              {
                file: "webgpu-era.md",
                role: "lead",
                col: 1, // 予約済み題字エリア(1,1,1x6)と衝突 -> 空き領域へ自動配置
                row: 1,
                colSpan: 3,
                rowSpan: 6,
              },
              {
                file: "column-denno.md",
                role: "column-box",
                col: 1,
                row: 11,
                colSpan: 4,
                rowSpan: 2,
              },
            ],
          },
        ],
      },
      sampleArticles
    );

    const sheet1 = composed.sheets[0];
    expect(sheet1?.columns).toBe(6);
    expect(sheet1?.rows).toBe(12);
    expect(sheet1?.blocks[0]?.colStart).toBe(2);
    expect(sheet1?.blocks[0]?.rowStart).toBe(1);
    expect(sheet1?.blocks[1]?.colStart).toBe(1);
    expect(sheet1?.blocks[1]?.rowStart).toBe(11);
    expect(
      composed.layoutWarnings.some((w) => w.code === "CELL_COLLISION")
    ).toBe(true);
  });
});
