import { describe, expect, it } from "vitest";
import { composeSite } from "../../src/application/composeSite";
import { composePublication } from "../../src/domain/layout";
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
});
