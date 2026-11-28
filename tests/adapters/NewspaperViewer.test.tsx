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
      heroImage: "studio-desk.webp",
      heroCaption: "制作環境",
    },
    {
      slug: "cwv-design",
      file: "cwv-design.md",
      title: "表示速度百点を維持する設計",
      publishedAt: "2026-11-27",
      summary: "初期描画を軽量DOMに保つ。",
      body: "2面の記事本文です。",
    },
    {
      slug: "seo-vertical",
      file: "seo-vertical.md",
      title: "検索エンジンと紙面の両立",
      publishedAt: "2026-11-26",
      summary: "恒久URLとcanonicalの設計。",
      body: "2面下段の記事本文です。",
    },
    {
      slug: "page3-story",
      file: "page3-story.md",
      title: "三面の特集記事",
      publishedAt: "2026-11-25",
      summary: "三面の内容。",
      body: "三面の本文。",
    },
  ]
);

describe("NewspaperViewer", () => {
  it("縦書き右開きの一面を描画し、眺めるボタンを持たず記事クリックでフォーカス拡大へ切り替える", () => {
    render(<NewspaperViewer publication={publication} />);

    const section = screen.getByRole("region", { name: "IT情報新聞" });
    expect(section).toHaveAttribute("dir", "rtl");
    expect(section).toHaveAttribute("data-writing-mode", "vertical-rl");
    expect(section).toHaveAttribute("data-scene", "morning-table");
    expect(screen.queryByText("眺める")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "次世代Web出版が本格始動" })
    );
    expect(
      screen.getByText("ここに記事の全文が入ります。")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "紙面全体へ戻る" }));
    expect(screen.getByText(/1面 \/ 全1面/)).toBeInTheDocument();
  });

  it("sceneOverrideで喫茶店・夜のデスク背景へ切り替えられる", () => {
    const { rerender } = render(
      <NewspaperViewer publication={publication} sceneOverride="cafe-table" />
    );
    expect(screen.getByRole("region", { name: "IT情報新聞" })).toHaveAttribute(
      "data-scene",
      "cafe-table"
    );

    rerender(
      <NewspaperViewer publication={publication} sceneOverride="night-desk" />
    );
    expect(screen.getByRole("region", { name: "IT情報新聞" })).toHaveAttribute(
      "data-scene",
      "night-desk"
    );
  });

  it("initialArticleSlug指定時は最初から記事フォーカス拡大状態で開き、写真クリックでライトボックスが開く", () => {
    render(
      <NewspaperViewer
        initialArticleSlug="webgpu-era"
        publication={publication}
      />
    );
    expect(
      screen.getByText("ここに記事の全文が入ります。")
    ).toBeInTheDocument();

    const img = screen.getByAltText("制作環境");
    fireEvent.click(img);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
