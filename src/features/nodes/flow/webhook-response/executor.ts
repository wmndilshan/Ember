import { createExecutor, fail } from "../../_shared/executor";

/**
 * Publishes `webhookResponse` into the context. The generic webhook route
 * reads it after the run and uses it instead of the default acknowledgement.
 */
export const executor = createExecutor<{
  status?: string | number;
  contentType?: string;
  body?: string;
}>({
  name: "webhook-response",
  defaultVariable: "webhookResponse",
  run: async ({ data, render }) => {
    const raw = render(data.body).trim();
    const contentType = data.contentType ?? "json";
    let payload: unknown = { success: true };
    if (raw) {
      if (contentType === "json") {
        try {
          payload = JSON.parse(raw);
        } catch {
          return fail("Respond to Webhook: the body is not valid JSON");
        }
      } else {
        payload = raw;
      }
    }
    const status = Number(data.status) || 200;
    if (status < 100 || status > 599)
      fail("Respond to Webhook: status must be between 100 and 599");
    return {
      output: {
        status,
        contentType: contentType === "json" ? "application/json" : "text/plain",
        body: payload,
      },
    };
  },
});
