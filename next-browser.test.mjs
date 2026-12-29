import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
test("Next/Auth.js/PostgreSQL real flow: RBAC, locks, swap, rotation, approval, private PK and cash", async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
    }),
    p = await context.newPage(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const out = "/workspace/design/next-migration";
  mkdirSync(out, { recursive: true });
  const password = process.env.FRAME_TEST_PASSWORD;
  if (!password) throw Error("Set local fixture password");
  const login = async (name, loginPassword = password) => {
    await p.goto("http://localhost:3000");
    await p.getByLabel("Username", { exact: true }).fill(name);
    await p.getByLabel("Password", { exact: true }).fill(loginPassword);
    await p.getByRole("button", { name: "Masuk", exact: true }).click();
    await p.getByRole("heading", { name: "Beranda 👋" }).waitFor();
    await p
      .getByText("Memuat data…", { exact: true })
      .waitFor({ state: "hidden" });
    const guide = p.getByRole("dialog", { name: "Selamat datang!" });
    await guide.waitFor({ timeout: 1_000 }).catch(() => {});
    if (await guide.isVisible())
      await guide.getByRole("button", { name: "Lewati" }).click();
  };
  const logout = async () => {
    await p.getByRole("button", { name: "Keluar", exact: true }).click();
    await p.getByRole("heading", { name: "Selamat datang kembali" }).waitFor();
  };
  const call = async (path, data) =>
    p.evaluate(
      async ({ path, data }) => {
        const r = await fetch("/api/" + path, {
          method: data === undefined ? "GET" : "POST",
          headers:
            data === undefined ? {} : { "Content-Type": "application/json" },
          body: data === undefined ? undefined : JSON.stringify(data),
        });
        return { status: r.status, body: await r.json() };
      },
      { path, data },
    );
  const month = "2026-11";
  const get = async () => (await call("schedule?month=" + month)).body;
  const act = async (action, extra = {}) => {
    const s = await get();
    return call("schedule/" + action, {
      month,
      revision: s.revision,
      availabilityRevision: s.availabilityRevision,
      ...extra,
    });
  };
  try {
    await p.goto("http://localhost:3000");
    await p.screenshot({
      path: out + "/login.png",
      fullPage: true,
      caret: "initial",
    });
    assert.equal((await call("state")).status, 401);
    await p.getByLabel("Username", { exact: true }).fill("AYU");
    await p.getByLabel("Password", { exact: true }).fill("wrong-password");
    await p.getByRole("button", { name: "Masuk", exact: true }).click();
    await p
      .getByRole("alert")
      .filter({ hasText: "Username atau password" })
      .waitFor();
    await login("AYU");
    assert.equal((await call("health")).body.ready, true);
    assert.equal(
      (
        await call("leave-dates", {
          dates: ["2026-11-15", "2026-11-22"],
          note: "Local fixture leave",
        })
      ).status,
      201,
    );
    assert.equal((await call("generation-members")).status, 403);
    assert.equal(
      (await call("dues", { member: "EMEN", periods: ["2026-09"] })).status,
      403,
    );
    assert.equal((await act("generate")).status, 403);
    await p
      .getByRole("button", { name: "Ketersediaan & Izin", exact: true })
      .click();
    await p.screenshot({ path: out + "/availability.png", fullPage: true });
    await p
      .getByRole("combobox", { name: "Jenis Pengajuan", exact: true })
      .selectOption("day");
    await p.getByLabel("Bulan", { exact: true }).fill("2026-12");
    await p
      .getByRole("checkbox", { name: "Minggu ke-2 · 13 Des 2026" })
      .check();
    await p
      .getByRole("button", { name: "Simpan Pengajuan", exact: true })
      .click();
    await p
      .getByRole("status")
      .filter({ hasText: "Seluruh tanggal izin tersimpan" })
      .waitFor();
    assert.ok(
      (await call("state")).body.leaves.some((x) => x.day === "2026-12-13"),
    );
    await p.screenshot({ path: out + "/availability.png", fullPage: true });
    await logout();
    await login("EMEN");
    assert.equal(
      (await call("generation-members", { member: "AGUS", active: false }))
        .status,
      200,
    );
    const generated = await act("generate");
    assert.equal(generated.status, 200, JSON.stringify(generated.body));
    let s = await get();
    assert.ok(s.draft.every((x) => x.member !== "AGUS"));
    assert.equal(
      (await call("availability", { kind: "day", date: "2026-11-29" })).status,
      409,
    );
    assert.equal(
      (await call("leave-dates", { dates: ["2026-11-29", "2026-12-06"] }))
        .status,
      409,
    );
    assert.equal(
      (await call("availability", { kind: "day", date: "2026-12-06" })).status,
      201,
    );
    assert.equal(
      (
        await call("exchanges", {
          date: "2026-11-29",
          note: "Agreed fixture exchange",
        })
      ).status,
      410,
    );
    await p.getByRole("button", { name: "Muat ulang", exact: true }).click();
    await p.getByText("Memuat data…", { exact: true }).waitFor({ state: "hidden" });
    await p.getByRole("button", { name: "Generate Jadwal", exact: true }).click();
    await p.getByLabel("Instruksi tambahan (opsional)").fill("EMEN hanya MOI");
    await p.getByRole("button", { name: "Lihat Preview · belum disimpan", exact: true }).click();
    await p.getByText("Instruksi yang diterapkan", { exact: true }).waitFor();
    assert.equal((await get()).revision, s.revision);
    await p.getByRole("button", { name: "Batal", exact: true }).click();
    await p.getByRole("button", { name: "Muat ulang", exact: true }).click();
    await p
      .getByText("Memuat data…", { exact: true })
      .waitFor({ state: "hidden" });
    await p.screenshot({ path: out + "/emen-schedule.png", fullPage: true });
    assert.equal((await act("submit")).status, 200);
    assert.equal((await act("approve")).status, 403);
    await logout();
    await login("EVAN");
    s = await get();
    // Evan can open the dedicated PK recap while the selected month is still a draft.
    await p.getByRole("button",{name:"Rekap PK",exact:true}).click();
    await p.getByRole("table",{name:"Total PK seluruh anggota"}).waitFor();
    assert.equal(await p.getByLabel("Versi rekap PK").inputValue(),"draft");
    assert.ok(await p.getByText("Estimasi PK draft · belum resmi").isVisible());
    assert.equal(
      (await act("assign", { index: 0, member: s.draft[0].member })).status,
      200,
    );
    assert.equal((await act("approve")).status, 200);
    const official = (await get()).published;
    await p
      .getByRole("button", { name: "Jadwal Seluruh Tim", exact: true })
      .click();
    await p.getByRole("button", { name: "Muat ulang", exact: true }).click();
    await p
      .getByText("Memuat data…", { exact: true })
      .waitFor({ state: "hidden" });
    await p.screenshot({ path: out + "/evan-recap.png", fullPage: true });
    await logout();
    await login("EMEN");
    assert.equal((await act("revise")).status, 200);
    s = await get();
    const engine = await import("./schedule-view.js");
    let pair;
    outer: for (let a = 0; a < s.draft.length; a++)
      for (let b = a + 1; b < s.draft.length; b++) {
        try {
          engine.swapAssignments(s.draft, a, b, s.availability);
          pair = { index: a, targetIndex: b };
          break outer;
        } catch {}
      }
    assert.ok(pair);
    assert.equal((await act("swap", pair)).status, 200);
    let indices;
    s = await get();
    outer: for (let a = 0; a < s.draft.length; a++)
      for (let b = a + 1; b < s.draft.length; b++)
        for (let c = b + 1; c < s.draft.length; c++) {
          try {
            engine.rotateAssignments(s.draft, [a, b, c], s.availability);
            indices = [a, b, c];
            break outer;
          } catch {}
        }
    assert.ok(indices);
    assert.equal((await act("rotate", { indices })).status, 200);
    assert.deepEqual((await get()).published, official);
    await act("submit");
    await logout();
    await login("EVAN");
    await p
      .getByRole("button", { name: "Approve Jadwal", exact: true })
      .click();
    await p.getByRole("button", { name: "Muat ulang", exact: true }).click();
    await p
      .getByText("Memuat data…", { exact: true })
      .waitFor({ state: "hidden" });
    await p.screenshot({ path: out + "/evan-approval.png", fullPage: true });
    assert.equal((await act("reject", { note: "Fixture review" })).status, 200);
    assert.deepEqual((await get()).published, official);
    await logout();
    await login("EMEN");
    await act("submit");
    await logout();
    await login("EVAN");
    await act("approve");
    const final = await get();
    for (const [name, total] of Object.entries(final.totals))
      assert.equal(
        total,
        final.published
          .filter((x) => x.member === name)
          .reduce((n, x) => n + (x.role === "SWITCHER" ? 200000 : 150000), 0),
      );
    await logout();
    await login("BOWO");
    assert.equal(
      (await call("dues", { member: "AYU", periods: ["2026-08", "2026-09"] }))
        .status,
      200,
    );
    assert.equal((await get()).totals, null);
    assert.equal((await act("approve")).status, 403);
    await p
      .getByRole("button", { name: "Kelola Uang Kas Anggota", exact: true })
      .click();
    await p.getByRole("button", { name: "Muat ulang", exact: true }).click();
    await p
      .getByText("Memuat data…", { exact: true })
      .waitFor({ state: "hidden" });
    await p.screenshot({ path: out + "/bowo-cash.png", fullPage: true });
    await logout();
    await login("AYU");
    await p.getByRole("dialog", { name: "Pengingat Uang Kas" }).waitFor();
    assert.match(await p.getByRole("dialog").innerText(), /2 bulan/);
    await p.screenshot({ path: out + "/cash-reminder.png", fullPage: true });
    await p.getByRole("button", { name: "Mengerti", exact: true }).click();
    const own = await get();
    assert.equal(own.totals, null);
    assert.ok(
      own.published.every((x) => x.member === "AYU" && !("amount" in x)),
    );
    assert.ok(
      (await call("dues")).body.records.every((x) => x.member === "AYU"),
    );
    await p.getByRole("button", { name: "Jadwal Saya", exact: true }).click();
    assert.ok(!(await p.locator("table").innerText()).includes("Rp"));
    await p.screenshot({
      path: out + "/personal-schedule.png",
      fullPage: true,
    });
    await p.reload();
    await p
      .getByText("Memuat data…", { exact: true })
      .waitFor({ state: "hidden" });
    assert.equal(
      (await call("dues")).body.records.filter((x) => x.status === "unpaid")
        .length,
      2,
    );
    assert.equal(
      await p.getByRole("dialog", { name: "Pengingat Uang Kas" }).count(),
      0,
    );
    await p.setViewportSize({ width: 375, height: 900 });
    await p
      .getByRole("button", { name: "Ketersediaan & Izin", exact: true })
      .click();
    await p.screenshot({ path: out + "/mobile.png", fullPage: true });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    const cookie = (await context.cookies())
      .map((x) => x.name + "=" + x.value)
      .join("; ");
    const csrf = await fetch("http://localhost:3000/api/dues", {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: "https://untrusted.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ member: "AYU", periods: [] }),
    });
    assert.equal(csrf.status, 403);
    assert.equal(
      (
        await call("password", {
          current: password,
          next: password + "Changed",
        })
      ).status,
      200,
    );
    await logout();
    await login("AYU", password + "Changed");
    if (await p.getByRole("dialog", { name: "Pengingat Uang Kas" }).count())
      await p.getByRole("button", { name: "Mengerti", exact: true }).click();
    assert.equal(
      (
        await call("password", {
          current: password + "Changed",
          next: password,
        })
      ).status,
      200,
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
