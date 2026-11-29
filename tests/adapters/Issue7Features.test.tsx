import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArchiveIndexView } from "../../src/adapters/react/ArchiveIndexView";
import { NewspaperViewer } from "../../src/adapters/react/NewspaperViewer";
import { composePublication } from "../../src/domain/layout";

const publication = composePublication(
  {
    id: "it-news",
    title: "IT情報新聞",
    category: "IT・技術",
    format: "newspaper",
    theme: "it-broadsheet",
    scene: "morning-table",
    startingIssueNumber: 142,
    articlesPerEdition: 2,
    editions: [
      {
        id: "extra-v1",
        kind: "extra",
        label: "号外",
        publishedAt: "2026-11-25",
        articles: ["extra-v1-launch.md"],
      },
      {
        id: "special-seo",
        kind: "special",
        label: "特集号",
        publishedAt: "2026-11-20",
        articles: ["special-seo.md"],
      },
    ],
  },
  [
    {
      slug: "webgpu-era",
      file: "webgpu-era.md",
      title: "次世代Web出版が本格始動",
      publishedAt: "2026-11-28",
      summary: "Markdownから立体紙面を自動組版する。",
      body: "最新号トップ記事。",
    },
    {
      slug: "cwv-design",
      file: "cwv-design.md",
      title: "表示速度百点を維持する設計",
      publishedAt: "2026-11-27",
      summary: "初期描画を軽量DOMに保つ。",
      body: "2面記事。",
    },
    {
      slug: "extra-v1-launch",
      file: "extra-v1-launch.md",
      title: "Baiten3D v1.0 正式発表",
      publishedAt: "2026-11-25",
      summary: "号外速報記事。",
      body: "号外本文。",
    },
    {
      slug: "special-seo",
      file: "special-seo.md",
      title: "SEOと縦書き立体紙面の全設計",
      publishedAt: "2026-11-20",
      summary: "特集記事。",
      body: "特集本文。",
    },
    {
      slug: "past-141",
      file: "past-141.md",
      title: "過去号141の記事",
      publishedAt: "2026-11-18",
      summary: "過去号本文。",
      body: "過去号の詳細。",
    },
  ]
);

describe("バックナンバー・紙面一覧・検索・全記事アーカイブ", () => {
  it("バックナンバーで号種別フィルタ・号切替・アーカイブ遷移ができる（人気順なし）", () => {
    const onOpenArchive = vi.fn();
    const onSelectEdition = vi.fn();

    render(
      <NewspaperViewer
        onOpenArchive={onOpenArchive}
        onSelectEdition={onSelectEdition}
        publication={publication}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "バックナンバー" }));
    expect(
      screen.getByRole("dialog", { name: "バックナンバー" })
    ).toBeInTheDocument();
    expect(screen.queryByText(/人気/)).not.toBeInTheDocument();

    // 号外タブで絞り込み
    fireEvent.click(screen.getByRole("tab", { name: "号外" }));
    expect(screen.getByText("Baiten3D v1.0 正式発表")).toBeInTheDocument();
    expect(
      screen.queryByText("SEOと縦書き立体紙面の全設計")
    ).not.toBeInTheDocument();

    // 全記事アーカイブへ
    fireEvent.click(
      screen.getByRole("button", { name: /全記事アーカイブを見る/ })
    );
    expect(onOpenArchive).toHaveBeenCalledTimes(1);
  });

  it("検索ダイアログと紙面一覧ドロワーから記事へ直接移動できる", () => {
    render(<NewspaperViewer publication={publication} />);

    fireEvent.click(screen.getByRole("button", { name: "検索" }));
    const input = screen.getByPlaceholderText("見出し・キーワードを入力");
    fireEvent.change(input, { target: { value: "正式発表" } });
    fireEvent.click(screen.getByText("Baiten3D v1.0 正式発表"));
    expect(screen.getByText("新聞切り抜き")).toBeInTheDocument();
    expect(screen.getAllByText("号外本文。").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "紙面へ戻る" }));
    fireEvent.click(screen.getByRole("button", { name: "紙面一覧" }));
    expect(
      screen.getByRole("dialog", { name: "紙面一覧" })
    ).toBeInTheDocument();
  });

  it("ArchiveIndexViewでキーワード検索・号種別・ページネーション・記事遷移が動作する", () => {
    const onSelectArticle = vi.fn();
    render(
      <ArchiveIndexView
        onSelectArticle={onSelectArticle}
        pageSize={2}
        publication={publication}
      />
    );

    expect(screen.getByText("記事索引・全記事アーカイブ")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "次へ →" }));
    expect(screen.getByText(/Baiten3D v1.0 正式発表/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "特集号" }));
    expect(screen.getByText(/SEOと縦書き立体紙面の全設計/)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/SEOと縦書き立体紙面の全設計/));
    expect(onSelectArticle).toHaveBeenCalledWith("special-seo");
  });
});
