import { describe, expect, it } from "vitest";
import { composePublication } from "../../src/domain/layout";
import {
  chunkRackRows,
  isSafeNavigationHref,
  resolveRackSlots,
} from "../../src/domain/rack";
import type { Article, PublicationConfig } from "../../src/domain/types";

function makeArticle(slug: string, publishedAt: string): Article {
  return {
    slug,
    file: `${slug}.md`,
    title: `タイトル ${slug}`,
    publishedAt,
    summary: "要約",
    body: "本文",
  };
}

function makeMag(
  id: string,
  category: string,
  publishedAt: string,
  overrides: Partial<PublicationConfig> = {}
) {
  return composePublication(
    {
      id,
      title: `誌名 ${id}`,
      category,
      format: "magazine",
      theme: "classic",
      scene: "morning-table",
      ...overrides,
    },
    [makeArticle(`${id}-01`, publishedAt)]
  );
}

describe("ラック陳列ルール（displayOnRack・カテゴリー最新1冊保証・多段分割）", () => {
  it("同一カテゴリーの複数雑誌を並立でき、displayOnRack: false はラックから外れる", () => {
    const vol1 = makeMag("comic-01", "コミック", "2026-10-01", {
      displayOnRack: false,
    });
    const vol2 = makeMag("comic-02", "コミック", "2026-11-01", {
      displayOnRack: true,
    });
    const vol3 = makeMag("comic-03", "コミック", "2026-11-20");

    const slots = resolveRackSlots([vol1, vol2, vol3], "magazine");
    expect(slots.map((s) => s.publication.config.id)).toEqual([
      "comic-02",
      "comic-03",
    ]);
  });

  it("同一カテゴリーの全冊が displayOnRack: false でも最新公開日の1冊は自動でラック陳列される", () => {
    const oldVol = makeMag("comic-old", "コミック", "2026-09-01", {
      displayOnRack: false,
    });
    const latestVol = makeMag("comic-latest", "コミック", "2026-11-28", {
      displayOnRack: false,
    });
    const techMag = makeMag("tech-01", "技術", "2026-11-10", {
      displayOnRack: true,
    });

    const slots = resolveRackSlots([oldVol, latestVol, techMag], "magazine");
    expect(slots.map((s) => s.publication.config.id)).toEqual([
      "comic-latest",
      "tech-01",
    ]);
  });

  it("過去号に editions[].displayOnRack: true を指定すると同一媒体から複数号をラック陳列できる", () => {
    const serial = composePublication(
      {
        id: "serial-comic",
        title: "連載コミック",
        category: "コミック",
        format: "magazine",
        theme: "editorial",
        scene: "cafe-table",
        editions: [
          {
            id: "vol-2",
            kind: "regular",
            number: 2,
            title: "第2巻",
            publishedAt: "2026-11-28",
            articles: ["ep2.md"],
          },
          {
            id: "vol-1",
            kind: "regular",
            number: 1,
            title: "第1巻",
            publishedAt: "2026-10-28",
            displayOnRack: true,
            articles: ["ep1.md"],
          },
        ],
      },
      [makeArticle("ep2", "2026-11-28"), makeArticle("ep1", "2026-10-28")]
    );

    const slots = resolveRackSlots([serial], "magazine");
    expect(slots).toHaveLength(2);
    expect(slots[0]?.edition).toBeUndefined();
    expect(slots[1]?.edition?.id).toBe("vol-1");
  });

  it("5冊以上は4冊単位で多段ラック行へ分割し、安全なリンクURLのみ許可する", () => {
    expect(chunkRackRows([1, 2, 3, 4, 5, 6], 4)).toEqual([
      [1, 2, 3, 4],
      [5, 6],
    ]);
    expect(isSafeNavigationHref("/")).toBe(true);
    expect(isSafeNavigationHref("../")).toBe(true);
    expect(isSafeNavigationHref("https://example.com/home/")).toBe(true);
    expect(isSafeNavigationHref("javascript:alert(1)")).toBe(false);
    expect(isSafeNavigationHref("//evil.example.com")).toBe(false);
  });
});
