import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewsstandView } from "../../src/adapters/react/NewsstandView";
import { composeSite } from "../../src/application/composeSite";

const site = composeSite(
  [
    {
      config: {
        id: "it-news",
        title: "IT情報新聞",
        category: "IT・技術",
        format: "newspaper",
        theme: "it-broadsheet",
        scene: "morning-table",
      },
      articles: [
        {
          slug: "webgpu-era",
          file: "01-webgpu-era.md",
          title: "次世代Web出版が本格始動",
          publishedAt: "2026-11-28",
          summary: "Markdownから立体紙面を自動組版する。",
          body: "本文",
        },
      ],
    },
    {
      config: {
        id: "sports",
        title: "グリモアスポーツ",
        category: "スポーツ・速報",
        format: "newspaper",
        theme: "sports",
        scene: "morning-table",
      },
      articles: [
        {
          slug: "walkoff-win",
          file: "01-walkoff-win.md",
          title: "劇的サヨナラ弾！新世代エース完封劇",
          publishedAt: "2026-11-28",
          summary: "九回二死からサヨナラ弾。",
          body: "本文",
        },
      ],
    },
  ],
  { title: "本日の新聞" }
);

describe("NewsstandView", () => {
  it("駅売店に新聞社が並び、クリックで選択コールバックが呼ばれる", () => {
    const onSelectPublication = vi.fn();
    render(
      <NewsstandView onSelectPublication={onSelectPublication} site={site} />
    );

    expect(screen.getByText("本日の新聞")).toBeInTheDocument();
    expect(screen.getByText("IT・技術")).toBeInTheDocument();
    expect(screen.getByText("スポーツ・速報")).toBeInTheDocument();

    fireEvent.click(screen.getByTitle("IT情報新聞（IT・技術）を開く"));
    expect(onSelectPublication).toHaveBeenCalledWith("it-news");
  });

  it("検索と「一覧」タブ切替で記事を絞り込んで開ける", () => {
    const onSelectArticle = vi.fn();
    render(<NewsstandView onSelectArticle={onSelectArticle} site={site} />);

    fireEvent.change(screen.getByPlaceholderText("記事・新聞社を検索"), {
      target: { value: "サヨナラ" },
    });
    expect(screen.getByText(/1紙・1件の記事/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "一覧" }));
    fireEvent.click(screen.getByRole("button", { name: /劇的サヨナラ弾/ }));
    expect(onSelectArticle).toHaveBeenCalledWith("sports", "walkoff-win");
  });

  it("navigation 設定で親サイト戻り導線・補助リンク・フッターを表示し、未設定時は表示しない", () => {
    const { rerender } = render(<NewsstandView site={site} />);
    expect(screen.queryByRole("link", { name: "ホームへ戻る" })).toBeNull();

    rerender(
      <NewsstandView
        navigation={{
          parentLink: { label: "ホームへ戻る", href: "/" },
          headerLinks: [{ label: "書庫", href: "/library/" }],
          footer: {
            text: "© 2026 Example",
            links: [{ label: "トップ", href: "/" }],
          },
        }}
        site={site}
      />
    );
    expect(screen.getByRole("link", { name: "ホームへ戻る" })).toHaveAttribute(
      "href",
      "/"
    );
    expect(screen.getByRole("link", { name: "書庫" })).toHaveAttribute(
      "href",
      "/library/"
    );
    expect(screen.getByText("© 2026 Example")).toBeInTheDocument();
  });

  it("雑誌のみ（新聞0紙）のサイトでも初回表示時からラック表紙画像(cover.avif)を描画する", () => {
    const magOnlySite = composeSite(
      [
        {
          config: {
            id: "mag-only",
            title: "特集マガジン",
            category: "特集",
            format: "magazine",
            theme: "classic",
            scene: "morning-table",
            cover: { heroImage: "images/cover.avif" },
          },
          articles: [
            {
              slug: "story-1",
              file: "01-story.md",
              title: "特集記事",
              publishedAt: "2026-11-30",
              summary: "要約",
              body: "本文",
            },
          ],
        },
      ],
      { title: "雑誌オンリー売店" }
    );

    const { container } = render(<NewsstandView site={magOnlySite} />);
    const coverImg = container.querySelector<HTMLImageElement>(
      "img.baiten-mag-card__photo"
    );
    expect(coverImg).not.toBeNull();
    expect(coverImg?.getAttribute("src")).toBe("./mag-only/images/cover.avif");
  });

  it("5冊以上の雑誌は4冊ごとに複数段へ分割され、ベイ切替で非アクティブベイのみ aria-hidden になる", () => {
    const pubs = [
      {
        config: {
          id: "news-1",
          title: "テスト新聞",
          category: "総合",
          format: "newspaper" as const,
          theme: "classic" as const,
          scene: "morning-table" as const,
        },
        articles: [
          {
            slug: "n1",
            file: "01.md",
            title: "新聞記事",
            publishedAt: "2026-11-30",
            summary: "要約",
            body: "本文",
          },
        ],
      },
      ...Array.from({ length: 5 }, (_, idx) => ({
        config: {
          id: `mag-${idx + 1}`,
          title: `テスト雑誌${idx + 1}`,
          category: `カテゴリ${idx + 1}`,
          format: "magazine" as const,
          theme: "classic" as const,
          scene: "morning-table" as const,
        },
        articles: [
          {
            slug: `m-${idx + 1}`,
            file: "01.md",
            title: `記事${idx + 1}`,
            publishedAt: "2026-11-30",
            summary: "要約",
            body: "本文",
          },
        ],
      })),
    ];

    const multiSite = composeSite(pubs, { title: "多段検証売店" });
    const { container } = render(<NewsstandView site={multiSite} />);

    const magSlide = container.querySelector(
      '.baiten-bay-slide[aria-label="雑誌・週刊誌ラック"]'
    );
    const newsSlide = container.querySelector(
      '.baiten-bay-slide[aria-label="新聞ラック"]'
    );
    expect(newsSlide).toHaveAttribute("aria-hidden", "false");
    expect(magSlide).toHaveAttribute("aria-hidden", "true");
    expect(magSlide?.querySelectorAll(".baiten-rack--magazine")).toHaveLength(
      2
    );

    fireEvent.click(screen.getByRole("tab", { name: "雑誌・週刊誌ラック" }));
    expect(newsSlide).toHaveAttribute("aria-hidden", "true");
    expect(magSlide).toHaveAttribute("aria-hidden", "false");
  });
});
