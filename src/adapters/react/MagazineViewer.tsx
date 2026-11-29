import {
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
import cafeTableBgUrl from "../../site/art/cafe-table-bg.webp";
import morningTableBgUrl from "../../site/art/morning-table-bg.webp";
import nightDeskBgUrl from "../../site/art/night-desk-bg.webp";
import { BackNumberDrawer } from "./BackNumberDrawer";
import { FigureLightbox, type LightboxPayload } from "./FigureLightbox";
import { NewspaperClippingModal } from "./NewspaperClippingModal";
import { NewspaperTurn3D } from "./NewspaperTurn3D";
import type { NewspaperViewerProps } from "./NewspaperViewer";
import { OpticalLoupe } from "./OpticalLoupe";
import { PaperSearchDialog, SheetListDrawer } from "./ReaderOverlays";
import { captureSheetCanvas } from "./sheetInk";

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

const DESKTOP_SPREAD_W = 1480;
const DESKTOP_SPREAD_H = 980;
const DESKTOP_COVER_W = 720;
const DESKTOP_COVER_H = 960;
const MOBILE_PAGE_W = 720;
const MOBILE_PAGE_H = 980;
const MOBILE_BREAKPOINT = 768;

interface TurnState {
  readonly phase: "preparing" | "animating";
  /** NewspaperTurn3D 物理方向: next = 左→右, prev = 右→左 */
  readonly physicalDir: "next" | "prev";
  readonly targetCursor: number;
  readonly singlePage: boolean;
  readonly frontSheet: ComposedSheet | null;
  readonly backSheet: ComposedSheet | null;
  readonly stagingSheet: ComposedSheet | null;
  readonly stagingSide: "left" | "right";
  readonly frontCanvas: HTMLCanvasElement | null;
  readonly backCanvas: HTMLCanvasElement | null;
  readonly spreadWidth: number;
  readonly spreadHeight: number;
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
 * - 初期表示は机上に置かれた「閉じた表紙（cursor = -1）」から始まり、クリック／下部ボタン／
 *   矢印キー／スワイプで 2–3P 見開きへ 3D めくり展開する。
 * - `readingDirection`（`ltr` 左開き / `rtl` 右開き）と `writingMode`（`horizontal-tb` / `vertical-rl`）
 *   の組み合わせだけで、月刊誌・週刊誌・漫画・写真集を単一のエンジンで表現する。
 * - 1ページ1画像（`full-bleed-image`）テンプレートは全面表示＋ノド側綴じ目影で、
 *   見開き2P大ゴマ・漫画単行本・雑誌グラビア混在にそのまま対応する。
 */
export function MagazineViewer({
  publication,
  assetBase = "./",
  initialEditionId,
  initialArticleSlug,
  sceneOverride,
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

  const findEditionAndSheetForSlug = useCallback(
    (slug: string | null): { editionId?: string; sheetIndex: number } => {
      if (!slug) return { sheetIndex: -1 };
      for (const edition of publication.editions) {
        const sheetIdx = edition.sheets.findIndex((sheet) =>
          sheet.blocks.some((block) => block.article.slug === slug)
        );
        if (sheetIdx >= 0) {
          return { editionId: edition.id, sheetIndex: sheetIdx };
        }
      }
      return { sheetIndex: -1 };
    },
    [publication.editions]
  );

  const [selectedEditionId, setSelectedEditionId] = useState<
    string | undefined
  >(() => {
    if (initialEditionId) return initialEditionId;
    if (initialArticleSlug) {
      return findEditionAndSheetForSlug(initialArticleSlug).editionId;
    }
    return publication.latestEdition?.id;
  });

  // -1 = 閉じた表紙、0..N-1 = 見開き（PCは偶数index起点）/ 単面（モバイル）
  const [pageCursor, setPageCursor] = useState<number>(() => {
    if (initialArticleSlug) {
      return findEditionAndSheetForSlug(initialArticleSlug).sheetIndex;
    }
    return -1;
  });

  const [focusedSlug, setFocusedSlug] = useState<string | null>(
    initialArticleSlug ?? null
  );
  const [focusZoom, setFocusZoom] = useState(1.3);
  const [focusPan, setFocusPan] = useState({ x: 0, y: 0 });
  const [focusTargetRect, setFocusTargetRect] = useState<FocusRect | null>(
    null
  );
  const [isDraggingFocus, setIsDraggingFocus] = useState(false);

  const [magnifierOn, setMagnifierOn] = useState(false);
  const [loupePos, setLoupePos] = useState({
    screenX: 640,
    screenY: 380,
    logicalX: DESKTOP_SPREAD_W * 0.5,
    logicalY: DESKTOP_SPREAD_H * 0.45,
  });
  const [clippingArticle, setClippingArticle] = useState<Article | null>(null);
  const [backNumbersOpen, setBackNumbersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sheetListOpen, setSheetListOpen] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxPayload | null>(null);
  const [turning, setTurning] = useState<TurnState | null>(null);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.innerWidth < MOBILE_BREAKPOINT
      : false
  );
  const [stageBox, setStageBox] = useState({ width: 1280, height: 760 });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const spreadRef = useRef<HTMLDivElement | null>(null);
  const leftPageRef = useRef<HTMLDivElement | null>(null);
  const rightPageRef = useRef<HTMLDivElement | null>(null);
  const stagingPageRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const focusDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);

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
  const isCoverView = pageCursor < 0 || sheets.length === 0;
  const alignedCursor = isCoverView
    ? -1
    : isMobile
      ? Math.max(0, Math.min(sheets.length - 1, pageCursor))
      : Math.max(
          0,
          Math.min(sheets.length - 1, Math.floor(pageCursor / 2) * 2)
        );

  // LTR（左開き）: 左＝先ページ、右＝次ページ。RTL（右開き）: 右＝先ページ、左＝次ページ
  const firstSheet = isCoverView ? null : (sheets[alignedCursor] ?? null);
  const secondSheet =
    isCoverView || isMobile ? null : (sheets[alignedCursor + 1] ?? null);
  const leftSheet = isRtl ? secondSheet : firstSheet;
  const rightSheet = isRtl ? firstSheet : secondSheet;

  const focusedBlock = useMemo(() => {
    if (!focusedSlug) return null;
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
  }, [focusedSlug, publication.allArticles, sheets]);

  useEffect(() => {
    const onResize = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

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
    ? MOBILE_PAGE_W
    : isCoverView
      ? DESKTOP_COVER_W
      : DESKTOP_SPREAD_W;
  const logicalH = isMobile
    ? MOBILE_PAGE_H
    : isCoverView
      ? DESKTOP_COVER_H
      : DESKTOP_SPREAD_H;

  const baseScale = useMemo(() => {
    const padX = isMobile ? 16 : 36;
    const padY = isMobile ? 14 : 26;
    const availW = Math.max(240, stageBox.width - padX);
    const availH = Math.max(240, stageBox.height - padY);
    return Math.min(availW / logicalW, availH / logicalH, 1.08);
  }, [isMobile, logicalH, logicalW, stageBox.height, stageBox.width]);

  // 記事フォーカス拡大時の対象矩形を計測
  // biome-ignore lint/correctness/useExhaustiveDependencies: ページ移動・画面幅切替時に座標を再計測する
  useEffect(() => {
    if (!focusedSlug || isCoverView) {
      setFocusTargetRect(null);
      return;
    }
    const spreadEl = spreadRef.current;
    if (!spreadEl) return;
    const escaped = focusedSlug.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const blockEl = spreadEl.querySelector<HTMLElement>(
      `[data-article-slug="${escaped}"]`
    );
    if (!blockEl) {
      setFocusTargetRect(null);
      return;
    }
    let x = 0;
    let y = 0;
    let node: HTMLElement | null = blockEl;
    while (node && node !== spreadEl) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }
    setFocusTargetRect({
      x,
      y,
      width: blockEl.offsetWidth,
      height: blockEl.offsetHeight,
    });
  }, [alignedCursor, focusedSlug, isCoverView, isMobile]);

  const step = isMobile ? 1 : 2;
  const canGoForward = isCoverView
    ? sheets.length > 0
    : alignedCursor + step < sheets.length;
  const canGoBackward = !isCoverView;

  const startTurn = useCallback(
    (semanticDir: "forward" | "backward") => {
      if (turning) return;
      setFocusedSlug(null);
      setMagnifierOn(false);

      if (semanticDir === "forward") {
        if (!canGoForward) return;
        if (isCoverView) {
          setPageCursor(0);
          return;
        }
        const targetCursor = Math.min(sheets.length - 1, alignedCursor + step);
        const physicalDir: "next" | "prev" = isRtl ? "next" : "prev";
        if (isMobile) {
          setTurning({
            phase: "preparing",
            physicalDir,
            targetCursor,
            singlePage: true,
            frontSheet: firstSheet,
            backSheet: null,
            stagingSheet: null,
            stagingSide: "right",
            frontCanvas: null,
            backCanvas: null,
            spreadWidth: logicalW,
            spreadHeight: logicalH,
          });
          return;
        }
        const frontSheet = isRtl ? leftSheet : rightSheet;
        const backSheet = sheets[targetCursor] ?? null;
        const stagingSide: "left" | "right" = isRtl ? "right" : "left";
        setTurning({
          phase: "preparing",
          physicalDir,
          targetCursor,
          singlePage: false,
          frontSheet,
          backSheet,
          stagingSheet: backSheet,
          stagingSide,
          frontCanvas: null,
          backCanvas: null,
          spreadWidth: logicalW,
          spreadHeight: logicalH,
        });
        return;
      }

      // backward
      if (!canGoBackward) return;
      if (alignedCursor <= 0) {
        setPageCursor(-1);
        return;
      }
      const targetCursor = Math.max(0, alignedCursor - step);
      const physicalDir: "next" | "prev" = isRtl ? "prev" : "next";
      if (isMobile) {
        setTurning({
          phase: "preparing",
          physicalDir,
          targetCursor,
          singlePage: true,
          frontSheet: sheets[targetCursor] ?? null,
          backSheet: null,
          stagingSheet: sheets[targetCursor] ?? null,
          stagingSide: "right",
          frontCanvas: null,
          backCanvas: null,
          spreadWidth: logicalW,
          spreadHeight: logicalH,
        });
        return;
      }
      const frontSheet = isRtl ? rightSheet : leftSheet;
      const backSheet =
        sheets[targetCursor + 1] ?? sheets[targetCursor] ?? null;
      const stagingSide: "left" | "right" = isRtl ? "left" : "right";
      setTurning({
        phase: "preparing",
        physicalDir,
        targetCursor,
        singlePage: false,
        frontSheet,
        backSheet,
        stagingSheet: backSheet,
        stagingSide,
        frontCanvas: null,
        backCanvas: null,
        spreadWidth: logicalW,
        spreadHeight: logicalH,
      });
    },
    [
      alignedCursor,
      canGoBackward,
      canGoForward,
      firstSheet,
      isCoverView,
      isMobile,
      isRtl,
      leftSheet,
      logicalH,
      logicalW,
      rightSheet,
      sheets,
      step,
      turning,
    ]
  );

  // 3D めくり準備：実 DOM をキャンバスへキャプチャ
  useEffect(() => {
    if (turning?.phase !== "preparing") return;
    let cancelled = false;

    const prepare = async () => {
      const spreadEl = spreadRef.current;
      const spreadWidth = spreadEl?.clientWidth || logicalW;
      const spreadHeight = spreadEl?.clientHeight || logicalH;

      if (turning.singlePage) {
        const sourceEl = turning.stagingSheet
          ? stagingPageRef.current
          : rightPageRef.current;
        const frontCanvas = sourceEl
          ? await captureSheetCanvas(sourceEl, pubStyle.paperTint, "right")
          : null;
        if (cancelled) return;
        setTurning((curr) =>
          curr && curr.phase === "preparing"
            ? {
                ...curr,
                phase: "animating",
                frontCanvas,
                backCanvas: null,
                spreadWidth,
                spreadHeight,
              }
            : curr
        );
        return;
      }

      // physicalDir === "next": 左→右めくり（表＝左面 / 裏＝めくり先右面）
      // physicalDir === "prev": 右→左めくり（表＝右面 / 裏＝めくり先左面）
      const liveEl =
        turning.physicalDir === "next"
          ? leftPageRef.current
          : rightPageRef.current;
      const liveSide: "left" | "right" =
        turning.physicalDir === "next" ? "left" : "right";
      const stagingEl = stagingPageRef.current;

      const [liveCanvas, stagingCanvas] = await Promise.all([
        liveEl
          ? captureSheetCanvas(liveEl, pubStyle.paperTint, liveSide)
          : Promise.resolve(null),
        stagingEl
          ? captureSheetCanvas(
              stagingEl,
              pubStyle.paperTint,
              turning.stagingSide
            )
          : Promise.resolve(null),
      ]);

      if (cancelled) return;
      const frontCanvas =
        turning.physicalDir === "next" ? liveCanvas : stagingCanvas;
      const backCanvas =
        turning.physicalDir === "next" ? stagingCanvas : liveCanvas;

      setTurning((curr) =>
        curr && curr.phase === "preparing"
          ? {
              ...curr,
              phase: "animating",
              frontCanvas,
              backCanvas,
              spreadWidth,
              spreadHeight,
            }
          : curr
      );
    };

    void prepare();
    return () => {
      cancelled = true;
    };
  }, [logicalH, logicalW, pubStyle.paperTint, turning]);

  const handleTurnComplete = useCallback(() => {
    setTurning((curr) => {
      if (curr) setPageCursor(curr.targetCursor);
      return null;
    });
  }, []);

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
        else if (focusedSlug) setFocusedSlug(null);
        else if (magnifierOn) setMagnifierOn(false);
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

  const handleOpenArticle = useCallback(
    (slug: string) => {
      if (onSelectArticle) {
        onSelectArticle(slug);
      }
      const loc = findEditionAndSheetForSlug(slug);
      if (loc.editionId && loc.editionId !== selectedEditionId) {
        setSelectedEditionId(loc.editionId);
      }
      if (loc.sheetIndex >= 0) {
        setPageCursor(loc.sheetIndex);
      }
      setMagnifierOn(false);
      setFocusedSlug(slug);
      setFocusZoom(1.3);
      setFocusPan({ x: 0, y: 0 });
    },
    [findEditionAndSheetForSlug, onSelectArticle, selectedEditionId]
  );

  const handleFigureClick = useCallback(
    (event: MouseEvent<HTMLElement>, articleTitle: string) => {
      event.stopPropagation();
      const target = event.currentTarget;
      const img = target.querySelector("img");
      if (img) {
        setLightbox({
          kind: "image",
          title: articleTitle,
          src: img.getAttribute("src") ?? img.src,
          alt: img.alt || articleTitle,
        });
        return;
      }
      setLightbox({
        kind: "table",
        title: articleTitle,
        html: target.innerHTML,
      });
    },
    []
  );

  const handleFigureKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>, articleTitle: string) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleFigureClick(
          event as unknown as MouseEvent<HTMLElement>,
          articleTitle
        );
      }
    },
    [handleFigureClick]
  );

  const handleStageTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (focusedSlug) return;
    const t = event.touches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleStageTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || focusedSlug) return;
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

  const handleFocusPointerDown = (event: PointerEvent<HTMLDivElement>) => {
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
    const drag = focusDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
    const maxPanX = Math.max(240, logicalW * baseScale * focusZoom * 0.45);
    const maxPanY = Math.max(200, logicalH * baseScale * focusZoom * 0.45);
    setFocusPan({
      x: Math.max(-maxPanX, Math.min(maxPanX, drag.origPanX + dx)),
      y: Math.max(-maxPanY, Math.min(maxPanY, drag.origPanY + dy)),
    });
  };

  const handleFocusPointerUp = (event: PointerEvent<HTMLDivElement>) => {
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
    const targetCx = focusTargetRect.x + focusTargetRect.width / 2;
    const targetCy = focusTargetRect.y + focusTargetRect.height / 2;
    const totalScale = baseScale * focusZoom;
    const tx = stageBox.width / 2 - targetCx * totalScale + focusPan.x;
    const ty = stageBox.height / 2 - targetCy * totalScale + focusPan.y;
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
    setSelectedEditionId(editionId);
    setPageCursor(-1);
    setFocusedSlug(null);
    setBackNumbersOpen(false);
    onSelectEdition?.(editionId);
  };

  const handleJumpToSheet = (sheetIdx: number) => {
    setFocusedSlug(null);
    setPageCursor(sheetIdx);
    setSheetListOpen(false);
  };

  const pageLabel = isCoverView
    ? `表紙 / 全${sheets.length}P`
    : isMobile
      ? `${firstSheet?.page ?? alignedCursor + 1}P / 全${sheets.length}P`
      : secondSheet
        ? `${firstSheet?.page ?? alignedCursor + 1}–${secondSheet.page}P / 全${sheets.length}P`
        : `${firstSheet?.page ?? alignedCursor + 1}P / 全${sheets.length}P`;

  const displayLeftSheet = useMemo<ComposedSheet | null>(() => {
    if (turning?.phase !== "animating" || turning.singlePage) {
      return leftSheet;
    }
    if (turning.physicalDir === "next") {
      // めくり元が左面 → 捲り上がった下に見えるのは次見開きの左面
      const targetSheets = [
        sheets[turning.targetCursor] ?? null,
        sheets[turning.targetCursor + 1] ?? null,
      ];
      return (isRtl ? targetSheets[1] : targetSheets[0]) ?? null;
    }
    return leftSheet;
  }, [isRtl, leftSheet, sheets, turning]);

  const displayRightSheet = useMemo<ComposedSheet | null>(() => {
    if (turning?.phase !== "animating" || turning.singlePage) {
      return rightSheet;
    }
    if (turning.physicalDir === "prev") {
      // めくり元が右面 → 捲り上がった下に見えるのは次見開きの右面
      const targetSheets = [
        sheets[turning.targetCursor] ?? null,
        sheets[turning.targetCursor + 1] ?? null,
      ];
      return (isRtl ? targetSheets[0] : targetSheets[1]) ?? null;
    }
    return rightSheet;
  }, [isRtl, rightSheet, sheets, turning]);

  const loupeDiameter = Math.max(
    420,
    Math.min(620, Math.round(Math.min(stageBox.width, stageBox.height) * 0.66))
  );

  const handleStageMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (!magnifierOn || isMobile || isCoverView || focusedBlock) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const rawX = event.clientX - rect.left;
    const rawY = event.clientY - rect.top;
    const renderedW = logicalW * baseScale;
    const renderedH = logicalH * baseScale;
    const offsetX = (rect.width - renderedW) / 2;
    const offsetY = (rect.height - renderedH) / 2;
    const logicalX = Math.max(
      0,
      Math.min(logicalW, (rawX - offsetX) / Math.max(0.01, baseScale))
    );
    const logicalY = Math.max(
      0,
      Math.min(logicalH, (rawY - offsetY) / Math.max(0.01, baseScale))
    );
    const half = loupeDiameter / 2;
    const pad = 12;
    const screenX =
      rect.width > loupeDiameter + pad * 2
        ? Math.max(half + pad, Math.min(rect.width - half - pad, rawX))
        : rect.width / 2;
    const screenY =
      rect.height > loupeDiameter + pad * 2
        ? Math.max(half + pad, Math.min(rect.height - half - pad, rawY))
        : rect.height / 2;
    setLoupePos({ screenX, screenY, logicalX, logicalY });
  };

  const turnOverlay =
    turning && turning.phase === "animating" ? (
      <NewspaperTurn3D
        backCanvas={turning.backCanvas}
        backSheet={turning.backSheet}
        direction={turning.physicalDir}
        frontCanvas={turning.frontCanvas}
        frontSheet={turning.frontSheet}
        onComplete={handleTurnComplete}
        paperTint={pubStyle.paperTint}
        publicationTitle={publication.config.title}
        singlePage={turning.singlePage}
        spreadHeight={turning.spreadHeight}
        spreadWidth={turning.spreadWidth}
      />
    ) : null;

  const spreadView = (
    <MagazineBookSpread
      activeEdition={activeEdition}
      allSheets={sheets}
      assetBase={assetBase}
      focusedSlug={focusedSlug}
      isMobile={isMobile}
      isRtl={isRtl}
      isVertical={isVertical}
      leftPageRef={leftPageRef}
      leftSheet={displayLeftSheet}
      onFigureClick={handleFigureClick}
      onFigureKeyDown={handleFigureKeyDown}
      onJumpToSheet={handleJumpToSheet}
      onOpenClipping={setClippingArticle}
      onSelectArticle={handleOpenArticle}
      publication={publication}
      rightPageRef={rightPageRef}
      rightSheet={displayRightSheet}
      spreadOverlay={turnOverlay}
      spreadRef={spreadRef}
      stagingPageRef={stagingPageRef}
      stagingSheet={turning?.stagingSheet ?? null}
      stagingSide={turning?.stagingSide ?? "left"}
    />
  );

  const loupeSpreadView = (
    <MagazineBookSpread
      activeEdition={activeEdition}
      allSheets={sheets}
      assetBase={assetBase}
      focusedSlug={null}
      isMobile={false}
      isRtl={isRtl}
      isVertical={isVertical}
      leftSheet={leftSheet}
      onFigureClick={handleFigureClick}
      onFigureKeyDown={handleFigureKeyDown}
      onJumpToSheet={handleJumpToSheet}
      onOpenClipping={setClippingArticle}
      onSelectArticle={handleOpenArticle}
      publication={publication}
      rightSheet={rightSheet}
    />
  );

  return (
    <section
      aria-label={publication.config.title}
      className="baiten-viewer baiten-viewer--magazine"
      data-binding={publication.config.binding ?? "perfect"}
      data-format="magazine"
      data-headline-font={pubStyle.headlineFont}
      data-paper-finish={publication.config.paperFinish ?? "matte"}
      data-photo-treatment={pubStyle.photoTreatment}
      data-reading-direction={publication.readingDirection}
      data-scene={sceneKey}
      data-writing-mode={publication.writingMode}
      dir="ltr"
      style={
        {
          ...styleVars,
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
              className="baiten-glass-btn"
              onClick={() => setFocusedSlug(null)}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={16} />
              <span>紙面全体へ戻る</span>
            </button>
          ) : (
            <button
              className="baiten-glass-btn"
              onClick={handleBackClick}
              type="button"
            >
              <Store aria-hidden="true" size={16} />
              <span>売店へ戻る</span>
            </button>
          )}
        </div>

        <div className="baiten-reader-topbar__center">
          {!isMobile && !isCoverView ? (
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
                  setFocusedSlug(null);
                  setMagnifierOn((v) => !v);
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
                className="baiten-glass-btn"
                onClick={() => setClippingArticle(focusedBlock.article)}
                type="button"
              >
                <BookOpen aria-hidden="true" size={15} />
                <span>全文リーダー</span>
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
              <button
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
                <span>バックナンバー</span>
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
        className={`baiten-stage${isDraggingFocus ? " is-dragging" : ""}${magnifierOn ? " is-magnifier-active" : ""}`}
        onClick={(event) => {
          if (focusedBlock && event.target === event.currentTarget) {
            setFocusedSlug(null);
          }
        }}
        onKeyDown={() => {}}
        onMouseMove={handleStageMouseMove}
        onPointerDown={handleFocusPointerDown}
        onPointerMove={handleFocusPointerMove}
        onPointerUp={handleFocusPointerUp}
        onTouchEnd={handleStageTouchEnd}
        onTouchStart={handleStageTouchStart}
        ref={stageRef}
      >
        <div
          className="baiten-camera-rig"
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
          ) : (
            spreadView
          )}
        </div>

        {magnifierOn && !isMobile && !isCoverView && !focusedBlock ? (
          <OpticalLoupe
            diameter={loupeDiameter}
            logicalHeight={logicalH}
            logicalWidth={logicalW}
            logicalX={loupePos.logicalX}
            logicalY={loupePos.logicalY}
            magnifiedScale={1.55}
            screenX={loupePos.screenX}
            screenY={loupePos.screenY}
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
                disabled={!canGoForward || Boolean(turning)}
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
                disabled={!canGoBackward || Boolean(turning)}
                onClick={() => startTurn("backward")}
                type="button"
              >
                <span>{alignedCursor <= 0 ? "表紙へ" : "前のページ"}</span>
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </>
          ) : (
            <>
              <button
                className="baiten-bottom-pill__turn-btn"
                disabled={!canGoBackward || Boolean(turning)}
                onClick={() => startTurn("backward")}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={16} />
                <span>{alignedCursor <= 0 ? "表紙へ" : "前のページ"}</span>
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
                disabled={!canGoForward || Boolean(turning)}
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
          handleOpenArticle(slug);
        }}
        open={searchOpen}
        publicationTitle={publication.config.title}
      />

      <SheetListDrawer
        activeSpreadIndex={Math.max(0, alignedCursor)}
        onClose={() => setSheetListOpen(false)}
        onJumpToSpread={handleJumpToSheet}
        onSelectArticle={(slug) => {
          setSheetListOpen(false);
          handleOpenArticle(slug);
        }}
        open={sheetListOpen}
        publicationTitle={publication.config.title}
        sheets={sheets}
      />

      <NewspaperClippingModal
        article={clippingArticle}
        assetBase={assetBase}
        edition={activeEdition}
        onClose={() => setClippingArticle(null)}
        onFigureClick={handleFigureClick}
        onFigureKeyDown={handleFigureKeyDown}
        publication={publication}
      />

      <FigureLightbox onClose={() => setLightbox(null)} payload={lightbox} />
    </section>
  );
}

function ClosedMagazineCover({
  publication,
  edition,
  assetBase,
  isRtl,
  onOpenCover,
}: {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly assetBase: string;
  readonly isRtl: boolean;
  readonly onOpenCover: () => void;
}): JSX.Element {
  const { config, allArticles } = publication;
  const cover = config.cover;
  const lead = edition?.leadArticle ?? allArticles[0];
  const heroPath = cover?.heroImage ?? lead?.heroImage;
  const heroSrc = heroPath ? `${assetBase}${config.id}/${heroPath}` : undefined;
  const logoStyle = cover?.logoStyle ?? "bold-banner";
  const badge = cover?.badge ?? edition?.label ?? "";
  const tagline = cover?.tagline ?? lead?.title ?? config.description ?? "";
  const sublines = cover?.sublines ?? [];

  return (
    <button
      aria-label={`${config.title}の表紙を開く`}
      className={`baiten-mag-cover baiten-mag-cover--${logoStyle}`}
      data-binding={config.binding ?? "perfect"}
      data-paper-finish={config.paperFinish ?? "matte"}
      data-reading-direction={isRtl ? "rtl" : "ltr"}
      onClick={onOpenCover}
      type="button"
    >
      {heroSrc ? (
        <img
          alt={config.title}
          className="baiten-mag-cover__photo"
          decoding="async"
          fetchPriority="high"
          height={1280}
          src={heroSrc}
          width={960}
        />
      ) : null}
      <div aria-hidden="true" className="baiten-mag-cover__scrim" />
      <div aria-hidden="true" className="baiten-mag-cover__sheen" />
      <div aria-hidden="true" className="baiten-mag-cover__spine" />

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

      {/* 表紙を開く直感的なめくり角ヒント */}
      <span aria-hidden="true" className="baiten-mag-cover__corner-curl" />
    </button>
  );
}

function MagazineBookSpread({
  publication,
  activeEdition,
  allSheets,
  leftSheet,
  rightSheet,
  stagingSheet,
  stagingSide = "left",
  focusedSlug,
  assetBase,
  isMobile,
  isRtl,
  isVertical,
  spreadRef,
  leftPageRef,
  rightPageRef,
  stagingPageRef,
  spreadOverlay,
  onJumpToSheet,
  onSelectArticle,
  onOpenClipping,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly publication: ComposedPublication;
  readonly activeEdition: ComposedEdition | null;
  readonly allSheets: readonly ComposedSheet[];
  readonly leftSheet: ComposedSheet | null;
  readonly rightSheet: ComposedSheet | null;
  readonly stagingSheet?: ComposedSheet | null;
  readonly stagingSide?: "left" | "right";
  readonly focusedSlug: string | null;
  readonly assetBase: string;
  readonly isMobile: boolean;
  readonly isRtl: boolean;
  readonly isVertical: boolean;
  readonly spreadRef?: RefObject<HTMLDivElement | null>;
  readonly leftPageRef?: RefObject<HTMLDivElement | null>;
  readonly rightPageRef?: RefObject<HTMLDivElement | null>;
  readonly stagingPageRef?: RefObject<HTMLDivElement | null>;
  readonly spreadOverlay?: ReactNode;
  readonly onJumpToSheet: (sheetIdx: number) => void;
  readonly onSelectArticle: (slug: string) => void;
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

  return (
    <div
      className={`baiten-mag-book${isMobile ? " is-mobile" : ""}`}
      data-binding={publication.config.binding ?? "perfect"}
      data-paper-finish={publication.config.paperFinish ?? "matte"}
      data-reading-direction={isRtl ? "rtl" : "ltr"}
      ref={spreadRef}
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

          <div aria-hidden="true" className="baiten-mag-gutter" />

          <div
            className="baiten-mag-page baiten-mag-page--right"
            ref={rightPageRef}
          >
            {rightSheet ? (
              <MagazinePageCanvas
                allSheets={allSheets}
                assetBase={assetBase}
                edition={activeEdition}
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
        </>
      )}

      {stagingSheet ? (
        <div
          aria-hidden="true"
          className={`baiten-mag-page baiten-mag-page--${stagingSide} baiten-turn-staging`}
          ref={stagingPageRef}
        >
          <MagazinePageCanvas
            allSheets={allSheets}
            assetBase={assetBase}
            edition={activeEdition}
            focusedSlug={null}
            isVertical={isVertical}
            onFigureClick={onFigureClick}
            onFigureKeyDown={onFigureKeyDown}
            onJumpToSheet={onJumpToSheet}
            onOpenClipping={onOpenClipping}
            onSelectArticle={onSelectArticle}
            publication={publication}
            sheet={stagingSheet}
            side={stagingSide}
          />
        </div>
      ) : null}

      {spreadOverlay}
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
  readonly assetBase: string;
  readonly isVertical: boolean;
  readonly onJumpToSheet: (sheetIdx: number) => void;
  readonly onSelectArticle: (slug: string) => void;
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
            onClick={(event) =>
              onFigureClick(event, block?.article.title ?? config.title)
            }
            onKeyDown={(event) =>
              onFigureKeyDown(event, block?.article.title ?? config.title)
            }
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

  // 2. 目次ページ（magazine-toc）
  if (sheet.template === "magazine-toc") {
    const entries = allSheets
      .map((s, idx) => ({ sheet: s, idx }))
      .filter(
        ({ sheet: s }) => s.template !== "magazine-toc" && s.blocks.length > 0
      );
    const seenSlugs = new Set<string>();
    const uniqueEntries = entries.filter(({ sheet: s }) => {
      const slug = s.blocks[0]?.article.slug ?? `p-${s.page}`;
      if (seenSlugs.has(slug)) return false;
      seenSlugs.add(slug);
      return true;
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
          {edition?.label ? (
            <span className="baiten-mag-toc__issue">{edition.label}</span>
          ) : null}
        </div>

        <ol className="baiten-mag-toc__list">
          {uniqueEntries.map(({ sheet: s, idx }) => {
            const first = s.blocks[0];
            if (!first) return null;
            const thumb = first.pageImage?.src ?? first.article.heroImage;
            return (
              <li
                className="baiten-mag-toc__item"
                key={`${s.page}-${first.article.slug}`}
              >
                <button
                  className="baiten-mag-toc__btn"
                  onClick={() => onJumpToSheet(idx)}
                  type="button"
                >
                  <span className="baiten-mag-toc__page">
                    {String(s.page).padStart(2, "0")}
                  </span>
                  {thumb ? (
                    <img
                      alt=""
                      className="baiten-mag-toc__thumb"
                      decoding="async"
                      src={`${assetPrefix}${thumb}`}
                    />
                  ) : null}
                  <span className="baiten-mag-toc__info">
                    <span className="baiten-mag-toc__sec">
                      {s.sectionLabel ??
                        first.article.kicker ??
                        config.category}
                    </span>
                    <strong className="baiten-mag-toc__article">
                      {first.article.title}
                    </strong>
                    {first.article.subtitle ? (
                      <span className="baiten-mag-toc__sub">
                        {first.article.subtitle}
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

  // 3. 特集ページ・エディトリアルページ（横書き / 縦書き統一対応）
  const isFeature = sheet.template === "magazine-feature";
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

      <div
        className={`baiten-mag-blocks${sheet.blocks.length > 1 ? " is-multi" : ""}`}
      >
        {sheet.blocks.map((block) => (
          <MagazineArticleBlock
            assetPrefix={assetPrefix}
            block={block}
            focusedSlug={focusedSlug}
            isVertical={isVertical}
            key={block.article.slug}
            onFigureClick={onFigureClick}
            onFigureKeyDown={onFigureKeyDown}
            onOpenClipping={onOpenClipping}
            onSelectArticle={onSelectArticle}
          />
        ))}
      </div>

      <div className="baiten-mag-footer">
        <span className="baiten-mag-folio">
          {String(sheet.page).padStart(2, "0")}
        </span>
      </div>
    </div>
  );
}

function MagazineArticleBlock({
  block,
  assetPrefix,
  focusedSlug,
  isVertical,
  onSelectArticle,
  onOpenClipping,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly block: PlacedBlock;
  readonly assetPrefix: string;
  readonly focusedSlug: string | null;
  readonly isVertical: boolean;
  readonly onSelectArticle: (slug: string) => void;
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
  const isFocused = focusedSlug === block.article.slug;
  const isDimmed = Boolean(focusedSlug && !isFocused);
  const paragraphs = useMemo(
    () => extractMagazineParagraphs(block.article),
    [block.article]
  );
  const figs = useMemo(
    () => selectMagazineFigures(block.article, 1),
    [block.article]
  );
  const [proseTruncated, setProseTruncated] = useState(false);
  const hasMore =
    proseTruncated || (block.article.figures?.length ?? 0) > figs.length;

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
            src={`${assetPrefix}${block.article.heroImage}`}
          />
          {block.article.heroCaption ? (
            <figcaption>{block.article.heroCaption}</figcaption>
          ) : null}
        </figure>
      ) : null}

      <div className="baiten-mag-article__head">
        {block.article.kicker ? (
          <span className="baiten-mag-kicker">{block.article.kicker}</span>
        ) : null}
        <button
          className="baiten-mag-title-btn"
          onClick={() => onSelectArticle(block.article.slug)}
          type="button"
        >
          <h2 className="baiten-mag-title">{block.article.title}</h2>
        </button>
        {block.article.subtitle ? (
          <p className="baiten-mag-subtitle">{block.article.subtitle}</p>
        ) : null}
      </div>

      {figs.length > 0 ? (
        <div className="baiten-mag-figures" dir="ltr">
          {figs.map((fig) => (
            <button
              aria-label={`${block.article.title}の図表を拡大`}
              className="baiten-mag-fig-box"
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

      <button
        className="baiten-mag-body-btn"
        onClick={() => onSelectArticle(block.article.slug)}
        title={`${block.article.title}を拡大して読む`}
        type="button"
      >
        <FittedMagazineProse
          isVertical={isVertical}
          onTruncatedChange={setProseTruncated}
          units={paragraphs}
        />
      </button>

      {hasMore ? (
        <div className="baiten-mag-article__foot">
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
      ) : null}
    </article>
  );
}

/**
 * 固定文字数上限を使わず、実DOMの空き領域に対して二分探索で本文を収める雑誌組版フィッター。
 */
function FittedMagazineProse({
  units,
  isVertical,
  onTruncatedChange,
}: {
  readonly units: readonly MagUnit[];
  readonly isVertical: boolean;
  readonly onTruncatedChange: (truncated: boolean) => void;
}): JSX.Element {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const totalChars = useMemo(
    () => units.reduce((sum, u) => sum + u.text.length, 0),
    [units]
  );
  const [fitChars, setFitChars] = useState<number>(totalChars);

  useEffect(() => {
    setFitChars(totalChars);
  }, [totalChars]);

  const { trimmed, truncated } = useMemo(
    () => trimParagraphs(units, fitChars),
    [fitChars, units]
  );

  useEffect(() => {
    onTruncatedChange(truncated);
  }, [onTruncatedChange, truncated]);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el || totalChars === 0) return;
    if (el.clientWidth === 0 || el.clientHeight === 0) return;

    const overflows = (target: HTMLElement): boolean =>
      target.scrollWidth > target.clientWidth + 2 ||
      target.scrollHeight > target.clientHeight + 2;

    if (!overflows(el) && fitChars === totalChars) {
      return;
    }

    const probe = el.cloneNode(false) as HTMLDivElement;
    probe.style.position = "fixed";
    probe.style.left = "-99999px";
    probe.style.top = "0";
    probe.style.width = `${el.clientWidth}px`;
    probe.style.height = `${el.clientHeight}px`;
    probe.style.visibility = "hidden";
    probe.style.pointerEvents = "none";
    const cs = window.getComputedStyle(el);
    probe.style.fontFamily = cs.fontFamily;
    probe.style.fontSize = cs.fontSize;
    probe.style.lineHeight = cs.lineHeight;
    probe.style.writingMode = cs.writingMode;
    probe.style.textOrientation = cs.textOrientation;
    probe.style.columnCount = cs.columnCount;
    probe.style.columnGap = cs.columnGap;
    probe.style.columnFill = cs.columnFill;
    document.body.appendChild(probe);

    const renderIntoProbe = (limit: number) => {
      probe.innerHTML = "";
      const { trimmed: sample } = trimParagraphs(units, limit);
      for (const item of sample) {
        const node = document.createElement(
          item.kind === "heading" ? "h3" : "p"
        );
        if (item.kind === "heading") node.className = "baiten-mag-subhead";
        node.textContent = item.text;
        probe.appendChild(node);
      }
    };

    try {
      renderIntoProbe(totalChars);
      if (!overflows(probe)) {
        if (fitChars !== totalChars) setFitChars(totalChars);
        return;
      }
      let lo = 24;
      let hi = totalChars;
      let best = lo;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        renderIntoProbe(mid);
        if (!overflows(probe)) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      if (best !== fitChars) {
        setFitChars(best);
      }
    } finally {
      probe.remove();
    }
  }, [fitChars, totalChars, units]);

  return (
    <div
      className={`baiten-mag-prose${isVertical ? " is-vertical" : " is-horizontal"}`}
      ref={hostRef}
    >
      {trimmed.map((item) =>
        item.kind === "heading" ? (
          <h3 className="baiten-mag-subhead" key={item.key}>
            {item.text}
          </h3>
        ) : (
          <p key={item.key}>{item.text}</p>
        )
      )}
    </div>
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

function trimParagraphs(
  units: readonly MagUnit[],
  maxChars: number
): { readonly trimmed: MagUnit[]; readonly truncated: boolean } {
  const out: MagUnit[] = [];
  let used = 0;
  let truncated = false;

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (!u) continue;
    if (u.kind === "heading") {
      if (
        units[i + 1]?.kind === "paragraph" &&
        used + u.text.length + 24 <= maxChars
      ) {
        out.push(u);
        used += u.text.length;
        continue;
      }
      truncated = true;
      break;
    }
    if (used + u.text.length <= maxChars) {
      out.push(u);
      used += u.text.length;
      continue;
    }
    const rem = maxChars - used;
    if (rem >= 20) {
      const slice = u.text.slice(0, rem);
      const lastPeriod = slice.lastIndexOf("。");
      const cut =
        lastPeriod >= Math.max(14, rem - 22)
          ? slice.slice(0, lastPeriod + 1)
          : `${slice.slice(0, rem - 1).replace(/[、。「（\s]+$/, "")}…`;
      out.push({ ...u, text: cut });
    }
    truncated = true;
    break;
  }

  while (out.length > 0 && out[out.length - 1]?.kind === "heading") {
    out.pop();
    truncated = true;
  }
  return { trimmed: out, truncated };
}

function selectMagazineFigures(
  article: Article,
  maxCount: number
): ArticleFigure[] {
  return (article.figures ?? [])
    .filter((f) => !(f.kind === "image" && f.src === article.heroImage))
    .slice(0, maxCount);
}

function rewriteImgPrefix(html: string, prefix: string): string {
  return html.replace(
    /(<img\s+[^>]*src=")(?!https?:\/\/|data:|\/)([^"]+)(")/gi,
    (_m, before: string, src: string, after: string) =>
      `${before}${prefix}${src.replace(/^\.\//, "")}${after}`
  );
}
