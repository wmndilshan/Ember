import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";
import { startWorkflowRun } from "@/engine/start";
import {
  jsonError,
  resolveTrigger,
  safeEqual,
} from "@/features/nodes/triggers/server";
import { NodeType } from "@/generated/prisma";

const RESPONSE_TIMEOUT_MS = 25_000;

async function handle(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const trigger = await resolveTrigger(
      url.searchParams.get("workflowId"),
      NodeType.WEBHOOK_TRIGGER,
    );
    if ("error" in trigger) return trigger.error;

    const { data } = trigger;
    const allowed = String(data.httpMethod ?? "ANY");
    if (allowed !== "ANY" && allowed !== request.method) {
      return jsonError(`This webhook only accepts ${allowed}`, 405);
    }

    if (data.authType === "header") {
      const provided = request.headers.get("x-webhook-secret") ?? "";
      if (!trigger.secret || !safeEqual(provided, trigger.secret))
        return jsonError("Invalid webhook secret", 401);
    } else if (data.authType === "basic") {
      const header = request.headers.get("authorization") ?? "";
      const provided = header.startsWith("Basic ")
        ? Buffer.from(header.slice(6), "base64").toString()
        : "";
      if (!trigger.secret || !safeEqual(provided, trigger.secret)) {
        return new NextResponse(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          {
            status: 401,
            headers: {
              "WWW-Authenticate": 'Basic realm="webhook"',
              "Content-Type": "application/json",
            },
          },
        );
      }
    }

    const raw = request.method === "GET" ? "" : await request.text();
    const contentType = request.headers.get("content-type") ?? "";
    let body: unknown = raw;
    if (raw && contentType.includes("application/json")) {
      try {
        body = JSON.parse(raw);
      } catch {
        return jsonError("Request body is not valid JSON", 400);
      }
    } else if (
      raw &&
      contentType.includes("application/x-www-form-urlencoded")
    ) {
      body = Object.fromEntries(new URLSearchParams(raw));
    }

    const { executionId, done } = await startWorkflowRun({
      mode: "webhook",
      workflowId: trigger.workflowId,
      triggerType: NodeType.WEBHOOK_TRIGGER,
      initialData: {
        webhook: {
          method: request.method,
          headers: Object.fromEntries(request.headers),
          query: Object.fromEntries(url.searchParams),
          body,
        },
      },
    });

    const status = Number(data.responseCode) || 200;
    if (
      data.responseMode === "lastNode" &&
      env.EXECUTION_MODE === "inline" &&
      done
    ) {
      const result = await Promise.race([
        done,
        new Promise<"timeout">((resolve) =>
          setTimeout(() => resolve("timeout"), RESPONSE_TIMEOUT_MS),
        ),
      ]);
      if (result === "timeout")
        return NextResponse.json(
          { success: true, executionId, pending: true },
          { status: 202 },
        );
      if (!result) return jsonError("Workflow failed", 500);

      // A "Respond to Webhook" node overrides the default acknowledgement.
      const custom = (
        result.context as { webhookResponse?: unknown } | undefined
      )?.webhookResponse;
      if (custom && typeof custom === "object") {
        const response = custom as {
          status?: number;
          contentType?: string;
          body?: unknown;
        };
        return NextResponse.json(response.body ?? { success: true }, {
          status: Number(response.status) || status,
          headers: response.contentType
            ? { "Content-Type": response.contentType }
            : undefined,
        });
      }

      return NextResponse.json(result.lastOutput ?? { success: true }, {
        status,
      });
    }

    return NextResponse.json({ success: true, executionId }, { status });
  } catch (error) {
    console.error("Webhook error:", error);
    return jsonError("Failed to process webhook", 500);
  }
}

export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
};
