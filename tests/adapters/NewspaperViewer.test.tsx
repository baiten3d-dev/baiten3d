import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
  },
  [
    {
      slug: "webgpu-era",
      file: "webgpu-era.md",
      title: "次世代Web出版が本格始動",
      publishedAt: "2026-11-28",
      summary: "Markdownから立体紙面を自動組版する。",
      body: "ここに記事の全文が入ります。",
    },
  ]
);

describe("NewspaperViewer", () => {
  it("縦書き右開きの一面を描画し、記事クリックでフォーカス拡大へ切り替える", () => {
    render(<NewspaperViewer publication={publication} />);

    const section = screen.getByRole("region", { name: "IT情報新聞" });
    expect(section).toHaveAttribute("dir", "rtl");
    expect(section).toHaveAttribute("data-writing-mode", "vertical-rl");

    fireEvent.click(
      screen.getByRole("button", { name: /次世代Web出版が本格始動/ })
    );
    expect(
      screen.getByText("ここに記事の全文が入ります。")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "紙面全体へ戻る" }));
    expect(
      screen.getByText("Markdownから立体紙面を自動組版する。")
    ).toBeInTheDocument();
  });

  it("initialArticleSlug 指定時は最初から記事フォーカス拡大状態で開く", () => {
    render(
      <NewspaperViewer
        initialArticleSlug="webgpu-era"
        publication={publication}
      />
    );
    expect(
      screen.getByText("ここに記事の全文が入ります。")
    ).toBeInTheDocument();
  });
});
