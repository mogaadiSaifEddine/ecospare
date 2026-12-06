import NextAuth, { type NextAuthConfig } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rateLimit";

/**
 * Instant "dev login" for local development and the Playwright suite.
 * Off unless AUTH_DEV_LOGIN=true; in a production build it additionally needs E2E_TEST=true
 * (used only by the local E2E run) and it is always off on a Vercel production deployment.
 */
export const devLoginEnabled =
  process.env.AUTH_DEV_LOGIN === "true" &&
  process.env.VERCEL_ENV !== "production" &&
  (process.env.NODE_ENV !== "production" || process.env.E2E_TEST === "true");

const providers: NextAuthConfig["providers"] = [
  Nodemailer({
    server: process.env.EMAIL_SERVER || { jsonTransport: true },
    from: process.env.EMAIL_FROM || "Ecospare <no-reply@ecospare.tn>",
    async sendVerificationRequest({ identifier, url, provider }) {
      const rl = await rateLimit(`magic:${identifier}`, 5, 15 * 60);
      if (!rl.ok) throw new Error("Too many login emails requested");
      if (!process.env.EMAIL_SERVER) {
        console.info(`\n[auth] Magic link for ${identifier}:\n${url}\n`);
        return;
      }
      const { createTransport } = await import("nodemailer");
      const transport = createTransport(provider.server);
      await transport.sendMail({
        to: identifier,
        from: provider.from,
        subject: "Connexion à Ecospare / Sign in to Ecospare",
        text: `Connectez-vous / Sign in: ${url}\n`,
        html: `<p>Connectez-vous à Ecospare / Sign in to Ecospare:</p><p><a href="${url}">${url}</a></p>`,
      });
    },
  }),
];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) providers.push(Google);

if (devLoginEnabled) {
  // Development/E2E only: sign in instantly with an email. Never enabled in production builds.
  providers.push(
    Credentials({
      id: "dev-login",
      name: "Dev login",
      credentials: { email: { label: "Email", type: "email" } },
      async authorize(raw) {
        const parsed = z.object({ email: z.string().email() }).safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        const user =
          (await prisma.user.findUnique({ where: { email } })) ??
          (await prisma.user.create({ data: { email, name: email.split("@")[0], emailVerified: new Date() } }));
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers,
  pages: { signIn: "/login", verifyRequest: "/login?sent=1" },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    async session({ session, token }) {
      if (token.sub && session.user) session.user.id = token.sub;
      return session;
    },
  },
});
