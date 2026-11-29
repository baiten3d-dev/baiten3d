import type { NewspaperTheme } from "../../domain/types";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";

const THEME_PAPER_TINT: Record<NewspaperTheme, string> = {
  "it-broadsheet": "#ece7dc",
  sports: "#ede8dd",
  economic: "#f2ebd8",
  culture: "#eae4d6",
};

let cachedTilePromise: Promise<HTMLImageElement | null> | null = null;

function loadPaperTile(): Promise<HTMLImageElement | null> {
  if (!cachedTilePromise) {
    cachedTilePromise = new Promise((resolve) => {
      if (typeof Image === "undefined") {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = newsprintTileUrl;
    });
  }
  return cachedTilePromise;
}

/**
 * Grimoire3D の pageInk 方式にならい、実ブラウザ上の `.baiten-page` DOM を
 * 実ピクセルのまま高精細キャンバスへ写し取り、古紙繊維テクスチャと合成する。
 *
 * 初期表示では html-to-image を一切ロードせず、紙面めくり発火時のみ遅延読込する。
 */
export async function captureSheetCanvas(
  pageEl: HTMLElement,
  theme: NewspaperTheme,
  side: "left" | "right"
): Promise<HTMLCanvasElement | null> {
  if (typeof document === "undefined") return null;
  const width = Math.round(pageEl.offsetWidth);
  const height = Math.round(pageEl.offsetHeight);
  if (width <= 0 || height <= 0) return null;

  try {
    const [{ toCanvas }, tileImg] = await Promise.all([
      import("html-to-image"),
      loadPaperTile(),
    ]);

    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const scale = Math.min(1.5, 1180 / Math.max(width, 1));
    const inkCanvas = await toCanvas(pageEl, {
      width,
      height,
      pixelRatio: scale,
      skipFonts: true,
      cacheBust: false,
      style: {
        position: "relative",
        inset: "auto",
        left: "0",
        top: "0",
        right: "auto",
        bottom: "auto",
        margin: "0",
        transform: "none",
        visibility: "visible",
        opacity: "1",
        backgroundColor: "transparent",
      },
    });

    if (!inkCanvas.width || !inkCanvas.height) return null;

    const out = document.createElement("canvas");
    out.width = inkCanvas.width;
    out.height = inkCanvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;

    // 1. テーマ紙色の古紙ベース
    ctx.fillStyle = THEME_PAPER_TINT[theme] ?? "#ece7dc";
    ctx.fillRect(0, 0, out.width, out.height);

    // 2. 実写新聞繊維タイルを自然な濃度で合成
    if (tileImg) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      const pattern = ctx.createPattern(tileImg, "repeat");
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, out.width, out.height);
      }
      ctx.restore();
    }

    // 3. 中央折り目（ノド）側の自然な紙の陰影グラデーション
    const spineGrad =
      side === "left"
        ? ctx.createLinearGradient(
            out.width - out.width * 0.14,
            0,
            out.width,
            0
          )
        : ctx.createLinearGradient(0, 0, out.width * 0.14, 0);
    if (side === "left") {
      spineGrad.addColorStop(0, "rgba(32, 26, 18, 0)");
      spineGrad.addColorStop(1, "rgba(32, 26, 18, 0.14)");
    } else {
      spineGrad.addColorStop(0, "rgba(32, 26, 18, 0.14)");
      spineGrad.addColorStop(1, "rgba(32, 26, 18, 0)");
    }
    ctx.fillStyle = spineGrad;
    ctx.fillRect(0, 0, out.width, out.height);

    // 4. 実 DOM からキャプチャした活字・見出し・写真・罫線をそのまま重ねる
    ctx.drawImage(inkCanvas, 0, 0, out.width, out.height);

    // 5. 外縁の微細な紙端ライン
    ctx.strokeStyle = "rgba(42, 36, 28, 0.14)";
    ctx.lineWidth = Math.max(1, scale);
    ctx.strokeRect(0.5, 0.5, out.width - 1, out.height - 1);

    return out;
  } catch {
    return null;
  }
}
