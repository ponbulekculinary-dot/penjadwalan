"use client";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Camera } from "lucide-react";
import { ForgotPassword } from "./recovery-email";
const schema = z.object({
  username: z.string().min(1, "Isi username"),
  password: z.string().min(1, "Isi password"),
});
export function Login() {
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col justify-between bg-[#172844] p-10 text-white lg:p-16">
        <div className="flex items-center gap-3 text-xl font-bold">
          <Camera /> Jadwal Kamera
        </div>
        <div>
          <p className="mb-5 text-sm tracking-widest text-blue-200">
            TAMSIR × MOI
          </p>
          <h1 className="text-5xl leading-tight font-bold">
            Pelayanan rapi.
            <br />
            <span className="text-blue-300">Hati lebih tenang.</span>
          </h1>
          <p className="mt-6 max-w-md text-slate-300">
            Jadwal, ketersediaan, dan informasi pelayanan dalam satu tempat.
          </p>
        </div>
        <p className="mt-10 text-sm text-slate-400">Akun pribadi tim kamera</p>
      </section>
      <section className="flex items-center justify-center p-6">
        {forgot ? <ForgotPassword onBack={() => setForgot(false)} /> : <form
          className="w-full max-w-sm space-y-5"
          onSubmit={handleSubmit(async (values) => {
            setError("");
            try {
              const result = await signIn("credentials", {
                ...values,
                redirect: false,
              });
              if (result?.error)
                setError(
                  "Username atau password tidak sesuai, atau layanan belum siap.",
                );
              else location.reload();
            } catch {
              setError("Tidak dapat menghubungi layanan. Coba lagi.");
            }
          })}
        >
          <p className="text-sm text-slate-500">Tim kamera Tamsir × MOI</p>
          <h2 className="text-3xl font-bold">Selamat datang kembali</h2>
          <p className="text-slate-500">Masuk dengan akun pribadimu.</p>
          <label className="block space-y-2">
            Username
            <Input {...register("username")} autoComplete="username" />
            {errors.username && <span>{errors.username.message}</span>}
          </label>
          <label className="block space-y-2">
            Password
            <Input
              {...register("password")}
              type="password"
              autoComplete="current-password"
            />
          </label>
          {errors.password && <p className="text-sm text-red-600">Isi password.</p>}
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
          <Button className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Menghubungkan…" : "Masuk"}
          </Button>
          <button type="button" className="block w-full text-right text-sm font-semibold text-blue-700" onClick={() => { setError(""); setForgot(true); }}>Lupa Password?</button>
          <p className="text-xs text-slate-500">
            Gunakan nama anggota sebagai username. Password awal wajib diganti setelah login pertama.
          </p>
        </form>}
      </section>
    </main>
  );
}
