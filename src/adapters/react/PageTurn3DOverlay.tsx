import {
  type AnimationEvent,
  type CSSProperties,
  type JSX,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.avif";

export interface PageTurn3DOverlayProps {
  /** 物理めくり方向: next = 左→右へめくる / prev = 右→左へめくる */
  readonly direction: "next" | "prev";
  /** 単面モード（モバイル）か見開き2面モード（PC）か */
  readonly singlePage?: boolean;
  /** モバイル単面時の進行方向: forward = 現在面がめくれ去る / backward = 前面がめくれ戻る */
  readonly singlePageFlow?: "forward" | "backward";
  /** 紙質プロファイル（新聞＝古紙ベース・柔らかな陰影 / 雑誌＝白上質紙・軽快な陰影） */
  readonly surface?: "newsprint" | "magazine";
  /** 紙地ベース色（静止紙面プレートの色味と揃える） */
  readonly paperTint: string;
  /** めくるシートの表面（実DOM） */
  readonly frontContent: ReactNode;
  /** めくるシートの裏面（実DOM。PC見開き時の着地側ページ） */
  readonly backContent?: ReactNode;
  /** めくり元ページのスクロール位置（雑誌の長文ページ内スクロールを引き継ぐ） */
  readonly frontScrollTop?: number;
  readonly frontScrollLeft?: number;
  /** 静的プレビュー固定進行度（0..1、通常アニメーション時は未指定） */
  readonly staticProgress?: number;
  /** アニメーション完了コールバック */
  readonly onComplete: () => void;
}

const TURN_DURATION_MS: Record<"newsprint" | "magazine", number> = {
  newsprint: 520,
  magazine: 460,
};

/**
 * 実DOMを表・裏へ直接載せるゼロ遅延 CSS 3D ページめくりオーバーレイ。
 *
 * - html-to-image 撮影や WebGL 初期化を一切挟まず、操作直後の次フレームでめくりを開始する。
 * - PC見開きでは前半（0°→90°：表面）と後半（-90°→0°：裏面）を中央90°の垂直通過点で
 *   幾何学的に連続リレーする 2 半面構造とすることで、ブラウザの backface-visibility 実装差や
 *   鏡反転・透け・Z-fighting を構造的にゼロにする。
 * - 開始(0%)と終了(100%)で陰影を 0 へ収束させ、色味ズレ・先切り替わり／後切り替わりを防ぐ。
 */
export function PageTurn3DOverlay({
  direction,
  singlePage = false,
  singlePageFlow = "forward",
  surface = "newsprint",
  paperTint,
  frontContent,
  backContent,
  frontScrollTop = 0,
  frontScrollLeft = 0,
  staticProgress,
  onComplete,
}: PageTurn3DOverlayProps): JSX.Element {
  const frontFaceRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const durationMs = TURN_DURATION_MS[surface];
  const isStatic = staticProgress !== undefined;
  const clampedProgress = isStatic
    ? Math.max(0, Math.min(1, staticProgress))
    : undefined;

  const finishOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  // めくり元ページにページ内スクロールがある場合、開始フレームで同じ位置を復元する
  useLayoutEffect(() => {
    if (frontScrollTop === 0 && frontScrollLeft === 0) return;
    const face = frontFaceRef.current;
    if (!face) return;
    const scrollHost = face.querySelector<HTMLElement>(
      ".baiten-mag-page-scroll, .baiten-mag-scroll"
    );
    if (!scrollHost) return;
    scrollHost.scrollTop = frontScrollTop;
    scrollHost.scrollLeft = frontScrollLeft;
  }, [frontScrollLeft, frontScrollTop]);

  useEffect(() => {
    completedRef.current = false;
    if (isStatic) return;

    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      finishOnce();
      return;
    }

    // onAnimationEnd が発火しない環境（jsdom・タブ非アクティブ等）でも確実に着地させる安全タイマー
    const timer = window.setTimeout(() => {
      finishOnce();
    }, durationMs + 50);

    return () => {
      window.clearTimeout(timer);
    };
  }, [durationMs, finishOnce, isStatic]);

  const handleFinalAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (isStatic) return;
    if (event.target !== event.currentTarget) return;
    finishOnce();
  };

  const paperBg = paperTint || (surface === "magazine" ? "#faf9f6" : "#ece7dc");

  const rootStyle = {
    "--baiten-turn-duration": `${durationMs}ms`,
    "--baiten-turn-paper": paperBg,
    ...(surface === "newsprint"
      ? { "--baiten-turn-grain": `url(${newsprintTileUrl})` }
      : {}),
    ...(clampedProgress !== undefined
      ? { "--baiten-turn-progress": String(clampedProgress) }
      : {}),
  } as CSSProperties;

  return (
    <div
      aria-hidden="true"
      className={`baiten-dom-turn baiten-dom-turn--${surface} baiten-dom-turn--${direction}${singlePage ? ` is-single is-single-${singlePageFlow}` : ""}${isStatic ? " is-static" : ""}`}
      data-direction={direction}
      data-single-page={singlePage ? "true" : "false"}
      data-surface={surface}
      data-testid="baiten-page-turn-3d"
      style={rootStyle}
    >
      {/* 下の紙面へ落ちるリアルタイム連動シャドウ */}
      <div className="baiten-dom-turn__under-shadow">
        {singlePage ? (
          <div className="baiten-dom-turn__under-single" />
        ) : (
          <>
            <div className="baiten-dom-turn__under-half baiten-dom-turn__under-half--left" />
            <div className="baiten-dom-turn__under-half baiten-dom-turn__under-half--right" />
          </>
        )}
      </div>

      {singlePage ? (
        /* モバイル単面：幅100% の1枚シートがめくれ去る／めくれ戻る */
        <div
          className="baiten-dom-turn__leaf baiten-dom-turn__leaf--single"
          onAnimationEnd={handleFinalAnimationEnd}
        >
          <div
            className="baiten-dom-turn__face baiten-dom-turn__face--front"
            ref={frontFaceRef}
          >
            <div className="baiten-dom-turn__content">{frontContent}</div>
            <div className="baiten-dom-turn__spine baiten-dom-turn__spine--front" />
            <div className="baiten-dom-turn__shade baiten-dom-turn__shade--front" />
            <div className="baiten-dom-turn__edge" />
          </div>
        </div>
      ) : (
        /* PC見開き：前半 0°→90°（表面）と後半 -90°→0°（裏面）を中央背で連続リレー */
        <>
          <div className="baiten-dom-turn__leaf baiten-dom-turn__leaf--front">
            <div
              className="baiten-dom-turn__face baiten-dom-turn__face--front"
              ref={frontFaceRef}
            >
              <div className="baiten-dom-turn__content">{frontContent}</div>
              <div className="baiten-dom-turn__spine baiten-dom-turn__spine--front" />
              <div className="baiten-dom-turn__shade baiten-dom-turn__shade--front" />
              <div className="baiten-dom-turn__edge" />
            </div>
          </div>

          <div
            className="baiten-dom-turn__leaf baiten-dom-turn__leaf--back"
            onAnimationEnd={handleFinalAnimationEnd}
          >
            <div className="baiten-dom-turn__face baiten-dom-turn__face--back">
              {backContent ? (
                <div className="baiten-dom-turn__content">{backContent}</div>
              ) : null}
              <div className="baiten-dom-turn__spine baiten-dom-turn__spine--back" />
              <div className="baiten-dom-turn__shade baiten-dom-turn__shade--back" />
              <div className="baiten-dom-turn__edge" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
