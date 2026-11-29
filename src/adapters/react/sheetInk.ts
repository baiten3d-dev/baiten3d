import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";

export type SheetSurfaceKind = "newsprint" | "magazine";

export interface CaptureSheetOptions {
  readonly surface?: SheetSurfaceKind;
  readonly scrollTop?: number;
  readonly scrollLeft?: number;
}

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

async function waitForImages(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll("img"));
  if (imgs.length === 0) return;
  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            if (typeof img.decode === "function") {
              img
                .decode()
                .catch(() => {})
                .finally(resolve);
            } else {
              resolve();
            }
            return;
          }
          const done = () => {
            img.removeEventListener("load", done);
            img.removeEventListener("error", done);
            resolve();
          };
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          setTimeout(done, 1500);
        })
    )
  );
}

function drawSpineShading(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  side: "left" | "right",
  surface: SheetSurfaceKind
): void {
  const span = surface === "magazine" ? width * 0.12 : width * 0.14;
  const maxAlpha = surface === "magazine" ? 0.16 : 0.14;
  const rgb = surface === "magazine" ? "18, 18, 20" : "32, 26, 18";
  const spineGrad =
    side === "left"
      ? ctx.createLinearGradient(width - span, 0, width, 0)
      : ctx.createLinearGradient(0, 0, span, 0);
  if (side === "left") {
    spineGrad.addColorStop(0, `rgba(${rgb}, 0)`);
    spineGrad.addColorStop(0.7, `rgba(${rgb}, ${maxAlpha * 0.42})`);
    spineGrad.addColorStop(1, `rgba(${rgb}, ${maxAlpha})`);
  } else {
    spineGrad.addColorStop(0, `rgba(${rgb}, ${maxAlpha})`);
    spineGrad.addColorStop(0.3, `rgba(${rgb}, ${maxAlpha * 0.42})`);
    spineGrad.addColorStop(1, `rgba(${rgb}, 0)`);
  }
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, width, height);
}

function paintFullBleedDirect(
  pageEl: HTMLElement,
  width: number,
  height: number,
  scale: number,
  paperTint: string,
  side: "left" | "right"
): HTMLCanvasElement | null {
  const img = pageEl.querySelector<HTMLImageElement>(
    ".baiten-mag-sheet--full-bleed img"
  );
  if (!img?.complete || img.naturalWidth === 0) return null;

  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(width * scale));
  out.height = Math.max(1, Math.round(height * scale));
  const ctx = out.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = paperTint || "#fcfbf8";
  ctx.fillRect(0, 0, out.width, out.height);

  // object-fit: contain と完全一致する 1:1 描画
  const imgAspect = img.naturalWidth / img.naturalHeight;
  const boxAspect = out.width / out.height;
  let drawW = out.width;
  let drawH = out.height;
  let drawX = 0;
  let drawY = 0;
  if (imgAspect > boxAspect) {
    drawH = out.width / imgAspect;
    drawY = (out.height - drawH) / 2;
  } else {
    drawW = out.height * imgAspect;
    drawX = (out.width - drawW) / 2;
  }
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  // ノンブル表示をそのまま引き継ぐ
  const folioText = pageEl
    .querySelector(".baiten-mag-folio--bleed")
    ?.textContent?.trim();
  if (folioText) {
    const fontSize = Math.round(11 * scale);
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const metrics = ctx.measureText(folioText);
    const padX = Math.round(7 * scale);
    const padY = Math.round(3 * scale);
    const bw = metrics.width + padX * 2;
    const bh = fontSize + padY * 2;
    const bx =
      side === "left"
        ? Math.round(14 * scale)
        : out.width - bw - Math.round(14 * scale);
    const by = out.height - bh - Math.round(10 * scale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.84)";
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, bh / 2);
    ctx.fill();
    ctx.fillStyle = "#2c2a26";
    ctx.textBaseline = "middle";
    ctx.fillText(folioText, bx + padX, by + bh / 2);
  }

  drawSpineShading(ctx, out.width, out.height, side, "magazine");
  return out;
}

/**
 * Grimoire3D の pageInk 方式にならい、実ブラウザ上のページ DOM を
 * 実ピクセルのまま高精細キャンバスへ写し取る。
 *
 * - `surface === "newsprint"`: 新聞古紙繊維タイルを合成
 * - `surface === "magazine"`: 清潔なコート／上質紙ベース＋全画像デコード待ち＋
 *   全面画像ページ（漫画・写真集）は `<img>` から直接 1:1 描画して劣化と縮小を防ぐ
 * - ページ内スクロール位置がある場合は現在見えている範囲をそのまま転写
 */
export async function captureSheetCanvas(
  pageEl: HTMLElement,
  paperTint: string,
  side: "left" | "right",
  options: CaptureSheetOptions = {}
): Promise<HTMLCanvasElement | null> {
  if (typeof document === "undefined") return null;
  const surface: SheetSurfaceKind = options.surface ?? "newsprint";
  const width = Math.round(pageEl.offsetWidth);
  const height = Math.round(pageEl.offsetHeight);
  if (width <= 0 || height <= 0) return null;

  try {
    await waitForImages(pageEl);
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const scale = Math.min(1.5, 1180 / Math.max(width, 1));

    // 全面1画像ページ（漫画・写真集）は html-to-image を経由せず直接高精細描画
    if (
      surface === "magazine" &&
      pageEl.querySelector(".baiten-mag-sheet--full-bleed")
    ) {
      const direct = paintFullBleedDirect(
        pageEl,
        width,
        height,
        scale,
        paperTint,
        side
      );
      if (direct) return direct;
    }

    const [{ toCanvas }, tileImg] = await Promise.all([
      import("html-to-image"),
      surface === "newsprint" ? loadPaperTile() : Promise.resolve(null),
    ]);

    // ページ内スクロール位置をキャプチャに反映し、めくり面にはブラウザのスクロールバーを写り込ませない
    const scrollHost = pageEl.querySelector<HTMLElement>(
      ".baiten-mag-page-scroll, .baiten-mag-scroll"
    );
    const scrollInner = scrollHost?.firstElementChild as HTMLElement | null;
    const savedTransform = scrollInner?.style.transform ?? "";
    const savedOverflow = scrollHost?.style.overflow ?? "";
    const effectiveTop = options.scrollTop ?? scrollHost?.scrollTop ?? 0;
    const effectiveLeft = options.scrollLeft ?? scrollHost?.scrollLeft ?? 0;
    if (scrollHost) {
      scrollHost.style.overflow = "hidden";
    }
    if (scrollInner && (effectiveTop !== 0 || effectiveLeft !== 0)) {
      scrollInner.style.transform = `translate3d(${-effectiveLeft}px, ${-effectiveTop}px, 0)`;
    }

    let inkCanvas: HTMLCanvasElement;
    try {
      inkCanvas = await toCanvas(pageEl, {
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
          width: `${width}px`,
          height: `${height}px`,
          margin: "0",
          transform: "none",
          visibility: "visible",
          opacity: "1",
          backgroundColor: "transparent",
        },
      });
    } finally {
      if (scrollHost) {
        scrollHost.style.overflow = savedOverflow;
      }
      if (scrollInner && (effectiveTop !== 0 || effectiveLeft !== 0)) {
        scrollInner.style.transform = savedTransform;
      }
    }

    if (!inkCanvas.width || !inkCanvas.height) return null;

    const out = document.createElement("canvas");
    out.width = inkCanvas.width;
    out.height = inkCanvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;

    // 1. 紙色のベース（新聞＝古紙色 / 雑誌＝清潔な白・上質紙色）
    ctx.fillStyle =
      paperTint || (surface === "magazine" ? "#faf9f6" : "#ece7dc");
    ctx.fillRect(0, 0, out.width, out.height);

    // 2. 新聞のみ古紙繊維タイルを合成（雑誌・漫画には絶対に載せない）
    if (surface === "newsprint" && tileImg) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      const pattern = ctx.createPattern(tileImg, "repeat");
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, out.width, out.height);
      }
      ctx.restore();
    }

    // 3. 実 DOM からキャプチャした活字・見出し・写真・罫線をそのまま重ねる
    ctx.drawImage(inkCanvas, 0, 0, out.width, out.height);

    // 4. 中央折り目（ノド）側の自然な紙の陰影グラデーション
    drawSpineShading(ctx, out.width, out.height, side, surface);

    // 5. 外縁の微細な紙端ライン
    ctx.strokeStyle =
      surface === "magazine"
        ? "rgba(28, 28, 32, 0.1)"
        : "rgba(42, 36, 28, 0.14)";
    ctx.lineWidth = Math.max(1, scale);
    ctx.strokeRect(0.5, 0.5, out.width - 1, out.height - 1);

    return out;
  } catch {
    return null;
  }
}
