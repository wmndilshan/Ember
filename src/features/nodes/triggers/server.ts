import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { NodeType } from "@/generated/prisma";
import prisma from "@/lib/db";
import { decrypt } from "@/lib/encryption";

export const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

export const safeEqual = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

/**
 * Resolve the trigger node a webhook request targets, and the decrypted
 * secret (if any) the node is configured to verify requests with.
 */
export const resolveTrigger = async (
  workflowId: string | null,
  type: NodeType,
) => {
  if (!workflowId)
    return {
      error: jsonError("Missing required query parameter: workflowId", 400),
    };

  const node = await prisma.node.findFirst({ where: { workflowId, type } });
  if (!node)
    return { error: jsonError("Workflow has no matching trigger node", 404) };

  const credentialId = (node.data as { credentialId?: string } | null)
    ?.credentialId;
  let secret: string | undefined;
  if (credentialId) {
    // Only accept secrets that belong to the workflow's owner.
    const credential = await prisma.credential.findFirst({
      where: {
        id: credentialId,
        user: { workflows: { some: { id: workflowId } } },
      },
    });
    if (!credential)
      return { error: jsonError("Configured secret no longer exists", 500) };
    secret = decrypt(credential.value);
  }

  return {
    workflowId,
    secret,
    data: (node.data ?? {}) as Record<string, unknown>,
  };
};

/** Deterministic Telegram `secret_token` for a bot + workflow (A–Z a–z 0–9, max 256 chars). */
export const telegramSecret = (botToken: string, workflowId: string) =>
  createHash("sha256")
    .update(`${botToken}:${workflowId}`)
    .digest("hex")
    .slice(0, 48);

/** Verify Meta's `X-Hub-Signature-256: sha256=<hex>` header (HMAC-SHA256 of the raw body with the app secret). */
export const verifyHubSignature = (
  rawBody: string,
  header: string | null,
  appSecret: string,
) => {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret)
    .update(rawBody)
    .digest("hex");
  return safeEqual(header.slice(7), expected);
};

/** Verify a Stripe `Stripe-Signature` header (HMAC-SHA256 of `${timestamp}.${rawBody}`). */
export const verifyStripeSignature = (
  rawBody: string,
  header: string | null,
  secret: string,
  toleranceSeconds = 300,
) => {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((part) => {
      const [key, ...value] = part.split("=");
      return [key, value.join("=")];
    }),
  );
  const timestamp = Number(parts.t);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds)
    return false;

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  // Stripe may send several v1 signatures while rotating secrets.
  return header
    .split(",")
    .filter((part) => part.startsWith("v1="))
    .some((part) => safeEqual(part.slice(3), expected));
};
