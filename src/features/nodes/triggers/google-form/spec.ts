import { NodeType } from "@/generated/prisma";
import { type NodeSpec, testDataField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.GOOGLE_FORM_TRIGGER,
  group: "Triggers",
  kind: "trigger",
  unique: true,
  label: "Google Form",
  description: "Runs the flow when a Google Form is submitted",
  icon: "/logos/googleform.svg",
  webhookPath: "/api/webhooks/google-form",
  fields: [
    testDataField(
      '{ "googleForm": { "respondentEmail": "ada@example.com", "responses": { "Name": "Ada" } } }',
    ),
  ],
  help: [
    "Open your form, choose the three-dot menu, and select Script editor.",
    "Paste the generated script (button below) and save.",
    "Add a trigger that runs the script when the form is submitted.",
  ],
  variables: [
    {
      expr: "{{googleForm.respondentEmail}}",
      description: "Respondent's email",
    },
    {
      expr: "{{googleForm.responses.[Question title]}}",
      description: "Answer to a question",
    },
    {
      expr: "{{json googleForm.responses}}",
      description: "All responses as JSON",
    },
  ],
};
