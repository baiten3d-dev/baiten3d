import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { chromium } from "playwright-core";
import { serveStaticSite } from "../../dist/adapters/static/index.js";

// 短い段落で行数を固定し、標準なら収まり「大」で続きが出る見開きを作る。
test("縦書きのコラムを左端の一行から末尾の句点まで読む", async (t) => {
  const projectDir = await mkdtemp(join(tmpdir(), "baiten-vertical-"));
  t.after(() => rm(projectDir, { recursive: true, force: true }));
  const dir = join(projectDir, "articles", "weekly");
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "index.md"),
    "---\ntitle: 週刊誌\nformat: magazine\nwritingMode: vertical-rl\nreadingDirection: rtl\n---\n"
  );
  for (const title of ["朝", "夕"]) {
    await writeFile(
      join(dir, `${title}.md`),
      `---\ntitle: ${title}の車窓\npublishedAt: "2026-12-01"\n---\n${"次の駅へ。\n\n".repeat(15)}終点に着いた。`
    );
  }
  const server = await serveStaticSite({
    projectDir,
    runtimeDistDir: resolve("dist/site"),
    port: 0,
    watchFiles: false,
  });
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  page.setDefaultTimeout(4000);
  await page.route("**/*", (route) =>
    route.request().url().startsWith(server.url)
      ? route.continue()
      : route.abort()
  );
  await page.goto(`${server.url}weekly/?p=1`);
  const right = page.locator('[data-page="1"]');
  const text = right.locator(".baiten-mag-scroll");
  const hint = right.locator(".baiten-mag-scroll-hint");
  const size = async (name) => {
    await page.mouse.move(320, 4);
    await page.getByRole("button", { name, exact: true }).click();
  };
  await size("大");
  await page.reload();
  await text.waitFor();
  assert.ok(await text.evaluate((el) => el.scrollWidth > el.clientWidth));
  assert.equal(
    await text.evaluate(
      (el) => getComputedStyle(el.parentElement, "::after").backgroundImage
    ),
    "none",
    "左端の一行にぼかしを重ねない"
  );
  const expectArrowInMargin = async () => {
    await hint.waitFor();
    const visibleRatio = await hint.evaluate(
      (element) =>
        new Promise((resolve) => {
          const observer = new IntersectionObserver(([entry]) => {
            observer.disconnect();
            resolve(entry.intersectionRatio);
          });
          observer.observe(element);
        })
    );
    assert.ok(visibleRatio > 0.95, "左の余白で矢印が切れずに見える");
    const arrow = await hint.boundingBox();
    assert.ok(arrow.x + arrow.width <= (await text.boundingBox()).x);
  };
  await expectArrowInMargin();
  await text.hover();
  await page.mouse.wheel(0, 15);
  await page.waitForFunction(
    () =>
      document.querySelector('[data-page="1"] .baiten-mag-scroll').scrollLeft <
      0
  );
  await expectArrowInMargin();
  assert.equal(
    await page
      .locator('[data-page="2"] .baiten-mag-scroll')
      .evaluate((el) => el.scrollLeft),
    0
  );

  await size("標準");
  await hint.waitFor({ state: "hidden" });
  assert.ok(await text.evaluate((el) => el.scrollWidth === el.clientWidth));
  await size("大");
  await expectArrowInMargin();
  await text.hover();
  await page.mouse.wheel(0, 1000);
  await hint.waitFor({ state: "hidden" });
  const last = text.getByText("終点に着いた。");
  assert.ok((await last.boundingBox()).x >= (await text.boundingBox()).x);
  await page.mouse.wheel(0, -20);
  await expectArrowInMargin();
});
