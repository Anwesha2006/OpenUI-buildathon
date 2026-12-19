import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle as managed } from "drizzle-orm/postgres-js";
import { drizzle as embedded } from "drizzle-orm/pglite";
import {
  pgTable,
  text,
  boolean,
  timestamp,
  integer,
  bigint,
} from "drizzle-orm/pg-core";
import { connection } from "./db";
import { check } from "../contracts";
const date = (name: string) => timestamp(name, { withTimezone: true });
const base = () => ({
  id: text("id").primaryKey(),
  createdAt: date("created_at").notNull(),
  updatedAt: date("updated_at").notNull(),
});
const schema = {
  user: pgTable("sr_users", {
    ...base(),
    name: text("name").notNull(),
    email: text("email").unique().notNull(),
    emailVerified: boolean("verified").notNull(),
    image: text("image"),
  }),
  session: pgTable("sr_auth_sessions", {
    ...base(),
    userId: text("user_id").notNull(),
    token: text("token").unique().notNull(),
    expiresAt: date("expires_at").notNull(),
    ipAddress: text("ip"),
    userAgent: text("agent"),
  }),
  account: pgTable("sr_accounts", {
    ...base(),
    userId: text("user_id").notNull(),
    accountId: text("account_id").notNull(),
    providerId: text("provider").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: date("access_expires"),
    refreshTokenExpiresAt: date("refresh_expires"),
    scope: text("scope"),
    password: text("password"),
  }),
  verification: pgTable("sr_verifications", {
    ...base(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: date("expires_at").notNull(),
  }),
  rateLimit: pgTable("sr_auth_limits", {
    id: text("id").primaryKey(),
    key: text("key").unique().notNull(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  }),
};
export function capabilities() {
  const e = process.env;
  const url =
    e.BETTER_AUTH_URL && URL.canParse(e.BETTER_AUTH_URL)
      ? new URL(e.BETTER_AUTH_URL)
      : null;
  const local =
    !!url && !e.VERCEL && ["localhost", "127.0.0.1"].includes(url.hostname);
  const password = local || !!(e.RESEND_API_KEY && e.EMAIL_FROM);
  return {
    password,
    accounts: !!(
      url &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      ((local && url.protocol === "http:") ||
        (url.protocol === "https:" &&
          (!e.VERCEL || !["localhost", "127.0.0.1"].includes(url.hostname)))) &&
      (password || (e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET)) &&
      e.BETTER_AUTH_URL &&
      e.BETTER_AUTH_SECRET &&
      e.BETTER_AUTH_SECRET.length >= 32
    ),
    mail: !!(e.RESEND_API_KEY && e.EMAIL_FROM),
    google: !!(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET),
  };
}
async function mail(to: string, subject: string, url: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: "Signal Room · " + subject,
      text:
        subject +
        "\n\n" +
        url +
        "\n\nIf you did not request this, ignore this message.",
    }),
    signal: AbortSignal.timeout(9000),
    redirect: "error",
  });
  if (!res.ok) throw Error("Mail delivery unavailable");
}
export async function makeAuth() {
  const flags = capabilities(),
    e = process.env;
  check(flags.accounts, "Configure account services.", 503);
  const origin = new URL(e.BETTER_AUTH_URL!);
  const local =
    ["localhost", "127.0.0.1"].includes(origin.hostname) && !e.VERCEL;
  check(local || origin.protocol === "https:", "HTTPS required.", 503);
  const { client } = await connection();
  const db = typeof client === "function" ? managed(client) : embedded(client);
  return betterAuth({
    appName: "Signal Room",
    baseURL: origin.origin,
    secret: e.BETTER_AUTH_SECRET!,
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    trustedOrigins: [origin.origin],
    logger: { disabled: true },
    emailAndPassword: {
      enabled: flags.mail || local,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      requireEmailVerification: flags.mail,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: flags.mail
        ? async ({ user, url }) => mail(user.email, "Reset your password", url)
        : undefined,
    },
    emailVerification: flags.mail
      ? {
          sendOnSignUp: true,
          sendOnSignIn: true,
          sendVerificationEmail: async ({ user, url }) =>
            mail(user.email, "Verify your email", url),
        }
      : undefined,
    socialProviders: flags.google
      ? {
          google: {
            clientId: e.GOOGLE_CLIENT_ID!,
            clientSecret: e.GOOGLE_CLIENT_SECRET!,
          },
        }
      : {},
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 86400 },
    advanced: {
      useSecureCookies: origin.protocol === "https:",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      ipAddress: {
        ipAddressHeaders: [e.VERCEL ? "x-vercel-forwarded-for" : "x-relay-ip"],
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 6 },
        "/sign-up/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 60, max: 3 },
      },
    },
  });
}
let instance: ReturnType<typeof makeAuth> | undefined;
export function identity() {
  return (instance ??= makeAuth().catch((err) => {
    instance = undefined;
    throw err;
  }));
}
export async function current(headers: Headers) {
  if (
    !capabilities().accounts ||
    !headers.get("cookie")?.includes("better-auth.session_token")
  )
    return null;
  return (await (await identity()).api.getSession({ headers }))?.user ?? null;
}
