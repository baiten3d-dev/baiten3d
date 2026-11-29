import {
  ChevronLeft,
  ChevronRight,
  List,
  Minus,
  Newspaper,
  Plus,
  Scissors,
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
} from "../../domain/articleLanding";
import { clampSafeTierCount } from "../../domain/layout";
import {
  applyRelativeLoupeDrag,
  computeInitialLoupeLogical,
  computeLoupeGeometry,
  screenPointToLoupeLogical,
} from "../../domain/loupe";
import {
  normalizeOverlayTone,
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
import mobileSheetPlateUrl from "../../site/art/mobile-sheet-blank.avif";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.avif";
import spreadPlateUrl from "../../site/art/spread-newsprint-blank.avif";
import { BackNumberDrawer } from "./BackNumberDrawer";
import { FigureLightbox, type LightboxPayload } from "./FigureLightbox";
import { MagazineViewer } from "./MagazineViewer";
import { NewspaperClippingModal } from "./NewspaperClippingModal";
import { NewspaperTurn3D } from "./NewspaperTurn3D";
import { OpticalLoupe } from "./OpticalLoupe";
import { PaperSearchDialog, SheetListDrawer } from "./ReaderOverlays";
import { readInitialPageParam, syncReaderUrl } from "./readerUrl";
import { READING_SCENES } from "./scenes";
import { captureSheetCanvas } from "./sheetInk";
import { isInsideHorizontallyScrollable } from "./touchScrollGuard";

const ZOOM_STEPS = [115, 130, 150, 180, 210] as const;
const DEFAULT_ZOOM_STEP_IDX = 1; // 既定 130%
const DESKTOP_LOGICAL_W = 1660;
const DESKTOP_LOGICAL_H = 1040;
const MOBILE_LOGICAL_W = 760;
const MOBILE_LOGICAL_H = 1060;
const MOBILE_LOUPE_TOUCH_LIFT_PX = 36;

interface LogicalRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface ActiveTurnState {
  readonly direction: "next" | "prev";
  readonly targetCursor: number;
  readonly singlePage: boolean;
  readonly phase: "preparing" | "animating";
  readonly frontSheet: ComposedSheet | null;
  readonly backSheet: ComposedSheet | null;
  readonly stagingSheet: ComposedSheet | null;
  readonly stagingSide: "left" | "right";
  readonly frontCanvas: HTMLCanvasElement | null;
  readonly backCanvas: HTMLCanvasElement | null;
  readonly spreadWidth: number;
  readonly spreadHeight: number;
}

interface ParagraphUnit {
  readonly key: string;
  readonly kind: "heading" | "paragraph";
  readonly id?: string;
  readonly text: string;
}

interface TierGroup {
  readonly key: string;
  readonly units: readonly ParagraphUnit[];
}

export interface NewspaperViewerProps {
  readonly publication: ComposedPublication;
  readonly assetBase?: string;
  readonly initialEditionId?: string;
  readonly initialArticleSlug?: string;
  readonly sceneOverride?: ReadingScene;
  readonly entryZoomAnimation?: "subtle" | "none";
  readonly previewTurnProgress?: number;
  readonly onBackToStand?: () => void;
  readonly onOpenBackNumbers?: () => void;
  readonly onOpenSearch?: () => void;
  readonly onOpenSheetList?: () => void;
  readonly onOpenArchive?: () => void;
  readonly onSelectEdition?: (editionId: string) => void;
  readonly onSelectArticle?: (articleSlug: string) => void;
}

/**
 * Baiten3D の完全縦書き・右開き 3D 新聞ビューア。
 *
 * - 固定論理紙面キャンバス（PC見開き 1660×1040 / スマホ単面 760×1060）と
 *   6列×12段（broadsheet-12dan）組版エンジンにより、実物新聞と同等の紙面密度と
 *   はみ出しゼロのレイアウトを両立。
 * - 記事クリックは別ページ遷移させず「新聞切り抜きライトボックス」を紙面上へ展開し、
 *   写真・図表クリックは「図表ライトボックス」で全体表示（どちらも枠外クリック／タップで即閉）。
 * - 紙面めくりは実紙面 DOM をキャプチャし、弧長保存の 3D 物理しなりメッシュ＋動的落とし影で
 *   Grimoire3D 相当のぴったり重なるページめくりを実現。
 */
export function NewspaperViewer(props: NewspaperViewerProps): JSX.Element {
  if (props.publication.config.format === "magazine") {
    return <MagazineViewer {...props} />;
  }
  return <BroadsheetNewspaperViewer {...props} />;
}

function BroadsheetNewspaperViewer({
  publication,
  assetBase = "./",
  initialEditionId,
  initialArticleSlug,
  sceneOverride,
  entryZoomAnimation = "subtle",
  previewTurnProgress,
  onBackToStand,
  onOpenBackNumbers,
  onOpenSearch,
  onOpenSheetList,
  onOpenArchive,
  onSelectEdition,
  onSelectArticle,
}: NewspaperViewerProps): JSX.Element {
  const findEditionAndSheetForSlug = useCallback(
    (slug: string | null): { editionId?: string; sheetIndex: number } => {
      if (!slug) return { sheetIndex: 0 };
      for (const edition of publication.editions) {
        const sheetIdx = edition.sheets.findIndex((sheet) =>
          sheet.blocks.some((block) => block.article.slug === slug)
        );
        if (sheetIdx >= 0) {
          return { editionId: edition.id, sheetIndex: sheetIdx };
        }
      }
      return { sheetIndex: 0 };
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
    return undefined;
  });

  const activeEdition: ComposedEdition | null = useMemo(() => {
    const targetId = selectedEditionId ?? initialEditionId;
    if (targetId) {
      const found = publication.editions.find((e) => e.id === targetId);
      if (found) return found;
    }
    return publication.latestEdition ?? publication.editions[0] ?? null;
  }, [publication, selectedEditionId, initialEditionId]);

  const sheets = activeEdition?.sheets ?? publication.sheets;

  const findSheetIndexForSlug = useCallback(
    (slug: string | null): number => {
      if (!slug) return 0;
      const sheetIdx = sheets.findIndex((sheet) =>
        sheet.blocks.some((block) => block.article.slug === slug)
      );
      return Math.max(0, sheetIdx);
    },
    [sheets]
  );

  const [sheetCursor, setSheetCursor] = useState(() => {
    if (initialArticleSlug) {
      return findEditionAndSheetForSlug(initialArticleSlug).sheetIndex;
    }
    const p = readInitialPageParam(sheets.length);
    return p !== null ? p - 1 : 0;
  });

  const initialLanding = useMemo(() => {
    const isInitialMobile =
      typeof window !== "undefined"
        ? window.innerWidth < MOBILE_VIEWPORT_BREAKPOINT
        : false;
    const mode = resolveInitialArticleLanding({
      publicationKind: "newspaper",
      isMobile: isInitialMobile,
      articleSlug: initialArticleSlug,
    });
    const article = initialArticleSlug
      ? (publication.allArticles.find((a) => a.slug === initialArticleSlug) ??
        null)
      : null;
    return { mode, article };
  }, [initialArticleSlug, publication.allArticles]);

  const [focusedSlug, setFocusedSlug] = useState<string | null>(() =>
    initialLanding.mode === "focus" ? (initialArticleSlug ?? null) : null
  );
  const [clippingArticle, setClippingArticle] = useState<Article | null>(() =>
    initialLanding.mode === "clipping" ? initialLanding.article : null
  );
  const [magnifierOn, setMagnifierOn] = useState(false);
  const [zoomStepIdx, setZoomStepIdx] = useState(DEFAULT_ZOOM_STEP_IDX); // 既定 130%
  const [tocOpen, setTocOpen] = useState(false);
  const [backNumbersOpen, setBackNumbersOpen] = useState(false);
  const [sheetListOpen, setSheetListOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [turning, setTurning] = useState<ActiveTurnState | null>(null);
  const [hudReveal, setHudReveal] = useState<{ top: boolean; bottom: boolean }>(
    { top: true, bottom: true }
  );
  const hudTimerRef = useRef<number | null>(null);
  const [previewCapture, setPreviewCapture] = useState<{
    readonly frontCanvas: HTMLCanvasElement | null;
    readonly backCanvas: HTMLCanvasElement | null;
    readonly spreadWidth: number;
    readonly spreadHeight: number;
  } | null>(null);
  const [lightbox, setLightbox] = useState<LightboxPayload | null>(null);

  const stageRef = useRef<HTMLElement | null>(null);
  const broadsheetRef = useRef<HTMLDivElement | null>(null);
  const spreadRef = useRef<HTMLDivElement | null>(null);
  const leftPageRef = useRef<HTMLDivElement | null>(null);
  const rightPageRef = useRef<HTMLDivElement | null>(null);
  const stagingPageRef = useRef<HTMLDivElement | null>(null);

  const [stageBox, setStageBox] = useState(() =>
    typeof window !== "undefined"
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1440, height: 860 }
  );
  const [loupeLogical, setLoupeLogical] = useState(() =>
    computeInitialLoupeLogical({
      logicalWidth: DESKTOP_LOGICAL_W,
      logicalHeight: DESKTOP_LOGICAL_H,
      isMobile: false,
    })
  );
  const [focusRect, setFocusRect] = useState<LogicalRect | null>(null);
  const [panOffset, setPanOffset] = useState({ dx: 0, dy: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseDx: number;
    baseDy: number;
    moved: boolean;
  } | null>(null);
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
  const suppressNextClickRef = useRef(false);
  const touchStartXRef = useRef<number | null>(null);

  const isMobile = stageBox.width < MOBILE_VIEWPORT_BREAKPOINT;
  const logicalW = isMobile ? MOBILE_LOGICAL_W : DESKTOP_LOGICAL_W;
  const logicalH = isMobile ? MOBILE_LOGICAL_H : DESKTOP_LOGICAL_H;
  const pubStyle = useMemo(
    () => resolvePublicationStyle(publication.config),
    [publication.config]
  );
  const styleVars = useMemo(
    () => publicationStyleToCssVars(pubStyle),
    [pubStyle]
  );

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

  const resolvedPreviewTurn = useMemo(() => {
    if (previewTurnProgress !== undefined) return previewTurnProgress;
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get(
        "previewTurn"
      );
      if (param !== null) {
        const parsed = Number(param);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) return parsed;
      }
    }
    return undefined;
  }, [previewTurnProgress]);

  // Escape キーで段階的に閉じる（目次 → 図表ライトボックス → 新聞切り抜き → 記事拡大 → 虫眼鏡）
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (tocOpen) {
        setTocOpen(false);
      } else if (lightbox) {
        setLightbox(null);
      } else if (clippingArticle) {
        setClippingArticle(null);
      } else if (focusedSlug) {
        setFocusedSlug(null);
      } else if (magnifierOn) {
        setMagnifierOn(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tocOpen, lightbox, clippingArticle, focusedSlug, magnifierOn]);

  const totalSheets = Math.max(1, sheets.length);
  const safeCursor = Math.max(0, Math.min(sheetCursor, totalSheets - 1));
  const alignedSpreadCursor = Math.floor(safeCursor / 2) * 2;
  const activeSpreadIndex = Math.floor(safeCursor / 2);

  // PC は見開き2面（右＝奇数面、左＝偶数面）、モバイルは単面1ページ送り（1→2→3→4面）
  const rightSheet = isMobile
    ? (sheets[safeCursor] ?? null)
    : (sheets[alignedSpreadCursor] ?? null);
  const leftSheet = isMobile ? null : (sheets[alignedSpreadCursor + 1] ?? null);

  const focusedBlock = useMemo(
    () => findBlockBySlug(sheets, publication.allArticles, focusedSlug),
    [sheets, publication.allArticles, focusedSlug]
  );

  useLayoutEffect(() => {
    if (!focusedSlug || safeCursor < 0) {
      setFocusRect(null);
      setPanOffset({ dx: 0, dy: 0 });
      return;
    }
    const root = broadsheetRef.current;
    if (!root) return;
    const selector = `[data-article-slug="${escapeAttrValue(focusedSlug)}"]`;
    const target = root.querySelector(selector) as HTMLElement | null;
    if (!target) {
      setFocusRect({
        x: isMobile ? 36 : logicalW * 0.45,
        y: 40,
        width: isMobile ? logicalW - 72 : logicalW * 0.5,
        height: logicalH * 0.85,
      });
      setPanOffset({ dx: 0, dy: 0 });
      return;
    }
    const rect = measureLogicalOffsetRect(target, root);
    if (rect.width > 0 && rect.height > 0) {
      setFocusRect(rect);
    } else {
      setFocusRect({
        x: isMobile ? 36 : logicalW * 0.45,
        y: 40,
        width: isMobile ? logicalW - 72 : logicalW * 0.5,
        height: logicalH * 0.85,
      });
    }
    setPanOffset({ dx: 0, dy: 0 });
  }, [focusedSlug, safeCursor, logicalW, logicalH, isMobile]);

  const sceneKey = sceneOverride ?? publication.config.scene;
  const scenePreset = READING_SCENES[sceneKey];

  const pageStep = isMobile ? 1 : 2;
  const currentAnchor = isMobile ? safeCursor : alignedSpreadCursor;
  const canGoNext = currentAnchor + pageStep < totalSheets;
  const canGoPrev = currentAnchor > 0;

  const triggerTurn = useCallback(
    (direction: "next" | "prev") => {
      if (turning) return;
      const targetCursor =
        direction === "next"
          ? Math.min(totalSheets - 1, currentAnchor + pageStep)
          : Math.max(0, currentAnchor - pageStep);
      if (targetCursor === currentAnchor) return;

      setFocusedSlug(null);
      setTocOpen(false);
      setClippingArticle(null);
      setLightbox(null);
      setMagnifierOn(false);

      const spreadEl = spreadRef.current;
      const fallbackW = isMobile
        ? Math.round(MOBILE_LOGICAL_W * 0.84)
        : Math.round(DESKTOP_LOGICAL_W * 0.89);
      const fallbackH = isMobile
        ? Math.round(MOBILE_LOGICAL_H * 0.82)
        : Math.round(DESKTOP_LOGICAL_H * 0.84);
      const spreadWidth = spreadEl?.clientWidth || fallbackW;
      const spreadHeight = spreadEl?.clientHeight || fallbackH;

      if (isMobile) {
        // 単面モード：next は現在面を左→右へめくって次面を現す、prev は前面を右から戻す
        const frontSheet =
          direction === "next"
            ? (sheets[safeCursor] ?? null)
            : (sheets[targetCursor] ?? null);
        setTurning({
          direction,
          targetCursor,
          singlePage: true,
          phase: "preparing",
          frontSheet,
          backSheet: null,
          stagingSheet: direction === "prev" ? frontSheet : null,
          stagingSide: "right",
          frontCanvas: null,
          backCanvas: null,
          spreadWidth,
          spreadHeight,
        });
        return;
      }

      // PC 見開きモード：next は左面(2面)→右面(3面)の表裏同一シート、prev は右面(3面)→左面(2面)
      const frontSheet =
        direction === "next"
          ? (sheets[alignedSpreadCursor + 1] ?? null)
          : (sheets[targetCursor + 1] ?? null);
      const backSheet =
        direction === "next"
          ? (sheets[targetCursor] ?? null)
          : (sheets[alignedSpreadCursor] ?? null);
      const stagingSheet = direction === "next" ? backSheet : frontSheet;
      const stagingSide = direction === "next" ? "right" : "left";

      setTurning({
        direction,
        targetCursor,
        singlePage: false,
        phase: "preparing",
        frontSheet,
        backSheet,
        stagingSheet,
        stagingSide,
        frontCanvas: null,
        backCanvas: null,
        spreadWidth,
        spreadHeight,
      });
    },
    [
      turning,
      totalSheets,
      currentAnchor,
      pageStep,
      isMobile,
      sheets,
      safeCursor,
      alignedSpreadCursor,
    ]
  );

  // preparing フェーズ：実紙面 DOM とオフスクリーン対向面を並列キャプチャして即座に 3D めくり開始
  useEffect(() => {
    if (turning?.phase !== "preparing") return;
    let cancelled = false;

    const prepare = async () => {
      const spreadEl = spreadRef.current;
      const spreadWidth = spreadEl?.clientWidth || turning.spreadWidth;
      const spreadHeight = spreadEl?.clientHeight || turning.spreadHeight;

      if (turning.singlePage) {
        const sourceEl =
          turning.direction === "next"
            ? rightPageRef.current
            : stagingPageRef.current;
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

      const liveEl =
        turning.direction === "next"
          ? leftPageRef.current
          : rightPageRef.current;
      const liveSide = turning.direction === "next" ? "left" : "right";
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
        turning.direction === "next" ? liveCanvas : stagingCanvas;
      const backCanvas =
        turning.direction === "next" ? stagingCanvas : liveCanvas;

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
  }, [turning, pubStyle.paperTint]);

  // ?previewTurn=0.42 等の静的プレビューでも実紙面 DOM キャプチャを使う
  useEffect(() => {
    if (resolvedPreviewTurn === undefined) {
      setPreviewCapture(null);
      return;
    }
    let cancelled = false;
    const capturePreview = async () => {
      const spreadEl = spreadRef.current;
      const spreadWidth =
        spreadEl?.clientWidth || Math.round(DESKTOP_LOGICAL_W * 0.89);
      const spreadHeight =
        spreadEl?.clientHeight || Math.round(DESKTOP_LOGICAL_H * 0.84);
      const [frontCanvas, backCanvas] = await Promise.all([
        leftPageRef.current
          ? captureSheetCanvas(leftPageRef.current, pubStyle.paperTint, "left")
          : Promise.resolve(null),
        stagingPageRef.current
          ? captureSheetCanvas(
              stagingPageRef.current,
              pubStyle.paperTint,
              "right"
            )
          : Promise.resolve(null),
      ]);
      if (cancelled) return;
      setPreviewCapture({
        frontCanvas,
        backCanvas,
        spreadWidth,
        spreadHeight,
      });
    };
    void capturePreview();
    return () => {
      cancelled = true;
    };
  }, [resolvedPreviewTurn, pubStyle.paperTint]);

  const handleTurnComplete = useCallback(() => {
    setTurning((current) => {
      if (current) {
        setSheetCursor(current.targetCursor);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (
      focusedSlug ||
      clippingArticle ||
      backNumbersOpen ||
      sheetListOpen ||
      searchOpen ||
      lightbox
    ) {
      return;
    }
    const onArrow = (event: globalThis.KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        triggerTurn("next");
      } else if (event.key === "ArrowRight") {
        triggerTurn("prev");
      }
    };
    window.addEventListener("keydown", onArrow);
    return () => window.removeEventListener("keydown", onArrow);
  }, [
    focusedSlug,
    clippingArticle,
    backNumbersOpen,
    sheetListOpen,
    searchOpen,
    lightbox,
    triggerTurn,
  ]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (focusedSlug || clippingArticle || lightbox || magnifierOn) return;
    if (isInsideHorizontallyScrollable(event.target, event.currentTarget)) {
      touchStartXRef.current = null;
      return;
    }
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (focusedSlug || clippingArticle || lightbox || magnifierOn) return;
    const startX = touchStartXRef.current;
    const endX = event.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    if (startX === null || endX === null) return;
    const dx = endX - startX;
    if (Math.abs(dx) < 48) return;
    if (dx > 0) {
      triggerTurn("next");
    } else {
      triggerTurn("prev");
    }
  };

  const pageRangeLabel = leftSheet
    ? `${rightSheet?.page ?? 1}–${leftSheet.page}面 / 全${totalSheets}面`
    : `${rightSheet?.page ?? 1}面 / 全${totalSheets}面`;

  const zoomPercent = ZOOM_STEPS[zoomStepIdx] ?? 130;

  // 閲覧中の面番号（?p=N）および記事拡大・切り抜き時の正規URL（/{pub}/{slug}/）を履歴同期
  useEffect(() => {
    const activeSlug = clippingArticle?.slug ?? focusedSlug ?? null;
    syncReaderUrl({
      assetBase,
      publicationId: publication.config.id,
      latestEditionId: publication.latestEdition?.id,
      activeEditionId: activeEdition?.id,
      page: (rightSheet?.page ?? sheetCursor + 1) || 1,
      omitPageOne: true,
      articleSlug: activeSlug,
      push: false,
    });
  }, [
    activeEdition?.id,
    assetBase,
    clippingArticle?.slug,
    focusedSlug,
    publication.config.id,
    publication.latestEdition?.id,
    rightSheet?.page,
    sheetCursor,
  ]);

  // 初回表示の3.6秒間だけ上下HUDを見せて操作導線を伝え、その後は読書へ集中できるよう自動フェードアウト
  useEffect(() => {
    if (typeof window === "undefined") return;
    hudTimerRef.current = window.setTimeout(() => {
      setHudReveal({ top: false, bottom: false });
    }, 3600);
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
    };
  }, []);

  const showTopHud =
    isMobile ||
    hudReveal.top ||
    Boolean(focusedSlug) ||
    magnifierOn ||
    backNumbersOpen ||
    sheetListOpen ||
    searchOpen ||
    tocOpen;
  const showBottomHud =
    isMobile ||
    hudReveal.bottom ||
    Boolean(turning) ||
    resolvedPreviewTurn !== undefined;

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

  // カメラフィット＆インプレイス記事拡大幾何計算（画面いっぱい最大化＋記事拡大時は既定130%）
  const padX = isMobile ? 8 : 14;
  const padY = isMobile ? 8 : 12;
  const fitScale = Math.max(
    0.25,
    Math.min(
      (stageBox.width - padX) / logicalW,
      (stageBox.height - padY) / logicalH
    )
  );
  const overviewX = (stageBox.width - logicalW * fitScale) / 2;
  const overviewY = (stageBox.height - logicalH * fitScale) / 2;

  const focusScale = isMobile
    ? Math.max(fitScale * (zoomPercent / 100), 1.18 * (zoomPercent / 130))
    : Math.max(fitScale * (zoomPercent / 100), 1.24 * (zoomPercent / 130));

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !focusedSlug || !focusRect || clippingArticle) return;
    const scaledW = focusRect.width * focusScale;
    const scaledH = focusRect.height * focusScale;
    const marginX = isMobile ? 14 : 40;
    const marginY = isMobile ? 14 : 24;
    const baseTx =
      scaledW <= stageBox.width - marginX * 2
        ? stageBox.width / 2 - (focusRect.x + focusRect.width / 2) * focusScale
        : stageBox.width -
          marginX -
          (focusRect.x + focusRect.width) * focusScale;
    const baseTy =
      scaledH <= stageBox.height - marginY * 2
        ? stageBox.height / 2 -
          (focusRect.y + focusRect.height / 2) * focusScale
        : marginY - focusRect.y * focusScale;
    const minDx = stageBox.width - logicalW * focusScale - 64 - baseTx;
    const maxDx = 64 - baseTx;
    const minDy = stageBox.height - logicalH * focusScale - 64 - baseTy;
    const maxDy = 64 - baseTy;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setPanOffset((prev) => ({
        dx: Math.max(minDx, Math.min(maxDx, prev.dx - event.deltaX)),
        dy: Math.max(minDy, Math.min(maxDy, prev.dy - event.deltaY)),
      }));
    };
    stageEl.addEventListener("wheel", onWheel, { passive: false });
    return () => stageEl.removeEventListener("wheel", onWheel);
  }, [
    focusedSlug,
    focusRect,
    focusScale,
    clippingArticle,
    isMobile,
    stageBox.width,
    stageBox.height,
    logicalW,
    logicalH,
  ]);

  const camera = useMemo(() => {
    if (!focusedSlug || !focusRect) {
      return {
        scale: fitScale,
        x: overviewX,
        y: overviewY,
      };
    }

    const scaledW = focusRect.width * focusScale;
    const scaledH = focusRect.height * focusScale;
    const marginX = isMobile ? 14 : 40;
    const marginY = isMobile ? 14 : 24;

    const baseTx =
      scaledW <= stageBox.width - marginX * 2
        ? stageBox.width / 2 - (focusRect.x + focusRect.width / 2) * focusScale
        : stageBox.width -
          marginX -
          (focusRect.x + focusRect.width) * focusScale;

    const baseTy =
      scaledH <= stageBox.height - marginY * 2
        ? stageBox.height / 2 -
          (focusRect.y + focusRect.height / 2) * focusScale
        : marginY - focusRect.y * focusScale;

    const rawX = baseTx + panOffset.dx;
    const rawY = baseTy + panOffset.dy;

    const minX = stageBox.width - logicalW * focusScale - 64;
    const maxX = 64;
    const minY = stageBox.height - logicalH * focusScale - 64;
    const maxY = 64;

    return {
      scale: focusScale,
      x: Math.max(minX, Math.min(maxX, rawX)),
      y: Math.max(minY, Math.min(maxY, rawY)),
    };
  }, [
    focusedSlug,
    focusRect,
    fitScale,
    overviewX,
    overviewY,
    focusScale,
    stageBox.width,
    stageBox.height,
    isMobile,
    panOffset.dx,
    panOffset.dy,
    logicalW,
    logicalH,
  ]);

  // 大型ルーペ（PC / モバイル共通：拡大中心は端まで追従し、レンズ本体のみ画面内へクランプ）
  const loupeGeo = computeLoupeGeometry({
    kind: "newspaper",
    stageWidth: stageBox.width,
    stageHeight: stageBox.height,
    logicalWidth: logicalW,
    logicalHeight: logicalH,
    fitScale,
    isMobile,
    logicalX: loupeLogical.lx,
    logicalY: loupeLogical.ly,
  });
  const {
    diameter: loupeDiameter,
    magnifiedScale: loupeMagnifiedScale,
    rawScreenX: rawLoupeScreenX,
    rawScreenY: rawLoupeScreenY,
    screenX: loupeScreenX,
    screenY: loupeScreenY,
  } = loupeGeo;

  const enableMagnifier = useCallback(() => {
    setFocusedSlug(null);
    setTocOpen(false);
    setLoupeLogical(
      computeInitialLoupeLogical({
        logicalWidth: logicalW,
        logicalHeight: logicalH,
        isMobile,
      })
    );
    setMagnifierOn(true);
  }, [logicalW, logicalH, isMobile]);

  // 記事クリック：同一レイアウトのままインプレイス「記事拡大」（別ページ遷移なし）
  const handleOpenArticle = useCallback(
    (slug: string) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const inCurrent = sheets.some((sheet) =>
        sheet.blocks.some((block) => block.article.slug === slug)
      );
      if (inCurrent) {
        setSheetCursor(findSheetIndexForSlug(slug));
      } else {
        const located = findEditionAndSheetForSlug(slug);
        if (located.editionId) {
          setSelectedEditionId(located.editionId);
        }
        setSheetCursor(located.sheetIndex);
      }
      setMagnifierOn(false);
      setTocOpen(false);
      setFocusedSlug(slug);
      onSelectArticle?.(slug);
    },
    [sheets, findSheetIndexForSlug, findEditionAndSheetForSlug, onSelectArticle]
  );

  const handleJumpToSheet = useCallback(
    (sheetIdx: number) => {
      const clamped = Math.max(0, Math.min(totalSheets - 1, sheetIdx));
      setFocusedSlug(null);
      setTocOpen(false);
      setMagnifierOn(false);
      setClippingArticle(null);
      setSheetCursor(clamped);
    },
    [totalSheets]
  );

  const handleOpenClipping = useCallback((article: Article) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setMagnifierOn(false);
    setTocOpen(false);
    setClippingArticle(article);
  }, []);

  const handleStagePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (magnifierOn && !focusedSlug && !clippingArticle && stageRef.current) {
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
              fitScale,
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
              fitScale,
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
            fitScale,
          })
        );
      }
      return;
    }

    const drag = dragStateRef.current;
    if (drag && drag.pointerId === event.pointerId && focusedSlug) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) > 6) {
        drag.moved = true;
        setIsDragging(true);
        try {
          stageRef.current?.setPointerCapture(event.pointerId);
        } catch {
          // テスト環境・未サポートブラウザでは無視
        }
      }
      if (drag.moved) {
        event.preventDefault();
        setPanOffset({
          dx: drag.baseDx + dx,
          dy: drag.baseDy + dy,
        });
      }
    }
  };

  const handleStagePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (
      magnifierOn &&
      !focusedSlug &&
      !clippingArticle &&
      stageRef.current &&
      (isMobile || event.pointerType !== "mouse")
    ) {
      const rect = stageRef.current.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const distToLens = Math.hypot(sx - loupeScreenX, sy - loupeScreenY);
      const startedInsideLens = distToLens <= loupeDiameter / 2 + 12;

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
          fitScale,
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
        stageRef.current.setPointerCapture(event.pointerId);
      } catch {
        // テスト環境・未サポートブラウザでは無視
      }
      return;
    }

    if (!focusedSlug || clippingArticle) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(".baiten-toc-popover, .baiten-clip-trigger, a")) return;
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseDx: panOffset.dx,
      baseDy: panOffset.dy,
      moved: false,
    };
  };

  const handleStagePointerUp = (event: PointerEvent<HTMLElement>) => {
    const lDrag = loupeDragRef.current;
    if (lDrag && lDrag.pointerId === event.pointerId) {
      if (lDrag.moved || !lDrag.startedInsideLens) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 160);
      }
      try {
        if (stageRef.current?.hasPointerCapture(event.pointerId)) {
          stageRef.current.releasePointerCapture(event.pointerId);
        }
      } catch {
        // 無視
      }
      loupeDragRef.current = null;
      return;
    }

    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 120);
      try {
        if (stageRef.current?.hasPointerCapture(event.pointerId)) {
          stageRef.current.releasePointerCapture(event.pointerId);
        }
      } catch {
        // 無視
      }
    }
    dragStateRef.current = null;
    setIsDragging(false);
  };

  // 記事拡大中に対象記事の外側（暗転した周辺紙面・背景テーブル）をクリック／タップしたら即座に全体へ戻る
  const handleStageClick = (event: MouseEvent<HTMLElement>) => {
    if (!focusedSlug || clippingArticle || lightbox) return;
    if (suppressNextClickRef.current) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target.closest(".baiten-toc-popover")) return;
    const clickedBlock = target.closest("[data-article-slug]");
    if (clickedBlock?.getAttribute("data-article-slug") === focusedSlug) return;
    // 別記事ブロックのクリックはそちらへのフォーカス切替に任せる
    if (clickedBlock) return;
    setTocOpen(false);
    setFocusedSlug(null);
  };

  const openFigureFromElement = (
    figureEl: HTMLElement,
    articleTitle: string
  ) => {
    const kindAttr = figureEl.getAttribute("data-figure-kind");
    const kind =
      kindAttr === "code" ||
      kindAttr === "table" ||
      kindAttr === "mermaid" ||
      kindAttr === "image"
        ? kindAttr
        : "image";
    const imgEl = figureEl.querySelector("img");
    const codeEl = figureEl.querySelector("code");

    setLightbox({
      kind,
      title: `${articleTitle} — 図表拡大`,
      src: imgEl?.getAttribute("src") ?? undefined,
      alt: imgEl?.getAttribute("alt") ?? undefined,
      html: imgEl ? undefined : figureEl.innerHTML,
      copyText: codeEl?.textContent ?? undefined,
    });
  };

  const handleLoupeActivate = (clientX: number, clientY: number) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    // 画面端クランプ時でも「レンズ中央で実際に見ている紙面座標」を基準にヒット判定する
    const stageRect = stageRef.current?.getBoundingClientRect();
    const probeX = stageRect ? stageRect.left + rawLoupeScreenX : clientX;
    const probeY = stageRect ? stageRect.top + rawLoupeScreenY : clientY;

    if (
      probeX > 0 &&
      probeY > 0 &&
      typeof document.elementsFromPoint === "function"
    ) {
      const elements = document.elementsFromPoint(probeX, probeY);
      for (const el of elements) {
        const clipBtn = (el as HTMLElement).closest?.(
          "[data-clipping-slug]"
        ) as HTMLElement | null;
        if (clipBtn) {
          const slug = clipBtn.getAttribute("data-clipping-slug");
          const found = findBlockBySlug(sheets, publication.allArticles, slug);
          if (found) {
            handleOpenClipping(found.article);
            return;
          }
        }
        const fig = (el as HTMLElement).closest?.(
          ".baiten-figure"
        ) as HTMLElement | null;
        if (fig) {
          const blockEl = fig.closest("[data-article-slug]");
          const slug = blockEl?.getAttribute("data-article-slug") ?? null;
          const found = findBlockBySlug(sheets, publication.allArticles, slug);
          openFigureFromElement(
            fig,
            found?.article.title ?? publication.config.title
          );
          return;
        }
        const hit = (el as HTMLElement).closest?.("[data-article-slug]");
        const slug = hit?.getAttribute("data-article-slug");
        if (slug) {
          handleOpenArticle(slug);
          return;
        }
      }
    }
    const fallbackSlug =
      rightSheet?.blocks[0]?.article.slug ??
      leftSheet?.blocks[0]?.article.slug ??
      publication.allArticles[0]?.slug;
    if (fallbackSlug) {
      handleOpenArticle(fallbackSlug);
    }
  };

  const handleFigureClick = (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => {
    if (suppressNextClickRef.current) return;
    const target = event.target as HTMLElement | null;
    const figureEl = target?.closest(".baiten-figure") as HTMLElement | null;
    if (!figureEl) return;
    event.stopPropagation();
    openFigureFromElement(figureEl, articleTitle);
  };

  const handleFigureKeyDown = (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target as HTMLElement | null;
    const figureEl = target?.closest(".baiten-figure") as HTMLElement | null;
    if (!figureEl) return;
    event.preventDefault();
    event.stopPropagation();
    openFigureFromElement(figureEl, articleTitle);
  };

  const focusedHeadings = useMemo(() => {
    const article = focusedBlock?.article;
    if (!article) return [];
    if (article.headings && article.headings.length > 0) {
      return article.headings;
    }
    return [];
  }, [focusedBlock]);

  const handleJumpHeading = (headingId: string) => {
    const root = broadsheetRef.current;
    if (root && focusedSlug) {
      const headingEl = root.querySelector(
        `[data-article-slug="${escapeAttrValue(focusedSlug)}"] [data-heading-id="${escapeAttrValue(headingId)}"]`
      ) as HTMLElement | null;
      if (headingEl && focusRect) {
        const hRect = measureLogicalOffsetRect(headingEl, root);
        const targetDx =
          (focusRect.x + focusRect.width / 2 - (hRect.x + hRect.width / 2)) *
          focusScale;
        const targetDy = (focusRect.y + 80 - hRect.y) * focusScale;
        setPanOffset({ dx: targetDx, dy: targetDy });
      } else if (focusedBlock) {
        setClippingArticle(focusedBlock.article);
      }
    }
    setTocOpen(false);
  };

  // めくりアニメーション中（または previewTurn 中）はめくれ上がる下の次紙面を即座に露出させる
  const isAnimatingTurn = turning?.phase === "animating";
  const displayLeftSheet = isMobile
    ? null
    : isAnimatingTurn && turning.direction === "next"
      ? (sheets[turning.targetCursor + 1] ?? null)
      : resolvedPreviewTurn !== undefined && previewCapture
        ? (sheets[alignedSpreadCursor + 3] ?? null)
        : leftSheet;
  const displayRightSheet = isMobile
    ? isAnimatingTurn && turning.direction === "next"
      ? (sheets[turning.targetCursor] ?? null)
      : rightSheet
    : isAnimatingTurn && turning.direction === "prev"
      ? (sheets[turning.targetCursor] ?? null)
      : rightSheet;

  // オフスクリーンで反対側の印刷面を事前レンダリングして実DOMキャプチャに使う
  const stagingSheetForCapture =
    turning?.phase === "preparing"
      ? turning.stagingSheet
      : resolvedPreviewTurn !== undefined && !previewCapture
        ? (sheets[alignedSpreadCursor + 2] ?? null)
        : null;
  const stagingSideForCapture =
    turning?.phase === "preparing" ? turning.stagingSide : "right";

  const turnOverlay = isAnimatingTurn ? (
    <NewspaperTurn3D
      backCanvas={turning.backCanvas}
      backSheet={turning.backSheet}
      direction={turning.direction}
      frontCanvas={turning.frontCanvas}
      frontSheet={turning.frontSheet}
      onComplete={handleTurnComplete}
      paperTint={pubStyle.paperTint}
      publicationTitle={publication.config.title}
      singlePage={turning.singlePage}
      spreadHeight={turning.spreadHeight}
      spreadWidth={turning.spreadWidth}
    />
  ) : resolvedPreviewTurn !== undefined && previewCapture ? (
    <NewspaperTurn3D
      backCanvas={previewCapture.backCanvas}
      backSheet={sheets[alignedSpreadCursor + 2] ?? leftSheet}
      direction="next"
      frontCanvas={previewCapture.frontCanvas}
      frontSheet={leftSheet ?? rightSheet}
      onComplete={handleTurnComplete}
      paperTint={pubStyle.paperTint}
      publicationTitle={publication.config.title}
      singlePage={isMobile}
      spreadHeight={previewCapture.spreadHeight}
      spreadWidth={previewCapture.spreadWidth}
      staticProgress={resolvedPreviewTurn}
    />
  ) : null;

  const spreadContent = (
    <BroadsheetSpreadContent
      activeEdition={activeEdition}
      allSheets={sheets}
      assetBase={assetBase}
      focusedSlug={focusedSlug}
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
      spreadOverlay={turnOverlay}
      spreadRef={spreadRef}
      stagingPageRef={stagingPageRef}
      stagingSheet={stagingSheetForCapture}
      stagingSide={stagingSideForCapture}
    />
  );

  const loupeSpreadContent = (
    <BroadsheetSpreadContent
      activeEdition={activeEdition}
      allSheets={sheets}
      assetBase={assetBase}
      focusedSlug={null}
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
      className="baiten-viewer"
      data-headline-font={pubStyle.headlineFont}
      data-hud-bottom={showBottomHud ? "visible" : "hidden"}
      data-hud-top={showTopHud ? "visible" : "hidden"}
      data-masthead-pattern={pubStyle.masthead.pattern}
      data-masthead-variant={pubStyle.masthead.variant}
      data-photo-treatment={pubStyle.photoTreatment}
      data-scene={sceneKey}
      data-theme={publication.config.theme}
      data-writing-mode={publication.writingMode}
      dir={publication.readingDirection}
      onPointerLeave={handleViewerPointerLeave}
      onPointerMove={handleViewerPointerMove}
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

      {/* 単一読書モードのトップバー */}
      <header className="baiten-reader-topbar" dir="ltr">
        <div className="baiten-reader-topbar__left">
          {focusedBlock ? (
            <button
              aria-label="紙面全体へ戻る"
              className="baiten-glass-btn"
              onClick={() => {
                setTocOpen(false);
                setFocusedSlug(null);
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
              onClick={() => {
                if (onBackToStand) {
                  onBackToStand();
                } else {
                  window.location.href = assetBase;
                }
              }}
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
          <div
            aria-label="閲覧モード切替"
            className="baiten-segmented baiten-segmented--reader"
            role="tablist"
          >
            <button
              aria-selected={!magnifierOn && !focusedBlock}
              className={`baiten-segmented__btn${!magnifierOn && !focusedBlock ? " is-active" : ""}`}
              onClick={() => {
                setFocusedSlug(null);
                setTocOpen(false);
                setMagnifierOn(false);
              }}
              role="tab"
              type="button"
            >
              全体
            </button>
            <button
              aria-selected={magnifierOn && !focusedBlock}
              className={`baiten-segmented__btn${magnifierOn && !focusedBlock ? " is-active" : ""}`}
              onClick={enableMagnifier}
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
        </div>

        <div className="baiten-reader-topbar__right">
          {focusedBlock ? (
            <>
              <button
                aria-label="切り抜きで全文"
                className="baiten-glass-btn"
                onClick={() => handleOpenClipping(focusedBlock.article)}
                type="button"
              >
                <Scissors aria-hidden="true" size={14} />
                <span className="baiten-glass-btn__clip-label">
                  <span className="baiten-mobile-hide">切り抜きで</span>全文
                </span>
              </button>
              <fieldset
                aria-label="拡大倍率調整"
                className="baiten-zoom-stepper"
              >
                <button
                  aria-label="文字を縮小"
                  className="baiten-zoom-stepper__btn"
                  disabled={zoomStepIdx === 0}
                  onClick={() => setZoomStepIdx((idx) => Math.max(0, idx - 1))}
                  type="button"
                >
                  <Minus aria-hidden="true" size={14} />
                </button>
                <span className="baiten-zoom-stepper__value">
                  {zoomPercent}%
                </span>
                <button
                  aria-label="文字を拡大"
                  className="baiten-zoom-stepper__btn"
                  disabled={zoomStepIdx === ZOOM_STEPS.length - 1}
                  onClick={() =>
                    setZoomStepIdx((idx) =>
                      Math.min(ZOOM_STEPS.length - 1, idx + 1)
                    )
                  }
                  type="button"
                >
                  <Plus aria-hidden="true" size={14} />
                </button>
              </fieldset>
              <button
                aria-expanded={tocOpen}
                aria-label="目次"
                className="baiten-glass-btn"
                onClick={() => setTocOpen((open) => !open)}
                type="button"
              >
                <List aria-hidden="true" size={15} />
                <span className="baiten-glass-btn__label">目次</span>
              </button>
            </>
          ) : (
            <>
              {publication.editions.length > 0 ? (
                <button
                  aria-expanded={backNumbersOpen}
                  aria-label="バックナンバー"
                  className={`baiten-glass-btn${backNumbersOpen ? " is-highlighted" : ""}`}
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
                  <span className="baiten-glass-btn__label">
                    バックナンバー
                  </span>
                </button>
              ) : null}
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
                className="baiten-glass-btn baiten-glass-btn--desktop-only"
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
                <span>紙面一覧</span>
              </button>
            </>
          )}
        </div>
      </header>

      <main
        className={`baiten-stage${focusedBlock ? " is-focused" : ""}${isDragging ? " is-dragging" : ""}`}
        data-entry-animation={entryZoomAnimation}
        data-mode={
          focusedBlock
            ? "article-focus"
            : magnifierOn
              ? "magnifier"
              : "overview"
        }
        data-zoom={focusedBlock ? zoomPercent : 100}
        onClick={handleStageClick}
        onKeyDown={() => {}}
        onPointerCancel={handleStagePointerUp}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        ref={stageRef}
      >
        <div
          className={`baiten-camera-rig${isDragging ? " is-dragging" : ""}`}
          style={{
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
          }}
        >
          <div
            className={`baiten-broadsheet baiten-broadsheet--${publication.config.theme} baiten-broadsheet--scene-${sceneKey}${magnifierOn ? " is-magnifier-active" : ""}${focusedBlock ? " is-article-focused" : ""}`}
            onTouchEnd={handleTouchEnd}
            onTouchStart={handleTouchStart}
            ref={broadsheetRef}
            style={{
              width: `${logicalW}px`,
              height: `${logicalH}px`,
            }}
          >
            {spreadContent}

            {canGoNext && !magnifierOn && !focusedBlock && !turning ? (
              <button
                aria-label="左端をクリックして次の面へめくる"
                className="baiten-edge-turn baiten-edge-turn--left"
                onClick={() => triggerTurn("next")}
                type="button"
              />
            ) : null}
            {canGoPrev && !magnifierOn && !focusedBlock && !turning ? (
              <button
                aria-label="右端をクリックして前の面へ戻す"
                className="baiten-edge-turn baiten-edge-turn--right"
                onClick={() => triggerTurn("prev")}
                type="button"
              />
            ) : null}
          </div>
        </div>

        {/* 大型光学虫眼鏡（PC / モバイル共通：広視野を維持したまま画面端でレンズ本体のみクランプ） */}
        {magnifierOn && !focusedBlock && !clippingArticle ? (
          <OpticalLoupe
            diameter={loupeDiameter}
            logicalHeight={logicalH}
            logicalWidth={logicalW}
            logicalX={loupeLogical.lx}
            logicalY={loupeLogical.ly}
            magnifiedScale={loupeMagnifiedScale}
            onActivate={handleLoupeActivate}
            screenX={loupeScreenX}
            screenY={loupeScreenY}
          >
            <div
              className={`baiten-broadsheet baiten-broadsheet--${publication.config.theme} baiten-broadsheet--scene-${sceneKey}`}
              style={{
                width: `${logicalW}px`,
                height: `${logicalH}px`,
              }}
            >
              {loupeSpreadContent}
            </div>
          </OpticalLoupe>
        ) : null}

        {/* 目次ジャンプポップオーバー */}
        {focusedBlock && tocOpen ? (
          <nav
            aria-label="記事の目次"
            className="baiten-toc-popover"
            dir="ltr"
            style={{ backgroundImage: `url(${newsprintTileUrl})` }}
          >
            <div className="baiten-toc-popover__head">
              <span>この記事の目次</span>
              <button
                aria-label="目次を閉じる"
                className="baiten-toc-popover__close"
                onClick={() => setTocOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            {focusedHeadings.length === 0 ? (
              <p className="baiten-toc-popover__empty">見出しはありません</p>
            ) : (
              <ol className="baiten-toc-popover__list">
                {focusedHeadings.map((h) => (
                  <li
                    className={`baiten-toc-popover__item is-lv-${h.level}`}
                    key={h.id}
                  >
                    <button
                      onClick={() => handleJumpHeading(h.id)}
                      type="button"
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </nav>
        ) : null}
      </main>

      {/* 下部ナビゲーション：常に「新聞の紙面めくり操作」専用 */}
      <footer className="baiten-reader-bottombar" dir="ltr">
        <div className="baiten-bottom-pill">
          <button
            aria-label="次の面へ"
            className="baiten-bottom-pill__turn-btn"
            disabled={!canGoNext}
            onClick={() => triggerTurn("next")}
            type="button"
          >
            <ChevronLeft aria-hidden="true" size={16} />
            <span>次の面へ</span>
          </button>

          <span className="baiten-bottom-pill__sep" aria-hidden="true">
            |
          </span>

          <span className="baiten-bottom-pill__label">
            <strong>{publication.config.title}</strong>
            <span>
              {turning || resolvedPreviewTurn !== undefined
                ? (() => {
                    const nextIdx = turning
                      ? turning.targetCursor
                      : alignedSpreadCursor + 2;
                    const tRight = sheets[nextIdx];
                    const tLeft = isMobile ? null : sheets[nextIdx + 1];
                    const fromLabel = leftSheet
                      ? `${rightSheet?.page ?? 1}–${leftSheet.page}面`
                      : `${rightSheet?.page ?? 1}面`;
                    const toLabel = tLeft
                      ? `${tRight?.page ?? nextIdx + 1}–${tLeft.page}面`
                      : `${tRight?.page ?? nextIdx + 1}面`;
                    return `${fromLabel} → ${toLabel}`;
                  })()
                : pageRangeLabel}
            </span>
          </span>

          <span className="baiten-bottom-pill__sep" aria-hidden="true">
            |
          </span>

          <button
            aria-label="前の面へ"
            className="baiten-bottom-pill__turn-btn"
            disabled={!canGoPrev}
            onClick={() => triggerTurn("prev")}
            type="button"
          >
            <span>前の面へ</span>
            <ChevronRight aria-hidden="true" size={16} />
          </button>
        </div>
      </footer>

      <BackNumberDrawer
        activeEditionId={activeEdition?.id}
        editions={publication.editions}
        onClose={() => setBackNumbersOpen(false)}
        onOpenArchive={() => {
          if (onOpenArchive) {
            onOpenArchive();
          } else {
            window.location.href = `${assetBase}${publication.config.id}/archive/`;
          }
        }}
        onSelectEdition={(editionId) => {
          setSelectedEditionId(editionId);
          setSheetCursor(0);
          setFocusedSlug(null);
          setTocOpen(false);
          setClippingArticle(null);
          onSelectEdition?.(editionId);
        }}
        open={backNumbersOpen}
        publicationTitle={publication.config.title}
      />

      <SheetListDrawer
        activeSpreadIndex={activeSpreadIndex}
        onClose={() => setSheetListOpen(false)}
        onJumpToSpread={(idx) => {
          setFocusedSlug(null);
          setTocOpen(false);
          setClippingArticle(null);
          setSheetCursor(isMobile ? idx : idx * 2);
        }}
        onSelectArticle={handleOpenArticle}
        open={sheetListOpen}
        publicationTitle={publication.config.title}
        sheets={sheets}
      />

      <PaperSearchDialog
        articles={publication.allArticles}
        onClose={() => setSearchOpen(false)}
        onSelectArticle={handleOpenArticle}
        open={searchOpen}
        publicationTitle={publication.config.title}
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

function BroadsheetSpreadContent({
  publication,
  activeEdition,
  allSheets,
  leftSheet,
  rightSheet,
  focusedSlug,
  assetBase,
  spreadRef,
  leftPageRef,
  rightPageRef,
  stagingPageRef,
  stagingSheet,
  stagingSide = "right",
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
  readonly focusedSlug: string | null;
  readonly assetBase: string;
  readonly spreadRef?: RefObject<HTMLDivElement | null>;
  readonly leftPageRef?: RefObject<HTMLDivElement | null>;
  readonly rightPageRef?: RefObject<HTMLDivElement | null>;
  readonly stagingPageRef?: RefObject<HTMLDivElement | null>;
  readonly stagingSheet?: ComposedSheet | null;
  readonly stagingSide?: "left" | "right";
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
  return (
    <>
      <div
        aria-hidden="true"
        className="baiten-broadsheet__plate baiten-broadsheet__plate--desktop"
        style={{ backgroundImage: `url(${spreadPlateUrl})` }}
      />
      <div
        aria-hidden="true"
        className="baiten-broadsheet__plate baiten-broadsheet__plate--mobile"
        style={{ backgroundImage: `url(${mobileSheetPlateUrl})` }}
      />
      <div className="baiten-spread" dir="ltr" ref={spreadRef}>
        <div className="baiten-page baiten-page--left" ref={leftPageRef}>
          {leftSheet ? (
            <SheetCanvas
              allSheets={allSheets}
              assetBase={assetBase}
              edition={activeEdition}
              focusedSlug={focusedSlug}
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
            <div className="baiten-page__continuation">
              <p>
                {publication.config.title} —
                バックナンバーより過去号をご覧いただけます
              </p>
            </div>
          )}
        </div>
        <div className="baiten-page baiten-page--right" ref={rightPageRef}>
          {rightSheet ? (
            <SheetCanvas
              allSheets={allSheets}
              assetBase={assetBase}
              edition={activeEdition}
              focusedSlug={focusedSlug}
              onFigureClick={onFigureClick}
              onFigureKeyDown={onFigureKeyDown}
              onJumpToSheet={onJumpToSheet}
              onOpenClipping={onOpenClipping}
              onSelectArticle={onSelectArticle}
              publication={publication}
              sheet={rightSheet}
              side="right"
            />
          ) : null}
        </div>

        {/* めくり裏面キャプチャ用の非表示ステージング面（めくり開始直前のみ描画） */}
        {stagingSheet ? (
          <div
            aria-hidden="true"
            className={`baiten-page baiten-page--${stagingSide} baiten-turn-staging`}
            ref={stagingPageRef}
          >
            <SheetCanvas
              allSheets={allSheets}
              assetBase={assetBase}
              edition={activeEdition}
              focusedSlug={null}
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
    </>
  );
}

interface SheetCanvasProps {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly allSheets: readonly ComposedSheet[];
  readonly sheet: ComposedSheet;
  readonly side: "right" | "left";
  readonly focusedSlug: string | null;
  readonly assetBase: string;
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
}

function SheetCanvas({
  publication,
  edition,
  allSheets,
  sheet,
  side,
  focusedSlug,
  assetBase,
  onJumpToSheet,
  onSelectArticle,
  onOpenClipping,
  onFigureClick,
  onFigureKeyDown,
}: SheetCanvasProps): JSX.Element {
  const { config } = publication;
  const is12Dan = sheet.template === "broadsheet-12dan";
  const pubStyle = useMemo(() => resolvePublicationStyle(config), [config]);
  const isFrontPage =
    sheet.page === 1 &&
    !is12Dan &&
    sheet.template !== "standard-grid" &&
    sheet.template !== "multi-column" &&
    sheet.template !== "block-grid";
  const leadBlock =
    sheet.blocks.find((b) => b.role === "lead") ?? sheet.blocks[0];
  const columnBox = sheet.blocks.find((b) => b.role === "column-box");
  const otherBlocks = sheet.blocks.filter(
    (b) => b !== leadBlock && b !== columnBox
  );

  if (isFrontPage && leadBlock) {
    const isPhotoOverlay =
      leadBlock.headlineStyle === "photo-overlay" &&
      Boolean(leadBlock.article.heroImage);
    const allUnits = extractArticleUnits(leadBlock.article);
    const hasTopIntro =
      !isPhotoOverlay && leadBlock.imageSpan < 3 && allUnits.length >= 2;
    const inlineFigures = selectSheetFigures(leadBlock.article, 1);
    const charBudget = isPhotoOverlay
      ? 420
      : inlineFigures.length > 0 && otherBlocks.length > 0
        ? 440
        : inlineFigures.length > 0
          ? 520
          : 620;
    const { trimmedUnits, truncated } = trimUnitsToBudget(allUnits, charBudget);
    const hasExtraFigures =
      (leadBlock.article.figures?.length ?? 0) > inlineFigures.length;
    const showClippingLink = truncated || hasExtraFigures;

    // 導入段＋写真＋図版＋下部関連記事が揃う面は下段を1段へ集約してはみ出しを防ぐ
    const maxSafeTiers =
      hasTopIntro && (inlineFigures.length > 0 || otherBlocks.length > 0)
        ? 2
        : 3;
    const tierCount = Math.min(
      maxSafeTiers,
      leadBlock.tiers ?? (hasTopIntro ? 2 : 2)
    );
    const splitTiers = splitUnitsIntoTiers(
      trimmedUnits,
      tierCount,
      leadBlock.article.slug
    );
    const topUnits = hasTopIntro ? (splitTiers[0]?.units ?? []) : [];
    const lowerTiers = hasTopIntro ? splitTiers.slice(1) : splitTiers;
    const isFocused = focusedSlug === leadBlock.article.slug;
    const isDimmed = Boolean(focusedSlug && !isFocused);
    const colBoxFocused = columnBox
      ? focusedSlug === columnBox.article.slug
      : false;
    const colBoxDimmed = Boolean(focusedSlug && !colBoxFocused);

    return (
      <div
        className={`baiten-sheet baiten-sheet--front baiten-sheet--${config.theme}`}
        data-template={sheet.template}
      >
        <div className="baiten-sheet__running-top" dir="ltr">
          <span className="baiten-sheet__running-title">{config.title}</span>
          <span className="baiten-sheet__running-cat">
            {`${formatJapaneseDate(edition?.publishedAt ?? leadBlock.article.publishedAt)}　${edition?.label ?? "最新号"}`}
          </span>
          <span className="baiten-sheet__folio">{sheet.page}</span>
        </div>

        <div className="baiten-front-layout">
          {/* 右端列：題字・日付帯・囲みコラム */}
          <div className="baiten-front-right-rail">
            <div className="baiten-masthead-group">
              <div
                className="baiten-masthead-box"
                data-masthead-pattern={pubStyle.masthead.pattern}
                data-masthead-variant={pubStyle.masthead.variant}
              >
                <span className="baiten-masthead-box__title">
                  {config.title}
                </span>
                {pubStyle.masthead.showPageLabel ? (
                  <span className="baiten-masthead-box__page">
                    {edition?.kind === "extra"
                      ? "号外"
                      : edition?.kind === "special"
                        ? "特集"
                        : "一面"}
                  </span>
                ) : null}
              </div>
              <div className="baiten-date-strip">
                <span>
                  {formatJapaneseDate(
                    edition?.publishedAt ?? leadBlock.article.publishedAt
                  )}
                </span>
                <span>{edition?.label ?? "第142号"}</span>
              </div>
            </div>

            {columnBox ? (
              <article
                className={`baiten-column-box${colBoxFocused ? " is-focused-block" : ""}${colBoxDimmed ? " is-dimmed-block" : ""}`}
                data-article-slug={columnBox.article.slug}
                data-role={columnBox.role}
              >
                <button
                  aria-label={columnBox.article.title}
                  className="baiten-column-box__btn"
                  onClick={() => onSelectArticle(columnBox.article.slug)}
                  type="button"
                >
                  <h3 className="baiten-column-box__title">
                    {columnBox.article.title}
                  </h3>
                  <div className="baiten-column-box__body">
                    {trimUnitsToBudget(
                      extractArticleUnits(columnBox.article),
                      220
                    ).trimmedUnits.map((unit) => (
                      <p key={unit.key}>{unit.text}</p>
                    ))}
                  </div>
                </button>
              </article>
            ) : null}
          </div>

          {/* 中央〜左側：スポーツ紙写真重ね帯 OR 一般/経済/文化紙トップ組版 */}
          <article
            className={`baiten-lead-story baiten-lead-story--${config.theme} baiten-lead-story--img-${Math.min(3, Math.max(0, leadBlock.imageSpan))}${isPhotoOverlay ? " is-photo-overlay" : ""}${leadBlock.headlineStyle ? ` baiten-headstyle--${leadBlock.headlineStyle}` : ""}${leadBlock.boxStyle && leadBlock.boxStyle !== "none" ? ` baiten-box--${leadBlock.boxStyle}` : ""}${leadBlock.headlineOrientation === "horizontal" ? " is-horizontal-head" : ""}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
            data-article-slug={leadBlock.article.slug}
            data-col-span={leadBlock.colSpan}
            data-headline-style={
              leadBlock.headlineStyle ??
              (isPhotoOverlay ? "photo-overlay" : "solid")
            }
            data-image-span={leadBlock.imageSpan}
            data-role={leadBlock.role}
            data-row-span={leadBlock.rowSpan}
          >
            {isPhotoOverlay && leadBlock.article.heroImage ? (
              <div className="baiten-photo-overlay-lead">
                {/* 写真の上へ縦書き見出し帯・アクセント帯を重ねる */}
                <div
                  className={`baiten-photo-overlay-stage baiten-photo-overlay-stage--${leadBlock.overlayPosition ?? "right"} baiten-photo-overlay-stage--${normalizeOverlayTone(leadBlock.overlayTone)}`}
                >
                  <figure
                    className="baiten-figure baiten-figure--image baiten-photo-overlay__photo"
                    data-figure-kind="image"
                    onClick={(event) =>
                      onFigureClick(event, leadBlock.article.title)
                    }
                    onKeyDown={(event) =>
                      onFigureKeyDown(event, leadBlock.article.title)
                    }
                  >
                    <img
                      alt={
                        leadBlock.article.heroCaption ?? leadBlock.article.title
                      }
                      decoding="async"
                      fetchPriority="high"
                      height={540}
                      src={`${assetBase}${config.id}/${leadBlock.article.heroImage}`}
                      width={860}
                    />
                  </figure>

                  <button
                    aria-label={leadBlock.article.title}
                    className="baiten-photo-overlay__ribbon"
                    onClick={() => onSelectArticle(leadBlock.article.slug)}
                    type="button"
                  >
                    {(leadBlock.overlayBadge ?? leadBlock.article.kicker) ? (
                      <span className="baiten-photo-overlay__badge">
                        {leadBlock.overlayBadge ?? leadBlock.article.kicker}
                      </span>
                    ) : null}
                    <h2 className="baiten-photo-overlay__headline">
                      {leadBlock.article.title}
                    </h2>
                    {leadBlock.article.subtitle ? (
                      <p className="baiten-photo-overlay__subbar">
                        {leadBlock.article.subtitle}
                      </p>
                    ) : null}
                  </button>

                  {leadBlock.article.heroCaption ? (
                    <div className="baiten-photo-overlay__caption">
                      {leadBlock.article.heroCaption}
                    </div>
                  ) : null}
                </div>

                {/* 写真下の密な多段縦書き本文（はみ出しゼロ） */}
                <div className="baiten-lead-body-area">
                  <button
                    className="baiten-lead-tiers"
                    onClick={() => onSelectArticle(leadBlock.article.slug)}
                    title={`${leadBlock.article.title}を拡大して読む`}
                    type="button"
                  >
                    {lowerTiers.map((tier, tierIdx) => (
                      <div
                        className={`baiten-vertical-tier${tierIdx === lowerTiers.length - 1 ? " baiten-vertical-tier--lower" : ""}`}
                        key={tier.key}
                      >
                        <TierContent units={tier.units} />
                      </div>
                    ))}
                  </button>

                  <ClippingLinkButton
                    article={leadBlock.article}
                    onOpenClipping={onOpenClipping}
                    truncated={showClippingLink}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="baiten-lead-story__headlines">
                  <button
                    aria-label={leadBlock.article.title}
                    className="baiten-lead-story__trigger"
                    onClick={() => onSelectArticle(leadBlock.article.slug)}
                    type="button"
                  >
                    {leadBlock.article.kicker ? (
                      <span className="baiten-lead-kicker">
                        {leadBlock.article.kicker}
                      </span>
                    ) : null}
                    <h2 className="baiten-lead-headline">
                      {leadBlock.article.title}
                    </h2>
                    {leadBlock.article.subtitle ? (
                      <p className="baiten-lead-subhead">
                        {leadBlock.article.subtitle}
                      </p>
                    ) : null}
                  </button>
                </div>

                <div className="baiten-lead-story__content">
                  {topUnits.length > 0 ? (
                    <button
                      className="baiten-lead-top-tier"
                      onClick={() => onSelectArticle(leadBlock.article.slug)}
                      type="button"
                    >
                      <TierContent units={topUnits} />
                    </button>
                  ) : null}

                  {leadBlock.article.heroImage &&
                  leadBlock.imagePlacement !== "none" ? (
                    <figure
                      className={`baiten-figure baiten-figure--image baiten-lead-photo baiten-lead-photo--span-${Math.min(3, Math.max(1, leadBlock.imageSpan || 2))}`}
                      data-figure-kind="image"
                      onClick={(event) =>
                        onFigureClick(event, leadBlock.article.title)
                      }
                      onKeyDown={(event) =>
                        onFigureKeyDown(event, leadBlock.article.title)
                      }
                    >
                      <img
                        alt={
                          leadBlock.article.heroCaption ??
                          leadBlock.article.title
                        }
                        decoding="async"
                        fetchPriority="high"
                        height={500}
                        src={`${assetBase}${config.id}/${leadBlock.article.heroImage}`}
                        width={800}
                      />
                      {leadBlock.article.heroCaption ? (
                        <figcaption>{leadBlock.article.heroCaption}</figcaption>
                      ) : null}
                    </figure>
                  ) : null}

                  <div className="baiten-lead-body-area">
                    {inlineFigures.length > 0 ? (
                      <div
                        className="baiten-sheet-figures baiten-sheet-figures--lead"
                        dir="ltr"
                      >
                        {inlineFigures.map((fig) => (
                          <EmbeddedSheetFigure
                            articleTitle={leadBlock.article.title}
                            assetPrefix={`${assetBase}${config.id}/`}
                            figure={fig}
                            key={fig.id}
                            onFigureClick={onFigureClick}
                            onFigureKeyDown={onFigureKeyDown}
                          />
                        ))}
                      </div>
                    ) : null}

                    <button
                      className="baiten-lead-tiers"
                      onClick={() => onSelectArticle(leadBlock.article.slug)}
                      title={`${leadBlock.article.title}を拡大して読む`}
                      type="button"
                    >
                      {lowerTiers.map((tier, tierIdx) => (
                        <div
                          className={`baiten-vertical-tier${tierIdx === lowerTiers.length - 1 ? " baiten-vertical-tier--lower" : ""}`}
                          key={tier.key}
                        >
                          <TierContent units={tier.units} />
                        </div>
                      ))}
                    </button>

                    <ClippingLinkButton
                      article={leadBlock.article}
                      onOpenClipping={onOpenClipping}
                      truncated={showClippingLink}
                    />
                  </div>
                </div>
              </>
            )}
          </article>
        </div>

        {otherBlocks.length > 0 ? (
          <div className="baiten-front-subrow">
            {otherBlocks.map((block) => {
              const subFocused = focusedSlug === block.article.slug;
              const subDimmed = Boolean(focusedSlug && !subFocused);
              const rawSubUnits = extractArticleUnits(block.article);
              const { trimmedUnits: subUnits, truncated: subTruncated } =
                trimUnitsToBudget(rawSubUnits, 175);
              return (
                <article
                  className={`baiten-sub-story${block.boxStyle && block.boxStyle !== "none" ? ` baiten-box--${block.boxStyle}` : ""}${subFocused ? " is-focused-block" : ""}${subDimmed ? " is-dimmed-block" : ""}`}
                  data-article-slug={block.article.slug}
                  data-col-span={block.colSpan}
                  data-role={block.role}
                  data-row-span={block.rowSpan}
                  key={block.article.slug}
                >
                  <button
                    aria-label={block.article.title}
                    className="baiten-sub-story__btn"
                    onClick={() => onSelectArticle(block.article.slug)}
                    type="button"
                  >
                    <h3>{block.article.title}</h3>
                    <div className="baiten-sub-story__body">
                      <TierContent units={subUnits} />
                    </div>
                  </button>
                  <ClippingLinkButton
                    article={block.article}
                    compact
                    onOpenClipping={onOpenClipping}
                    truncated={subTruncated}
                  />
                </article>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  // 2面以降＆12段組・ブロックグリッド面：validateAndPackSheetBlocks 済みの列×段座標を100%忠実配置
  const sheetCols =
    sheet.columns ??
    (is12Dan
      ? 6
      : sheet.template === "block-grid"
        ? 6
        : sheet.template === "multi-column"
          ? 3
          : 2);
  const sheetRows =
    sheet.rows ??
    (is12Dan
      ? 12
      : Math.max(
          2,
          sheet.blocks.reduce(
            (max, b) =>
              Math.max(max, (b.rowStart ? b.rowStart - 1 : 0) + b.rowSpan),
            2
          )
        ));
  const gridStyle = {
    "--sheet-cols": sheetCols,
    "--sheet-rows": sheetRows,
  } as CSSProperties;

  const is12DanFront = is12Dan && sheet.page === 1;
  const indexSheets = allSheets
    .map((s, idx) => ({ sheet: s, idx }))
    .filter((entry) => entry.sheet.page > 1);
  const frontDate = formatJapaneseDate(
    edition?.publishedAt ?? sheet.blocks[0]?.article.publishedAt ?? ""
  );

  return (
    <div
      className={`baiten-sheet ${is12DanFront ? "baiten-sheet--front-12dan" : "baiten-sheet--inner"} baiten-sheet--${side} baiten-sheet--${config.theme} baiten-sheet--tpl-${sheet.template}`}
      data-columns={sheetCols}
      data-rows={sheetRows}
      data-template={sheet.template}
    >
      <div className="baiten-sheet__running-top" dir="ltr">
        {is12DanFront ? (
          <>
            <span className="baiten-sheet__running-title">{config.title}</span>
            <span className="baiten-sheet__running-cat">
              {`${frontDate}　${edition?.label ?? "最新号"}`}
            </span>
            <span className="baiten-sheet__folio">{sheet.page}</span>
          </>
        ) : (
          <>
            <span className="baiten-sheet__folio">{sheet.page}</span>
            <span className="baiten-sheet__running-cat">
              {config.title}　{config.category}
            </span>
            <span className="baiten-sheet__running-title">
              {edition?.label ?? config.title}
            </span>
          </>
        )}
      </div>

      <div
        className={`baiten-inner-grid${is12Dan ? " baiten-inner-grid--12dan" : ""}`}
        style={gridStyle}
      >
        {/* 12段組一面：右上4段ぶち抜き題字、直下2段に「きょうの紙面」面送りインデックス（全ジャンル統一ルール） */}
        {is12DanFront ? (
          <>
            <div
              className="baiten-12dan-masthead"
              data-masthead-pattern={pubStyle.masthead.pattern}
              data-masthead-variant={pubStyle.masthead.variant}
              style={{ gridColumn: "1 / span 1", gridRow: "1 / span 4" }}
            >
              <div className="baiten-12dan-masthead__box">
                <span className="baiten-12dan-masthead__title">
                  {config.title}
                </span>
                {pubStyle.masthead.showPageLabel ? (
                  <span className="baiten-12dan-masthead__page">
                    {edition?.kind === "extra"
                      ? "号外"
                      : edition?.kind === "special"
                        ? "特集"
                        : "一面"}
                  </span>
                ) : null}
              </div>
            </div>

            <nav
              aria-label="きょうの紙面"
              className="baiten-12dan-index"
              dir="ltr"
              style={{ gridColumn: "1 / span 1", gridRow: "5 / span 2" }}
            >
              <div className="baiten-12dan-index__head">きょうの紙面</div>
              <ul className="baiten-12dan-index__list">
                {indexSheets.slice(0, 4).map(({ sheet: s, idx }) => (
                  <li className="baiten-12dan-index__item" key={s.page}>
                    <button
                      className="baiten-12dan-index__btn"
                      onClick={() => onJumpToSheet(idx)}
                      title={`${s.page}面へ移動`}
                      type="button"
                    >
                      <span className="baiten-12dan-index__page">
                        {s.page}面
                      </span>
                      <span className="baiten-12dan-index__title">
                        {s.blocks[0]?.article.title ?? `${s.page}面記事`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </>
        ) : null}

        {sheet.blocks.map((block) => {
          const colSpan = Math.max(1, Math.min(sheetCols, block.colSpan));
          const rowSpan = Math.max(1, Math.min(sheetRows, block.rowSpan));
          const widthRatio = colSpan / sheetCols;
          const heightRatio = rowSpan / sheetRows;
          const isPhotoOverlay =
            block.headlineStyle === "photo-overlay" &&
            Boolean(block.article.heroImage);
          const isHorizontalColumnBox =
            is12Dan &&
            block.role === "column-box" &&
            colSpan >= 3 &&
            rowSpan <= 3;
          const isHorizontalHead =
            !isPhotoOverlay &&
            !isHorizontalColumnBox &&
            (block.headlineOrientation === "horizontal" ||
              block.headlineStyle === "horizontal-banner");
          const isCompactHead = colSpan <= 1 || rowSpan <= 3;
          const isFocused = focusedSlug === block.article.slug;
          const isDimmed = Boolean(focusedSlug && !isFocused);

          const hasPhoto =
            !isHorizontalColumnBox &&
            Boolean(block.article.heroImage) &&
            block.imagePlacement !== "none";
          const maxFigures = is12Dan
            ? isPhotoOverlay && rowSpan <= 4
              ? 0
              : widthRatio >= 0.45 && heightRatio >= 0.3
                ? 1
                : !hasPhoto && widthRatio >= 0.3 && heightRatio >= 0.45
                  ? 1
                  : 0
            : widthRatio >= 0.65 && heightRatio >= 0.45
              ? 2
              : 1;
          const figures = isHorizontalColumnBox
            ? []
            : selectSheetFigures(block.article, maxFigures);

          // ブロック高さから 12段組の段数を決め、本文の収まりと切り抜き判定は実DOM寸法で行う
          let desiredTiers: number;

          if (is12Dan) {
            const blockH = rowSpan * (860 / sheetRows) - 8;
            const figH =
              figures.length === 0 ? 0 : figures[0]?.kind === "code" ? 32 : 76;

            if (isHorizontalColumnBox || (colSpan === 1 && sheetCols >= 5)) {
              desiredTiers = 1;
            } else if (isPhotoOverlay) {
              const photoRatio = rowSpan <= 4 ? 0.48 : 0.54;
              const photoH = Math.min(blockH * photoRatio, 260);
              const availH = Math.max(62, blockH - photoH - figH - 20);
              desiredTiers = clampSafeTierCount({
                requestedTiers: block.tiers,
                availableHeightPx: availH,
                maxTiers: 3,
              });
            } else {
              const headH = isHorizontalHead
                ? block.article.subtitle
                  ? 42
                  : 28
                : 0;
              const photoH = hasPhoto
                ? rowSpan <= 4
                  ? 122
                  : Math.min(
                      (blockH - headH) * 0.44,
                      block.imageSpan >= 2 ? 156 : 134
                    )
                : 0;
              const availH = Math.max(62, blockH - headH - photoH - figH - 22);
              desiredTiers = clampSafeTierCount({
                requestedTiers: block.tiers,
                availableHeightPx: availH,
                maxTiers: 4,
              });
            }
          } else {
            desiredTiers =
              block.tiers ?? (heightRatio >= 0.5 && !hasPhoto ? 2 : 1);
          }

          const isNarrowClip = widthRatio < 0.22;

          const cellStyle: CSSProperties = {
            gridColumn:
              block.colStart !== undefined
                ? `${block.colStart} / span ${colSpan}`
                : `span ${colSpan}`,
            gridRow:
              block.rowStart !== undefined
                ? `${block.rowStart} / span ${rowSpan}`
                : `span ${rowSpan}`,
          };

          if (isHorizontalColumnBox) {
            return (
              <article
                className={`baiten-inner-block baiten-12dan-bottom-column baiten-inner-block--${block.role}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
                data-article-slug={block.article.slug}
                data-box-style="double-frame"
                data-col-span={colSpan}
                data-col-start={block.colStart}
                data-role={block.role}
                data-row-span={rowSpan}
                data-row-start={block.rowStart}
                key={block.article.slug}
                style={cellStyle}
              >
                <button
                  aria-label={block.article.title}
                  className="baiten-12dan-bottom-column__head"
                  onClick={() => onSelectArticle(block.article.slug)}
                  type="button"
                >
                  <span className="baiten-12dan-bottom-column__title">
                    {block.article.title}
                  </span>
                </button>
                <div className="baiten-12dan-bottom-column__content">
                  <FittedArticleFlow
                    article={block.article}
                    narrow={isNarrowClip}
                    onOpenClipping={onOpenClipping}
                    onSelectArticle={onSelectArticle}
                    tierCount={1}
                    variant="bottom-column"
                  />
                </div>
              </article>
            );
          }

          return (
            <article
              className={`baiten-inner-block baiten-inner-block--${block.role}${widthRatio >= 0.48 ? " is-wide" : ""}${heightRatio >= 0.48 ? " is-tall" : ""}${isCompactHead ? " is-compact-head" : ""}${isHorizontalHead ? " is-horizontal-head" : ""}${isPhotoOverlay ? " is-photo-overlay" : ""}${block.headlineStyle ? ` baiten-headstyle--${block.headlineStyle}` : ""}${block.boxStyle && block.boxStyle !== "none" ? ` baiten-box--${block.boxStyle}` : ""}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
              data-article-slug={block.article.slug}
              data-box-style={block.boxStyle ?? "none"}
              data-col-span={colSpan}
              data-col-start={block.colStart}
              data-headline-style={block.headlineStyle ?? "plain"}
              data-image-span={block.imageSpan}
              data-role={block.role}
              data-row-span={rowSpan}
              data-row-start={block.rowStart}
              key={block.article.slug}
              style={cellStyle}
            >
              {isPhotoOverlay && block.article.heroImage ? (
                <div className="baiten-inner-overlay-wrap">
                  {colSpan >= 3 &&
                  rowSpan >= 5 &&
                  (block.overlayBadge || block.article.kicker) ? (
                    <button
                      aria-label={block.article.title}
                      className="baiten-overlay-tbar"
                      onClick={() => onSelectArticle(block.article.slug)}
                      type="button"
                    >
                      <span className="baiten-overlay-tbar__badge">
                        {block.overlayBadge ?? block.article.kicker}
                      </span>
                      {block.article.subtitle ? (
                        <span className="baiten-overlay-tbar__text">
                          {block.article.subtitle}
                        </span>
                      ) : null}
                    </button>
                  ) : null}
                  <div
                    className={`baiten-photo-overlay-stage${rowSpan >= 6 ? "" : " baiten-photo-overlay-stage--compact"} baiten-photo-overlay-stage--${block.overlayPosition ?? "right"} baiten-photo-overlay-stage--${normalizeOverlayTone(block.overlayTone)}`}
                  >
                    <figure
                      className="baiten-figure baiten-figure--image baiten-photo-overlay__photo"
                      data-figure-kind="image"
                      onClick={(event) =>
                        onFigureClick(event, block.article.title)
                      }
                      onKeyDown={(event) =>
                        onFigureKeyDown(event, block.article.title)
                      }
                    >
                      <img
                        alt={block.article.heroCaption ?? block.article.title}
                        decoding="async"
                        height={420}
                        src={`${assetBase}${config.id}/${block.article.heroImage}`}
                        width={680}
                      />
                    </figure>
                    <button
                      aria-label={block.article.title}
                      className="baiten-photo-overlay__ribbon"
                      onClick={() => onSelectArticle(block.article.slug)}
                      type="button"
                    >
                      {(colSpan < 3 || rowSpan < 5) &&
                      (block.overlayBadge ?? block.article.kicker) ? (
                        <span className="baiten-photo-overlay__badge">
                          {block.overlayBadge ?? block.article.kicker}
                        </span>
                      ) : null}
                      <h2 className="baiten-photo-overlay__headline">
                        {block.article.title}
                      </h2>
                      {block.article.subtitle ? (
                        <p className="baiten-photo-overlay__subbar">
                          {block.article.subtitle}
                        </p>
                      ) : null}
                    </button>
                    {block.article.heroCaption ? (
                      <div className="baiten-photo-overlay__caption">
                        {block.article.heroCaption}
                      </div>
                    ) : null}
                  </div>

                  {figures.length > 0 ? (
                    <div className="baiten-sheet-figures" dir="ltr">
                      {figures.map((fig) => (
                        <EmbeddedSheetFigure
                          articleTitle={block.article.title}
                          assetPrefix={`${assetBase}${config.id}/`}
                          figure={fig}
                          key={fig.id}
                          onFigureClick={onFigureClick}
                          onFigureKeyDown={onFigureKeyDown}
                        />
                      ))}
                    </div>
                  ) : null}

                  <FittedArticleFlow
                    article={block.article}
                    narrow={isNarrowClip}
                    onOpenClipping={onOpenClipping}
                    onSelectArticle={onSelectArticle}
                    tierCount={desiredTiers}
                  />
                </div>
              ) : (
                <>
                  <button
                    className="baiten-inner-block__head"
                    onClick={() => onSelectArticle(block.article.slug)}
                    title={`${block.article.title}を拡大して読む`}
                    type="button"
                  >
                    {block.article.kicker ? (
                      <span className="baiten-inner-block__kicker">
                        {block.article.kicker}
                      </span>
                    ) : null}
                    <h2 className="baiten-inner-block__title">
                      {block.article.title}
                    </h2>
                    {block.article.subtitle ? (
                      <p className="baiten-inner-block__subtitle">
                        {block.article.subtitle}
                      </p>
                    ) : null}
                  </button>

                  <div className="baiten-inner-block__content">
                    {hasPhoto && block.article.heroImage ? (
                      <figure
                        className={`baiten-figure baiten-figure--image baiten-inner-photo baiten-inner-photo--span-${Math.min(3, Math.max(1, block.imageSpan || 1))}`}
                        data-figure-kind="image"
                        onClick={(event) =>
                          onFigureClick(event, block.article.title)
                        }
                        onKeyDown={(event) =>
                          onFigureKeyDown(event, block.article.title)
                        }
                      >
                        <img
                          alt={block.article.heroCaption ?? block.article.title}
                          decoding="async"
                          height={420}
                          src={`${assetBase}${config.id}/${block.article.heroImage}`}
                          width={640}
                        />
                        {block.article.heroCaption ? (
                          <figcaption>{block.article.heroCaption}</figcaption>
                        ) : null}
                      </figure>
                    ) : null}

                    {figures.length > 0 ? (
                      <div className="baiten-sheet-figures" dir="ltr">
                        {figures.map((fig) => (
                          <EmbeddedSheetFigure
                            articleTitle={block.article.title}
                            assetPrefix={`${assetBase}${config.id}/`}
                            figure={fig}
                            key={fig.id}
                            onFigureClick={onFigureClick}
                            onFigureKeyDown={onFigureKeyDown}
                          />
                        ))}
                      </div>
                    ) : null}

                    <FittedArticleFlow
                      article={block.article}
                      narrow={isNarrowClip}
                      onOpenClipping={onOpenClipping}
                      onSelectArticle={onSelectArticle}
                      tierCount={desiredTiers}
                    />
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function isFlowOverflowing(el: HTMLElement): boolean {
  return (
    el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
  );
}

function populateFlowProbe(
  probe: HTMLElement,
  units: readonly ParagraphUnit[]
): void {
  probe.textContent = "";
  for (const unit of units) {
    if (unit.kind === "heading") {
      const h4 = document.createElement("h4");
      h4.className = "baiten-inline-subhead";
      h4.textContent = unit.text;
      probe.appendChild(h4);
    } else {
      const p = document.createElement("p");
      p.textContent = unit.text;
      probe.appendChild(p);
    }
  }
}

function FittedArticleFlow({
  article,
  tierCount,
  narrow,
  variant = "inner",
  onSelectArticle,
  onOpenClipping,
}: {
  readonly article: Article;
  readonly tierCount: number;
  readonly narrow: boolean;
  readonly variant?: "inner" | "bottom-column";
  readonly onSelectArticle: (slug: string) => void;
  readonly onOpenClipping: (article: Article) => void;
}): JSX.Element {
  const wrapperRef = useRef<HTMLButtonElement | null>(null);
  const units = useMemo(() => extractArticleUnits(article), [article]);
  const totalChars = useMemo(
    () => units.reduce((sum, u) => sum + u.text.length, 0),
    [units]
  );
  const [fitState, setFitState] = useState<{
    readonly maxChars: number | null;
    readonly truncated: boolean;
  }>({ maxChars: null, truncated: false });
  const [measureNonce, setMeasureNonce] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 記事・段数の変化時のみ計測状態を初期化
  useEffect(() => {
    setFitState({ maxChars: null, truncated: false });
  }, [article.slug, tierCount, totalChars]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    let cancelled = false;
    let lastW = wrapper.clientWidth;
    let lastH = wrapper.clientHeight;
    const triggerRemeasure = () => {
      if (!cancelled) setMeasureNonce((n) => n + 1);
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            const w = wrapper.clientWidth;
            const h = wrapper.clientHeight;
            if (Math.abs(w - lastW) >= 2 || Math.abs(h - lastH) >= 2) {
              lastW = w;
              lastH = h;
              triggerRemeasure();
            }
          })
        : null;
    observer?.observe(wrapper);

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) triggerRemeasure();
      });
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, []);

  const flowClassName =
    variant === "bottom-column"
      ? "baiten-12dan-bottom-column__flow"
      : `baiten-inner-flow${tierCount > 1 ? " is-multi-tier" : ""}`;

  useIsomorphicLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || units.length === 0) return;
    if (wrapper.clientWidth < 16 || wrapper.clientHeight < 16) return;

    const probe = document.createElement("div");
    probe.className = `${flowClassName} baiten-fit-probe`;
    probe.setAttribute("aria-hidden", "true");
    if (variant !== "bottom-column" && tierCount > 1) {
      probe.style.columnCount = String(tierCount);
    }
    wrapper.appendChild(probe);

    try {
      populateFlowProbe(probe, units);
      if (!isFlowOverflowing(probe)) {
        setFitState((prev) =>
          prev.truncated || prev.maxChars !== null
            ? { maxChars: null, truncated: false }
            : prev
        );
        return;
      }

      let lo = 16;
      let hi = Math.max(16, totalChars - 1);
      let best = 16;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const candidate = trimUnitsToBudget(units, mid, true);
        populateFlowProbe(probe, candidate.trimmedUnits);
        if (!isFlowOverflowing(probe)) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      setFitState((prev) =>
        prev.truncated && prev.maxChars === best
          ? prev
          : { maxChars: best, truncated: true }
      );
    } finally {
      probe.remove();
    }
  }, [
    article.slug,
    flowClassName,
    measureNonce,
    tierCount,
    totalChars,
    units,
    variant,
  ]);

  const renderedUnits = useMemo(() => {
    if (!fitState.truncated || fitState.maxChars === null) {
      return units;
    }
    return trimUnitsToBudget(units, fitState.maxChars, true).trimmedUnits;
  }, [fitState.maxChars, fitState.truncated, units]);

  return (
    <>
      <button
        className={
          variant === "bottom-column"
            ? "baiten-12dan-bottom-column__body"
            : "baiten-inner-tiers"
        }
        onClick={() => onSelectArticle(article.slug)}
        ref={wrapperRef}
        title={`${article.title}を拡大して読む`}
        type="button"
      >
        <div
          className={flowClassName}
          style={
            variant !== "bottom-column" && tierCount > 1
              ? { columnCount: tierCount }
              : undefined
          }
        >
          <TierContent units={renderedUnits} />
        </div>
      </button>

      <ClippingLinkButton
        article={article}
        compact
        narrow={narrow}
        onOpenClipping={onOpenClipping}
        truncated={fitState.truncated}
      />
    </>
  );
}

function ClippingLinkButton({
  article,
  compact = false,
  narrow = false,
  truncated = true,
  onOpenClipping,
}: {
  readonly article: Article;
  readonly compact?: boolean;
  readonly narrow?: boolean;
  readonly truncated?: boolean;
  readonly onOpenClipping: (article: Article) => void;
}): JSX.Element {
  const label = truncated
    ? narrow
      ? "全文"
      : compact
        ? "切り抜きで全文"
        : "続きを切り抜きで読む"
    : narrow
      ? "切抜"
      : "切り抜き";
  const ariaLabel = `${label}（${article.title}）`;
  return (
    <div
      className={`baiten-clip-trigger-row${compact ? " is-compact" : ""}${narrow ? " is-narrow" : ""}${truncated ? "" : " is-subtle"}`}
      dir="ltr"
    >
      <button
        aria-label={ariaLabel}
        className={`baiten-clip-trigger${truncated ? "" : " is-subtle"}`}
        data-clipping-slug={article.slug}
        data-clipping-truncated={truncated ? "true" : "false"}
        onClick={(event) => {
          event.stopPropagation();
          onOpenClipping(article);
        }}
        title={
          truncated
            ? `${article.title}の全文を横書き切り抜きで読む`
            : `${article.title}を横書き切り抜きで読む`
        }
        type="button"
      >
        <Scissors aria-hidden="true" size={narrow ? 9 : 10} />
        <span>{label}</span>
      </button>
    </div>
  );
}

function TierContent({
  units,
}: {
  readonly units: readonly ParagraphUnit[];
}): JSX.Element {
  return (
    <>
      {units.map((unit) =>
        unit.kind === "heading" ? (
          <span
            className="baiten-inline-subhead"
            data-heading-id={unit.id}
            key={unit.key}
          >
            {unit.text}
          </span>
        ) : (
          <p key={unit.key}>{unit.text}</p>
        )
      )}
    </>
  );
}

function EmbeddedSheetFigure({
  figure,
  assetPrefix,
  articleTitle,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly figure: ArticleFigure;
  readonly assetPrefix: string;
  readonly articleTitle: string;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}): JSX.Element {
  const html = rewriteFigureImgs(figure.html, assetPrefix);
  return (
    <button
      aria-label={`${articleTitle}の図表を拡大`}
      className={`baiten-embedded-fig baiten-embedded-fig--${figure.kind}`}
      onClick={(event) => onFigureClick(event, articleTitle)}
      onKeyDown={(event) => onFigureKeyDown(event, articleTitle)}
      type="button"
    >
      <span
        aria-hidden="true"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: サニタイズ済みMarkdown図表HTMLを表示
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </button>
  );
}

function selectSheetFigures(
  article: Article,
  maxCount: number
): ArticleFigure[] {
  const all = article.figures ?? [];
  if (all.length === 0) return [];
  const filtered = all.filter(
    (fig) => !(fig.kind === "image" && fig.src && fig.src === article.heroImage)
  );
  return filtered.slice(0, maxCount);
}

function trimUnitsToBudget(
  units: readonly ParagraphUnit[],
  maxChars: number,
  exact = false
): {
  readonly trimmedUnits: ParagraphUnit[];
  readonly truncated: boolean;
} {
  const out: ParagraphUnit[] = [];
  let used = 0;
  let truncated = false;

  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    if (!unit) continue;
    const len = unit.text.length;

    if (unit.kind === "heading") {
      const next = units[i + 1];
      if (next && next.kind === "paragraph" && used + len + 18 <= maxChars) {
        out.push(unit);
        used += len;
        continue;
      }
      truncated = true;
      break;
    }

    if (used + len <= maxChars) {
      out.push(unit);
      used += len;
      continue;
    }

    // 残り予算を最大限活かしつつ自然な区切りで切り詰める
    const remaining = maxChars - used;
    const minSlice = exact ? 10 : 28;
    if (remaining >= minSlice) {
      const rawSlice = unit.text.slice(0, remaining);
      const snapWindow = exact ? 12 : 24;
      const lastPeriod = rawSlice.lastIndexOf("。");
      let cut: string;
      if (lastPeriod >= Math.max(12, remaining - snapWindow)) {
        cut = rawSlice.slice(0, lastPeriod + 1);
      } else {
        const trimmed = rawSlice
          .slice(0, Math.max(1, remaining - 1))
          .replace(/[、。「（『【・\s]+$/, "");
        cut = `${trimmed || rawSlice.slice(0, Math.max(1, remaining - 1))}…`;
      }
      out.push({ ...unit, text: cut });
    }
    truncated = true;
    break;
  }

  // 末尾が見出しだけで終わった場合は取り除く
  while (out.length > 0 && out[out.length - 1]?.kind === "heading") {
    out.pop();
    truncated = true;
  }

  if (out.length === 0 && units[0]) {
    const first = units[0];
    const cut =
      first.text.length > maxChars
        ? `${first.text
            .slice(0, Math.max(10, maxChars - 1))
            .replace(/[、。「（『【・\s]+$/, "")}…`
        : first.text;
    out.push({ ...first, text: cut });
    truncated = first.text.length > maxChars || units.length > 1;
  }

  return { trimmedUnits: out, truncated };
}

function extractArticleUnits(article: Article): ParagraphUnit[] {
  const units: ParagraphUnit[] = [];
  const raw = article.body.replace(/\r\n/g, "\n");
  const withoutCode = raw.replace(/```[\s\S]*?```/g, "\n\n");
  const lines = withoutCode.split("\n");
  let headingIdx = 0;
  let unitSeq = 0;
  let buffer: string[] = [];

  const flushParagraph = () => {
    const text = buffer
      .join("")
      .replace(/[*_`[\]()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length > 0) {
      unitSeq += 1;
      units.push({
        key: `${article.slug}-p-${unitSeq}`,
        kind: "paragraph",
        text,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }
    if (trimmed.startsWith("|") || /^!\[[^\]]*\]\([^)]*\)$/.test(trimmed)) {
      flushParagraph();
      continue;
    }
    const hMatch = trimmed.match(/^(#{2,3})\s+(.+)$/);
    if (hMatch?.[2]) {
      flushParagraph();
      headingIdx += 1;
      unitSeq += 1;
      const heading = article.headings?.[headingIdx - 1];
      units.push({
        key: `${article.slug}-h-${unitSeq}`,
        kind: "heading",
        id: heading?.id ?? `sec-${headingIdx}`,
        text: hMatch[2].replace(/[*_`]/g, "").trim(),
      });
      continue;
    }
    if (trimmed.startsWith("# ")) {
      continue;
    }
    buffer.push(trimmed);
  }
  flushParagraph();

  if (units.length === 0 && article.summary.trim()) {
    units.push({
      key: `${article.slug}-summary`,
      kind: "paragraph",
      text: article.summary.trim(),
    });
  }
  return units.filter((unit, idx) => {
    if (unit.kind !== "heading") return true;
    const next = units[idx + 1];
    return Boolean(next && next.kind === "paragraph");
  });
}

function splitUnitsIntoTiers(
  units: readonly ParagraphUnit[],
  tierCount: number,
  slug: string
): TierGroup[] {
  if (tierCount <= 1 || units.length === 0) {
    return [{ key: `${slug}-tier-single`, units: Array.from(units) }];
  }

  const expanded: ParagraphUnit[] = [];
  for (const unit of units) {
    if (unit.kind === "heading" || unit.text.length < 130) {
      expanded.push(unit);
    } else {
      const sentences = unit.text
        .split(/(?<=。)/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (sentences.length >= 2) {
        const half = Math.ceil(sentences.length / 2);
        expanded.push({
          key: `${unit.key}-a`,
          kind: "paragraph",
          text: sentences.slice(0, half).join(""),
        });
        expanded.push({
          key: `${unit.key}-b`,
          kind: "paragraph",
          text: sentences.slice(half).join(""),
        });
      } else {
        expanded.push(unit);
      }
    }
  }

  // 見出しが単独の段へ孤立するのを防ぐため、各見出しは必ず直後の段落と同じまとまりとして扱う
  const atoms: ParagraphUnit[][] = [];
  for (let i = 0; i < expanded.length; i++) {
    const unit = expanded[i];
    if (!unit) continue;
    if (unit.kind === "heading") {
      const group: ParagraphUnit[] = [unit];
      while (i + 1 < expanded.length && expanded[i + 1]?.kind === "heading") {
        i += 1;
        const nextH = expanded[i];
        if (nextH) group.push(nextH);
      }
      if (i + 1 < expanded.length) {
        i += 1;
        const body = expanded[i];
        if (body) group.push(body);
        atoms.push(group);
      } else if (atoms.length > 0) {
        // 末尾に孤立した見出しだけが残った場合は出さない
      }
    } else {
      atoms.push([unit]);
    }
  }

  if (atoms.length === 0) {
    return [{ key: `${slug}-tier-single`, units: Array.from(units) }];
  }

  const effectiveTiers = Math.min(tierCount, atoms.length);
  const totalChars = atoms.reduce(
    (sum, group) => sum + group.reduce((s, u) => s + u.text.length, 0),
    0
  );
  const targetPerTier = Math.max(40, Math.ceil(totalChars / effectiveTiers));
  const result: TierGroup[] = [];
  let current: ParagraphUnit[] = [];
  let currentChars = 0;

  for (let i = 0; i < atoms.length; i++) {
    const group = atoms[i];
    if (!group) continue;
    const groupChars = group.reduce((s, u) => s + u.text.length, 0);
    const remainingTiers = effectiveTiers - result.length - 1;
    const remainingAtoms = atoms.length - i;

    if (
      remainingTiers > 0 &&
      current.length > 0 &&
      (currentChars >= targetPerTier || remainingAtoms <= remainingTiers)
    ) {
      result.push({
        key: `${slug}-tier-${current[0]?.key ?? result.length}`,
        units: current,
      });
      current = [];
      currentChars = 0;
    }
    current.push(...group);
    currentChars += groupChars;
  }

  if (current.length > 0) {
    result.push({
      key: `${slug}-tier-${current[0]?.key ?? result.length}`,
      units: current,
    });
  }
  return result;
}

function measureLogicalOffsetRect(
  el: HTMLElement,
  ancestor: HTMLElement
): LogicalRect {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return {
    x,
    y,
    width: el.offsetWidth,
    height: el.offsetHeight,
  };
}

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function rewriteFigureImgs(html: string, basePrefix: string): string {
  return html.replace(
    /(<img\s+[^>]*src=")(?!https?:\/\/|data:|\/)([^"]+)(")/gi,
    (_m, before: string, src: string, after: string) =>
      `${before}${basePrefix}${src.replace(/^\.\//, "")}${after}`
  );
}

function findBlockBySlug(
  sheets: readonly ComposedSheet[],
  allArticles: readonly Article[],
  slug: string | null
): PlacedBlock | null {
  if (!slug) return null;
  for (const sheet of sheets) {
    for (const block of sheet.blocks) {
      if (block.article.slug === slug) return block;
    }
  }
  const fallback = allArticles.find((article) => article.slug === slug);
  if (!fallback) return null;
  return {
    article: fallback,
    role: "standard",
    colSpan: 1,
    rowSpan: 1,
    imageSpan: fallback.heroImage ? 1 : 0,
  };
}

function formatJapaneseDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
}
