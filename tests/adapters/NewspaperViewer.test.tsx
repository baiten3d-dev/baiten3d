import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
  it("縦書き右開きの一面を描画し、記事クリックでインプレイス記事拡大し、外側クリックや戻るボタンで全体へ戻れる", () => {
    const { container } = render(<NewspaperViewer publication={publication} />);

    const section = screen.getByRole("region", { name: "IT情報新聞" });
    expect(section).toHaveAttribute("dir", "rtl");
    expect(section).toHaveAttribute("data-writing-mode", "vertical-rl");
    expect(section).toHaveAttribute("data-scene", "morning-table");
    expect(screen.queryByText("眺める")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "次世代Web出版が本格始動" })
    );
    expect(screen.getByText("130%")).toBeInTheDocument();
    expect(
      screen.getByText("ここに記事の全文が入ります。")
    ).toBeInTheDocument();

    // 記事拡大バーの「切り抜きで全文」から切り抜きライトボックスを開き、枠外クリックで閉じる
    fireEvent.click(screen.getByRole("button", { name: "切り抜きで全文" }));
    expect(screen.getByText("新聞切り抜き")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "縦書き" }));
    expect(screen.getByRole("button", { name: "縦書き" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    const backdrop = container.querySelector(
      ".baiten-clipping-backdrop"
    ) as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByText("新聞切り抜き")).not.toBeInTheDocument();

    // 拡大対象の外側（ステージ背景）クリックで記事拡大を閉じて全体へ戻れる
    const stage = container.querySelector(".baiten-stage") as HTMLElement;
    fireEvent.click(stage);
    expect(screen.queryByText("130%")).not.toBeInTheDocument();
    expect(screen.getByText(/1面 \/ 全1面/)).toBeInTheDocument();
  });

  it("虫眼鏡モードで大型ルーペを表示し、端へ動かしてもレンズが画面内へクランプされクリックで記事拡大へ遷移する", () => {
    const { container } = render(<NewspaperViewer publication={publication} />);

    fireEvent.click(screen.getByRole("tab", { name: "虫眼鏡" }));
    const loupe = screen.getByTestId("baiten-optical-loupe");
    expect(loupe).toBeInTheDocument();

    // 最下端へポインタを移動してもレンズ top が下端を見切れないようクランプされる
    const stage = container.querySelector(".baiten-stage") as HTMLElement;
    fireEvent.pointerMove(stage, { clientX: 700, clientY: 850 });
    const loupeWrap = container.querySelector(".baiten-loupe") as HTMLElement;
    const topPx = Number.parseFloat(loupeWrap.style.top);
    const heightPx = Number.parseFloat(loupeWrap.style.height);
    expect(topPx + heightPx).toBeLessThanOrEqual(860);

    fireEvent.click(loupe);
    expect(screen.getByText("130%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "文字を拡大" }));
    expect(screen.getByText("150%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "目次" }));
    expect(screen.getByText("この記事の目次")).toBeInTheDocument();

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

    expect(screen.queryByRole("button", { name: /次の記事へ/ })).toBeNull();
    expect(screen.getByRole("button", { name: "次の面へ" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "前の面へ" })).toBeDisabled();

    expect(
      container.querySelector(".baiten-12dan-bottom-column")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /3面/ }));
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

  it("写真クリックで図表ライトボックスを開き、枠外クリックおよびEscで閉じられる", () => {
    const { container } = render(<NewspaperViewer publication={publication} />);

    const img = screen.getByAltText("制作環境");
    fireEvent.click(img);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const backdrop = container.querySelector(
      ".baiten-lightbox__backdrop"
    ) as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("index.mdのcolumns・span・imageSpan・headlineOrientationと実Markdown図表を紙面へ反映し、記事拡大の2Dドラッグ移動が動く", () => {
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

    const wideBlock = container.querySelector('[data-article-slug="wide"]');
    expect(wideBlock).toHaveClass("is-horizontal-head");
    expect(screen.getByText("1.1秒")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "横見出し特集" }));
    expect(wideBlock).toHaveClass("is-focused-block");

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

  it("モバイル幅(390x844)でも虫眼鏡モードを有効化でき、タッチドラッグで移動できる", () => {
    const origGetRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      if (this.classList?.contains("baiten-stage")) {
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: 390,
          bottom: 844,
          width: 390,
          height: 844,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return origGetRect.call(this);
    };

    try {
      const { container } = render(
        <NewspaperViewer publication={publication} />
      );
      fireEvent.click(screen.getByRole("tab", { name: "虫眼鏡" }));
      const loupe = screen.getByTestId("baiten-optical-loupe");
      expect(loupe).toBeInTheDocument();

      const loupeWrap = container.querySelector(".baiten-loupe") as HTMLElement;
      const widthPx = Number.parseFloat(loupeWrap.style.width);
      expect(widthPx).toBeLessThan(390);
      expect(widthPx).toBeGreaterThanOrEqual(210);

      const beforeTop = loupeWrap.style.top;
      const stage = container.querySelector(".baiten-stage") as HTMLElement;
      fireEvent.pointerDown(stage, {
        pointerId: 2,
        pointerType: "touch",
        clientX: 120,
        clientY: 620,
      });
      fireEvent.pointerMove(stage, {
        pointerId: 2,
        pointerType: "touch",
        clientX: 160,
        clientY: 650,
      });
      fireEvent.pointerUp(stage, {
        pointerId: 2,
        pointerType: "touch",
        clientX: 160,
        clientY: 650,
      });
      expect(loupeWrap.style.top).not.toBe(beforeTop);
    } finally {
      Element.prototype.getBoundingClientRect = origGetRect;
    }
  });

  it("紙面に収まる短い記事を含む全ブロックに切り抜きボタンが表示され、クリックで横書き切り抜きモーダルが開く", () => {
    const { container } = render(<NewspaperViewer publication={publication} />);

    // 1面のリード記事・2面の各記事すべてに切り抜きトリガーが存在する
    const leadClipBtn = container.querySelector(
      '[data-clipping-slug="webgpu-era"]'
    ) as HTMLButtonElement | null;
    const subClipBtn = container.querySelector(
      '[data-clipping-slug="cwv-design"]'
    ) as HTMLButtonElement | null;
    expect(leadClipBtn).not.toBeNull();
    expect(subClipBtn).not.toBeNull();
    // 短い記事は控えめ表示（is-subtle / truncated="false"）
    expect(subClipBtn?.getAttribute("data-clipping-truncated")).toBe("false");
    expect(subClipBtn?.classList.contains("is-subtle")).toBe(true);

    // クリックすると横書き切り抜きモーダルが開く
    if (subClipBtn) fireEvent.click(subClipBtn);
    expect(
      screen.getByRole("button", { name: "切り抜きを閉じる" })
    ).toBeInTheDocument();
  });

  it("新聞の個別URL直接着地: PCは紙面拡大フォーカス、モバイルは横書き切り抜きモーダルが開いた状態で着地する", () => {
    const origWidth = window.innerWidth;
    try {
      // 1) PC幅: 紙面拡大フォーカスで着地
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1280,
      });
      const pcRender = render(
        <NewspaperViewer
          initialArticleSlug="cwv-design"
          publication={publication}
        />
      );
      expect(
        screen.getByRole("button", { name: "紙面全体へ戻る" })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "切り抜きを閉じる" })
      ).not.toBeInTheDocument();
      pcRender.unmount();

      // 2) モバイル幅: 横書き切り抜きモーダルが開いた状態で着地し、閉じると紙面へ戻る
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 390,
      });
      render(
        <NewspaperViewer
          initialArticleSlug="cwv-design"
          publication={publication}
        />
      );
      expect(
        screen.getByRole("button", { name: "切り抜きを閉じる" })
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "切り抜きを閉じる" }));
      expect(
        screen.queryByRole("button", { name: "切り抜きを閉じる" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "紙面全体へ戻る" })
      ).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
    }
  });

  it("PC見開き(全4面)で最終見開き3–4面に到達した後は、矢印キーでも次めくりが発火しない", () => {
    const origWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1280,
    });
    const fourSheetPub = composePublication(
      {
        id: "it-news-4p",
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
            ],
          },
          {
            page: 2,
            template: "broadsheet-12dan",
            blocks: [
              {
                file: "cwv-design.md",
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
            page: 4,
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

    vi.useFakeTimers();
    try {
      render(<NewspaperViewer publication={fourSheetPub} />);
      // 1–2面 → 3–4面へめくり完了させる
      fireEvent.keyDown(window, { key: "ArrowLeft" });
      expect(screen.getByTestId("baiten-page-turn-3d")).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(
        screen.queryByTestId("baiten-page-turn-3d")
      ).not.toBeInTheDocument();
      expect(screen.getByText(/3–4面 \/ 全4面/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "次の面へ" })).toBeDisabled();

      // 最終見開き 3–4面でさらに ArrowLeft を押してもめくりが発火しない
      fireEvent.keyDown(window, { key: "ArrowLeft" });
      expect(
        screen.queryByTestId("baiten-page-turn-3d")
      ).not.toBeInTheDocument();
      expect(screen.getByText(/3–4面 \/ 全4面/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
    }
  });
});
