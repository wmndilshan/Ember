import { z } from "zod";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);
const optional = z.preprocess(emptyToUndefined, z.string().optional());

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(1),
  ENCRYPTION_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.preprocess(
    emptyToUndefined,
    z.string().default("http://localhost:3000"),
  ),
  BETTER_AUTH_URL: optional,
  NGROK_URL: optional,
  EXECUTION_MODE: z.enum(["inline", "inngest"]).default("inline"),
  GITHUB_CLIENT_ID: optional,
  GITHUB_CLIENT_SECRET: optional,
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
});

// `next build` imports route modules to collect page data, usually without runtime secrets.
const isBuild = process.env.NEXT_PHASE === "phase-production-build";

/** Validated server-side environment. Import from server code only. */
export const env = isBuild
  ? (process.env as unknown as z.infer<typeof schema>)
  : schema.parse(process.env);
