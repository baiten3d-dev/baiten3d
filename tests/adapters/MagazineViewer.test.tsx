import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  MagazineViewer,
  NewspaperViewer,
  NewsstandView,
} from "../../src/adapters/react";
import { composeSite } from "../../src/application/composeSite";
import { composePublication } from "../../src/domain/layout";
import type { Article, PublicationConfig } from "../../src/domain/types";

function makeArticle(overrides: Partial<Article> = {}): Article {
  return {
    slug: "feature-01",
    file: "01-feature.md",
    title: "立体Web組版の美学",
    subtitle: "余白と写真のバランス設計",
    kicker: "FEATURE 01",
    publishedAt: "2026-11-28",
    summary: "雑誌見開きの新しい表現を探る。",
    body: "画面の中で文章を読む行為を、手に取る体験へ引き戻す試みが広がっている。",
    bodyHtml:
      "<p>画面の中で文章を読む行為を、手に取る体験へ引き戻す試みが広がっている。</p>",
    heroImage: "images/cover.webp",
    ...overrides,
  };
}

describe("MagazineViewer & 1ページ1画像（full-bleed-image）", () => {
  it("雑誌は閉じた表紙から始まり、「表紙を開く」で見開きページへ展開できる（LTR左開き）", () => {
    const config: PublicationConfig = {
      id: "monthly-pixel",
      title: "MONTHLY PIXEL",
      category: "デザイン・技術",
      format: "magazine",
      theme: "classic",
      writingMode: "horizontal-tb",
      readingDirection: "ltr",
      scene: "morning-table",
      accentColor: "#1d4ed8",
      cover: {
        heroImage: "images/cover.webp",
        tagline: "特集 立体Web組版の美学",
        badge: "2026年12月号",
      },
      sheets: [
        {
          page: 1,
          template: "magazine-toc",
          sectionLabel: "CONTENTS",
          blocks: [],
        },
        {
          page: 2,
          template: "magazine-feature",
          blocks: [{ file: "01-feature.md" }],
        },
      ],
    };
    const pub = composePublication(config, [makeArticle()]);
    expect(pub.writingMode).toBe("horizontal-tb");
    expect(pub.readingDirection).toBe("ltr");

    const { container } = render(<NewspaperViewer publication={pub} />);
    expect(
      screen.getByRole("button", { name: "MONTHLY PIXELの表紙を開く" })
    ).toBeInTheDocument();
    // 表紙1枚絵がある場合はデフォルトでHTMLテキストを重ねない
    expect(container.querySelector(".baiten-mag-cover__inner")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "表紙を開く" }));
    // 3D表紙開閉ヒンジオーバーレイが起動し、下の見開きも準備される
    expect(screen.getByTestId("baiten-cover-hinge")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "目次" })).toBeInTheDocument();
    expect(container.querySelector(".baiten-mag-scroll")).not.toBeNull();
    expect(screen.getAllByText("立体Web組版の美学").length).toBeGreaterThan(0);
  });

  it("pages[] を持つ記事は自動で 1ページ1画像（full-bleed-image）シートへ展開され、右開きで閲覧できる", () => {
    const comicConfig: PublicationConfig = {
      id: "comic-baiten",
      title: "コミック売店",
      category: "コミック",
      format: "magazine",
      theme: "editorial",
      writingMode: "vertical-rl",
      readingDirection: "rtl",
      scene: "cafe-table",
    };
    const ep01 = makeArticle({
      slug: "ep01",
      file: "01-ep01.md",
      title: "第1話",
      pages: [
        { src: "images/p01.webp", alt: "1ページ目" },
        { src: "images/p02.webp", alt: "2ページ目" },
        { src: "images/p03.webp", alt: "3ページ目" },
        { src: "images/p04.webp", alt: "4ページ目" },
      ],
    });
    const pub = composePublication(comicConfig, [ep01]);
    expect(pub.readingDirection).toBe("rtl");
    expect(pub.sheets).toHaveLength(4);
    expect(pub.sheets.every((s) => s.template === "full-bleed-image")).toBe(
      true
    );
    expect(pub.sheets[0]?.blocks[0]?.pageImage?.src).toBe("images/p01.webp");

    const { container } = render(<MagazineViewer publication={pub} />);
    fireEvent.click(screen.getByRole("button", { name: "表紙を開く" }));
    const bleedSheets = container.querySelectorAll(
      '[data-template="full-bleed-image"]'
    );
    expect(bleedSheets.length).toBe(2);
    expect(screen.getByAltText("1ページ目")).toBeInTheDocument();
    expect(screen.getByAltText("2ページ目")).toBeInTheDocument();
  });

  it("駅売店で新聞ラックと雑誌・週刊誌ラックを右矢印・左矢印ボタンで横スライド移動できる", () => {
    const site = composeSite([
      {
        config: {
          id: "it-news",
          title: "IT情報新聞",
          category: "IT・技術",
          format: "newspaper",
          theme: "classic",
          scene: "morning-table",
        },
        articles: [
          makeArticle({
            slug: "news-1",
            file: "01-news.md",
            title: "新聞記事",
          }),
        ],
      },
      {
        config: {
          id: "monthly-pixel",
          title: "MONTHLY PIXEL",
          category: "デザイン・技術",
          format: "magazine",
          theme: "classic",
          scene: "morning-table",
        },
        articles: [makeArticle()],
      },
    ]);

    const { container } = render(<NewsstandView site={site} />);
    expect(container.querySelector(".baiten-kiosk")).toHaveAttribute(
      "data-active-bay",
      "newspaper"
    );

    fireEvent.click(
      screen.getByRole("button", { name: "雑誌・週刊誌ラックへ移動" })
    );
    expect(container.querySelector(".baiten-kiosk")).toHaveAttribute(
      "data-active-bay",
      "magazine"
    );

    fireEvent.click(screen.getByRole("button", { name: "新聞ラックへ移動" }));
    expect(container.querySelector(".baiten-kiosk")).toHaveAttribute(
      "data-active-bay",
      "newspaper"
    );
  });
});
