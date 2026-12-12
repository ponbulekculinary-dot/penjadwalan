import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

test("real app: first-login tour, skip, replay, finish and account separation", { timeout: 60_000 }, async () => {
  const origin = process.env.FRAME_TOUR_TEST_ORIGIN;
  const password = process.env.FRAME_TOUR_TEST_PASSWORD;
  if (origin !== "http://localhost:3091" || !password)
    throw Error("Use the isolated local fixture launcher: npm run test:tour:browser");
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true });
    const tour = page.getByRole("dialog").filter({
      has: page.getByRole("button", { name: "Lewati", exact: true }),
    });
    async function checkSlide() {
      const viewport = await page.evaluate(() => ({
        width: window.visualViewport.width, height: window.visualViewport.height,
        documentWidth: document.documentElement.scrollWidth,
      }));
      assert.equal(viewport.documentWidth, viewport.width, "App must not horizontally overflow");
      for (const role of [
        tour, tour.getByRole("img"),
        tour.getByRole("button", { name: "Lewati" }),
        tour.getByRole("button", { name: /Lanjut|Selesai/ }),
      ]) {
        const box = await role.boundingBox();
        assert.ok(box && box.x >= -1 && box.x + box.width <= viewport.width + 1, "Slides and controls fit horizontally");
        assert.ok(box.y >= -1 && box.y + box.height <= viewport.height + 1, "Slides and controls fit vertically");
      }
    }
    async function login(name) {
      await page.goto(origin);
      await page.getByLabel("Username", { exact: true }).fill(name);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Masuk", exact: true }).click();
      await tour.getByRole("heading", { name: "Selamat datang!" }).waitFor();
    }
    await page.addInitScript(() => {
      localStorage.setItem("frame-camera-tour:v1:AYU", "seen");
    });
    await login("AYU");
    await checkSlide();
    if (process.env.TOUR_SCREENSHOT) await page.screenshot({ path: process.env.TOUR_SCREENSHOT });

    await tour.getByRole("button", { name: "Lewati" }).click();
    await tour.waitFor({ state: "hidden" });
    await page.reload();
    await page.getByText("Memuat data…", { exact: true }).waitFor({ state: "hidden" });
    assert.equal(await tour.isVisible(), false);
    await page.getByRole("button", { name: "Cara Pakai", exact: true }).click();
    await tour.getByRole("heading", { name: "Selamat datang!" }).waitFor();
    await tour.getByRole("button", { name: "Lanjut" }).click();
    await tour.getByRole("heading", { name: "Cek jadwal pelayananmu" }).waitFor();
    await tour.getByRole("button", { name: "Kembali" }).click();
    await tour.getByRole("heading", { name: "Selamat datang!" }).waitFor();
    for (let i = 0; i < 3; i++) await tour.getByRole("button", { name: "Lanjut" }).click();
    await tour.getByRole("heading", { name: "Cek status uang kas" }).waitFor();
    await tour.getByRole("button", { name: "Selesai" }).click();
    await tour.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Keluar", exact: true }).click();
    await page.getByRole("heading", { name: "Selamat datang kembali" }).waitFor();
    await login("BOWO");
    for (let i = 0; i < 3; i++) await tour.getByRole("button", { name: "Lanjut" }).click();
    await tour.getByRole("heading", { name: "Perbarui pembayaran kas anggota" }).waitFor();
    await checkSlide();
    assert.match(await tour.getByRole("img").getAttribute("aria-label"), /Cari anggota/);
    await page.setViewportSize({ width: 390, height: 844 });
    await checkSlide();
    await page.setViewportSize({ width: 1024, height: 768 });
    await checkSlide();
  } finally {
    await browser.close();
  }
});
