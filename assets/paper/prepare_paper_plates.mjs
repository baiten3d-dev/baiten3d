/**
 * 実写の白紙新聞プレート（白背景）から透過WebP用のクリーンなPNGと
 * シームレス古紙繊維タイルを切り出すスクリプト（Headless Chrome Canvas2D利用）。
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const spreadSrc =
  "/Users/m-horikawa/.gemini/antigravity/brain/e0875ba7-1906-4aa9-9036-0b96967856f9/blank_japanese_broadsheet_spread_1795847997749.jpg";
const mobileSrc =
  "/Users/m-horikawa/.gemini/antigravity/brain/e0875ba7-1906-4aa9-9036-0b96967856f9/blank_japanese_newspaper_stack_1795847997530.jpg";
const outDir = resolve("/tmp/baiten-paper-plates");

async function main() {
  const { mkdirSync } = await import("node:fs");
  mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  const page = await browser.newPage();

  const fs = await import("node:fs");
  const spreadB64 = fs.readFileSync(spreadSrc).toString("base64");
  const mobileB64 = fs.readFileSync(mobileSrc).toString("base64");

  const results = await page.evaluate(
    async ({ spreadB64, mobileB64 }) => {
      async function loadImg(b64) {
        return new Promise((resolveImg, rejectImg) => {
          const img = new Image();
          img.onload = () => resolveImg(img);
          img.onerror = rejectImg;
          img.src = `data:image/jpeg;base64,${b64}`;
        });
      }

      /**
       * 白スタジオ背景をフラッドフィルで検出し、背景は透明・ソフトな接地影は半透明黒へ変換しつつ
       * 紙面内部（明るい白紙部分）は一切抜かない高品質アルファマッティング。
       */
      function matteWhiteBg(img, targetW, targetH, cropBox = null) {
        const c = document.createElement("canvas");
        c.width = targetW;
        c.height = targetH;
        const ctx = c.getContext("2d");
        if (cropBox) {
          ctx.drawImage(
            img,
            cropBox.x,
            cropBox.y,
            cropBox.w,
            cropBox.h,
            0,
            0,
            targetW,
            targetH
          );
        } else {
          ctx.drawImage(img, 0, 0, targetW, targetH);
        }

        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        const d = imgData.data;
        const w = targetW;
        const h = targetH;

        // 四隅の平均背景輝度を取得
        const corners = [
          0,
          (w - 1) * 4,
          (h - 1) * w * 4,
          ((h - 1) * w + (w - 1)) * 4,
        ];
        let bgLum = 0;
        for (const off of corners) {
          bgLum += (d[off] + d[off + 1] + d[off + 2]) / 3;
        }
        bgLum /= corners.length;

        // 外周から BFS フラッドフィル：背景白＋背景上の無彩色ソフトシャドウを辿る
        // 紙は暖色（R - B > 6）かつ内部にあるので、背景領域（無彩色かつ明るい、またはエッジ影）だけ抜く
        const visited = new Uint8Array(w * h);
        const isBg = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        function push(x, y) {
          const idx = y * w + x;
          if (visited[idx]) return;
          visited[idx] = 1;
          queue[tail++] = idx;
        }

        for (let x = 0; x < w; x++) {
          push(x, 0);
          push(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          push(0, y);
          push(w - 1, y);
        }

        const safeTop = h > w ? 0.22 : 0.11;
        const safeBottom = h > w ? 0.78 : 0.89;
        const safeLeft = h > w ? 0.18 : 0.14;
        const safeRight = h > w ? 0.82 : 0.86;

        while (head < tail) {
          const idx = queue[head++];
          const x = idx % w;
          const y = (idx - x) / w;
          // 紙面の内側安全域（中央領域の強いハイライト）は絶対に透過させない
          if (
            x > w * safeLeft &&
            x < w * safeRight &&
            y > h * safeTop &&
            y < h * safeBottom
          ) {
            continue;
          }
          const o = idx * 4;
          const r = d[o];
          const g = d[o + 1];
          const b = d[o + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);

          // 純白スタジオ背景のみ透過（暖色の新聞紙は除外）
          const looksLikeStudioBg = lum > bgLum - 11 && chroma < 7 && r - b < 6;
          if (!looksLikeStudioBg) continue;

          isBg[idx] = 1;
          if (x > 0) push(x - 1, y);
          if (x + 1 < w) push(x + 1, y);
          if (y > 0) push(x, y - 1);
          if (y + 1 < h) push(x, y + 1);
        }

        // 背景に隣接するソフトな無彩色シャドウを 8px 分だけ半透明シャドウに変換
        const shadowDist = new Uint8Array(w * h);
        const sQueue = new Int32Array(w * h);
        let sHead = 0;
        let sTail = 0;
        for (let i = 0; i < w * h; i++) {
          if (isBg[i]) {
            d[i * 4 + 3] = 0;
            shadowDist[i] = 1;
            sQueue[sTail++] = i;
          }
        }

        while (sHead < sTail) {
          const idx = sQueue[sHead++];
          const dist = shadowDist[idx];
          if (dist > 14) continue;
          const x = idx % w;
          const y = (idx - x) / w;
          const neighbors = [
            x > 0 ? idx - 1 : -1,
            x + 1 < w ? idx + 1 : -1,
            y > 0 ? idx - w : -1,
            y + 1 < h ? idx + w : -1,
          ];
          for (const n of neighbors) {
            if (n < 0 || shadowDist[n]) continue;
            const o = n * 4;
            const r = d[o];
            const g = d[o + 1];
            const b = d[o + 2];
            const chroma = Math.max(r, g, b) - Math.min(r, g, b);
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            // 無彩色の外周ソフトドロップシャドウのみアルファ化（暖色の紙面本体は絶対保護）
            if (chroma < 9 && lum > 155) {
              shadowDist[n] = dist + 1;
              sQueue[sTail++] = n;
              const shadowStrength = Math.max(
                0,
                Math.min(1, (bgLum - lum) / 110)
              );
              d[o] = 24;
              d[o + 1] = 20;
              d[o + 2] = 16;
              d[o + 3] = Math.round(shadowStrength * 165);
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        // 非透明ピクセルのバウンディングボックスでタイトにトリミング
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 18) {
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
        const pad = 6;
        minX = Math.max(0, minX - pad);
        minY = Math.max(0, minY - pad);
        maxX = Math.min(w - 1, maxX + pad);
        maxY = Math.min(h - 1, maxY + pad);

        const out = document.createElement("canvas");
        out.width = maxX - minX + 1;
        out.height = maxY - minY + 1;
        out
          .getContext("2d")
          .drawImage(
            c,
            minX,
            minY,
            out.width,
            out.height,
            0,
            0,
            out.width,
            out.height
          );
        return out.toDataURL("image/png").split(",")[1];
      }

      /**
       * 実写見開き紙面のフラットな領域から照明ムラをハイパス除去し、
       * 継ぎ目ゼロのシームレス古紙繊維タイル 512x512 を生成する。
       */
      function makeSeamlessNewsprintTile(img) {
        const sx = Math.round(img.width * 0.57);
        const sy = Math.round(img.height * 0.56);
        const sw = Math.round(img.width * 0.25);
        const sh = Math.round(img.height * 0.30);

        const size = 512;
        const raw = document.createElement("canvas");
        raw.width = size;
        raw.height = size;
        const rctx = raw.getContext("2d");
        rctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);

        // 照明ムラ（低周波成分）をぼかしで抽出して平坦化
        const blur = document.createElement("canvas");
        blur.width = size;
        blur.height = size;
        const bctx = blur.getContext("2d");
        bctx.filter = "blur(26px)";
        bctx.drawImage(raw, 0, 0);

        const rawData = rctx.getImageData(0, 0, size, size);
        const blurData = bctx.getImageData(0, 0, size, size);
        const rd = rawData.data;
        const bd = blurData.data;
        const target = [234, 229, 218];

        for (let i = 0; i < rd.length; i += 4) {
          for (let c = 0; c < 3; c++) {
            const detail = rd[i + c] - bd[i + c];
            rd[i + c] = Math.max(0, Math.min(255, Math.round(target[c] + detail * 1.18)));
          }
          rd[i + 3] = 255;
        }
        rctx.putImageData(rawData, 0, 0);

        // 半分シフトして境界をソフトアルファクロスフェード（ミラー模様を出さずにシームレス化）
        const tile = document.createElement("canvas");
        tile.width = size;
        tile.height = size;
        const tctx = tile.getContext("2d");
        const td = tctx.createImageData(size, size);
        const out = td.data;
        const half = size / 2;

        for (let y = 0; y < size; y++) {
          const wy = 0.5 - 0.5 * Math.cos((2 * Math.PI * y) / size);
          for (let x = 0; x < size; x++) {
            const wx = 0.5 - 0.5 * Math.cos((2 * Math.PI * x) / size);
            const w1 = wx * wy;
            const x2 = (x + half) % size;
            const y2 = (y + half) % size;
            const i1 = (y * size + x) * 4;
            const i2 = (y2 * size + x2) * 4;
            for (let c = 0; c < 3; c++) {
              out[i1 + c] = Math.round(rd[i1 + c] * w1 + rd[i2 + c] * (1 - w1));
            }
            out[i1 + 3] = 255;
          }
        }
        tctx.putImageData(td, 0, 0);

        return tile.toDataURL("image/png").split(",")[1];
      }

      const spreadImg = await loadImg(spreadB64);
      const mobileImg = await loadImg(mobileB64);

      const spreadPng = matteWhiteBg(spreadImg, 1600, 900);
      const mobilePng = matteWhiteBg(mobileImg, 780, 1386);
      const tilePng = makeSeamlessNewsprintTile(spreadImg);

      return { spreadPng, mobilePng, tilePng };
    },
    { spreadB64, mobileB64 }
  );

  writeFileSync(
    resolve(outDir, "spread-newsprint-blank.png"),
    Buffer.from(results.spreadPng, "base64")
  );
  writeFileSync(
    resolve(outDir, "mobile-sheet-blank.png"),
    Buffer.from(results.mobilePng, "base64")
  );
  writeFileSync(
    resolve(outDir, "newsprint-grain-tile.png"),
    Buffer.from(results.tilePng, "base64")
  );

  await browser.close();
  console.log("Prepared paper plates in", outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
