import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization, twoFactor } from "better-auth/plugins";
import { getDb, schema } from "@/db";
import { getEnv } from "@/lib/env";
import { getProviders } from "@/providers";
import { logger } from "@/lib/logging";

function createAuth() {
  const env = getEnv();
  const isProd = env.APP_ENV === "production";
  const db = getDb();

  const appOrigin = new URL(env.APP_URL).origin;
  const appPort = new URL(env.APP_URL).port;
  const portSuffix = appPort ? `:${appPort}` : "";
  const trustedOrigins = isProd
    ? [appOrigin]
    : Array.from(
        new Set([
          appOrigin,
          `http://localhost${portSuffix}`,
          `http://127.0.0.1${portSuffix}`,
        ])
      );

  return betterAuth({
    appName: "Niventra Health",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        organization: schema.organization,
        member: schema.member,
        invitation: schema.invitation,
        twoFactor: schema.twoFactor,
      },
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 10,
      sendResetPassword: async ({ user, url }) => {
        try {
          const { email } = getProviders();
          await email.send({
            to: user.email,
            subject: "Reset your Niventra Health password",
            text: `Reset your password using this link (expires shortly):\n${url}`,
            html: `<p>Reset your Niventra Health password:</p><p><a href="${url}">Reset Password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
            tag: "password_reset",
          });
        } catch (err) {
          logger.error("Failed to send password reset email", { error: err });
        }
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        try {
          const { email } = getProviders();
          await email.send({
            to: user.email,
            subject: "Verify your Niventra Health email",
            text: `Verify your email address by opening:\n${url}`,
            html: `<p>Welcome to Niventra Health.</p><p>Please verify your email address:</p><p><a href="${url}">Verify Email</a></p>`,
            tag: "email_verification",
          });
        } catch (err) {
          logger.error("Failed to send verification email", { error: err });
        }
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
      },
    },
    advanced: {
      useSecureCookies: isProd,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProd,
        // Intentionally NO domain attribute: host-only cookie strictly bound to central app host!
      },
    },
    plugins: [
      organization({
        allowUserToCreateOrganization: true,
        creatorRole: "owner",
        sendInvitationEmail: async (data) => {
          try {
            const { email } = getProviders();
            const inviteUrl = `${env.APP_URL}/dashboard?invite=${encodeURIComponent(data.id)}`;
            await email.send({
              to: data.email,
              subject: `You were invited to join ${data.organization.name} on Niventra Health`,
              text: `Join ${data.organization.name} as ${data.role}: ${inviteUrl}`,
              html: `<p>You were invited to join <strong>${data.organization.name}</strong> as <strong>${data.role}</strong>.</p><p><a href="${inviteUrl}">Accept Invitation</a></p>`,
              tag: "org_invitation",
            });
          } catch (err) {
            logger.error("Failed to send organization invitation email", { error: err });
          }
        },
      }),
      twoFactor({
        issuer: "Niventra Health",
      }),
    ],
  });
}

let cachedAuth: ReturnType<typeof createAuth> | null = null;

export function getAuth() {
  if (!cachedAuth) {
    cachedAuth = createAuth();
  }
  return cachedAuth;
}

export function resetAuthForTest() {
  cachedAuth = null;
}

export type AuthInstance = ReturnType<typeof createAuth>;
