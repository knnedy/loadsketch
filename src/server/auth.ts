import "server-only";
import { db } from "./db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { MAX_USER_NAME_LENGTH } from "@/lib/utils";
import { sendEmail } from "@/server/email";
import { canEmail, google } from "@/server/services";

// Someone at a computer that was left open could take over or erase the account.
const ASKS_PASSWORD = new Set(["/change-email", "/delete-user"]);

const askPassword = createAuthMiddleware(async (ctx) => {
  if (!ASKS_PASSWORD.has(ctx.path)) return;
  const session = await getSessionFromCtx(ctx);
  // Refused by the endpoint itself.
  if (!session) return;
  const account = await ctx.context.internalAdapter.findCredentialAccount(session.user.id);
  // With Google only there is none to ask for. Deleting then needs a recent sign-in.
  if (!account?.password && ctx.path === "/delete-user") return;
  const password: unknown = ctx.body?.password;
  const right =
    !!account?.password &&
    typeof password === "string" &&
    (await ctx.context.password.verify({ hash: account.password, password }));
  if (!right) throw new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "Invalid password" });
});

const shortName = <T extends { name?: string }>(user: T) => ({
  data: user.name === undefined ? user : { ...user, name: user.name.trim().slice(0, MAX_USER_NAME_LENGTH) },
});

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    usePlural: true,
  }),
  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: canEmail
      ? ({ user, url }) =>
          sendEmail({
            to: user.email,
            subject: "Choose a new password",
            text: "Someone asked for a new password for your Loadsketch account. The link works for one hour.",
            button: "Choose a password",
            url,
            after: "Wasn’t it you? Then do nothing, and your password stays as it is.",
          })
      : undefined,
  },
  emailVerification: canEmail
    ? {
        sendOnSignUp: true,
        expiresIn: 60 * 60 * 24,
        sendVerificationEmail: ({ user, url }) =>
          sendEmail({
            to: user.email,
            subject: "Confirm your email",
            text: "This address was given for a Loadsketch account. Confirm that it is yours. The link works for one day.",
            button: "Confirm my email",
            url,
            after: "Wasn’t it you? Then don’t open the link.",
          }),
      }
    : undefined,
  // The picture is never shown, so it isn't kept.
  socialProviders: google
    ? { google: { ...google, prompt: "select_account", mapProfileToUser: () => ({ image: undefined }) } }
    : undefined,
  account: { encryptOAuthTokens: true },
  onAPIError: { errorURL: "/sign-in" },
  // In the database, because every server on Vercel has a memory of its own.
  rateLimit: {
    storage: "database",
    // As few tries as for signing in, because it checks a password too.
    customRules: {
      "/delete-user": { window: 10, max: 3 },
      // These send an email to an address that anyone can type.
      "/sign-up/email": { window: 60, max: 5 },
      "/change-email": { window: 60, max: 5 },
    },
  },
  user: {
    deleteUser: { enabled: true },
    // An address nobody confirmed is replaced at once, a confirmed one after opening the link.
    changeEmail: { enabled: true, updateEmailWithoutVerification: true },
  },
  hooks: { before: askPassword },
  databaseHooks: {
    user: {
      create: { before: async (user) => shortName(user) },
      update: { before: async (user) => shortName(user) },
    },
  },
  advanced: {
    // The answer doesn’t wait for the email, so its time doesn’t say who has an account.
    backgroundTasks: { handler: (task) => after(task) },
    database: {
      generateId: false,
    },
  },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
