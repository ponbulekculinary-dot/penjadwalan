"use client";
import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

async function recovery(action: string, fields: Record<string, string>) {
  const response = await fetch("/api/recovery", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...fields }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Proses belum berhasil. Coba lagi.");
  return data as { message: string; verified?: boolean };
}

export function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState(""), [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false), [busy, setBusy] = useState(false);
  return <form className="w-full max-w-sm space-y-5" onSubmit={async e => {
    e.preventDefault(); setBusy(true); setMessage(""); setFailed(false);
    try { const data = await recovery("forgot", { email }); setMessage(data.message); }
    catch (e) { setFailed(true); setMessage(e instanceof Error ? e.message : "Coba lagi."); }
    finally { setBusy(false); }
  }}>
    <p className="text-sm text-slate-500">Tim kamera Tamsir × MOI</p>
    <h2 className="text-3xl font-bold">Lupa password?</h2>
    <p className="text-slate-500">Masukkan email yang sudah kamu daftarkan di menu Akun. Kami akan mengirim password sementara ke email tersebut.</p>
    <label className="block space-y-2">Email<Input type="email" autoComplete="email" required maxLength={254} placeholder="nama@email.com" value={email} onChange={e => setEmail(e.target.value)} /></label>
    {message && <p role="status" className={`rounded-xl p-3 text-sm ${failed ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-900"}`}>{message}</p>}
    <Button className="w-full" disabled={busy}>{busy ? "Mengirim permintaan…" : "Kirim Password Sementara"}</Button>
    <button type="button" className="w-full text-sm font-semibold text-blue-700" onClick={onBack}>Kembali ke login</button>
  </form>;
}

export function RecoveryEmailForm() {
  const [enabled, setEnabled] = useState<boolean | null>(null), [registered, setRegistered] = useState<string | null>(null),
    [email, setEmail] = useState(""), [current, setCurrent] = useState(""),
    [code, setCode] = useState(""), [stage, setStage] = useState<"register" | "verify">("register"),
    [message, setMessage] = useState(""), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { let live = true;
    fetch("/api/recovery", { cache: "no-store" }).then(async r => {
      if (!r.ok) throw new Error();
      const data = await r.json();
      if (live) { setEnabled(data.enabled); setRegistered(data.email); }
    }).catch(() => { if (live) { setEnabled(false); setMessage("Status email belum bisa dimuat. Coba buka menu Akun lagi."); } });
    return () => { live = false; };
  }, []);
  return <section className="border-t border-slate-200 mt-8 pt-6">
    <h2 className="text-lg font-bold">Email Pemulihan</h2>
    <p className="mt-2 text-sm text-slate-600">Daftarkan dan verifikasi email pribadi sekali saja. Email ini akan digunakan jika kamu lupa password.</p>
    {registered && <p className="mt-3 break-all rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">✓ Email terverifikasi: {registered}</p>}
    {enabled === null ? <p className="mt-3 text-sm text-slate-500">Memuat…</p> : !enabled ? <p className="mt-3 text-sm text-amber-800">Pengiriman email belum tersedia. Untuk reset, hubungi pengurus.</p> :
      <form className="mt-4 space-y-4" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setMessage(""); setFailed(false);
        try {
          if (stage === "register") {
            const data = await recovery("register", { email, current });
            setCurrent(""); setMessage(data.message);
            if (data.verified) setRegistered(email.trim().toLowerCase()); else setStage("verify");
          } else {
            const data = await recovery("verify", { code });
            setRegistered(email.trim().toLowerCase()); setStage("register"); setCode(""); setEmail(""); setMessage(data.message);
          }
        } catch (e) { setFailed(true); setMessage(e instanceof Error ? e.message : "Coba lagi."); }
        finally { setBusy(false); }
      }}>
        {stage === "register" ? <>
          <label className="block space-y-2 text-sm">{registered ? "Email baru" : "Email pribadi"}<Input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label className="block space-y-2 text-sm">Password saat ini<Input type="password" required autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} /></label>
          <Button disabled={busy}>{busy ? "Mengirim…" : "Kirim Kode Verifikasi"}</Button>
        </> : <>
          <p className="text-sm text-slate-600">Cek email <strong className="break-all">{email}</strong> (termasuk folder spam). Salin kode yang diterima, berlaku 15 menit.</p>
          <label className="block space-y-2 text-sm">Kode verifikasi<Input value={code} required maxLength={24} autoComplete="one-time-code" onChange={e => setCode(e.target.value)} /></label>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy}>{busy ? "Memeriksa…" : "Verifikasi Email"}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setStage("register"); setCode(""); }}>Kirim ulang / ubah email</Button>
          </div>
        </>}
      </form>}
    {message && <p role="status" className={`mt-3 rounded-xl p-3 text-sm ${failed ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-900"}`}>{message}</p>}
  </section>;
}
