import { auth } from "@/auth";
import { Dashboard } from "@/components/dashboard";
import { Login } from "@/components/login";
import { prisma } from "@/lib/db";
import { PasswordForm } from "@/components/password-form";
export default async function Page() {
  const session = await auth();
  if (session?.user?.id) {
    const account = await prisma.user.findUnique({ where: { name: session.user.id } });
    if (account?.must_change_password)
      return <main className="min-h-screen bg-slate-50 px-4 py-12"><section className="mx-auto max-w-lg rounded-2xl border bg-white p-6 shadow-sm"><PasswordForm member={account.name} required /></section></main>;
  }
  const content=session?.user?.id ? (
    <Dashboard
      member={session.user.id}
      loginId={(session as unknown as { loginId: string }).loginId}
    />
  ) : (
    <Login />
  );
  return <>{process.env.FRAME_LOCAL_PREVIEW==='yes'&&<div className="bg-blue-100 px-4 py-2 text-center text-xs text-blue-900">Preview lokal · data fixture pengujian di PostgreSQL terisolasi · bukan data produksi.</div>}{content}</>;
}
