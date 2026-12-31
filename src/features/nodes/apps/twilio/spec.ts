import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.TWILIO,
  group: "Apps",
  kind: "action",
  label: "Twilio SMS",
  description: "Send an SMS through Twilio",
  icon: "/logos/twilio.svg",
  defaultVariable: "sms",
  fields: [
    variableNameField("sms"),
    {
      name: "credentialId",
      label: "Twilio credentials",
      type: "credential",
      credentialType: CredentialType.TWILIO,
      required: true,
    },
    {
      name: "to",
      label: "To",
      type: "text",
      required: true,
      placeholder: "+15551234567",
      description: "Phone number in E.164 format.",
    },
    {
      name: "from",
      label: "From",
      type: "text",
      placeholder: "+15557654321",
      description:
        "A Twilio number on your account. Defaults to the number saved in the credential.",
    },
    {
      name: "body",
      label: "Message",
      type: "textarea",
      rows: 4,
      required: true,
      placeholder:
        "Hi {{webhook.body.name}}, your code is {{webhook.body.code}}.",
    },
  ],
  summary: (d) => (d.to ? `to ${d.to}` : undefined),
  help: [
    {
      text: "Find your Account SID and auth token on the Twilio console",
      href: "https://console.twilio.com/",
      linkLabel: "console.twilio.com",
    },
  ],
  variables: [
    { expr: "{{sms.sid}}", description: "Message SID" },
    { expr: "{{sms.status}}", description: "Delivery status" },
  ],
};
