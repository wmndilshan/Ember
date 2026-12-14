import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { env } from "@/config/env";
import prisma from "@/lib/db";

// Next often binds 3001+ when 3000 is taken; keep common local ports trusted in dev.
const LOCAL_DEV_ORIGINS =
  process.env.NODE_ENV !== "production"
    ? [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://127.0.0.1:3002",
      ]
    : [];

// Origins allowed to call the auth API (localhost, the public app URL, and the ngrok tunnel).
const trustedOrigins = [
  ...new Set(
    [
      ...LOCAL_DEV_ORIGINS,
      env.BETTER_AUTH_URL,
      env.NEXT_PUBLIC_APP_URL,
      env.NGROK_URL,
    ]
      .filter((origin): origin is string => !!origin)
      .map((origin) => origin.replace(/\/$/, "")),
  ),
];

export const auth = betterAuth({
  trustedOrigins,
  user: {
    additionalFields: {
      timezone: { type: "string", required: false, input: true },
    },
    deleteUser: { enabled: true },
  },
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  socialProviders: {
    ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      ? {
          github: {
            clientId: env.GITHUB_CLIENT_ID,
            clientSecret: env.GITHUB_CLIENT_SECRET,
          },
        }
      : {}),
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : {}),
  },
});
