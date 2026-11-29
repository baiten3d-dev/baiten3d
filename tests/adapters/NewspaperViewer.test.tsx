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
      bodyHtml:
        '<h2 id="sec-1">初期表示にHTMLを優先する理由</h2><p>ここに記事の全文が入ります。</p>',
      headings: [
        { id: "sec-1", text: "初期表示にHTMLを優先する理由", level: 2 },
      ],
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

  it("虫眼鏡モードで大型ルーペを表示し、クリックで記事フォーカス拡大へ遷移してEscで戻れる", () => {
    render(<NewspaperViewer publication={publication} />);

    fireEvent.click(screen.getByRole("tab", { name: "虫眼鏡" }));
    const loupe = screen.getByTestId("baiten-optical-loupe");
    expect(loupe).toBeInTheDocument();

    fireEvent.click(loupe);
    expect(screen.getByText("130%")).toBeInTheDocument();

    // 倍率調整＋目次開閉
    fireEvent.click(screen.getByRole("button", { name: "文字を拡大" }));
    expect(screen.getByText("150%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "目次" }));
    expect(screen.getByText("この記事の目次")).toBeInTheDocument();

    // Esc 1回目で目次を閉じ、2回目で全体へ戻る
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByText("この記事の目次")).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByText("150%")).not.toBeInTheDocument();
  });

  it("ボトムバーは記事拡大中でも常に新聞の紙面めくり専用(次の面へ/前の面へ)であり、12段組の面送りインデックスからも移動できる", () => {
    const fourPagePub = composePublication(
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
                col: 2,
                row: 1,
                colSpan: 5,
                rowSpan: 10,
              },
              {
                file: "cwv-design.md",
                role: "column-box",
                col: 1,
                row: 11,
                colSpan: 6,
                rowSpan: 2,
              },
            ],
          },
          {
            page: 2,
            template: "broadsheet-12dan",
            blocks: [
              {
                file: "seo-vertical.md",
                role: "feature",
                col: 1,
                row: 1,
                colSpan: 6,
                rowSpan: 12,
              },
            ],
          },
          {
            page: 3,
            template: "broadsheet-12dan",
            blocks: [
              {
                file: "page3-story.md",
                role: "feature",
                col: 1,
                row: 1,
                colSpan: 6,
                rowSpan: 12,
              },
            ],
          },
        ],
      },
      publication.allArticles
    );

    const { container } = render(
      <NewspaperViewer
        initialArticleSlug="webgpu-era"
        publication={fourPagePub}
      />
    );

    // 記事拡大中でもボトムバーは「次の記事へ」ではなく「次の面へ／前の面へ」
    expect(screen.queryByRole("button", { name: /次の記事へ/ })).toBeNull();
    expect(screen.getByRole("button", { name: "次の面へ" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "前の面へ" })).toBeDisabled();

    // 1面の横長2段コラムと「きょうの紙面」インデックスが描画され、3面へ直接ジャンプできる
    expect(
      container.querySelector(".baiten-12dan-bottom-column")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "3面へ移動" }));
    expect(screen.getByText(/3面 \/ 全3面/)).toBeInTheDocument();
    expect(screen.getByText("三面の本文。")).toBeInTheDocument();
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

  it("index.mdのcolumns・span・imageSpan・headlineOrientationと実Markdown図表を紙面へ反映し、記事拡大でも同一レイアウトを維持する", () => {
    const customPub = composePublication(
      {
        id: "economy",
        title: "日刊設計経済",
        category: "経済・設計",
        format: "newspaper",
        theme: "economic",
        scene: "night-desk",
        sheets: [
          {
            page: 1,
            template: "front-lead",
            blocks: [
              { file: "lead.md", role: "lead", span: [2, 2], imageSpan: 2 },
            ],
          },
          {
            page: 2,
            template: "multi-column",
            columns: 3,
            blocks: [
              {
                file: "tall.md",
                role: "feature",
                span: [1, 2],
              },
              {
                file: "wide.md",
                role: "feature",
                span: [2, 1],
                headlineOrientation: "horizontal",
              },
            ],
          },
        ],
      },
      [
        {
          slug: "lead",
          file: "lead.md",
          title: "AI設計投資が急拡大",
          publishedAt: "2026-11-28",
          summary: "概要文。",
          body: "AI投資の本文です。",
        },
        {
          slug: "tall",
          file: "tall.md",
          title: "縦長解説コラム",
          publishedAt: "2026-11-27",
          summary: "縦長の解説。",
          body: "縦長コラムの本文です。",
        },
        {
          slug: "wide",
          file: "wide.md",
          title: "横見出し特集",
          publishedAt: "2026-11-26",
          summary: "表付き特集。",
          body: "表付き特集の本文です。",
          figures: [
            {
              id: "fig-1",
              kind: "table",
              html: '<figure class="baiten-figure baiten-figure--table" data-figure-kind="table"><table><thead><tr><th>項目</th><th>値</th></tr></thead><tbody><tr><td>LCP</td><td>1.1秒</td></tr></tbody></table></figure>',
            },
          ],
        },
      ]
    );

    const { container } = render(<NewspaperViewer publication={customPub} />);
    const page2 = container.querySelector('[data-template="multi-column"]');
    expect(page2).toHaveAttribute("data-columns", "3");

    const tallBlock = container.querySelector('[data-article-slug="tall"]');
    expect(tallBlock).toHaveAttribute("data-col-span", "1");
    expect(tallBlock).toHaveAttribute("data-row-span", "2");

    const wideBlock = container.querySelector('[data-article-slug="wide"]');
    expect(wideBlock).toHaveClass("is-horizontal-head");
    expect(screen.getByText("1.1秒")).toBeInTheDocument();

    // 記事クリック後も同一の紙面DOMがマウントされたままインプレイス拡大になる
    const broadsheetBefore = container.querySelector(".baiten-broadsheet");
    fireEvent.click(screen.getByRole("button", { name: "横見出し特集" }));
    const broadsheetAfter = container.querySelector(".baiten-broadsheet");
    expect(broadsheetAfter).toBe(broadsheetBefore);
    expect(wideBlock).toHaveClass("is-focused-block");
    expect(tallBlock).toHaveClass("is-dimmed-block");

    // 記事拡大バーの「切り抜きで全文」から新聞切り抜きモーダルを開閉でき、縦書き切替も動く
    fireEvent.click(screen.getByRole("button", { name: "切り抜きで全文" }));
    expect(screen.getByText("新聞切り抜き")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "縦書き" }));
    expect(screen.getByRole("button", { name: "縦書き" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    fireEvent.click(screen.getByRole("button", { name: "紙面へ戻る" }));
    expect(screen.queryByText("新聞切り抜き")).not.toBeInTheDocument();

    // 記事本文ボタン上からのドラッグでも 2D パン（カメラ移動）が動作する
    const rig = container.querySelector(".baiten-camera-rig") as HTMLElement;
    const beforeTransform = rig.style.transform;
    const bodyBtn = wideBlock?.querySelector(
      ".baiten-inner-tiers"
    ) as HTMLElement;
    fireEvent.pointerDown(bodyBtn, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 200,
      clientY: 200,
    });
    fireEvent.pointerMove(bodyBtn, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 120,
      clientY: 110,
    });
    fireEvent.pointerUp(bodyBtn, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 120,
      clientY: 110,
    });
    expect(rig.style.transform).not.toBe(beforeTransform);
  });
});
