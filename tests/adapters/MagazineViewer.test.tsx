import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MagazineViewer,
  NewspaperViewer,
  NewsstandView,
} from "../../src/adapters/react";
import { composeSite } from "../../src/application/composeSite";
import { composePublication } from "../../src/domain/layout";
import type { Article, PublicationConfig } from "../../src/domain/types";

afterEach(() => {
  vi.useRealTimers();
});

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
  it("雑誌は閉じた表紙から始まり、開閉ともスライド⇔3Dヒンジの2段階可逆遷移・横書き全体スクロール・雑誌記事リーダーが動く", () => {
    vi.useFakeTimers();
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

    // 1. 表紙を開く：まず2P側半面へ水平スライド（stage: travel）
    //    この間 .baiten-camera-rig は is-instant-rig で CSS transition の綱引きを無効化する
    const rig = container.querySelector(".baiten-camera-rig") as HTMLElement;
    expect(rig).toHaveClass("is-instant-rig");
    fireEvent.click(screen.getByRole("button", { name: "表紙を開く" }));
    expect(screen.getByTestId("baiten-cover-travel")).toHaveAttribute(
      "data-direction",
      "open"
    );
    expect(rig).toHaveClass("is-instant-rig");

    // 2. スライド完了後、背を軸に3Dヒンジで開く（stage: hinge）
    act(() => {
      vi.advanceTimersByTime(280);
    });
    expect(screen.getByTestId("baiten-cover-hinge")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "目次" })).toBeInTheDocument();
    // 横書き雑誌は写真・見出し・本文を丸ごと縦スクロールできる1ページコンテナを使う
    expect(container.querySelector(".baiten-mag-page-scroll")).not.toBeNull();
    expect(screen.getAllByText("立体Web組版の美学").length).toBeGreaterThan(0);

    // 3. ヒンジ完了後、通常見開きへ着地
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByTestId("baiten-cover-hinge")).toBeNull();

    // 4. 雑誌の全文リーダーは「新聞切り抜き」ではなく雑誌専用の「記事リーダー」で開く
    fireEvent.click(screen.getByRole("button", { name: "全文リーダー" }));
    expect(
      container.querySelector(".baiten-clipping-sheet--magazine")
    ).not.toBeNull();
    expect(screen.getByText(/記事リーダー/)).toBeInTheDocument();
    expect(screen.queryByText(/新聞切り抜き/)).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "記事リーダーを閉じる" })
    );

    // 5. 表紙へ閉じる：まず3Dヒンジで閉じてから逆スライドで机の中央へ戻る
    fireEvent.click(screen.getByRole("button", { name: "表紙へ" }));
    expect(screen.getByTestId("baiten-cover-hinge")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByTestId("baiten-cover-travel")).toHaveAttribute(
      "data-direction",
      "close"
    );
    act(() => {
      vi.advanceTimersByTime(280);
    });
    expect(
      screen.getByRole("button", { name: "MONTHLY PIXELの表紙を開く" })
    ).toBeInTheDocument();
  });

  it("pages[] を持つ記事は自動で 1ページ1画像（full-bleed-image）シートへ展開され、右開きで閲覧できる", () => {
    vi.useFakeTimers();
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
    act(() => {
      vi.advanceTimersByTime(800);
    });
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
      screen.getByRole("button", { name: /雑誌・週刊誌ラックへ移動/ })
    );
    expect(container.querySelector(".baiten-kiosk")).toHaveAttribute(
      "data-active-bay",
      "magazine"
    );

    fireEvent.click(screen.getByRole("button", { name: /新聞ラックへ移動/ }));
    expect(container.querySelector(".baiten-kiosk")).toHaveAttribute(
      "data-active-bay",
      "newspaper"
    );
  });

  it("横書き雑誌・縦書き週刊誌ともにリッチ Markdown HTML（箇条書き・引用・見出し・コード）を構造維持で描画できる", () => {
    vi.useFakeTimers();
    const richBodyHtml =
      '<p>導入リード</p><h2 id="sec-1">組版の要点</h2><ul><li><strong>網掛け</strong>と二重罫</li></ul><blockquote><p>良い組版は視線を導く</p></blockquote><figure class="baiten-figure baiten-figure--code" data-figure-id="fig-1" data-figure-kind="code" data-language="YAML"><pre><code class="language-yaml">format: magazine</code></pre></figure>';
    const richArticle = makeArticle({
      slug: "rich-editorial",
      file: "01-rich.md",
      title: "雑誌組版ガイド",
      bodyHtml: richBodyHtml,
      figures: [
        {
          id: "fig-1",
          kind: "code",
          language: "yaml",
          html: '<figure class="baiten-figure baiten-figure--code" data-figure-id="fig-1" data-figure-kind="code" data-language="YAML"><pre><code class="language-yaml">format: magazine</code></pre></figure>',
        },
      ],
    });

    const ltrPub = composePublication(
      {
        id: "handbook",
        title: "ハンドブック",
        category: "ガイド",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
      },
      [richArticle]
    );
    const { container: ltrContainer, unmount } = render(
      <MagazineViewer publication={ltrPub} />
    );
    fireEvent.click(screen.getByRole("button", { name: "表紙を開く" }));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(
      ltrContainer.querySelector(".baiten-mag-prose.is-horizontal ul li")
    ).not.toBeNull();
    expect(
      ltrContainer.querySelector(".baiten-mag-prose.is-horizontal blockquote")
    ).not.toBeNull();
    expect(
      ltrContainer.querySelector(
        ".baiten-mag-prose.is-horizontal .baiten-figure--code"
      )
    ).not.toBeNull();
    unmount();

    const rtlPub = composePublication(
      {
        id: "weekly",
        title: "週刊バイテン",
        category: "週刊",
        format: "magazine",
        theme: "bold",
        writingMode: "vertical-rl",
        readingDirection: "rtl",
        scene: "night-desk",
      },
      [richArticle]
    );
    const { container: rtlContainer } = render(
      <MagazineViewer publication={rtlPub} />
    );
    fireEvent.click(screen.getByRole("button", { name: "表紙を開く" }));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(
      rtlContainer.querySelector(".baiten-mag-prose.is-vertical ul li")
    ).not.toBeNull();
    expect(
      rtlContainer.querySelector(".baiten-mag-prose.is-vertical blockquote")
    ).not.toBeNull();
    expect(
      rtlContainer.querySelector(
        ".baiten-mag-figures.is-vertical-inset .baiten-mag-fig-box--code"
      )
    ).not.toBeNull();
  });

  it("雑誌の文字サイズ切替（小 / 標準 / 大）が CSS 変数と localStorage へ反映され、再表示時に復元される", () => {
    vi.useFakeTimers();
    window.localStorage.clear();
    const pub = composePublication(
      {
        id: "handbook-size",
        title: "ハンドブック",
        category: "ガイド",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
      },
      [makeArticle()]
    );

    const { container, unmount } = render(<MagazineViewer publication={pub} />);
    fireEvent.click(screen.getByRole("button", { name: "表紙を開く" }));
    act(() => {
      vi.advanceTimersByTime(800);
    });

    const section = container.querySelector(
      ".baiten-viewer--magazine"
    ) as HTMLElement;
    expect(section).toHaveAttribute("data-text-size", "standard");
    expect(section.style.getPropertyValue("--baiten-mag-text-scale")).toBe("1");

    fireEvent.click(screen.getByRole("button", { name: "大" }));
    expect(section).toHaveAttribute("data-text-size", "large");
    expect(section.style.getPropertyValue("--baiten-mag-text-scale")).toBe(
      "1.18"
    );
    expect(window.localStorage.getItem("baiten3d:magazine-text-size")).toBe(
      "large"
    );

    unmount();

    const { container: remounted } = render(
      <MagazineViewer publication={pub} />
    );
    const remountedSection = remounted.querySelector(
      ".baiten-viewer--magazine"
    ) as HTMLElement;
    expect(remountedSection).toHaveAttribute("data-text-size", "large");
    window.localStorage.clear();
  });

  it("途中までスクロールして別ページへ移動したとき、移動先ページのスクロール位置が先頭(0)へリセットされる", async () => {
    const multiPagePub = composePublication(
      {
        id: "scroll-reset-guide",
        title: "スクロール検証誌",
        category: "ガイド",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
        sheets: [
          {
            page: 1,
            template: "magazine-feature",
            blocks: [{ file: "01-a.md" }],
          },
          {
            page: 2,
            template: "magazine-feature",
            blocks: [{ file: "02-b.md" }],
          },
        ],
      },
      [
        makeArticle({ slug: "page-a", file: "01-a.md", title: "1ページ目" }),
        makeArticle({ slug: "page-b", file: "02-b.md", title: "2ページ目" }),
      ]
    );

    // モバイル幅で単面1ページ送りとしてテスト
    const origWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 390,
    });
    try {
      const { container } = render(
        <MagazineViewer
          initialArticleSlug="page-a"
          publication={multiPagePub}
        />
      );
      // モバイル個別URL着地時は記事リーダーが開いているため閉じてからスクロール＆ページめくりを検証
      fireEvent.click(
        screen.getByRole("button", { name: "記事リーダーを閉じる" })
      );
      const scrollEl = container.querySelector(
        ".baiten-mag-page-scroll"
      ) as HTMLElement;
      expect(scrollEl).not.toBeNull();
      scrollEl.scrollTop = 320;
      expect(scrollEl.scrollTop).toBe(320);

      // 「次のページ」へ遷移し、ページめくり完了後に先頭へ戻ることを検証
      fireEvent.click(screen.getByRole("button", { name: "次のページ" }));

      await vi.waitFor(
        () => {
          expect(
            container
              .querySelector(".baiten-mag-sheet")
              ?.getAttribute("data-page")
          ).toBe("2");
        },
        { timeout: 2500 }
      );

      const nextScrollEl = container.querySelector(
        ".baiten-mag-page-scroll"
      ) as HTMLElement;
      expect(nextScrollEl).not.toBeNull();
      expect(nextScrollEl.scrollTop).toBe(0);
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
    }
  });

  it("コードブロック上で横スワイプしてもページめくりと誤判定されず現在ページにとどまる", () => {
    const codePub = composePublication(
      {
        id: "code-swipe-guard",
        title: "コード検証誌",
        category: "ガイド",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
        sheets: [
          {
            page: 1,
            template: "magazine-feature",
            blocks: [{ file: "01-code.md" }],
          },
          {
            page: 2,
            template: "magazine-feature",
            blocks: [{ file: "02-next.md" }],
          },
        ],
      },
      [
        makeArticle({
          slug: "code-page",
          file: "01-code.md",
          title: "コード付き記事",
          bodyHtml:
            '<p>説明文</p><figure class="baiten-figure baiten-figure--code" data-figure-kind="code" data-language="YAML"><pre><code>siteUrl: https://example.com/very-long-subpath/baiten/</code></pre></figure>',
        }),
        makeArticle({
          slug: "next-page",
          file: "02-next.md",
          title: "次ページの記事",
        }),
      ]
    );

    const origWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 390,
    });
    try {
      const { container } = render(
        <MagazineViewer initialArticleSlug="code-page" publication={codePub} />
      );
      fireEvent.click(
        screen.getByRole("button", { name: "記事リーダーを閉じる" })
      );
      expect(screen.getByText("1P / 全2P")).toBeInTheDocument();

      // コードブロック内の <pre> 上で大きく左スワイプしてもページめくりが発火しない
      const codeEl = container.querySelector("pre code") as HTMLElement;
      expect(codeEl).not.toBeNull();
      fireEvent.touchStart(codeEl, {
        touches: [{ clientX: 300, clientY: 400 }],
      });
      fireEvent.touchEnd(codeEl, {
        changedTouches: [{ clientX: 80, clientY: 402 }],
      });

      expect(screen.getByText("1P / 全2P")).toBeInTheDocument();
      expect(
        container.querySelector(".baiten-mag-sheet")?.getAttribute("data-page")
      ).toBe("1");
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
    }
  });

  it("個別URL直接着地: PC雑誌は拡大ロックなしの通常見開きで着地してURLを維持し、モバイル雑誌は記事リーダーを開いて着地する", () => {
    const landingPub = composePublication(
      {
        id: "landing-mag",
        title: "着地検証誌",
        category: "ガイド",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
        sheets: [
          {
            page: 1,
            template: "magazine-feature",
            blocks: [{ file: "01-intro.md" }],
          },
          {
            page: 2,
            template: "magazine-feature",
            blocks: [{ file: "02-detail.md" }],
          },
          {
            page: 3,
            template: "magazine-feature",
            blocks: [{ file: "03-more.md" }],
          },
        ],
      },
      [
        makeArticle({ slug: "intro", file: "01-intro.md", title: "導入記事" }),
        makeArticle({
          slug: "detail",
          file: "02-detail.md",
          title: "詳細記事",
        }),
        makeArticle({ slug: "more", file: "03-more.md", title: "補足記事" }),
      ]
    );

    const origWidth = window.innerWidth;
    const origPath = window.location.pathname + window.location.search;
    try {
      // 1) PC幅: 拡大ロックせず通常見開きで着地し、/{pub}/{slug}/ URL を維持する
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1280,
      });
      window.history.replaceState({}, "", "/landing-mag/detail/");

      const pcRender = render(
        <MagazineViewer
          assetBase="/"
          initialArticleSlug="detail"
          publication={landingPub}
        />
      );
      expect(
        screen.queryByRole("button", { name: "紙面全体へ戻る" })
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(window.location.pathname).toBe("/landing-mag/detail/");
      pcRender.unmount();

      // 2) モバイル幅: 記事リーダー（切り抜きモーダル）を開いた状態で着地し、閉じると通常単ページが出る
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 390,
      });
      window.history.replaceState({}, "", "/landing-mag/detail/");

      render(
        <MagazineViewer
          assetBase="/"
          initialArticleSlug="detail"
          publication={landingPub}
        />
      );
      expect(
        screen.getByRole("button", { name: "記事リーダーを閉じる" })
      ).toBeInTheDocument();
      fireEvent.click(
        screen.getByRole("button", { name: "記事リーダーを閉じる" })
      );
      expect(
        screen.queryByRole("button", { name: "記事リーダーを閉じる" })
      ).not.toBeInTheDocument();
      expect(screen.getByText("2P / 全3P")).toBeInTheDocument();
      expect(window.location.pathname).toBe("/landing-mag/detail/");
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
      window.history.replaceState({}, "", origPath);
    }
  });

  it("目次ドロワーから記事を選んだ場合は拡大ロックせず通常見開きで表示し、長文見出し拡大時も画面外へ飛散しない", () => {
    const tocPub = composePublication(
      {
        id: "toc-nav-mag",
        title: "目次遷移検証誌",
        category: "特集",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
        sheets: [
          {
            page: 1,
            template: "magazine-feature",
            blocks: [{ file: "01-first.md" }],
          },
          {
            page: 2,
            template: "magazine-feature",
            blocks: [{ file: "02-target.md" }],
          },
        ],
      },
      [
        makeArticle({
          slug: "first",
          file: "01-first.md",
          title: "最初の記事",
        }),
        makeArticle({
          slug: "target",
          file: "02-target.md",
          title: "目的の長文記事",
        }),
      ]
    );

    const origWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1280,
    });
    try {
      const { container } = render(
        <MagazineViewer initialArticleSlug="first" publication={tocPub} />
      );
      // 目次ドロワーを開いて記事を選択
      fireEvent.click(screen.getByRole("button", { name: "目次" }));
      const drawer = screen.getByRole("dialog", { name: "紙面一覧" });
      fireEvent.click(
        within(drawer).getByRole("button", { name: /目的の長文記事/ })
      );

      // 拡大ロック（「紙面全体へ戻る」）に入らず通常見開きのまま表示される
      expect(
        screen.queryByRole("button", { name: "紙面全体へ戻る" })
      ).not.toBeInTheDocument();
      const stage = container.querySelector<HTMLElement>(".baiten-stage");
      expect(stage?.getAttribute("data-mode")).toBe("overview");

      // 見出しクリックで記事拡大へ入った場合も、長文スクロール記事が画面外へ飛散せず有限座標内へ収まる
      const headlineBtn = screen.getByRole("button", {
        name: /目的の長文記事/,
      });
      fireEvent.click(headlineBtn);
      expect(
        screen.getByRole("button", { name: "紙面全体へ戻る" })
      ).toBeInTheDocument();
      const rig = container.querySelector<HTMLElement>(".baiten-camera-rig");
      expect(rig?.style.transform).toMatch(
        /translate3d\([^)]+px, [^)]+px, 0px\) scale\(/
      );
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
    }
  });

  it("paginateBy: h2 で分割された4ページ目の直リンク(?p=4)は4Pへ着地し、4Pのタイトルクリックでも1Pへ戻らず4Pだけを拡大する", () => {
    const h2Pub = composePublication(
      {
        id: "h2-nav-mag",
        title: "H2改ページ検証誌",
        category: "特集",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
      },
      [
        makeArticle({
          slug: "deep-dive",
          file: "01-deep-dive.md",
          title: "長編連載の第1章",
          paginateBy: "h2",
          body: [
            "## 第1節 導入",
            "SEC1_UNIQUE_BODY",
            "",
            "## 第2節 背景",
            "SEC2_UNIQUE_BODY",
            "",
            "## 第3節 分析",
            "SEC3_UNIQUE_BODY",
            "",
            "## 第4節 結論",
            "SEC4_UNIQUE_BODY",
          ].join("\n"),
          bodyHtml: [
            "<h2>第1節 導入</h2><p>SEC1_UNIQUE_BODY</p>",
            "<h2>第2節 背景</h2><p>SEC2_UNIQUE_BODY</p>",
            "<h2>第3節 分析</h2><p>SEC3_UNIQUE_BODY</p>",
            "<h2>第4節 結論</h2><p>SEC4_UNIQUE_BODY</p>",
          ].join(""),
        }),
      ]
    );

    expect(h2Pub.sheets).toHaveLength(4);

    const origWidth = window.innerWidth;
    const origPath = `${window.location.pathname}${window.location.search}`;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1280,
    });
    window.history.replaceState({}, "", "/h2-nav-mag/deep-dive/?p=4");

    try {
      const { container } = render(
        <MagazineViewer
          assetBase="/"
          initialArticleSlug="deep-dive"
          publication={h2Pub}
        />
      );

      // 1P ではなく 3–4P 見開きへ直接着地し、?p=4 が URL に維持される
      const sheets = Array.from(
        container.querySelectorAll<HTMLElement>(".baiten-mag-sheet")
      );
      expect(sheets.map((s) => s.getAttribute("data-page"))).toEqual([
        "3",
        "4",
      ]);
      expect(window.location.pathname).toBe("/h2-nav-mag/deep-dive/");
      expect(window.location.search).toBe("?p=4");

      // 4ページ目の見出しをクリックしても 1P へ戻らず 3–4P のまま 4P だけがフォーカスされる
      const page4Sheet = container.querySelector<HTMLElement>(
        '.baiten-mag-sheet[data-page="4"]'
      );
      expect(page4Sheet).not.toBeNull();
      const page4TitleBtn = page4Sheet?.querySelector<HTMLButtonElement>(
        ".baiten-mag-title-btn"
      );
      expect(page4TitleBtn).not.toBeNull();
      if (page4TitleBtn) {
        fireEvent.click(page4TitleBtn);
      }

      const sheetsAfterClick = Array.from(
        container.querySelectorAll<HTMLElement>(".baiten-mag-sheet")
      );
      expect(sheetsAfterClick.map((s) => s.getAttribute("data-page"))).toEqual([
        "3",
        "4",
      ]);
      const page3Article = container.querySelector<HTMLElement>(
        '.baiten-mag-sheet[data-page="3"] .baiten-mag-article'
      );
      const page4Article = container.querySelector<HTMLElement>(
        '.baiten-mag-sheet[data-page="4"] .baiten-mag-article'
      );
      expect(page4Article?.classList.contains("is-focused-block")).toBe(true);
      expect(page3Article?.classList.contains("is-dimmed-block")).toBe(true);
      expect(window.location.search).toBe("?p=4");
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
      window.history.replaceState({}, "", origPath);
    }
  });

  it("全文リーダー内で本文テキストをクリックしても二重モーダルが出ず、画像・図表クリック時のみライトボックスが開く", () => {
    const pub = composePublication(
      {
        id: "clipping-click-mag",
        title: "全文リーダー検証誌",
        category: "特集",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
      },
      [
        makeArticle({
          slug: "diagram-article",
          file: "01-diagram.md",
          title: "図版入り解説記事",
          heroImage: undefined,
          body: "本文テキスト段落です。",
          bodyHtml: [
            "<p>本文テキスト段落です。</p>",
            '<figure class="baiten-figure baiten-figure--image" data-figure-kind="image">',
            '<img src="images/diagram.avif" alt="仕組み図" />',
            "<figcaption>仕組み図</figcaption>",
            "</figure>",
            '<figure class="baiten-figure baiten-figure--table" data-figure-kind="table">',
            "<table><thead><tr><th>項目</th></tr></thead><tbody><tr><td>値</td></tr></tbody></table>",
            "</figure>",
          ].join(""),
        }),
      ]
    );

    const origWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1280,
    });

    try {
      render(
        <MagazineViewer
          initialArticleSlug="diagram-article"
          publication={pub}
        />
      );
      fireEvent.click(screen.getByRole("button", { name: "全文リーダー" }));

      const readerDialog = screen.getByRole("dialog", {
        name: /図版入り解説記事 — 記事リーダー/,
      });

      // 本文段落やタイトルをクリックしてもライトボックス（2つ目の dialog）は開かない
      fireEvent.click(within(readerDialog).getByText("本文テキスト段落です。"));
      expect(screen.getAllByRole("dialog")).toHaveLength(1);

      // 記事見出し上での Space / Enter もライトボックスを誤発火しない
      fireEvent.keyDown(
        within(readerDialog).getByText("本文テキスト段落です。"),
        { key: " " }
      );
      expect(screen.getAllByRole("dialog")).toHaveLength(1);

      // 画像図表をクリックした場合は画像ライトボックスが開く
      fireEvent.click(within(readerDialog).getByAltText("仕組み図"));
      expect(screen.getAllByRole("dialog")).toHaveLength(2);
      const lightbox = screen.getByRole("dialog", { name: "図版入り解説記事" });
      expect(within(lightbox).getByAltText("仕組み図")).toBeInTheDocument();

      // 閉じたあと、表をクリックした場合は表ライトボックスが開く
      fireEvent.click(within(lightbox).getByRole("button", { name: "閉じる" }));
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      fireEvent.click(within(readerDialog).getByText("項目"));
      expect(screen.getAllByRole("dialog")).toHaveLength(2);
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
    }
  });

  it("paginateBy: h2 の改ページ URL(?p=4)アクセスおよびリーダー起動時は該当ページのみ表示し、必要時に記事全文へ切り替えられる", () => {
    const h2Pub = composePublication(
      {
        id: "h2-reader-mag",
        title: "H2リーダー検証誌",
        category: "特集",
        format: "magazine",
        theme: "classic",
        writingMode: "horizontal-tb",
        readingDirection: "ltr",
        scene: "morning-table",
      },
      [
        makeArticle({
          slug: "deep-dive",
          file: "01-deep-dive.md",
          title: "長編連載の第1章",
          paginateBy: "h2",
          body: [
            "## 第1節 導入",
            "SEC1_UNIQUE_BODY",
            "",
            "## 第2節 背景",
            "SEC2_UNIQUE_BODY",
            "",
            "## 第3節 分析",
            "SEC3_UNIQUE_BODY",
            "",
            "## 第4節 結論",
            "SEC4_UNIQUE_BODY",
          ].join("\n"),
          bodyHtml: [
            "<h2>第1節 導入</h2><p>SEC1_UNIQUE_BODY</p>",
            "<h2>第2節 背景</h2><p>SEC2_UNIQUE_BODY</p>",
            "<h2>第3節 分析</h2><p>SEC3_UNIQUE_BODY</p>",
            "<h2>第4節 結論</h2><p>SEC4_UNIQUE_BODY</p>",
          ].join(""),
        }),
      ]
    );

    const origWidth = window.innerWidth;
    const origPath = `${window.location.pathname}${window.location.search}`;
    try {
      // 1) モバイルで ?p=4 へ直アクセス：4ページ目のセクションだけがリーダーに開き、?p=4 も維持される
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 390,
      });
      window.history.replaceState({}, "", "/h2-reader-mag/deep-dive/?p=4");

      const mobileView = render(
        <MagazineViewer
          assetBase="/"
          initialArticleSlug="deep-dive"
          publication={h2Pub}
        />
      );
      const mobileDialog = screen.getByRole("dialog", {
        name: /記事リーダー/,
      });
      expect(
        within(mobileDialog).getByText("SEC4_UNIQUE_BODY")
      ).toBeInTheDocument();
      expect(
        within(mobileDialog).queryByText("SEC1_UNIQUE_BODY")
      ).not.toBeInTheDocument();
      expect(window.location.search).toBe("?p=4");

      // 「記事全文」で全文へ切り替え、「このページ」で再び4ページ目のみへ戻せる
      fireEvent.click(
        within(mobileDialog).getByRole("button", { name: "記事全文" })
      );
      expect(
        within(mobileDialog).getByText("SEC1_UNIQUE_BODY")
      ).toBeInTheDocument();
      expect(
        within(mobileDialog).getByText("SEC4_UNIQUE_BODY")
      ).toBeInTheDocument();

      fireEvent.click(
        within(mobileDialog).getByRole("button", { name: "このページ" })
      );
      expect(
        within(mobileDialog).queryByText("SEC1_UNIQUE_BODY")
      ).not.toBeInTheDocument();
      expect(
        within(mobileDialog).getByText("SEC4_UNIQUE_BODY")
      ).toBeInTheDocument();
      mobileView.unmount();

      // 2) PCで ?p=4 の4ページ目上からリーダーを開いた場合も、4ページ目のみ表示される
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: 1280,
      });
      window.history.replaceState({}, "", "/h2-reader-mag/deep-dive/?p=4");
      const { container } = render(
        <MagazineViewer
          assetBase="/"
          initialArticleSlug="deep-dive"
          publication={h2Pub}
        />
      );
      const page4Sheet = container.querySelector<HTMLElement>(
        '.baiten-mag-sheet[data-page="4"]'
      );
      expect(page4Sheet).not.toBeNull();
      if (page4Sheet) {
        fireEvent.click(
          within(page4Sheet).getByRole("button", { name: "全文リーダー" })
        );
      }
      const pcDialog = screen.getByRole("dialog", { name: /記事リーダー/ });
      expect(
        within(pcDialog).getByText("SEC4_UNIQUE_BODY")
      ).toBeInTheDocument();
      expect(
        within(pcDialog).queryByText("SEC1_UNIQUE_BODY")
      ).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: origWidth,
      });
      window.history.replaceState({}, "", origPath);
    }
  });
});
