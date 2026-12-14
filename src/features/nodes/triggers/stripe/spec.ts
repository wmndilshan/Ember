import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, testDataField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.STRIPE_TRIGGER,
  group: "Triggers",
  kind: "trigger",
  unique: true,
  label: "Stripe event",
  description: "Runs the flow when a Stripe webhook event arrives",
  icon: "/logos/stripe.svg",
  webhookPath: "/api/webhooks/stripe",
  fields: [
    {
      name: "credentialId",
      label: "Signing secret (recommended)",
      type: "credential",
      credentialType: CredentialType.SECRET,
      description:
        "Store your Stripe endpoint signing secret (whsec_…) as a Secret and select it to verify requests.",
    },
    testDataField(
      '{ "stripe": { "eventType": "payment_intent.succeeded", "raw": { "amount": 2000, "currency": "usd" } } }',
    ),
  ],
  summary: (data) => (data.credentialId ? "Signature verified" : "Unverified"),
  help: [
    {
      text: "In the Stripe Dashboard, add a webhook endpoint under Developers.",
      href: "https://docs.stripe.com/webhooks#add-a-webhook-endpoint",
      linkLabel: "Stripe guide",
    },
    "Paste the webhook URL above and choose the events to listen for.",
    "Copy the signing secret, save it under Secrets and select it here.",
  ],
  variables: [
    {
      expr: "{{stripe.eventType}}",
      description: "Event type, e.g. payment_intent.succeeded",
    },
    {
      expr: "{{stripe.raw.amount}}",
      description: "Fields of the event's data.object",
    },
    { expr: "{{json stripe}}", description: "Full event data as JSON" },
  ],
};
