"use client";
import { useState } from "react";
import { signOut } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

const schema = z.object({
  current: z.string().min(1, "Isi password saat ini."),
  next: z.string().min(8, "Minimal 8 karakter.").max(256)
    .refine(value => value !== "Password123", "Gunakan password pribadi."),
  confirm: z.string(),
}).refine(value => value.next !== value.current, {
  message: "Password baru harus berbeda dari password saat ini.", path: ["next"],
}).refine(value => value.next === value.confirm, {
  message: "Konfirmasi password belum sama.", path: ["confirm"],
});

export function PasswordForm({ member, required = false }: { member: string; required?: boolean }) {
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  return <>
    <p className="mb-2 text-sm text-slate-500">Akun · {member}</p>
    <h1 className="text-xl font-bold">{required ? "Ganti password sebelum melanjutkan" : "Ganti Password"}</h1>
    <p className="mt-2 text-sm text-slate-600">{required ? "Kamu masih memakai password awal. Buat password pribadi dulu untuk membuka jadwal, kas, dan menu lainnya." : "Setelah tersimpan, masuk kembali dengan password baru."}</p>
    <form className="mt-6 space-y-4" onSubmit={handleSubmit(async ({ current, next }) => {
      setMessage("");
      try {
        const response = await fetch("/api/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current, next }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Password belum tersimpan.");
        setSaved(true);
        setMessage("Password berhasil diperbarui. Masuk kembali dengan password baru.");
        await signOut({ callbackUrl: "/" });
      } catch (error) { setMessage(error instanceof Error ? error.message : "Coba lagi."); }
    })}>
      <label className="block space-y-2">Password saat ini<Input type="password" autoComplete="current-password" {...register("current")} disabled={saved} /></label>
      {errors.current && <p role="alert" className="text-sm text-red-600">{errors.current.message}</p>}
      <label className="block space-y-2">Password baru<Input type="password" autoComplete="new-password" {...register("next")} disabled={saved} /></label>
      {errors.next && <p role="alert" className="text-sm text-red-600">{errors.next.message}</p>}
      <label className="block space-y-2">Konfirmasi password baru<Input type="password" autoComplete="new-password" {...register("confirm")} disabled={saved} /></label>
      {errors.confirm && <p role="alert" className="text-sm text-red-600">{errors.confirm.message}</p>}
      <Button disabled={isSubmitting || saved}>{isSubmitting ? "Menyimpan…" : "Simpan Password & Masuk Ulang"}</Button>
      <p role="status" className="text-sm">{message}</p>
    </form>
    {required && <button type="button" className="mt-5 text-sm text-slate-600 underline" onClick={() => signOut({ callbackUrl: "/" })}>Keluar</button>}
  </>;
}
