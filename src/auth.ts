import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { passwordMatches } from "@/lib/password";
import { consumeRecoveryPassword } from "@/lib/recovery";
const credentials = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(256),
});
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/" },
  providers: [
    Credentials({
      credentials: { username: {}, password: {} },
      async authorize(input) {
        const parsed = credentials.safeParse(input);
        if (!parsed.success)
          return null;
        const user = await prisma.user.findUnique({
          where: { name: parsed.data.username.toUpperCase() },
        });
        // Hash a fixed dummy value on misses to reduce account-enumeration timing.
        const stored =
          user?.password_hash ??
          "00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000";
        if (
          !passwordMatches(parsed.data.password, stored) ||
          !user?.password_hash
        ) {
          return user ? consumeRecoveryPassword(user.name, parsed.data.password) : null;
        }
        if (parsed.data.password === "Password123" && !user.must_change_password)
          return null;
        return { id: user.name, name: user.name, passwordVersion: user.password_version };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.loginId = crypto.randomUUID();
        token.passwordVersion = (user as typeof user & { passwordVersion: number }).passwordVersion;
      }
      const current = await prisma.user.findUnique({ where: { name: token.sub! } });
      if (!current?.password_hash || current.password_version !== (token.passwordVersion ?? 0))
        return null;
      return token;
    },
    session({ session, token }) {
      if (session.user) session.user.id = token.sub!;
      Object.assign(session, { loginId: token.loginId, passwordVersion: token.passwordVersion ?? 0 });
      return session;
    },
  },
});
