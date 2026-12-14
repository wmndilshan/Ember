import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, testDataField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.WHATSAPP_TRIGGER,
  group: "Triggers",
  kind: "trigger",
  unique: true,
  label: "WhatsApp trigger",
  description:
    "Runs the flow when someone messages your WhatsApp Business number",
  icon: "/logos/whatsapp.svg",
  webhookPath: "/api/webhooks/whatsapp",
  fields: [
    {
      name: "credentialId",
      label: "WhatsApp credentials",
      type: "credential",
      credentialType: CredentialType.WHATSAPP,
      required: true,
      description:
        "Its verify token answers Meta's handshake; its app secret verifies each delivery's signature.",
    },
    {
      name: "includeStatuses",
      label: "Also trigger on delivery status updates",
      type: "boolean",
      defaultValue: "false",
      description:
        "Sent / delivered / read receipts. Off by default so replies don't loop.",
    },
    testDataField(
      '{ "whatsapp": { "from": "15551234567", "name": "Ada", "type": "text", "text": "Hi there", "messageId": "wamid.123" } }',
    ),
  ],
  summary: (d) => (d.credentialId ? "Incoming messages" : undefined),
  help: [
    {
      text: "In your Meta app, open the WhatsApp configuration and edit the webhook.",
      href: "https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks",
      linkLabel: "Meta webhook guide",
    },
    "Callback URL: the webhook URL above (must be public HTTPS, e.g. your ngrok URL).",
    "Verify token: the “Webhook verify token” stored in the selected WhatsApp secret.",
    "Subscribe to the “messages” webhook field.",
    "Save the workflow before messaging your number. Meta posts to this workflow only while it contains this trigger.",
    "To reply, add a WhatsApp node after this one and set its recipient to {{whatsapp.from}}.",
  ],
  variables: [
    {
      expr: "{{whatsapp.from}}",
      description: "Sender's phone number (digits only)",
    },
    { expr: "{{whatsapp.name}}", description: "Sender's profile name" },
    {
      expr: "{{whatsapp.text}}",
      description: "Message text (or button/list reply title, media caption)",
    },
    {
      expr: "{{whatsapp.type}}",
      description:
        "text, image, audio, document, location, button, interactive…",
    },
    {
      expr: "{{whatsapp.mediaId}}",
      description: "Media id for image/audio/video/document messages",
    },
    {
      expr: "{{whatsapp.messageId}}",
      description: "Message id (use it to reply or react)",
    },
  ],
};
