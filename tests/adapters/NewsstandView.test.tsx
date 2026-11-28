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

    fireEvent.click(
      screen.getByRole("button", { name: "IT情報新聞（IT・技術）を開く" })
    );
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
});
