import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  Minus,
  Newspaper,
  Plus,
  Search,
  Store,
} from "lucide-react";
import {
  type CSSProperties,
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type TouchEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  MOBILE_VIEWPORT_BREAKPOINT,
  resolveInitialArticleLanding,
  shouldPreserveLandedArticleSlug,
} from "../../domain/articleLanding";
import {
  applyRelativeLoupeDrag,
  computeInitialLoupeLogical,
  computeLoupeGeometry,
  screenPointToLoupeLogical,
} from "../../domain/loupe";
import {
  cycleMagazineTextSize,
  getMagazineTextScale,
  getMagazineTextSizePreset,
  MAGAZINE_TEXT_SIZE_PRESETS,
  MAGAZINE_TEXT_SIZE_STORAGE_KEY,
  type MagazineTextSize,
  MOBILE_MAGAZINE_COVER_H,
  MOBILE_MAGAZINE_COVER_W,
  MOBILE_MAGAZINE_PAGE_H,
  MOBILE_MAGAZINE_PAGE_W,
  parseMagazineTextSize,
} from "../../domain/magazineTypography";
import {
  publicationStyleToCssVars,
  resolvePublicationStyle,
} from "../../domain/publicationStyle";
import type {
  Article,
  ArticleFigure,
  ComposedEdition,
  ComposedPublication,
  ComposedSheet,
  PlacedBlock,
  ReadingScene,
} from "../../domain/types";
import cafeTableBgUrl from "../../site/art/cafe-table-bg.avif";
import magazineCoverPlateLtrUrl from "../../site/art/magazine-cover-plate-ltr.avif";
import magazineCoverPlateRtlUrl from "../../site/art/magazine-cover-plate-rtl.avif";
import magazineSpreadPerfectUrl from "../../site/art/magazine-spread-perfect.avif";
import magazineSpreadSaddleUrl from "../../site/art/magazine-spread-saddle.avif";
import morningTableBgUrl from "../../site/art/morning-table-bg.avif";
import nightDeskBgUrl from "../../site/art/night-desk-bg.avif";
import { BackNumberDrawer } from "./BackNumberDrawer";
import { FigureLightbox, type LightboxPayload } from "./FigureLightbox";
import { NewspaperClippingModal } from "./NewspaperClippingModal";
import type { NewspaperViewerProps } from "./NewspaperViewer";
import { OpticalLoupe } from "./OpticalLoupe";
import { PageTurn3DOverlay } from "./PageTurn3DOverlay";
import { PaperSearchDialog, SheetListDrawer } from "./ReaderOverlays";
import {
  readInitialHashId,
  readInitialPageParam,
  syncReaderUrl,
} from "./readerUrl";
import { isInsideHorizontallyScrollable } from "./touchScrollGuard";

export type MagazineViewerProps = NewspaperViewerProps;

const SCENE_PRESETS: Record<
  ReadingScene,
  {
    readonly backgroundUrl: string;
    readonly fallbackColor: string;
    readonly scrimGradient: string;
  }
> = {
  "morning-table": {
    backgroundUrl: morningTableBgUrl,
    fallbackColor: "#7e5e40",
    scrimGradient:
      "radial-gradient(ellipse at 50% 48%, rgba(255,244,225,0.03) 0%, rgba(28,18,10,0.34) 100%)",
  },
  "cafe-table": {
    backgroundUrl: cafeTableBgUrl,
    fallbackColor: "#2e1f14",
    scrimGradient:
      "radial-gradient(ellipse at 50% 48%, rgba(255,232,200,0.02) 0%, rgba(18,11,6,0.42) 100%)",
  },
  "night-desk": {
    backgroundUrl: nightDeskBgUrl,
    fallbackColor: "#14161b",
    scrimGradient:
      "radial-gradient(ellipse at 50% 46%, rgba(255,234,194,0.04) 0%, rgba(8,10,14,0.5) 100%)",
  },
};

// Blender 物理プレートのネイティブ比率と厳密一致（表紙と見開きの高さを1120pxで統一しワープを0pxに）
const DESKTOP_SPREAD_W = 1660;
const DESKTOP_SPREAD_H = 1120;
const DESKTOP_COVER_W = 845;
const DESKTOP_COVER_H = 1120;
const MOBILE_BREAKPOINT = MOBILE_VIEWPORT_BREAKPOINT;
const MOBILE_LOUPE_TOUCH_LIFT_PX = 36;
const COVER_TRAVEL_MS = 275;
const COVER_HINGE_MS = 495;

interface TurnState {
  readonly turnKey: number;
  /** PageTurn3DOverlay 物理方向: next = 左→右, prev = 右→左 */
  readonly physicalDir: "next" | "prev";
  /** 意味方向: true = 次ページへ進む, false = 前ページへ戻る */
  readonly isForward: boolean;
  readonly sourceCursor: number;
  readonly targetCursor: number;
  readonly singlePage: boolean;
  readonly frontSheet: ComposedSheet | null;
  readonly backSheet: ComposedSheet | null;
  readonly frontScrollTop: number;
  readonly frontScrollLeft: number;
}

interface CoverTransitionState {
  readonly direction: "open" | "close";
  /**
   * 2段階可逆アニメーション（travel ⇔ hinge）
   * - open:  travel（中央→2P側半面へスライド）→ hinge（背を軸に3Dで開く）
   * - close: hinge（3Dでパタンと閉じる）→ travel（2P側半面→中央へ逆スライド）
   */
  readonly stage: "travel" | "hinge";
  readonly targetCursor: number;
}

interface FocusRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * ジャンル非依存の 3D 雑誌・週刊誌・1ページ1画像（漫画／写真集）ビューア。
 *
 * - Blender Cycles でレンダリングした物理カバープレート・開いた見開きプレート（無線綴じ／中綴じホチキス）
 *   の上に、表紙1枚絵・横書き／縦書き本文・全面1画像ページを統合レンダリングする。
 * - 表紙 ⇔ 見開きは左開き・右開き両対応の 3D ヒンジ開閉アニメーションで遷移する。
 * - 2ページ目以降のページ送りおよび目次リンククリックは、常に現在位置から目的方向へ
 *   弧長保存 3D めくりアニメーション（紙質別ニュートラル照明・全面画像直接描画）で移動する。
 * - 1ページ内の長文は自然なページ内スクロールで全文そのまま読める。
 * - 上下 HUD は全画面読書を妨げないホバー透過オーバーレイとし、MacBook 等でも本を画面いっぱいへ展開する。
 */
export function MagazineViewer({
  publication,
  assetBase = "./",
  initialEditionId,
  initialArticleSlug,
  sceneOverride,
  previewTurnProgress,
  onBackToStand,
  onOpenBackNumbers,
  onOpenSearch,
  onOpenSheetList,
  onOpenArchive,
  onSelectEdition,
  onSelectArticle,
}: MagazineViewerProps): JSX.Element {
  const isRtl = publication.readingDirection === "rtl";
  const isVertical = publication.writingMode === "vertical-rl";
  const binding = publication.config.binding ?? "perfect";

  const findEditionAndSheetForSlug = useCallback(
    (
      slug: string | null
    ): {
      editionId?: string;
      sheetIndex: number;
      sheet?: ComposedSheet;
      article?: Article;
    } => {
      if (!slug) return { sheetIndex: -1 };
      for (const edition of publication.editions) {
        const sheetIdx = edition.sheets.findIndex((sheet) =>
          sheet.blocks.some((block) => block.article.slug === slug)
        );
        if (sheetIdx >= 0) {
          const sheet = edition.sheets[sheetIdx];
          const article = sheet?.blocks.find(
            (block) => block.article.slug === slug
          )?.article;
          return {
            editionId: edition.id,
            sheetIndex: sheetIdx,
            sheet,
            article,
          };
        }
      }
      return { sheetIndex: -1 };
    },
    [publication.editions]
  );

  const initialLanding = useMemo(() => {
    const loc = findEditionAndSheetForSlug(initialArticleSlug ?? null);
    const editionSheets =
      (initialEditionId
        ? publication.editions.find((e) => e.id === initialEditionId)?.sheets
        : undefined) ??
      (loc.editionId
        ? publication.editions.find((e) => e.id === loc.editionId)?.sheets
        : undefined) ??
      publication.latestEdition?.sheets ??
      publication.sheets;

    // URL に `?p=N` が明示されている場合は、記事直リンクであっても該当ページへ直接着地させる
    // （`paginateBy: "h2"` で同一 slug が複数ページへ分割された記事の 2P 以降へ直接飛べるようにする）
    let resolvedSheetIndex = loc.sheetIndex;
    let resolvedSheet = loc.sheet;
    let resolvedLandedPage: number | null = null;
    const requestedPage = readInitialPageParam(editionSheets.length);
    if (requestedPage !== null) {
      const idxByPage = editionSheets.findIndex(
        (s) => s.page === requestedPage
      );
      const targetIdx = idxByPage >= 0 ? idxByPage : requestedPage - 1;
      const targetSheet = editionSheets[targetIdx];
      if (targetSheet) {
        resolvedSheetIndex = targetIdx;
        resolvedSheet = targetSheet;
        if (initialArticleSlug) {
          resolvedLandedPage = targetSheet.page;
        }
      }
    } else if (initialArticleSlug) {
      const hashId = readInitialHashId();
      if (hashId) {
        const escapedHash = hashId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const attrRe = new RegExp(
          `(?:id|data-heading-id)="${escapedHash}"`,
          "i"
        );
        const hashIdx = editionSheets.findIndex((s) =>
          s.blocks.some(
            (b) =>
              b.article.slug === initialArticleSlug &&
              (b.article.headings?.some((h) => h.id === hashId) ||
                (b.article.bodyHtml ? attrRe.test(b.article.bodyHtml) : false))
          )
        );
        if (hashIdx >= 0) {
          resolvedSheetIndex = hashIdx;
          resolvedSheet = editionSheets[hashIdx];
          resolvedLandedPage = editionSheets[hashIdx]?.page ?? null;
        }
      }
    }

    const isInitialMobile =
      typeof window !== "undefined"
        ? window.innerWidth < MOBILE_BREAKPOINT
        : false;
    const mode = resolveInitialArticleLanding({
      publicationKind: "magazine",
      isMobile: isInitialMobile,
      articleSlug: initialArticleSlug,
      sheetTemplate: resolvedSheet?.template,
    });
    const sheetArticle = initialArticleSlug
      ? resolvedSheet?.blocks.find((b) => b.article.slug === initialArticleSlug)
          ?.article
      : undefined;
    const fullArticle = initialArticleSlug
      ? publication.allArticles.find((a) => a.slug === initialArticleSlug)
      : undefined;
    // paginateBy: "h2" 等で分割された改ページ URL へ着地した場合は、記事全文ではなく該当ページのスライス片を表示する
    const article = sheetArticle ?? loc.article ?? fullArticle ?? null;
    return {
      ...loc,
      sheetIndex: resolvedSheetIndex,
      sheet: resolvedSheet,
      landedPage: resolvedLandedPage,
      editionSheetsLength: editionSheets.length,
      requestedPage,
      mode,
      article,
    };
  }, [
    findEditionAndSheetForSlug,
    initialArticleSlug,
    initialEditionId,
    publication.allArticles,
    publication.editions,
    publication.latestEdition?.sheets,
    publication.sheets,
  ]);

  const [selectedEditionId, setSelectedEditionId] = useState<
    string | undefined
  >(() => {
    if (initialEditionId) return initialEditionId;
    if (initialArticleSlug) {
      return initialLanding.editionId;
    }
    return publication.latestEdition?.id;
  });

  // -1 = 閉じた表紙、0..N-1 = 見開き（PCは偶数index起点）/ 単面（モバイル）
  // /editions/{id}/ のように号を明示して直接開いた場合は表紙を飛ばし 1 ページ目からすぐ読めるようにする
  const [pageCursor, setPageCursor] = useState<number>(() => {
    if (initialArticleSlug) {
      return initialLanding.sheetIndex;
    }
    if (initialLanding.requestedPage !== null) {
      return initialLanding.sheetIndex;
    }
    if (initialEditionId && initialLanding.editionSheetsLength > 0) return 0;
    return -1;
  });

  const [focusedSlug, setFocusedSlug] = useState<string | null>(() =>
    initialLanding.mode === "focus" ? (initialArticleSlug ?? null) : null
  );
  const [focusedPage, setFocusedPage] = useState<number | null>(() =>
    initialLanding.mode === "focus"
      ? (initialLanding.sheet?.page ?? null)
      : null
  );
  const [landedSlug, setLandedSlug] = useState<string | null>(() =>
    initialLanding.mode === "page" || initialLanding.mode === "clipping"
      ? (initialArticleSlug ?? null)
      : null
  );
  const [landedPage, setLandedPage] = useState<number | null>(() =>
    initialLanding.mode === "page" || initialLanding.mode === "clipping"
      ? initialLanding.landedPage
      : null
  );
  const [focusZoom, setFocusZoom] = useState(1.3);
  const [focusPan, setFocusPan] = useState({ x: 0, y: 0 });
  const [focusTargetRect, setFocusTargetRect] = useState<FocusRect | null>(
    null
  );
  const [isDraggingFocus, setIsDraggingFocus] = useState(false);

  const [magnifierOn, setMagnifierOn] = useState(false);
  const [textSize, setTextSize] = useState<MagazineTextSize>(() => {
    if (typeof window === "undefined") return "standard";
    try {
      return parseMagazineTextSize(
        window.localStorage.getItem(MAGAZINE_TEXT_SIZE_STORAGE_KEY)
      );
    } catch {
      return "standard";
    }
  });
  const handleChangeTextSize = useCallback((next: MagazineTextSize) => {
    setTextSize(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(MAGAZINE_TEXT_SIZE_STORAGE_KEY, next);
      } catch {
        // プライベートブラウズ等で保存不可の場合はメモリ上のみ保持
      }
    }
  }, []);
  const textSizePreset = getMagazineTextSizePreset(textSize);
  const textScale = getMagazineTextScale(textSize);
  const [loupeLogical, setLoupeLogical] = useState(() =>
    computeInitialLoupeLogical({
      logicalWidth: DESKTOP_SPREAD_W,
      logicalHeight: DESKTOP_SPREAD_H,
      isMobile: false,
    })
  );
  const loupeDragRef = useRef<{
    pointerId: number;
    mode: "relative" | "direct";
    startClientX: number;
    startClientY: number;
    startLx: number;
    startLy: number;
    moved: boolean;
    startedInsideLens: boolean;
  } | null>(null);
  const suppressNextLoupeClickRef = useRef(false);
  const [clippingArticle, setClippingArticle] = useState<Article | null>(() =>
    initialLanding.mode === "clipping" ? initialLanding.article : null
  );
  const [backNumbersOpen, setBackNumbersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sheetListOpen, setSheetListOpen] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxPayload | null>(null);
  const [turning, setTurning] = useState<TurnState | null>(null);
  const turnKeyRef = useRef(0);
  const activeTurnRef = useRef<TurnState | null>(null);
  const [coverTransition, setCoverTransition] =
    useState<CoverTransitionState | null>(null);
  const coverTransitionRef = useRef<CoverTransitionState | null>(null);
  coverTransitionRef.current = coverTransition;

  const [hudReveal, setHudReveal] = useState<{ top: boolean; bottom: boolean }>(
    { top: true, bottom: true }
  );
  const hudTimerRef = useRef<number | null>(null);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.innerWidth < MOBILE_BREAKPOINT
      : false
  );
  const [stageBox, setStageBox] = useState({ width: 1280, height: 760 });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const spreadGridRef = useRef<HTMLDivElement | null>(null);
  const leftPageRef = useRef<HTMLDivElement | null>(null);
  const rightPageRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const focusDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);

  // URL クエリ `?previewTurn=0.45` でめくり途中フレームを静止検証できるようにする
  const resolvedPreviewTurn = useMemo<number | undefined>(() => {
    if (previewTurnProgress !== undefined) return previewTurnProgress;
    if (typeof window === "undefined") return undefined;
    const raw = new URLSearchParams(window.location.search).get("previewTurn");
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : undefined;
  }, [previewTurnProgress]);

  const pubStyle = useMemo(
    () => resolvePublicationStyle(publication.config),
    [publication.config]
  );
  const styleVars = useMemo(
    () => publicationStyleToCssVars(pubStyle),
    [pubStyle]
  );

  const activeEdition = useMemo(() => {
    if (selectedEditionId) {
      return (
        publication.editions.find((e) => e.id === selectedEditionId) ??
        publication.latestEdition
      );
    }
    return publication.latestEdition;
  }, [publication.editions, publication.latestEdition, selectedEditionId]);

  const sheets = activeEdition?.sheets ?? publication.sheets;
  const isCoverView =
    !coverTransition && (pageCursor < 0 || sheets.length === 0);

  const activeSpreadCursor = coverTransition
    ? coverTransition.direction === "open"
      ? coverTransition.targetCursor
      : Math.max(0, pageCursor)
    : pageCursor;

  const alignedCursor =
    activeSpreadCursor < 0 || sheets.length === 0
      ? -1
      : isMobile
        ? Math.max(0, Math.min(sheets.length - 1, activeSpreadCursor))
        : Math.max(
            0,
            Math.min(sheets.length - 1, Math.floor(activeSpreadCursor / 2) * 2)
          );

  // LTR（左開き）: 左＝先ページ、右＝次ページ。RTL（右開き）: 右＝先ページ、左＝次ページ
  const firstSheet = alignedCursor < 0 ? null : (sheets[alignedCursor] ?? null);
  const secondSheet =
    alignedCursor < 0 || isMobile ? null : (sheets[alignedCursor + 1] ?? null);
  const leftSheet = isRtl ? secondSheet : firstSheet;
  const rightSheet = isRtl ? firstSheet : secondSheet;

  const focusedBlock = useMemo(() => {
    if (!focusedSlug) return null;
    if (focusedPage !== null) {
      const exactSheet = sheets.find((s) => s.page === focusedPage);
      const exactHit = exactSheet?.blocks.find(
        (b) => b.article.slug === focusedSlug
      );
      if (exactHit) return exactHit;
    }
    for (const s of sheets) {
      const hit = s.blocks.find((b) => b.article.slug === focusedSlug);
      if (hit) return hit;
    }
    const fallback = publication.allArticles.find(
      (a) => a.slug === focusedSlug
    );
    return fallback
      ? ({
          article: fallback,
          role: "standard",
          colSpan: 1,
          rowSpan: 1,
          imageSpan: fallback.heroImage ? 1 : 0,
        } satisfies PlacedBlock)
      : null;
  }, [focusedPage, focusedSlug, publication.allArticles, sheets]);

  useEffect(() => {
    const onResize = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // 閲覧中のページ位置（?p=N）および記事拡大・記事リーダー・個別記事着地時の正規URL（/{pub}/{slug}/）を履歴同期
  // paginateBy: h2 等で同一 slug が複数ページへ分割されている場合、2ページ目以降は `/{pub}/{slug}/?p=N` で位置を保持する
  useEffect(() => {
    const visibleArticleSlugs = [
      ...(firstSheet?.blocks.map((b) => b.article.slug) ?? []),
      ...(secondSheet?.blocks.map((b) => b.article.slug) ?? []),
    ];
    const preserveLanded = shouldPreserveLandedArticleSlug({
      landedSlug,
      isCoverView: isCoverView || Boolean(coverTransition),
      visibleArticleSlugs,
    });
    const activeSlug =
      clippingArticle?.slug ??
      focusedSlug ??
      (preserveLanded ? landedSlug : null);

    let currentPage: number | null;
    if (isCoverView || coverTransition) {
      currentPage = null;
    } else if (
      focusedPage !== null &&
      (firstSheet?.page === focusedPage || secondSheet?.page === focusedPage)
    ) {
      currentPage = focusedPage;
    } else if (
      landedPage !== null &&
      (firstSheet?.page === landedPage || secondSheet?.page === landedPage)
    ) {
      currentPage = landedPage;
    } else if (
      activeSlug &&
      !firstSheet?.blocks.some((b) => b.article.slug === activeSlug) &&
      secondSheet?.blocks.some((b) => b.article.slug === activeSlug)
    ) {
      currentPage = secondSheet.page;
    } else {
      currentPage = firstSheet?.page ?? alignedCursor + 1;
    }

    const firstPageOfActiveSlug = activeSlug
      ? (sheets.find((s) => s.blocks.some((b) => b.article.slug === activeSlug))
          ?.page ?? null)
      : null;
    const preservePageWithArticle = Boolean(
      activeSlug &&
        currentPage !== null &&
        firstPageOfActiveSlug !== null &&
        currentPage !== firstPageOfActiveSlug
    );

    syncReaderUrl({
      assetBase,
      publicationId: publication.config.id,
      latestEditionId: publication.latestEdition?.id,
      activeEditionId: activeEdition?.id,
      page: currentPage,
      omitPageOne: false,
      articleSlug: activeSlug,
      preservePageWithArticle,
      push: false,
    });
  }, [
    activeEdition?.id,
    alignedCursor,
    assetBase,
    clippingArticle,
    coverTransition,
    firstSheet,
    focusedPage,
    focusedSlug,
    isCoverView,
    landedPage,
    landedSlug,
    publication.config.id,
    publication.latestEdition?.id,
    secondSheet,
    sheets,
  ]);

  // 初回表示の2.2秒間だけ上下HUDを見せて操作導線を伝え、読書中は自動フェードアウト
  useEffect(() => {
    if (typeof window === "undefined") return;
    hudTimerRef.current = window.setTimeout(() => {
      setHudReveal({ top: false, bottom: false });
    }, 2200);
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
    };
  }, []);

  const showTopHud =
    isMobile ||
    hudReveal.top ||
    Boolean(focusedBlock) ||
    magnifierOn ||
    backNumbersOpen ||
    sheetListOpen ||
    searchOpen;
  const showBottomHud =
    isMobile ||
    isCoverView ||
    hudReveal.bottom ||
    Boolean(turning) ||
    Boolean(coverTransition);

  const handleViewerPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (isMobile) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const relY = event.clientY - rect.top;
    const nearTop = relY <= 86;
    const nearBottom = rect.height - relY <= 86;
    if (nearTop !== hudReveal.top || nearBottom !== hudReveal.bottom) {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
        hudTimerRef.current = null;
      }
      setHudReveal({ top: nearTop, bottom: nearBottom });
    }
  };

  const handleViewerPointerLeave = () => {
    if (isMobile) return;
    setHudReveal({ top: false, bottom: false });
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBox({ width: rect.width, height: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const logicalW = isMobile
    ? isCoverView
      ? MOBILE_MAGAZINE_COVER_W
      : MOBILE_MAGAZINE_PAGE_W
    : isCoverView
      ? DESKTOP_COVER_W
      : DESKTOP_SPREAD_W;
  const logicalH = isMobile
    ? isCoverView
      ? MOBILE_MAGAZINE_COVER_H
      : MOBILE_MAGAZINE_PAGE_H
    : isCoverView
      ? DESKTOP_COVER_H
      : DESKTOP_SPREAD_H;

  // 画面いっぱい最大化（PCは透過シャドウ余白を差し引き、モバイルは上下HUDと重ならない新書判フィット）
  const baseScale = useMemo(() => {
    const padX = isMobile ? 12 : 12;
    const padY = isMobile ? 112 : 14;
    const availW = Math.max(240, stageBox.width - padX);
    const availH = Math.max(240, stageBox.height - padY);
    const visibleFactorW = isMobile ? 1 : isCoverView ? 0.89 : 0.9;
    const visibleFactorH = isMobile ? 1 : 0.895;
    return Math.min(
      availW / (logicalW * visibleFactorW),
      availH / (logicalH * visibleFactorH),
      1.65
    );
  }, [
    isCoverView,
    isMobile,
    logicalH,
    logicalW,
    stageBox.height,
    stageBox.width,
  ]);

  // 記事フォーカス拡大時の対象矩形を計測（長文スクロール記事でもシート可視領域内へクランプし画面外飛散を防ぐ）
  // biome-ignore lint/correctness/useExhaustiveDependencies: ページ移動・開閉・画面幅切替時に座標を再計測する
  useEffect(() => {
    if (!focusedSlug || isCoverView || coverTransition || turning) {
      setFocusTargetRect(null);
      return;
    }
    const spreadEl = spreadGridRef.current;
    if (!spreadEl) return;
    const escaped = focusedSlug.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const blockEl =
      (focusedPage !== null
        ? spreadEl.querySelector<HTMLElement>(
            `.baiten-mag-sheet[data-page="${focusedPage}"] [data-article-slug="${escaped}"], .baiten-mag-sheet[data-page="${focusedPage}"][data-article-slug="${escaped}"]`
          )
        : null) ??
      spreadEl.querySelector<HTMLElement>(`[data-article-slug="${escaped}"]`);
    if (!blockEl) {
      setFocusTargetRect(null);
      return;
    }
    const bookRoot = spreadEl.parentElement ?? spreadEl;
    const measureRelativeToBook = (el: HTMLElement): FocusRect => {
      let x = 0;
      let y = 0;
      let node: HTMLElement | null = el;
      let guard = 0;
      while (node && node !== bookRoot && guard < 16) {
        x += node.offsetLeft - node.scrollLeft;
        y += node.offsetTop - node.scrollTop;
        const parent = node.offsetParent as HTMLElement | null;
        if (!parent || !bookRoot.contains(parent)) break;
        node = parent;
        guard += 1;
      }
      return {
        x,
        y,
        width: el.offsetWidth,
        height: el.offsetHeight,
      };
    };

    const fullBookBounds: FocusRect = {
      x: 0,
      y: 0,
      width: logicalW,
      height: logicalH,
    };
    const sheetEl = blockEl.closest<HTMLElement>(".baiten-mag-sheet");
    const measuredSheet = sheetEl ? measureRelativeToBook(sheetEl) : null;
    const bounds: FocusRect =
      measuredSheet && measuredSheet.width > 16 && measuredSheet.height > 16
        ? measuredSheet
        : fullBookBounds;
    const raw = measureRelativeToBook(blockEl);

    // 記事本文が縦に数千pxあっても、親シートの可視領域との交差矩形へ収める
    const left = Math.max(bounds.x, raw.x);
    const top = Math.max(bounds.y, raw.y);
    const right = Math.min(bounds.x + bounds.width, raw.x + raw.width);
    const bottom = Math.min(bounds.y + bounds.height, raw.y + raw.height);
    if (right - left > 16 && bottom - top > 16) {
      setFocusTargetRect({
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      });
    } else {
      setFocusTargetRect(bounds);
    }
  }, [
    alignedCursor,
    coverTransition,
    focusedPage,
    focusedSlug,
    isCoverView,
    isMobile,
    logicalH,
    logicalW,
    turning,
  ]);

  // 記事拡大中のマウスホイール／トラックパッド2本指スクロールで直感的にパン移動
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !focusedBlock || clippingArticle || isCoverView) return;
    const maxPanX = Math.max(240, logicalW * baseScale * focusZoom * 0.48);
    const maxPanY = Math.max(200, logicalH * baseScale * focusZoom * 0.48);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setFocusPan((prev) => ({
        x: Math.max(-maxPanX, Math.min(maxPanX, prev.x - event.deltaX)),
        y: Math.max(-maxPanY, Math.min(maxPanY, prev.y - event.deltaY)),
      }));
    };
    stageEl.addEventListener("wheel", onWheel, { passive: false });
    return () => stageEl.removeEventListener("wheel", onWheel);
  }, [
    baseScale,
    clippingArticle,
    focusZoom,
    focusedBlock,
    isCoverView,
    logicalH,
    logicalW,
  ]);

  const advanceCoverTransition = useCallback(
    (
      expectedDirection: "open" | "close",
      expectedStage: "travel" | "hinge"
    ) => {
      const curr = coverTransitionRef.current;
      if (
        !curr ||
        curr.direction !== expectedDirection ||
        curr.stage !== expectedStage
      ) {
        return;
      }
      if (curr.direction === "open") {
        if (curr.stage === "travel") {
          const nextState: CoverTransitionState = { ...curr, stage: "hinge" };
          coverTransitionRef.current = nextState;
          setCoverTransition(nextState);
          return;
        }
        coverTransitionRef.current = null;
        setPageCursor(curr.targetCursor);
        setCoverTransition(null);
        return;
      }
      if (curr.stage === "hinge") {
        const nextState: CoverTransitionState = { ...curr, stage: "travel" };
        coverTransitionRef.current = nextState;
        setCoverTransition(nextState);
        return;
      }
      coverTransitionRef.current = null;
      setPageCursor(-1);
      setCoverTransition(null);
    },
    []
  );

  // 表紙 2段階可逆トランジション（open: travel → hinge / close: hinge → travel）
  useEffect(() => {
    if (!coverTransition) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setPageCursor(
        coverTransition.direction === "open" ? coverTransition.targetCursor : -1
      );
      setCoverTransition(null);
      return;
    }
    const { direction, stage } = coverTransition;
    const delay = stage === "travel" ? COVER_TRAVEL_MS : COVER_HINGE_MS;
    const timer = window.setTimeout(() => {
      advanceCoverTransition(direction, stage);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [advanceCoverTransition, coverTransition]);

  const step = isMobile ? 1 : 2;
  const effectiveCursor = turning ? turning.targetCursor : alignedCursor;
  const canGoForward = isCoverView
    ? sheets.length > 0
    : effectiveCursor + step < sheets.length;
  const canGoBackward = !isCoverView;

  /**
   * 任意ページへの統一遷移（次へ／前へ／表紙開閉／目次クリックすべてを実DOM 3Dめくりで駆動）。
   */
  const turnToCursor = useCallback(
    (rawTarget: number) => {
      if (coverTransition) return;
      setFocusedSlug(null);
      setFocusedPage(null);
      setLandedSlug(null);
      setLandedPage(null);
      setMagnifierOn(false);

      const active = activeTurnRef.current;

      // 表紙へ閉じる（まず3Dでパタンと閉じてから中央へ逆スライド）
      if (rawTarget < 0) {
        if (isCoverView) return;
        if (active) {
          activeTurnRef.current = null;
          setTurning(null);
        }
        if (isMobile) {
          setPageCursor(-1);
          return;
        }
        setCoverTransition({
          direction: "close",
          stage: "hinge",
          targetCursor: -1,
        });
        return;
      }

      if (sheets.length === 0) return;
      const clamped = Math.max(0, Math.min(sheets.length - 1, rawTarget));
      const targetCursor = isMobile ? clamped : Math.floor(clamped / 2) * 2;

      // 閉じた表紙から指定見開きへ（まず2P側半面へスライドしてから背を軸に3Dで開く）
      if (isCoverView) {
        if (isMobile) {
          setPageCursor(targetCursor);
          return;
        }
        setCoverTransition({
          direction: "open",
          stage: "travel",
          targetCursor,
        });
        return;
      }

      const baseCursor = active ? active.targetCursor : alignedCursor;
      if (targetCursor === baseCursor) return;

      if (active) {
        setPageCursor(active.targetCursor);
      }

      const isForward = targetCursor > baseCursor;

      // 物理めくり方向:
      // - PC見開き: LTR進む / RTL戻る → 右面を左へめくる (prev)、RTL進む / LTR戻る → 左面を右へめくる (next)
      // - モバイル単面: RTLは右端軸(next)、LTRは左端軸(prev)で前進はめくり去り・後退はめくれ戻り
      const physicalDir: "next" | "prev" = isMobile
        ? isRtl
          ? "next"
          : "prev"
        : isForward
          ? isRtl
            ? "next"
            : "prev"
          : isRtl
            ? "prev"
            : "next";

      const livePageEl = isMobile
        ? isForward
          ? rightPageRef.current
          : null
        : physicalDir === "next"
          ? leftPageRef.current
          : rightPageRef.current;
      const scrollHost = !active
        ? livePageEl?.querySelector<HTMLElement>(
            ".baiten-mag-page-scroll, .baiten-mag-scroll"
          )
        : null;
      const frontScrollTop = scrollHost?.scrollTop ?? 0;
      const frontScrollLeft = scrollHost?.scrollLeft ?? 0;

      turnKeyRef.current += 1;
      const turnKey = turnKeyRef.current;

      if (isMobile) {
        const nextState: TurnState = {
          turnKey,
          physicalDir,
          isForward,
          sourceCursor: baseCursor,
          targetCursor,
          singlePage: true,
          frontSheet: isForward
            ? (sheets[baseCursor] ?? null)
            : (sheets[targetCursor] ?? null),
          backSheet: null,
          frontScrollTop,
          frontScrollLeft,
        };
        activeTurnRef.current = nextState;
        setTurning(nextState);
        return;
      }

      // 見開き2面の4面整合を LTR / RTL 両対応で算出
      // - physicalDir === "next"（左→右）: 表＝現在左面、裏＝遷移先右面
      // - physicalDir === "prev"（右→左）: 表＝現在右面、裏＝遷移先左面
      const sourceFirst = sheets[baseCursor] ?? null;
      const sourceSecond = sheets[baseCursor + 1] ?? null;
      const sourceLeft = isRtl ? sourceSecond : sourceFirst;
      const sourceRight = isRtl ? sourceFirst : sourceSecond;

      const targetFirst = sheets[targetCursor] ?? null;
      const targetSecond = sheets[targetCursor + 1] ?? null;
      const targetLeft = isRtl ? targetSecond : targetFirst;
      const targetRight = isRtl ? targetFirst : targetSecond;

      const nextState: TurnState = {
        turnKey,
        physicalDir,
        isForward,
        sourceCursor: baseCursor,
        targetCursor,
        singlePage: false,
        frontSheet: physicalDir === "next" ? sourceLeft : sourceRight,
        backSheet: physicalDir === "next" ? targetRight : targetLeft,
        frontScrollTop,
        frontScrollLeft,
      };
      activeTurnRef.current = nextState;
      setTurning(nextState);
    },
    [alignedCursor, coverTransition, isCoverView, isMobile, isRtl, sheets]
  );

  const startTurn = useCallback(
    (semanticDir: "forward" | "backward") => {
      const baseCursor = activeTurnRef.current
        ? activeTurnRef.current.targetCursor
        : alignedCursor;
      if (semanticDir === "forward") {
        if (!canGoForward) return;
        turnToCursor(isCoverView ? 0 : baseCursor + step);
      } else {
        if (!canGoBackward) return;
        turnToCursor(baseCursor <= 0 ? -1 : baseCursor - step);
      }
    },
    [
      alignedCursor,
      canGoBackward,
      canGoForward,
      isCoverView,
      step,
      turnToCursor,
    ]
  );

  const handleTurnComplete = useCallback(
    (completedKey: number, targetCursor: number) => {
      if (activeTurnRef.current?.turnKey !== completedKey) return;
      activeTurnRef.current = null;
      setPageCursor(targetCursor);
      setTurning(null);
    },
    []
  );

  // キーボード操作（開き方向に合わせて左右キーを自然に割り当て）
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "Escape") {
        if (lightbox) setLightbox(null);
        else if (clippingArticle) setClippingArticle(null);
        else if (focusedSlug) {
          setFocusedSlug(null);
          setFocusedPage(null);
        } else if (magnifierOn) setMagnifierOn(false);
        else if (backNumbersOpen) setBackNumbersOpen(false);
        else if (searchOpen) setSearchOpen(false);
        else if (sheetListOpen) setSheetListOpen(false);
        return;
      }
      if (
        lightbox ||
        clippingArticle ||
        backNumbersOpen ||
        searchOpen ||
        sheetListOpen ||
        focusedSlug
      ) {
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        startTurn(isRtl ? "backward" : "forward");
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        startTurn(isRtl ? "forward" : "backward");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    backNumbersOpen,
    clippingArticle,
    focusedSlug,
    isRtl,
    lightbox,
    magnifierOn,
    searchOpen,
    sheetListOpen,
    startTurn,
  ]);

  const handleNavigateToArticle = useCallback(
    (slug: string, preferredSheetIndex?: number) => {
      if (onSelectArticle) {
        onSelectArticle(slug);
      }
      const loc = findEditionAndSheetForSlug(slug);
      const targetSheetIndex =
        preferredSheetIndex !== undefined &&
        preferredSheetIndex >= 0 &&
        preferredSheetIndex < sheets.length
          ? preferredSheetIndex
          : loc.sheetIndex;
      if (
        preferredSheetIndex === undefined &&
        loc.editionId &&
        loc.editionId !== selectedEditionId
      ) {
        setSelectedEditionId(loc.editionId);
      }
      if (targetSheetIndex >= 0) {
        const targetSpread = isMobile
          ? targetSheetIndex
          : Math.floor(targetSheetIndex / 2) * 2;
        if (isCoverView || targetSpread !== alignedCursor) {
          turnToCursor(targetSheetIndex);
        }
      }
      setMagnifierOn(false);
      setFocusedSlug(null);
      setFocusedPage(null);
      setLandedSlug(slug);
      setLandedPage(
        preferredSheetIndex !== undefined
          ? (sheets[preferredSheetIndex]?.page ?? null)
          : null
      );
    },
    [
      alignedCursor,
      findEditionAndSheetForSlug,
      isCoverView,
      isMobile,
      onSelectArticle,
      selectedEditionId,
      sheets,
      turnToCursor,
    ]
  );

  const handleOpenArticle = useCallback(
    (slug: string, targetPage?: number) => {
      if (onSelectArticle) {
        onSelectArticle(slug);
      }
      let targetSheetIndex = -1;
      let resolvedPage: number | null = targetPage ?? null;
      if (targetPage !== undefined) {
        targetSheetIndex = sheets.findIndex(
          (s) =>
            s.page === targetPage &&
            s.blocks.some((b) => b.article.slug === slug)
        );
        if (targetSheetIndex < 0) {
          targetSheetIndex = sheets.findIndex((s) => s.page === targetPage);
        }
      }
      if (targetSheetIndex < 0) {
        const loc = findEditionAndSheetForSlug(slug);
        if (loc.editionId && loc.editionId !== selectedEditionId) {
          setSelectedEditionId(loc.editionId);
        }
        targetSheetIndex = loc.sheetIndex;
        resolvedPage = loc.sheet?.page ?? resolvedPage;
      }
      if (targetSheetIndex >= 0) {
        const targetSpread = isMobile
          ? targetSheetIndex
          : Math.floor(targetSheetIndex / 2) * 2;
        if (isCoverView || targetSpread !== alignedCursor) {
          turnToCursor(targetSheetIndex);
        }
      }
      setMagnifierOn(false);
      setFocusedSlug(slug);
      setFocusedPage(resolvedPage);
      setFocusZoom(1.3);
      setFocusPan({ x: 0, y: 0 });
    },
    [
      alignedCursor,
      findEditionAndSheetForSlug,
      isCoverView,
      isMobile,
      onSelectArticle,
      selectedEditionId,
      sheets,
      turnToCursor,
    ]
  );

  // 分割ページ上からリーダーを開いた場合は、今見ているページ（該当 h2 セクション）をそのまま表示する
  const handleOpenClipping = useCallback((article: Article) => {
    setClippingArticle(article);
  }, []);

  // 分割されたページ片をリーダーで開いている場合のみ、ヘッダーから「記事全文」へ切り替えられるようにする
  const fullArticleForClipping = useMemo(() => {
    if (!clippingArticle) return null;
    const full = publication.allArticles.find(
      (a) => a.slug === clippingArticle.slug
    );
    if (!full) return null;
    const isSliced =
      full.body !== clippingArticle.body ||
      full.bodyHtml !== clippingArticle.bodyHtml;
    return isSliced ? full : null;
  }, [clippingArticle, publication.allArticles]);

  const resolveClickedFigureHost = useCallback(
    (origin: HTMLElement | null, current: HTMLElement): HTMLElement | null => {
      const isDirectFigure = current.matches(
        ".baiten-figure, .baiten-mag-fig-box, [data-figure-kind]"
      );
      const figHost = isDirectFigure
        ? current
        : (origin?.closest<HTMLElement>(".baiten-figure, [data-figure-kind]") ??
          null);
      if (!figHost || !current.contains(figHost)) return null;
      return figHost;
    },
    []
  );

  const handleFigureClick = useCallback(
    (event: MouseEvent<HTMLElement>, articleTitle: string) => {
      const figHost = resolveClickedFigureHost(
        event.target as HTMLElement | null,
        event.currentTarget
      );
      if (!figHost) return;
      event.stopPropagation();
      const kindAttr =
        figHost.getAttribute("data-figure-kind") ??
        figHost
          .querySelector<HTMLElement>("[data-figure-kind]")
          ?.getAttribute("data-figure-kind");
      const kind =
        kindAttr === "code" ||
        kindAttr === "table" ||
        kindAttr === "mermaid" ||
        kindAttr === "image"
          ? kindAttr
          : undefined;
      const img = figHost.querySelector("img");
      if (img && (!kind || kind === "image")) {
        setLightbox({
          kind: "image",
          title: articleTitle,
          src: img.getAttribute("src") ?? img.src,
          alt: img.alt || articleTitle,
        });
        return;
      }
      const codeEl = figHost.querySelector("code");
      setLightbox({
        kind: kind ?? (codeEl ? "code" : "table"),
        title: articleTitle,
        html: figHost.innerHTML,
        copyText: codeEl?.textContent ?? undefined,
      });
    },
    [resolveClickedFigureHost]
  );

  const handleFigureKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>, articleTitle: string) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const figHost = resolveClickedFigureHost(
        event.target as HTMLElement | null,
        event.currentTarget
      );
      if (!figHost) return;
      event.preventDefault();
      handleFigureClick(
        event as unknown as MouseEvent<HTMLElement>,
        articleTitle
      );
    },
    [handleFigureClick, resolveClickedFigureHost]
  );

  const handleStageTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (focusedSlug || magnifierOn) return;
    if (isInsideHorizontallyScrollable(event.target, event.currentTarget)) {
      swipeStartRef.current = null;
      return;
    }
    const t = event.touches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleStageTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || focusedSlug || magnifierOn) return;
    const t = event.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 46 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (isRtl) {
      startTurn(dx > 0 ? "forward" : "backward");
    } else {
      startTurn(dx < 0 ? "forward" : "backward");
    }
  };

  const loupeGeo = computeLoupeGeometry({
    kind: "magazine",
    stageWidth: stageBox.width,
    stageHeight: stageBox.height,
    logicalWidth: logicalW,
    logicalHeight: logicalH,
    fitScale: baseScale,
    isMobile,
    logicalX: loupeLogical.lx,
    logicalY: loupeLogical.ly,
  });

  const enableMagnifier = useCallback(() => {
    setFocusedSlug(null);
    setFocusedPage(null);
    setLoupeLogical(
      computeInitialLoupeLogical({
        logicalWidth: logicalW,
        logicalHeight: logicalH,
        isMobile,
      })
    );
    setMagnifierOn(true);
  }, [logicalW, logicalH, isMobile]);

  const handleLoupeActivate = (clientX: number, clientY: number) => {
    if (suppressNextLoupeClickRef.current) {
      suppressNextLoupeClickRef.current = false;
      return;
    }
    const stageRect = stageRef.current?.getBoundingClientRect();
    const probeX = stageRect ? stageRect.left + loupeGeo.rawScreenX : clientX;
    const probeY = stageRect ? stageRect.top + loupeGeo.rawScreenY : clientY;
    if (
      probeX > 0 &&
      probeY > 0 &&
      typeof document.elementsFromPoint === "function"
    ) {
      for (const el of document.elementsFromPoint(probeX, probeY)) {
        const hit = (el as HTMLElement).closest?.("[data-article-slug]");
        const slug = hit?.getAttribute("data-article-slug");
        if (slug) {
          const pageAttr = hit
            ?.closest<HTMLElement>("[data-page]")
            ?.getAttribute("data-page");
          const parsedPage = pageAttr ? Number.parseInt(pageAttr, 10) : NaN;
          handleOpenArticle(
            slug,
            Number.isFinite(parsedPage) ? parsedPage : undefined
          );
          return;
        }
      }
    }
    const fallbackSheet = firstSheet?.blocks[0] ? firstSheet : secondSheet;
    const fallbackSlug = fallbackSheet?.blocks[0]?.article.slug;
    if (fallbackSlug) {
      handleOpenArticle(fallbackSlug, fallbackSheet?.page);
    }
  };

  const handleFocusPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (
      magnifierOn &&
      !isCoverView &&
      !focusedBlock &&
      stageRef.current &&
      (isMobile || event.pointerType !== "mouse")
    ) {
      const rect = stageRef.current.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const distToLens = Math.hypot(
        sx - loupeGeo.screenX,
        sy - loupeGeo.screenY
      );
      const startedInsideLens = distToLens <= loupeGeo.diameter / 2 + 12;

      if (startedInsideLens) {
        loupeDragRef.current = {
          pointerId: event.pointerId,
          mode: "relative",
          startClientX: event.clientX,
          startClientY: event.clientY,
          startLx: loupeLogical.lx,
          startLy: loupeLogical.ly,
          moved: false,
          startedInsideLens: true,
        };
      } else {
        const jumped = screenPointToLoupeLogical({
          screenX: sx,
          screenY: sy,
          stageWidth: stageBox.width,
          stageHeight: stageBox.height,
          logicalWidth: logicalW,
          logicalHeight: logicalH,
          fitScale: baseScale,
          touchLiftPx: MOBILE_LOUPE_TOUCH_LIFT_PX,
        });
        setLoupeLogical(jumped);
        loupeDragRef.current = {
          pointerId: event.pointerId,
          mode: "direct",
          startClientX: event.clientX,
          startClientY: event.clientY,
          startLx: jumped.lx,
          startLy: jumped.ly,
          moved: false,
          startedInsideLens: false,
        };
      }
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // テスト環境等では無視
      }
      return;
    }

    if (!focusedBlock) return;
    if ((event.target as HTMLElement | null)?.closest("button, a")) return;
    focusDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origPanX: focusPan.x,
      origPanY: focusPan.y,
      moved: false,
    };
    setIsDraggingFocus(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleFocusPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (magnifierOn && !isCoverView && !focusedBlock && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const lDrag = loupeDragRef.current;

      if (lDrag && lDrag.pointerId === event.pointerId) {
        const dx = event.clientX - lDrag.startClientX;
        const dy = event.clientY - lDrag.startClientY;
        if (!lDrag.moved && Math.hypot(dx, dy) > 8) {
          lDrag.moved = true;
        }
        event.preventDefault();
        if (lDrag.mode === "relative") {
          setLoupeLogical(
            applyRelativeLoupeDrag({
              startLogicalX: lDrag.startLx,
              startLogicalY: lDrag.startLy,
              deltaScreenX: dx,
              deltaScreenY: dy,
              fitScale: baseScale,
              logicalWidth: logicalW,
              logicalHeight: logicalH,
            })
          );
        } else {
          setLoupeLogical(
            screenPointToLoupeLogical({
              screenX: sx,
              screenY: sy,
              stageWidth: stageBox.width,
              stageHeight: stageBox.height,
              logicalWidth: logicalW,
              logicalHeight: logicalH,
              fitScale: baseScale,
              touchLiftPx: MOBILE_LOUPE_TOUCH_LIFT_PX,
            })
          );
        }
        return;
      }

      if (event.pointerType === "mouse" || !isMobile) {
        setLoupeLogical(
          screenPointToLoupeLogical({
            screenX: sx,
            screenY: sy,
            stageWidth: stageBox.width,
            stageHeight: stageBox.height,
            logicalWidth: logicalW,
            logicalHeight: logicalH,
            fitScale: baseScale,
          })
        );
      }
      return;
    }

    const drag = focusDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
    const maxPanX = Math.max(240, logicalW * baseScale * focusZoom * 0.48);
    const maxPanY = Math.max(200, logicalH * baseScale * focusZoom * 0.48);
    setFocusPan({
      x: Math.max(-maxPanX, Math.min(maxPanX, drag.origPanX + dx)),
      y: Math.max(-maxPanY, Math.min(maxPanY, drag.origPanY + dy)),
    });
  };

  const handleFocusPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const lDrag = loupeDragRef.current;
    if (lDrag && lDrag.pointerId === event.pointerId) {
      if (lDrag.moved || !lDrag.startedInsideLens) {
        suppressNextLoupeClickRef.current = true;
        window.setTimeout(() => {
          suppressNextLoupeClickRef.current = false;
        }, 160);
      }
      try {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      } catch {
        // 無視
      }
      loupeDragRef.current = null;
      return;
    }

    const drag = focusDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    focusDragRef.current = null;
    setIsDraggingFocus(false);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const rigTransform = useMemo(() => {
    const baseX = (stageBox.width - logicalW * baseScale) / 2;
    const baseY = (stageBox.height - logicalH * baseScale) / 2;
    if (!focusedBlock || !focusTargetRect || isCoverView) {
      return `translate3d(${baseX}px, ${baseY}px, 0px) scale(${baseScale})`;
    }
    const targetCx = Math.max(
      0,
      Math.min(logicalW, focusTargetRect.x + focusTargetRect.width / 2)
    );
    const targetCy = Math.max(
      0,
      Math.min(logicalH, focusTargetRect.y + focusTargetRect.height / 2)
    );
    const totalScale = baseScale * focusZoom;
    const rawTx = stageBox.width / 2 - targetCx * totalScale + focusPan.x;
    const rawTy = stageBox.height / 2 - targetCy * totalScale + focusPan.y;
    const minTx = Math.min(baseX, stageBox.width - logicalW * totalScale - 32);
    const maxTx = Math.max(baseX, 32);
    const minTy = Math.min(baseY, stageBox.height - logicalH * totalScale - 32);
    const maxTy = Math.max(baseY, 32);
    const tx = Math.max(minTx, Math.min(maxTx, rawTx));
    const ty = Math.max(minTy, Math.min(maxTy, rawTy));
    return `translate3d(${tx}px, ${ty}px, 0px) scale(${totalScale})`;
  }, [
    baseScale,
    focusPan.x,
    focusPan.y,
    focusTargetRect,
    focusZoom,
    focusedBlock,
    isCoverView,
    logicalH,
    logicalW,
    stageBox.height,
    stageBox.width,
  ]);

  const sceneKey = sceneOverride ?? publication.config.scene;
  const scenePreset = SCENE_PRESETS[sceneKey];

  const handleBackClick = () => {
    if (onBackToStand) {
      onBackToStand();
      return;
    }
    window.location.href = `${assetBase}?bay=magazine`;
  };

  const handleOpenArchiveClick = () => {
    if (onOpenArchive) {
      onOpenArchive();
      return;
    }
    window.location.href = `${assetBase}${publication.config.id}/archive/`;
  };

  const handleSelectEdition = (editionId: string) => {
    activeTurnRef.current = null;
    setTurning(null);
    setSelectedEditionId(editionId);
    setPageCursor(-1);
    setFocusedSlug(null);
    setFocusedPage(null);
    setLandedSlug(null);
    setLandedPage(null);
    setBackNumbersOpen(false);
    onSelectEdition?.(editionId);
  };

  // 目次クリックも瞬間移動せず、常に目的方向へ 3D ページめくりで移動
  const handleJumpToSheet = useCallback(
    (sheetIdx: number) => {
      setSheetListOpen(false);
      turnToCursor(sheetIdx);
    },
    [turnToCursor]
  );

  const pageLabel = isCoverView
    ? `表紙 / 全${sheets.length}P`
    : isMobile
      ? `${firstSheet?.page ?? alignedCursor + 1}P / 全${sheets.length}P`
      : secondSheet
        ? `${firstSheet?.page ?? alignedCursor + 1}–${secondSheet.page}P / 全${sheets.length}P`
        : `${firstSheet?.page ?? alignedCursor + 1}P / 全${sheets.length}P`;

  const displayLeftSheet = useMemo<ComposedSheet | null>(() => {
    if (!turning) {
      if (resolvedPreviewTurn !== undefined) {
        if (isMobile) {
          return isRtl ? null : (sheets[alignedCursor + 1] ?? leftSheet);
        }
        if (isRtl) {
          return sheets[alignedCursor + 3] ?? null;
        }
      }
      return leftSheet;
    }
    if (turning.singlePage) {
      if (isRtl) return null;
      return turning.isForward
        ? (sheets[turning.targetCursor] ?? null)
        : (sheets[turning.sourceCursor] ?? null);
    }
    const sourceFirst = sheets[turning.sourceCursor] ?? null;
    const sourceSecond = sheets[turning.sourceCursor + 1] ?? null;
    const sourceLeft = isRtl ? sourceSecond : sourceFirst;
    if (turning.physicalDir === "next") {
      // めくり元が左面 → 捲り上がった下に見えるのは遷移先見開きの左面
      const targetFirst = sheets[turning.targetCursor] ?? null;
      const targetSecond = sheets[turning.targetCursor + 1] ?? null;
      return isRtl ? targetSecond : targetFirst;
    }
    return sourceLeft;
  }, [
    alignedCursor,
    isMobile,
    isRtl,
    leftSheet,
    resolvedPreviewTurn,
    sheets,
    turning,
  ]);

  const displayRightSheet = useMemo<ComposedSheet | null>(() => {
    if (!turning) {
      if (resolvedPreviewTurn !== undefined) {
        if (isMobile) {
          return isRtl ? (sheets[alignedCursor + 1] ?? rightSheet) : null;
        }
        if (!isRtl) {
          return sheets[alignedCursor + 3] ?? null;
        }
      }
      return rightSheet;
    }
    if (turning.singlePage) {
      if (!isRtl) return null;
      return turning.isForward
        ? (sheets[turning.targetCursor] ?? null)
        : (sheets[turning.sourceCursor] ?? null);
    }
    const sourceFirst = sheets[turning.sourceCursor] ?? null;
    const sourceSecond = sheets[turning.sourceCursor + 1] ?? null;
    const sourceRight = isRtl ? sourceFirst : sourceSecond;
    if (turning.physicalDir === "prev") {
      // めくり元が右面 → 捲り上がった下に見えるのは遷移先見開きの右面
      const targetFirst = sheets[turning.targetCursor] ?? null;
      const targetSecond = sheets[turning.targetCursor + 1] ?? null;
      return isRtl ? targetFirst : targetSecond;
    }
    return sourceRight;
  }, [
    alignedCursor,
    isMobile,
    isRtl,
    resolvedPreviewTurn,
    rightSheet,
    sheets,
    turning,
  ]);

  const renderMagazineTurnFace = (
    sheet: ComposedSheet | null,
    side: "left" | "right",
    single = false
  ): ReactNode => (
    <div
      className={
        single
          ? "baiten-mag-page baiten-mag-page--single"
          : `baiten-mag-page baiten-mag-page--${side}`
      }
    >
      {sheet ? (
        <MagazinePageCanvas
          allSheets={sheets}
          assetBase={assetBase}
          edition={activeEdition}
          focusedPage={null}
          focusedSlug={null}
          isVertical={isVertical}
          onFigureClick={handleFigureClick}
          onFigureKeyDown={handleFigureKeyDown}
          onJumpToSheet={handleJumpToSheet}
          onOpenClipping={handleOpenClipping}
          onSelectArticle={handleOpenArticle}
          publication={publication}
          sheet={sheet}
          side={side}
        />
      ) : (
        <div className="baiten-mag-page__endpaper">
          <span>{publication.config.title}</span>
        </div>
      )}
    </div>
  );

  const turnOverlay = turning ? (
    <PageTurn3DOverlay
      backContent={
        turning.singlePage
          ? null
          : renderMagazineTurnFace(
              turning.backSheet,
              turning.physicalDir === "next" ? "right" : "left"
            )
      }
      direction={turning.physicalDir}
      frontContent={renderMagazineTurnFace(
        turning.frontSheet,
        turning.singlePage
          ? isRtl
            ? "right"
            : "left"
          : turning.physicalDir === "next"
            ? "left"
            : "right",
        turning.singlePage
      )}
      frontScrollLeft={turning.frontScrollLeft}
      frontScrollTop={turning.frontScrollTop}
      key={turning.turnKey}
      onComplete={() =>
        handleTurnComplete(turning.turnKey, turning.targetCursor)
      }
      paperTint={pubStyle.paperTint || "#faf9f6"}
      singlePage={turning.singlePage}
      singlePageFlow={turning.isForward ? "forward" : "backward"}
      staticProgress={resolvedPreviewTurn}
      surface="magazine"
    />
  ) : resolvedPreviewTurn !== undefined && !isCoverView ? (
    <PageTurn3DOverlay
      backContent={
        isMobile
          ? null
          : renderMagazineTurnFace(
              sheets[alignedCursor + 2] ?? (isRtl ? leftSheet : rightSheet),
              isRtl ? "right" : "left"
            )
      }
      direction={isRtl ? "next" : "prev"}
      frontContent={renderMagazineTurnFace(
        isMobile ? firstSheet : isRtl ? leftSheet : rightSheet,
        isRtl ? (isMobile ? "right" : "left") : isMobile ? "left" : "right",
        isMobile
      )}
      onComplete={() => {}}
      paperTint={pubStyle.paperTint || "#faf9f6"}
      singlePage={isMobile}
      singlePageFlow="forward"
      staticProgress={resolvedPreviewTurn}
      surface="magazine"
    />
  ) : null;

  const coverHingeOverlay =
    coverTransition?.stage === "hinge" ? (
      <CoverHingeOverlay
        assetBase={assetBase}
        direction={coverTransition.direction}
        edition={activeEdition}
        isRtl={isRtl}
        onStageComplete={() =>
          advanceCoverTransition(coverTransition.direction, "hinge")
        }
        publication={publication}
      />
    ) : null;

  const spreadView = (
    <MagazineBookSpread
      activeEdition={activeEdition}
      allSheets={sheets}
      assetBase={assetBase}
      binding={binding}
      coverOverlay={coverHingeOverlay}
      coverTransition={coverTransition}
      focusedPage={focusedPage}
      focusedSlug={focusedSlug}
      isMobile={isMobile}
      isRtl={isRtl}
      isVertical={isVertical}
      leftPageRef={leftPageRef}
      leftSheet={displayLeftSheet}
      onFigureClick={handleFigureClick}
      onFigureKeyDown={handleFigureKeyDown}
      onJumpToSheet={handleJumpToSheet}
      onOpenClipping={handleOpenClipping}
      onSelectArticle={handleOpenArticle}
      publication={publication}
      rightPageRef={rightPageRef}
      rightSheet={displayRightSheet}
      spreadGridRef={spreadGridRef}
      spreadOverlay={turnOverlay}
    />
  );

  const loupeSpreadView = (
    <MagazineBookSpread
      activeEdition={activeEdition}
      allSheets={sheets}
      assetBase={assetBase}
      binding={binding}
      focusedPage={null}
      focusedSlug={null}
      isMobile={isMobile}
      isRtl={isRtl}
      isVertical={isVertical}
      leftSheet={leftSheet}
      onFigureClick={handleFigureClick}
      onFigureKeyDown={handleFigureKeyDown}
      onJumpToSheet={handleJumpToSheet}
      onOpenClipping={handleOpenClipping}
      onSelectArticle={handleOpenArticle}
      publication={publication}
      rightSheet={rightSheet}
    />
  );

  return (
    <section
      aria-label={publication.config.title}
      className="baiten-viewer baiten-viewer--magazine"
      data-binding={binding}
      data-format="magazine"
      data-headline-font={pubStyle.headlineFont}
      data-hud-bottom={showBottomHud ? "visible" : "hidden"}
      data-hud-top={showTopHud ? "visible" : "hidden"}
      data-paper-finish={publication.config.paperFinish ?? "matte"}
      data-photo-treatment={pubStyle.photoTreatment}
      data-reading-direction={publication.readingDirection}
      data-scene={sceneKey}
      data-text-size={textSize}
      data-writing-mode={publication.writingMode}
      dir="ltr"
      onPointerLeave={handleViewerPointerLeave}
      onPointerMove={handleViewerPointerMove}
      style={
        {
          ...styleVars,
          "--baiten-mag-text-scale": String(textScale),
          backgroundColor: scenePreset.fallbackColor,
          backgroundImage: `url(${scenePreset.backgroundUrl})`,
        } as CSSProperties
      }
    >
      <div
        aria-hidden="true"
        className="baiten-viewer__scrim"
        style={{ background: scenePreset.scrimGradient }}
      />

      <header className="baiten-reader-topbar" dir="ltr">
        <div className="baiten-reader-topbar__left">
          {focusedBlock ? (
            <button
              aria-label="紙面全体へ戻る"
              className="baiten-glass-btn"
              onClick={() => {
                setFocusedSlug(null);
                setFocusedPage(null);
              }}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={16} />
              <span>
                <span className="baiten-mobile-hide">紙面</span>全体へ
                <span className="baiten-mobile-hide">戻る</span>
              </span>
            </button>
          ) : (
            <button
              aria-label="売店へ戻る"
              className="baiten-glass-btn"
              onClick={handleBackClick}
              type="button"
            >
              <Store aria-hidden="true" size={16} />
              <span>
                売店<span className="baiten-mobile-hide">へ戻る</span>
              </span>
            </button>
          )}
        </div>

        <div
          className={`baiten-reader-topbar__center${focusedBlock ? " is-hidden-mobile" : ""}`}
        >
          {!isCoverView ? (
            <div
              aria-label="閲覧モード切替"
              className="baiten-segmented baiten-segmented--reader"
              role="tablist"
            >
              <button
                aria-selected={!magnifierOn && !focusedBlock}
                className={`baiten-segmented__btn${!magnifierOn && !focusedBlock ? " is-active" : ""}`}
                onClick={() => {
                  setMagnifierOn(false);
                  setFocusedSlug(null);
                  setFocusedPage(null);
                }}
                role="tab"
                type="button"
              >
                全体
              </button>
              <button
                aria-selected={magnifierOn && !focusedBlock}
                className={`baiten-segmented__btn${magnifierOn && !focusedBlock ? " is-active" : ""}`}
                onClick={() => {
                  if (magnifierOn && !focusedBlock) {
                    setMagnifierOn(false);
                  } else {
                    enableMagnifier();
                  }
                }}
                role="tab"
                type="button"
              >
                虫眼鏡
              </button>
              {focusedBlock ? (
                <button
                  aria-selected={true}
                  className="baiten-segmented__btn is-active"
                  role="tab"
                  type="button"
                >
                  記事拡大
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="baiten-reader-topbar__right">
          {focusedBlock ? (
            <>
              <button
                aria-label="全文リーダー"
                className="baiten-glass-btn"
                onClick={() => setClippingArticle(focusedBlock.article)}
                type="button"
              >
                <BookOpen aria-hidden="true" size={15} />
                <span className="baiten-glass-btn__clip-label">
                  全文<span className="baiten-mobile-hide">リーダー</span>
                </span>
              </button>
              <fieldset aria-label="拡大倍率" className="baiten-zoom-stepper">
                <button
                  aria-label="縮小"
                  className="baiten-zoom-stepper__btn"
                  onClick={() =>
                    setFocusZoom((z) =>
                      Math.max(1.15, Number((z - 0.15).toFixed(2)))
                    )
                  }
                  type="button"
                >
                  <Minus aria-hidden="true" size={14} />
                </button>
                <span className="baiten-zoom-stepper__value">
                  {Math.round(focusZoom * 100)}%
                </span>
                <button
                  aria-label="拡大"
                  className="baiten-zoom-stepper__btn"
                  onClick={() =>
                    setFocusZoom((z) =>
                      Math.min(2.1, Number((z + 0.15).toFixed(2)))
                    )
                  }
                  type="button"
                >
                  <Plus aria-hidden="true" size={14} />
                </button>
              </fieldset>
            </>
          ) : (
            <>
              {!isCoverView ? (
                <>
                  <fieldset
                    aria-label="文字サイズ"
                    className="baiten-mag-textsize baiten-mag-textsize--desktop"
                  >
                    {MAGAZINE_TEXT_SIZE_PRESETS.map((preset) => (
                      <button
                        aria-pressed={textSize === preset.id}
                        className={`baiten-mag-textsize__btn${textSize === preset.id ? " is-active" : ""}`}
                        key={preset.id}
                        onClick={() => handleChangeTextSize(preset.id)}
                        title={`文字サイズ: ${preset.label}（${preset.description}）`}
                        type="button"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </fieldset>
                  <button
                    aria-label={`A${textSizePreset.shortLabel} 文字サイズ切替（現在：${textSizePreset.label}）`}
                    className="baiten-glass-btn baiten-mag-textsize--mobile"
                    onClick={() =>
                      handleChangeTextSize(cycleMagazineTextSize(textSize))
                    }
                    type="button"
                  >
                    <span className="baiten-mag-textsize__mobile-tag">
                      A{textSizePreset.shortLabel}
                    </span>
                  </button>
                </>
              ) : null}
              <button
                aria-label="バックナンバー"
                className="baiten-glass-btn"
                onClick={() => {
                  if (onOpenBackNumbers) {
                    onOpenBackNumbers();
                  } else {
                    setBackNumbersOpen(true);
                  }
                }}
                type="button"
              >
                <Newspaper aria-hidden="true" size={15} />
                <span className="baiten-glass-btn__label">バックナンバー</span>
              </button>
              <button
                aria-label="検索"
                className="baiten-glass-btn"
                onClick={() => {
                  if (onOpenSearch) {
                    onOpenSearch();
                  } else {
                    setSearchOpen(true);
                  }
                }}
                type="button"
              >
                <Search aria-hidden="true" size={15} />
                <span className="baiten-glass-btn__label">検索</span>
              </button>
              <button
                aria-label="目次"
                className="baiten-glass-btn"
                onClick={() => {
                  if (onOpenSheetList) {
                    onOpenSheetList();
                  } else {
                    setSheetListOpen(true);
                  }
                }}
                type="button"
              >
                <List aria-hidden="true" size={15} />
                <span className="baiten-glass-btn__label">目次</span>
              </button>
            </>
          )}
        </div>
      </header>

      <main
        className={`baiten-stage${focusedBlock ? " is-focused" : ""}${isDraggingFocus ? " is-dragging" : ""}${magnifierOn ? " is-magnifier-active" : ""}`}
        data-mode={
          focusedBlock
            ? "article-focus"
            : magnifierOn
              ? "magnifier"
              : "overview"
        }
        onClick={(event) => {
          if (focusedBlock && event.target === event.currentTarget) {
            setFocusedSlug(null);
            setFocusedPage(null);
          }
        }}
        onKeyDown={() => {}}
        onPointerCancel={handleFocusPointerUp}
        onPointerDown={handleFocusPointerDown}
        onPointerMove={handleFocusPointerMove}
        onPointerUp={handleFocusPointerUp}
        onTouchEnd={handleStageTouchEnd}
        onTouchStart={handleStageTouchStart}
        ref={stageRef}
      >
        <div
          className={`baiten-camera-rig${isDraggingFocus ? " is-dragging" : ""}${isCoverView || coverTransition ? " is-instant-rig" : ""}`}
          style={{
            width: logicalW,
            height: logicalH,
            transform: rigTransform,
          }}
        >
          {isCoverView ? (
            <ClosedMagazineCover
              assetBase={assetBase}
              edition={activeEdition}
              isRtl={isRtl}
              onOpenCover={() => startTurn("forward")}
              publication={publication}
            />
          ) : coverTransition?.stage === "travel" ? (
            <CoverTravelOverlay
              assetBase={assetBase}
              direction={coverTransition.direction}
              edition={activeEdition}
              isRtl={isRtl}
              onStageComplete={() =>
                advanceCoverTransition(coverTransition.direction, "travel")
              }
              publication={publication}
            />
          ) : (
            spreadView
          )}
        </div>

        {magnifierOn && !isCoverView && !focusedBlock ? (
          <OpticalLoupe
            diameter={loupeGeo.diameter}
            logicalHeight={logicalH}
            logicalWidth={logicalW}
            logicalX={loupeLogical.lx}
            logicalY={loupeLogical.ly}
            magnifiedScale={loupeGeo.magnifiedScale}
            onActivate={handleLoupeActivate}
            screenX={loupeGeo.screenX}
            screenY={loupeGeo.screenY}
          >
            <div
              className="baiten-mag-loupe-host"
              style={{ width: logicalW, height: logicalH }}
            >
              {loupeSpreadView}
            </div>
          </OpticalLoupe>
        ) : null}
      </main>

      <footer className="baiten-reader-bottombar" dir="ltr">
        <div className="baiten-bottom-pill">
          {isCoverView ? (
            <>
              <span className="baiten-bottom-pill__label">
                <strong>{publication.config.title}</strong>
                <span>{pageLabel}</span>
              </span>
              <span aria-hidden="true" className="baiten-bottom-pill__sep">
                |
              </span>
              <button
                className="baiten-bottom-pill__turn-btn baiten-bottom-pill__turn-btn--accent"
                disabled={!canGoForward}
                onClick={() => startTurn("forward")}
                type="button"
              >
                {isRtl ? (
                  <>
                    <ChevronLeft aria-hidden="true" size={16} />
                    <span>表紙を開く</span>
                  </>
                ) : (
                  <>
                    <span>表紙を開く</span>
                    <ChevronRight aria-hidden="true" size={16} />
                  </>
                )}
              </button>
            </>
          ) : isRtl ? (
            <>
              <button
                className="baiten-bottom-pill__turn-btn"
                disabled={!canGoForward || Boolean(coverTransition)}
                onClick={() => startTurn("forward")}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={16} />
                <span>次のページ</span>
              </button>
              <span aria-hidden="true" className="baiten-bottom-pill__sep">
                |
              </span>
              <span className="baiten-bottom-pill__label">
                <strong>{publication.config.title}</strong>
                <span>{pageLabel}</span>
              </span>
              <span aria-hidden="true" className="baiten-bottom-pill__sep">
                |
              </span>
              <button
                className="baiten-bottom-pill__turn-btn"
                disabled={!canGoBackward || Boolean(coverTransition)}
                onClick={() => startTurn("backward")}
                type="button"
              >
                <span>{effectiveCursor <= 0 ? "表紙へ" : "前のページ"}</span>
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </>
          ) : (
            <>
              <button
                className="baiten-bottom-pill__turn-btn"
                disabled={!canGoBackward || Boolean(coverTransition)}
                onClick={() => startTurn("backward")}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={16} />
                <span>{effectiveCursor <= 0 ? "表紙へ" : "前のページ"}</span>
              </button>
              <span aria-hidden="true" className="baiten-bottom-pill__sep">
                |
              </span>
              <span className="baiten-bottom-pill__label">
                <strong>{publication.config.title}</strong>
                <span>{pageLabel}</span>
              </span>
              <span aria-hidden="true" className="baiten-bottom-pill__sep">
                |
              </span>
              <button
                className="baiten-bottom-pill__turn-btn"
                disabled={!canGoForward || Boolean(coverTransition)}
                onClick={() => startTurn("forward")}
                type="button"
              >
                <span>次のページ</span>
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </>
          )}
        </div>
      </footer>

      <BackNumberDrawer
        activeEditionId={activeEdition?.id}
        editions={publication.editions}
        onClose={() => setBackNumbersOpen(false)}
        onOpenArchive={handleOpenArchiveClick}
        onSelectEdition={handleSelectEdition}
        open={backNumbersOpen}
        publicationTitle={publication.config.title}
      />

      <PaperSearchDialog
        articles={publication.allArticles}
        onClose={() => setSearchOpen(false)}
        onSelectArticle={(slug) => {
          setSearchOpen(false);
          handleNavigateToArticle(slug);
        }}
        open={searchOpen}
        publicationTitle={publication.config.title}
      />

      <SheetListDrawer
        activeSpreadIndex={
          alignedCursor < 0 ? 0 : Math.floor(alignedCursor / 2)
        }
        onClose={() => setSheetListOpen(false)}
        onJumpToSpread={(spreadIdx, sheetIdx) =>
          handleJumpToSheet(sheetIdx ?? spreadIdx * 2)
        }
        onSelectArticle={(slug, sheetIdx) => {
          setSheetListOpen(false);
          handleNavigateToArticle(slug, sheetIdx);
        }}
        open={sheetListOpen}
        publicationTitle={publication.config.title}
        sheets={sheets}
      />

      <NewspaperClippingModal
        article={clippingArticle}
        assetBase={assetBase}
        edition={activeEdition}
        fullArticle={fullArticleForClipping}
        onClose={() => setClippingArticle(null)}
        onFigureClick={handleFigureClick}
        onFigureKeyDown={handleFigureKeyDown}
        publication={publication}
      />

      <FigureLightbox onClose={() => setLightbox(null)} payload={lightbox} />
    </section>
  );
}

/**
 * 机上に置かれた「閉じた表紙」— Blender Cycles 物理プレート＋1枚絵表紙アート。
 */
function ClosedMagazineCover({
  publication,
  edition,
  assetBase,
  isRtl,
  onOpenCover,
  interactive = true,
}: {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly assetBase: string;
  readonly isRtl: boolean;
  readonly onOpenCover?: () => void;
  readonly interactive?: boolean;
}): JSX.Element {
  const { config, allArticles } = publication;
  const cover = config.cover;
  const lead = edition?.leadArticle ?? allArticles[0];
  const heroPath = cover?.heroImage ?? lead?.heroImage;
  const heroSrc = heroPath ? `${assetBase}${config.id}/${heroPath}` : undefined;
  const showOverlay = cover?.overlay === true || !heroSrc;
  const logoStyle = cover?.logoStyle ?? "bold-banner";
  const badge = cover?.badge ?? edition?.label ?? "";
  const tagline = cover?.tagline ?? lead?.title ?? config.description ?? "";
  const sublines = cover?.sublines ?? [];
  const plateUrl = isRtl ? magazineCoverPlateRtlUrl : magazineCoverPlateLtrUrl;
  const className = `baiten-mag-cover baiten-mag-cover--${logoStyle}${showOverlay ? " has-overlay" : " is-artwork-only"}${interactive ? "" : " is-static"}`;

  const inner = (
    <>
      {/* Blender 物理カバーシェル（積層小口＋卓上接地影） */}
      <img
        alt=""
        aria-hidden="true"
        className="baiten-mag-cover__plate"
        decoding="async"
        src={plateUrl}
      />

      <span className="baiten-mag-cover__face">
        {heroSrc ? (
          <img
            alt={interactive ? config.title : ""}
            className="baiten-mag-cover__photo"
            decoding="async"
            fetchPriority="high"
            height={1200}
            src={heroSrc}
            width={896}
          />
        ) : null}
        {showOverlay ? (
          <div aria-hidden="true" className="baiten-mag-cover__scrim" />
        ) : null}
        <div aria-hidden="true" className="baiten-mag-cover__sheen" />
        <div aria-hidden="true" className="baiten-mag-cover__spine" />

        {showOverlay ? (
          <div className="baiten-mag-cover__inner">
            <div className="baiten-mag-cover__header">
              <h1 className="baiten-mag-cover__logo">{config.title}</h1>
              {badge ? (
                <span className="baiten-mag-cover__badge">{badge}</span>
              ) : null}
            </div>

            <div className="baiten-mag-cover__footer">
              {tagline ? (
                <p className="baiten-mag-cover__tagline">{tagline}</p>
              ) : null}
              {sublines.length > 0 ? (
                <ul className="baiten-mag-cover__sublines">
                  {sublines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        ) : interactive ? (
          <span className="baiten-sr-only">{config.title}</span>
        ) : null}

        {/* 表紙を開く角のめくりヒント */}
        {interactive ? (
          <span aria-hidden="true" className="baiten-mag-cover__corner-curl" />
        ) : null}
      </span>
    </>
  );

  if (!interactive) {
    return (
      <div
        aria-hidden="true"
        className={className}
        data-binding={config.binding ?? "perfect"}
        data-paper-finish={config.paperFinish ?? "matte"}
        data-reading-direction={isRtl ? "rtl" : "ltr"}
      >
        {inner}
      </div>
    );
  }

  return (
    <button
      aria-label={`${config.title}の表紙を開く`}
      className={className}
      data-binding={config.binding ?? "perfect"}
      data-paper-finish={config.paperFinish ?? "matte"}
      data-reading-direction={isRtl ? "rtl" : "ltr"}
      onClick={onOpenCover}
      type="button"
    >
      {inner}
    </button>
  );
}

/**
 * 表紙 ⇔ 見開きの水平スライド層（open: 中央→2P半面 / close: 2P半面→中央へ可逆スライド）。
 */
function CoverTravelOverlay({
  publication,
  edition,
  assetBase,
  isRtl,
  direction,
  onStageComplete,
}: {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly assetBase: string;
  readonly isRtl: boolean;
  readonly direction: "open" | "close";
  readonly onStageComplete?: () => void;
}): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className={`baiten-mag-cover-travel is-${direction} is-${isRtl ? "rtl" : "ltr"}`}
      data-direction={direction}
      data-testid="baiten-cover-travel"
    >
      <div
        className="baiten-mag-cover-travel__book"
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) {
            onStageComplete?.();
          }
        }}
      >
        <ClosedMagazineCover
          assetBase={assetBase}
          edition={edition}
          interactive={false}
          isRtl={isRtl}
          publication={publication}
        />
      </div>
    </div>
  );
}

/**
 * 表紙 ⇔ 最初の見開きの 3D ヒンジ開閉オーバーレイ（LTR/RTL両対応）。
 */
function CoverHingeOverlay({
  publication,
  edition,
  assetBase,
  isRtl,
  direction,
  onStageComplete,
}: {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly assetBase: string;
  readonly isRtl: boolean;
  readonly direction: "open" | "close";
  readonly onStageComplete?: () => void;
}): JSX.Element {
  const { config, allArticles } = publication;
  const cover = config.cover;
  const lead = edition?.leadArticle ?? allArticles[0];
  const heroPath = cover?.heroImage ?? lead?.heroImage;
  const heroSrc = heroPath ? `${assetBase}${config.id}/${heroPath}` : undefined;

  return (
    <div
      aria-hidden="true"
      className={`baiten-mag-cover-hinge is-${direction} is-${isRtl ? "rtl" : "ltr"}`}
      data-testid="baiten-cover-hinge"
    >
      <div
        className="baiten-mag-cover-hinge__leaf"
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) {
            onStageComplete?.();
          }
        }}
      >
        <div className="baiten-mag-cover-hinge__front">
          {heroSrc ? (
            <img alt="" className="baiten-mag-cover__photo" src={heroSrc} />
          ) : (
            <div className="baiten-mag-cover-hinge__fallback">
              <span>{config.title}</span>
            </div>
          )}
          <div className="baiten-mag-cover__sheen" />
          <div className="baiten-mag-cover__spine" />
        </div>
        <div className="baiten-mag-cover-hinge__inside" />
      </div>
    </div>
  );
}

function MagazineBookSpread({
  publication,
  activeEdition,
  allSheets,
  binding,
  coverTransition,
  leftSheet,
  rightSheet,
  focusedSlug,
  focusedPage,
  assetBase,
  isMobile,
  isRtl,
  isVertical,
  spreadGridRef,
  leftPageRef,
  rightPageRef,
  spreadOverlay,
  coverOverlay,
  onJumpToSheet,
  onSelectArticle,
  onOpenClipping,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly publication: ComposedPublication;
  readonly activeEdition: ComposedEdition | null;
  readonly allSheets: readonly ComposedSheet[];
  readonly binding: "perfect" | "saddle";
  readonly coverTransition?: CoverTransitionState | null;
  readonly leftSheet: ComposedSheet | null;
  readonly rightSheet: ComposedSheet | null;
  readonly focusedSlug: string | null;
  readonly focusedPage: number | null;
  readonly assetBase: string;
  readonly isMobile: boolean;
  readonly isRtl: boolean;
  readonly isVertical: boolean;
  readonly spreadGridRef?: RefObject<HTMLDivElement | null>;
  readonly leftPageRef?: RefObject<HTMLDivElement | null>;
  readonly rightPageRef?: RefObject<HTMLDivElement | null>;
  readonly spreadOverlay?: ReactNode;
  readonly coverOverlay?: ReactNode;
  readonly onJumpToSheet: (sheetIdx: number) => void;
  readonly onSelectArticle: (slug: string, sheetPage?: number) => void;
  readonly onOpenClipping: (article: Article) => void;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}): JSX.Element {
  const mobileSheet = isRtl ? rightSheet : leftSheet;
  const spreadPlateUrl =
    binding === "saddle" ? magazineSpreadSaddleUrl : magazineSpreadPerfectUrl;
  const hasFullBleed =
    leftSheet?.template === "full-bleed-image" ||
    rightSheet?.template === "full-bleed-image";

  return (
    <div
      className={`baiten-mag-book${isMobile ? " is-mobile" : ""}${coverTransition ? ` is-cover-${coverTransition.direction} is-${isRtl ? "rtl" : "ltr"}` : ""}`}
      data-binding={binding}
      data-paper-finish={publication.config.paperFinish ?? "matte"}
      data-reading-direction={isRtl ? "rtl" : "ltr"}
    >
      {/* Blender Cycles レンダリングの物理見開きプレート（紙束積層＋ノド曲面＋中綴じホチキス＋接地影） */}
      {!isMobile ? (
        <img
          alt=""
          aria-hidden="true"
          className="baiten-mag-book__plate"
          decoding="async"
          src={spreadPlateUrl}
        />
      ) : null}

      <div
        className={`baiten-mag-spread${isMobile ? " is-mobile" : ""}`}
        ref={spreadGridRef}
      >
        {isMobile ? (
          <div
            className="baiten-mag-page baiten-mag-page--single"
            ref={rightPageRef}
          >
            {mobileSheet ? (
              <MagazinePageCanvas
                allSheets={allSheets}
                assetBase={assetBase}
                edition={activeEdition}
                focusedPage={focusedPage}
                focusedSlug={focusedSlug}
                isVertical={isVertical}
                onFigureClick={onFigureClick}
                onFigureKeyDown={onFigureKeyDown}
                onJumpToSheet={onJumpToSheet}
                onOpenClipping={onOpenClipping}
                onSelectArticle={onSelectArticle}
                publication={publication}
                sheet={mobileSheet}
                side={isRtl ? "right" : "left"}
              />
            ) : null}
          </div>
        ) : (
          <>
            <div
              className="baiten-mag-page baiten-mag-page--left"
              ref={leftPageRef}
            >
              {leftSheet ? (
                <MagazinePageCanvas
                  allSheets={allSheets}
                  assetBase={assetBase}
                  edition={activeEdition}
                  focusedPage={focusedPage}
                  focusedSlug={focusedSlug}
                  isVertical={isVertical}
                  onFigureClick={onFigureClick}
                  onFigureKeyDown={onFigureKeyDown}
                  onJumpToSheet={onJumpToSheet}
                  onOpenClipping={onOpenClipping}
                  onSelectArticle={onSelectArticle}
                  publication={publication}
                  sheet={leftSheet}
                  side="left"
                />
              ) : (
                <div className="baiten-mag-page__endpaper">
                  <span>{publication.config.title}</span>
                </div>
              )}
            </div>

            <div
              className="baiten-mag-page baiten-mag-page--right"
              ref={rightPageRef}
            >
              {rightSheet ? (
                <MagazinePageCanvas
                  allSheets={allSheets}
                  assetBase={assetBase}
                  edition={activeEdition}
                  focusedPage={focusedPage}
                  focusedSlug={focusedSlug}
                  isVertical={isVertical}
                  onFigureClick={onFigureClick}
                  onFigureKeyDown={onFigureKeyDown}
                  onJumpToSheet={onJumpToSheet}
                  onOpenClipping={onOpenClipping}
                  onSelectArticle={onSelectArticle}
                  publication={publication}
                  sheet={rightSheet}
                  side="right"
                />
              ) : (
                <div className="baiten-mag-page__endpaper">
                  <span>{publication.config.title}</span>
                </div>
              )}
            </div>

            {/* 全面画像（漫画等）でも中央綴じ目の立体感を維持する透過ノド陰影 */}
            <div
              aria-hidden="true"
              className={`baiten-mag-gutter${hasFullBleed ? " is-strong" : ""}`}
            />
          </>
        )}

        {spreadOverlay}
        {coverOverlay}
      </div>
    </div>
  );
}

function MagazinePageCanvas({
  publication,
  edition,
  allSheets,
  sheet,
  side,
  focusedSlug,
  focusedPage,
  assetBase,
  isVertical,
  onJumpToSheet,
  onSelectArticle,
  onOpenClipping,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly allSheets: readonly ComposedSheet[];
  readonly sheet: ComposedSheet;
  readonly side: "left" | "right";
  readonly focusedSlug: string | null;
  readonly focusedPage: number | null;
  readonly assetBase: string;
  readonly isVertical: boolean;
  readonly onJumpToSheet: (sheetIdx: number) => void;
  readonly onSelectArticle: (slug: string, sheetPage?: number) => void;
  readonly onOpenClipping: (article: Article) => void;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}): JSX.Element {
  const { config } = publication;
  const assetPrefix = `${assetBase}${config.id}/`;

  // 1. 全面1画像ページ（漫画・写真集・グラビア等）
  if (sheet.template === "full-bleed-image") {
    const block = sheet.blocks[0];
    const pageImg = block?.pageImage;
    const src = pageImg?.src
      ? `${assetPrefix}${pageImg.src}`
      : block?.article.heroImage
        ? `${assetPrefix}${block.article.heroImage}`
        : undefined;
    const alt =
      pageImg?.alt ?? block?.article.title ?? `${config.title} ${sheet.page}P`;

    return (
      <div
        className={`baiten-mag-sheet baiten-mag-sheet--full-bleed baiten-mag-sheet--${side}`}
        data-article-slug={block?.article.slug}
        data-page={sheet.page}
        data-template="full-bleed-image"
      >
        {src ? (
          <figure
            className="baiten-mag-bleed-figure"
            data-figure-kind="image"
            onClick={(event) => onFigureClick(event, alt)}
            onKeyDown={(event) => onFigureKeyDown(event, alt)}
          >
            <img alt={alt} decoding="async" src={src} />
            {pageImg?.caption ? (
              <figcaption className="baiten-mag-bleed-caption">
                {pageImg.caption}
              </figcaption>
            ) : null}
          </figure>
        ) : null}
        <span className="baiten-mag-folio baiten-mag-folio--bleed">
          {String(sheet.page).padStart(2, "0")}
        </span>
      </div>
    );
  }

  // 2. 自動生成目次ページ（magazine-toc）
  if (sheet.template === "magazine-toc") {
    const tocItems = allSheets
      .map((s, idx) => ({ sheet: s, idx }))
      .filter(({ sheet: s }) => s.template !== "magazine-toc")
      .flatMap(({ sheet: s, idx }) => {
        const firstBlock = s.blocks[0];
        if (!firstBlock) return [];
        return [
          {
            key: `${s.page}-${firstBlock.article.slug}`,
            sheetIdx: idx,
            page: s.page,
            section:
              s.sectionLabel ?? firstBlock.article.kicker ?? config.category,
            title: firstBlock.article.title,
            subtitle: firstBlock.article.subtitle,
            thumb: firstBlock.pageImage?.src ?? firstBlock.article.heroImage,
          },
        ];
      });

    return (
      <div
        className={`baiten-mag-sheet baiten-mag-sheet--toc baiten-mag-sheet--${side}`}
        data-page={sheet.page}
        data-template="magazine-toc"
      >
        <div className="baiten-mag-running">
          <span>{config.title}</span>
          <span>{sheet.sectionLabel ?? "CONTENTS"}</span>
        </div>

        <div className="baiten-mag-toc__head">
          <span className="baiten-mag-toc__kicker">CONTENTS</span>
          <h2 className="baiten-mag-toc__title">目次</h2>
          {edition ? (
            <span className="baiten-mag-toc__issue">{edition.label}</span>
          ) : null}
        </div>

        <ol className="baiten-mag-toc__list">
          {tocItems.map((item) => {
            const thumbSrc = item.thumb
              ? `${assetPrefix}${item.thumb}`
              : undefined;
            return (
              <li className="baiten-mag-toc__item" key={item.key}>
                <button
                  className="baiten-mag-toc__btn"
                  onClick={() => onJumpToSheet(item.sheetIdx)}
                  type="button"
                >
                  <span className="baiten-mag-toc__page">
                    {String(item.page).padStart(2, "0")}
                  </span>
                  {thumbSrc ? (
                    <img
                      alt=""
                      className="baiten-mag-toc__thumb"
                      decoding="async"
                      src={thumbSrc}
                    />
                  ) : null}
                  <span className="baiten-mag-toc__info">
                    <span className="baiten-mag-toc__sec">{item.section}</span>
                    <span className="baiten-mag-toc__article">
                      {item.title}
                    </span>
                    {item.subtitle ? (
                      <span className="baiten-mag-toc__sub">
                        {item.subtitle}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="baiten-mag-footer">
          <span className="baiten-mag-folio">
            {String(sheet.page).padStart(2, "0")}
          </span>
        </div>
      </div>
    );
  }

  // 3. 特集ページ・エディトリアルページ（横書きはページ全体縦スクロール、縦書きは本文のみ右→左スクロール）
  const isFeature = sheet.template === "magazine-feature";
  const pageScrollKey = `${sheet.page}:${sheet.blocks.map((b) => b.article.slug).join(",")}`;
  const blocksNode = (
    <div
      className={`baiten-mag-blocks${sheet.blocks.length > 1 ? " is-multi" : ""}${isVertical ? " is-vertical" : " is-horizontal"}`}
    >
      {sheet.blocks.map((block) => (
        <MagazineArticleBlock
          assetPrefix={assetPrefix}
          block={block}
          focusedPage={focusedPage}
          focusedSlug={focusedSlug}
          isVertical={isVertical}
          key={`${sheet.page}-${block.article.slug}`}
          onFigureClick={onFigureClick}
          onFigureKeyDown={onFigureKeyDown}
          onOpenClipping={onOpenClipping}
          onSelectArticle={onSelectArticle}
          sheetPage={sheet.page}
        />
      ))}
    </div>
  );

  return (
    <div
      className={`baiten-mag-sheet ${isFeature ? "baiten-mag-sheet--feature" : "baiten-mag-sheet--editorial"} baiten-mag-sheet--${side}${isVertical ? " is-vertical" : " is-horizontal"}`}
      data-page={sheet.page}
      data-template={sheet.template}
    >
      <div className="baiten-mag-running">
        <span>{config.title}</span>
        <span>
          {sheet.sectionLabel ??
            sheet.blocks[0]?.article.kicker ??
            config.category}
        </span>
      </div>

      {isVertical ? (
        blocksNode
      ) : (
        <MagazineHorizontalPageScroll
          key={pageScrollKey}
          resetKey={pageScrollKey}
        >
          {blocksNode}
        </MagazineHorizontalPageScroll>
      )}

      <div className="baiten-mag-footer">
        <span className="baiten-mag-folio">
          {String(sheet.page).padStart(2, "0")}
        </span>
      </div>
    </div>
  );
}

/**
 * 横書き雑誌（horizontal-tb）向け：写真・見出し・図表・本文を丸ごと縦スクロールする1ページコンテナ。
 */
function MagazineHorizontalPageScroll({
  resetKey,
  children,
}: {
  readonly resetKey: string;
  readonly children: ReactNode;
}): JSX.Element {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hasMoreScroll, setHasMoreScroll] = useState(false);

  const syncScrollHint = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const overflow = el.scrollHeight - el.clientHeight;
    setHasMoreScroll(overflow > 6 && el.scrollTop < overflow - 6);
  }, []);

  // ページ・記事が切り替わったら必ず先頭（scrollTop=0）から読み始められるようリセット
  // biome-ignore lint/correctness/useExhaustiveDependencies: resetKey 変化時に確実に先頭へ戻す
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
    syncScrollHint();
  }, [resetKey, syncScrollHint]);

  useEffect(() => {
    syncScrollHint();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncScrollHint);
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncScrollHint]);

  return (
    <div
      className={`baiten-mag-page-scroll-wrap${hasMoreScroll ? " has-more-scroll" : ""}`}
    >
      <div
        className="baiten-mag-page-scroll"
        onScroll={syncScrollHint}
        ref={scrollRef}
      >
        {children}
      </div>
    </div>
  );
}

function MagazineArticleBlock({
  block,
  sheetPage,
  assetPrefix,
  focusedSlug,
  focusedPage,
  isVertical,
  onSelectArticle,
  onOpenClipping,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly block: PlacedBlock;
  readonly sheetPage: number;
  readonly assetPrefix: string;
  readonly focusedSlug: string | null;
  readonly focusedPage: number | null;
  readonly isVertical: boolean;
  readonly onSelectArticle: (slug: string, sheetPage?: number) => void;
  readonly onOpenClipping: (article: Article) => void;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}): JSX.Element {
  const isFocused =
    focusedSlug === block.article.slug &&
    (focusedPage === null || focusedPage === sheetPage);
  const isDimmed = Boolean(focusedSlug && !isFocused);
  const paragraphs = useMemo(
    () => extractMagazineParagraphs(block.article),
    [block.article]
  );
  const figs = useMemo(
    () => selectMagazineFigures(block.article, 1),
    [block.article]
  );
  const richHtml = useMemo(() => {
    const raw = block.article.bodyHtml?.trim();
    if (!raw) return null;
    return rewriteImgPrefix(raw, assetPrefix);
  }, [assetPrefix, block.article.bodyHtml]);
  const verticalProseHtml = useMemo(() => {
    if (!richHtml) return null;
    // 縦書き週刊誌では大型コード/表図版は上部の専用カードへ配置し、本文HTMLは2段縦書きフローで美しく組む
    return stripEmbeddedFigures(richHtml);
  }, [richHtml]);
  const showDetachedFigures =
    figs.length > 0 && (isVertical || richHtml === null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hasMoreScroll, setHasMoreScroll] = useState(false);

  const syncScrollHint = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    // vertical-rl では scrollLeft は 0 から負方向へ進む
    const remaining = el.scrollWidth - el.clientWidth - Math.abs(el.scrollLeft);
    setHasMoreScroll(remaining > 6);
  }, []);

  // 縦書きブロックが切り替わったときも必ず先頭（右端/上端）から読み始められるようリセット
  // biome-ignore lint/correctness/useExhaustiveDependencies: 記事スラグ・書字方向切替時に確実に先頭へ戻す
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
    syncScrollHint();
  }, [block.article.slug, isVertical, syncScrollHint]);

  useEffect(() => {
    syncScrollHint();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncScrollHint);
    ro.observe(el);
    // 文字サイズの変更で表示枠が変わらず、本文の幅だけが変わる場合も追う
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [syncScrollHint]);

  // 縦書きページ内スクロール時、縦ホイール操作でも右→左へ自然に進めるようにする
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !isVertical) return;
    const onWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 2) return;
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        el.scrollLeft -= event.deltaY;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [isVertical]);

  return (
    <article
      className={`baiten-mag-article${block.boxStyle && block.boxStyle !== "none" ? ` baiten-mag-article--${block.boxStyle}` : ""}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
      data-article-slug={block.article.slug}
    >
      {block.article.heroImage && block.imagePlacement !== "none" ? (
        <figure
          className="baiten-mag-photo"
          data-figure-kind="image"
          onClick={(event) => onFigureClick(event, block.article.title)}
          onKeyDown={(event) => onFigureKeyDown(event, block.article.title)}
        >
          <img
            alt={block.article.heroCaption ?? block.article.title}
            decoding="async"
            height={540}
            src={`${assetPrefix}${block.article.heroImage}`}
            width={900}
          />
          {block.article.heroCaption ? (
            <figcaption>{block.article.heroCaption}</figcaption>
          ) : null}
        </figure>
      ) : null}

      <div className="baiten-mag-article__head">
        <div className="baiten-mag-article__meta-row">
          {block.article.kicker ? (
            <span className="baiten-mag-kicker">{block.article.kicker}</span>
          ) : null}
          <button
            className="baiten-mag-reader-btn"
            onClick={(event) => {
              event.stopPropagation();
              onOpenClipping(block.article);
            }}
            type="button"
          >
            <BookOpen aria-hidden="true" size={11} />
            <span>全文リーダー</span>
          </button>
        </div>
        <button
          className="baiten-mag-title-btn"
          onClick={() => onSelectArticle(block.article.slug, sheetPage)}
          title={`${block.article.title}を拡大して読む`}
          type="button"
        >
          <h2 className="baiten-mag-title">{block.article.title}</h2>
        </button>
        {block.article.subtitle ? (
          <p className="baiten-mag-subtitle">{block.article.subtitle}</p>
        ) : null}
      </div>

      {showDetachedFigures ? (
        <div
          className={`baiten-mag-figures${isVertical ? " is-vertical-inset" : ""}`}
          dir="ltr"
        >
          {figs.map((fig) => (
            <button
              aria-label={`${block.article.title}の図表を拡大`}
              className={`baiten-mag-fig-box baiten-mag-fig-box--${fig.kind}`}
              // biome-ignore lint/security/noDangerouslySetInnerHtml: サニタイズ済みMarkdown図表HTML
              dangerouslySetInnerHTML={{
                __html: rewriteImgPrefix(fig.html, assetPrefix),
              }}
              key={fig.id}
              onClick={(event) => onFigureClick(event, block.article.title)}
              onKeyDown={(event) => onFigureKeyDown(event, block.article.title)}
              type="button"
            />
          ))}
        </div>
      ) : null}

      {/* 縦書きは2段組み本文のみ右→左スクロール、横書きは全Markdown要素を本文フローで組版 */}
      {isVertical ? (
        <div className="baiten-mag-scroll-wrap is-vertical">
          {hasMoreScroll ? (
            <ArrowLeft
              aria-hidden="true"
              className="baiten-mag-scroll-hint"
              size={14}
            />
          ) : null}
          <div
            className="baiten-mag-scroll is-vertical"
            onScroll={syncScrollHint}
            ref={scrollRef}
          >
            {verticalProseHtml ? (
              // biome-ignore lint/a11y/noStaticElementInteractions: 記事本文内の図表(.baiten-figure)クリックを拡大モーダルへ委譲する
              <div
                className="baiten-mag-prose is-vertical is-rich"
                // biome-ignore lint/security/noDangerouslySetInnerHtml: サニタイズ済みMarkdown記事HTML
                dangerouslySetInnerHTML={{ __html: verticalProseHtml }}
                onClick={(event) => onFigureClick(event, block.article.title)}
                onKeyDown={(event) =>
                  onFigureKeyDown(event, block.article.title)
                }
              />
            ) : (
              <div className="baiten-mag-prose is-vertical">
                {paragraphs.map((item) =>
                  item.kind === "heading" ? (
                    <h3 className="baiten-mag-subhead" key={item.key}>
                      {item.text}
                    </h3>
                  ) : (
                    <p key={item.key}>{item.text}</p>
                  )
                )}
              </div>
            )}
          </div>
        </div>
      ) : richHtml ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: 記事本文内の図表(.baiten-figure)クリックを拡大モーダルへ委譲する
        <div
          className="baiten-mag-prose is-horizontal is-rich"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: サニタイズ済みMarkdown記事HTML
          dangerouslySetInnerHTML={{ __html: richHtml }}
          onClick={(event) => onFigureClick(event, block.article.title)}
          onKeyDown={(event) => onFigureKeyDown(event, block.article.title)}
        />
      ) : (
        <div className="baiten-mag-prose is-horizontal">
          {paragraphs.map((item) =>
            item.kind === "heading" ? (
              <h3 className="baiten-mag-subhead" key={item.key}>
                {item.text}
              </h3>
            ) : (
              <p key={item.key}>{item.text}</p>
            )
          )}
        </div>
      )}
    </article>
  );
}

interface MagUnit {
  readonly key: string;
  readonly kind: "heading" | "paragraph";
  readonly text: string;
}

function extractMagazineParagraphs(article: Article): MagUnit[] {
  const units: MagUnit[] = [];
  const raw = article.body
    .replace(/\r\n/g, "\n")
    .replace(/```[\s\S]*?```/g, "\n\n");
  let seq = 0;
  let buf: string[] = [];

  const flush = () => {
    const text = buf
      .join("")
      .replace(/[*_`[\]()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (text) {
      seq += 1;
      units.push({ key: `${article.slug}-p-${seq}`, kind: "paragraph", text });
    }
    buf = [];
  };

  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    if (trimmed.startsWith("|") || /^!\[[^\]]*\]\([^)]*\)$/.test(trimmed)) {
      flush();
      continue;
    }
    const hm = trimmed.match(/^(#{2,3})\s+(.+)$/);
    if (hm?.[2]) {
      flush();
      seq += 1;
      units.push({
        key: `${article.slug}-h-${seq}`,
        kind: "heading",
        text: hm[2].replace(/[*_`]/g, "").trim(),
      });
      continue;
    }
    if (trimmed.startsWith("# ")) continue;
    buf.push(trimmed);
  }
  flush();

  if (units.length === 0 && article.summary.trim()) {
    units.push({
      key: `${article.slug}-sum`,
      kind: "paragraph",
      text: article.summary.trim(),
    });
  }
  return units.filter((u, idx) => {
    if (u.kind !== "heading") return true;
    return units[idx + 1]?.kind === "paragraph";
  });
}

function selectMagazineFigures(article: Article, max: number): ArticleFigure[] {
  const list = article.figures ?? [];
  return list
    .filter((f) => f.kind === "table" || f.kind === "code")
    .slice(0, max);
}

function rewriteImgPrefix(html: string, prefix: string): string {
  return html.replace(/src="(?!https?:|data:|\/|\.\.\/)([^"]+)"/g, (_, p) => {
    return `src="${prefix}${String(p).replace(/^\.\//, "")}"`;
  });
}

function stripEmbeddedFigures(html: string): string {
  return html
    .replace(
      /<figure\b[^>]*class="[^"]*baiten-figure--(?:code|table|mermaid)[^"]*"[^>]*>[\s\S]*?<\/figure>/gi,
      ""
    )
    .replace(/<h[23]\b[^>]*>[\s\S]*?<\/h[23]>\s*(?=<h[23]\b|$)/gi, "")
    .trim();
}
