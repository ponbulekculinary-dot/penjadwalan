import { auth } from "@/auth";
import { Dashboard } from "@/components/dashboard";
import { Login } from "@/components/login";
export default async function Page() {
  const session = await auth();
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
