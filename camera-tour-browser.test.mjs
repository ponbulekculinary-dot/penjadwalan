import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

test("live dashboard spotlight: tap real menu, use real controls, skip and replay", {timeout:60_000},async()=>{
  const origin=process.env.FRAME_TOUR_TEST_ORIGIN;
  const password=process.env.FRAME_TOUR_TEST_PASSWORD;
  assert.equal(origin,"http://localhost:3091");
  assert.ok(password);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true});
    const tour=page.getByRole("dialog").filter({has:page.getByRole("button",{name:"Lewati",exact:true})});
    const heading=(name)=>tour.getByRole("heading",{name,exact:true});
    const next=()=>tour.getByRole("button",{name:"Lanjut",exact:true}).click();
    const target=(id)=>page.locator(`[data-camera-guide="${id}"]`);
    async function login(name){
      await page.goto(origin);
      await page.getByLabel("Username",{exact:true}).fill(name);
      await page.getByLabel("Password",{exact:true}).fill(password);
      await page.getByRole("button",{name:"Masuk",exact:true}).click();
      await heading("Cek jadwal pelayananmu").waitFor();
    }
    async function fits(){
      const w=await page.evaluate(()=>document.documentElement.clientWidth);
      const sw=await page.evaluate(()=>document.documentElement.scrollWidth);
      assert.equal(sw,w,"Mobile page does not overflow horizontally");
      for(const x of [tour,tour.getByRole("button",{name:"Lewati"}),tour.getByRole("button",{name:/Lanjut|Selesai/})]){
        const box=await x.boundingBox();
        assert.ok(box&&box.x>=0&&box.x+box.width<=w+1,"Controls remain on screen");
      }
    }

    await login("AYU");
    await fits();
    await target("nav-personal").click();
    await heading("Lihat tugas dan posisimu").waitFor();
    assert.equal(await target("view-heading").innerText(),"Jadwal Saya");
    await next();
    await target("nav-availability").click();
    await heading("Pilih bulan pelayanan").waitFor();
    await target("availability-month").getByLabel("Bulan pelayanan").fill("2026-12");
    await next();
    await heading("Pilih jenis pengajuan").waitFor();
    await target("availability-kind").getByRole("radio",{name:/OFF satu bulan penuh/}).check();
    assert.equal(await target("availability-kind").getByRole("radio",{name:/OFF satu bulan penuh/}).isChecked(),true);
    await fits();
    if(process.env.TOUR_SCREENSHOT) await page.screenshot({path:process.env.TOUR_SCREENSHOT});
    await tour.getByRole("button",{name:"Kembali"}).click();
    await heading("Pilih bulan pelayanan").waitFor();
    await tour.getByRole("button",{name:"Lewati"}).click();
    await page.reload();
    await page.getByText("Memuat data…",{exact:true}).waitFor({state:"hidden"});
    assert.equal(await tour.isVisible(),false);
    await page.getByRole("button",{name:"Cara Pakai",exact:true}).click();
    await heading("Cek jadwal pelayananmu").waitFor();
    for(let i=0;i<6;i++)await next();
    await heading("Uang Kas Saya").waitFor();
    await tour.getByRole("button",{name:"Selesai"}).click();
    await page.getByRole("button",{name:"Keluar",exact:true}).click();
    await page.getByRole("heading",{name:"Selamat datang kembali"}).waitFor();
    await login("BOWO");
    for(let i=0;i<6;i++)await next();
    await heading("Kelola Uang Kas Anggota").waitFor();
    await fits();
  }finally{await browser.close();}
});
