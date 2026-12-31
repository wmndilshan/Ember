import {
  KeyRoundIcon,
  type LucideIcon,
  MailIcon,
  MessageCircleIcon,
  SendIcon,
  ServerCogIcon,
} from "lucide-react";
import { CredentialType } from "@/generated/prisma";

export type SecretField = {
  name: string;
  label: string;
  placeholder?: string;
  kind?: "text" | "password" | "textarea" | "select";
  /** Not required to save. Left out of the stored JSON when blank. */
  optional?: boolean;
  /** Prefilled when creating (never when editing, where blank means "keep current"). */
  defaultValue?: string;
  options?: { label: string; value: string }[];
  help?: string;
  /** Fields with the same section are grouped under a heading. */
  section?: string;
};

export type SecretTypeConfig = {
  label: string;
  description: string;
  /** Link to the provider's own instructions for creating this credential. */
  docsUrl?: string;
  logo?: string;
  icon: LucideIcon;
  fields: SecretField[];
  /** Multi-field types are stored as one encrypted JSON object. */
  json: boolean;
};

const single = (
  label: string,
  placeholder?: string,
  kind: SecretField["kind"] = "password",
  help?: string,
): SecretField[] => [{ name: "value", label, placeholder, kind, help }];

/** Everything the Secrets UI knows about each secret type. Values are encrypted at rest. */
export const secretTypes: Record<CredentialType, SecretTypeConfig> = {
  [CredentialType.SECRET]: {
    label: "Generic secret",
    description:
      "Any value that should stay private, such as an API key or a password. Reference it in a field as {{secrets.NAME}}, or select it where a node asks for a secret.",
    icon: KeyRoundIcon,
    fields: single("Value"),
    json: false,
  },
  [CredentialType.OPENAI]: {
    label: "OpenAI",
    description: "An API key for the OpenAI platform.",
    docsUrl: "https://platform.openai.com/api-keys",
    logo: "/logos/openai.svg",
    icon: KeyRoundIcon,
    fields: single("API key", "sk-…"),
    json: false,
  },
  [CredentialType.ANTHROPIC]: {
    label: "Anthropic",
    description: "An API key for the Anthropic Console.",
    docsUrl: "https://console.anthropic.com/settings/keys",
    logo: "/logos/anthropic.svg",
    icon: KeyRoundIcon,
    fields: single("API key", "sk-ant-…"),
    json: false,
  },
  [CredentialType.GEMINI]: {
    label: "Google Gemini",
    description: "An API key from Google AI Studio.",
    docsUrl: "https://aistudio.google.com/apikey",
    logo: "/logos/gemini.svg",
    icon: KeyRoundIcon,
    fields: single("API key", "AIza…"),
    json: false,
  },
  [CredentialType.DEEPSEEK]: {
    label: "DeepSeek",
    description: "An API key for the DeepSeek platform.",
    docsUrl: "https://platform.deepseek.com/api_keys",
    logo: "/logos/deepseek.svg",
    icon: KeyRoundIcon,
    fields: single("API key", "sk-…"),
    json: false,
  },
  [CredentialType.GROQ]: {
    label: "Groq",
    description: "An API key from the Groq console.",
    docsUrl: "https://console.groq.com/keys",
    logo: "/logos/groq.svg",
    icon: KeyRoundIcon,
    fields: single("API key", "gsk_…"),
    json: false,
  },
  [CredentialType.MISTRAL]: {
    label: "Mistral",
    description: "An API key from the Mistral console.",
    docsUrl: "https://console.mistral.ai/api-keys",
    logo: "/logos/mistral.svg",
    icon: KeyRoundIcon,
    fields: single("API key"),
    json: false,
  },
  [CredentialType.XAI]: {
    label: "xAI",
    description: "An API key for the xAI API (Grok models).",
    docsUrl: "https://console.x.ai",
    logo: "/logos/xai.svg",
    icon: KeyRoundIcon,
    fields: single("API key", "xai-…"),
    json: false,
  },
  [CredentialType.OPENROUTER]: {
    label: "OpenRouter",
    description: "One API key that gives access to models from many providers.",
    docsUrl: "https://openrouter.ai/keys",
    logo: "/logos/openrouter.svg",
    icon: KeyRoundIcon,
    fields: single("API key", "sk-or-…"),
    json: false,
  },
  [CredentialType.OLLAMA]: {
    label: "Ollama",
    description:
      "Connection to an Ollama server that runs models on your own hardware.",
    docsUrl: "https://github.com/ollama/ollama/blob/main/docs/api.md",
    logo: "/logos/ollama.svg",
    icon: ServerCogIcon,
    fields: [
      {
        name: "baseUrl",
        label: "Server URL",
        kind: "text",
        defaultValue: "http://localhost:11434",
        placeholder: "http://localhost:11434",
        help: "The address Ember uses to reach Ollama. Use a hostname that is reachable from the server, not from your browser.",
      },
      {
        name: "apiKey",
        label: "API key",
        kind: "password",
        optional: true,
        help: "Only needed when Ollama sits behind an authenticating proxy.",
      },
    ],
    json: true,
  },
  [CredentialType.TELEGRAM]: {
    label: "Telegram bot",
    description: "The token that BotFather issues when you create a bot.",
    docsUrl: "https://core.telegram.org/bots/tutorial#obtain-your-bot-token",
    logo: "/logos/telegram.svg",
    icon: SendIcon,
    fields: single("Bot token", "123456:ABC-DEF…"),
    json: false,
  },
  [CredentialType.GITHUB]: {
    label: "GitHub",
    description:
      "A personal access token with access to the repositories you automate.",
    docsUrl: "https://github.com/settings/tokens",
    logo: "/logos/github.svg",
    icon: KeyRoundIcon,
    fields: single("Access token", "github_pat_…"),
    json: false,
  },
  [CredentialType.SLACK]: {
    label: "Slack bot",
    description: "A bot user token with the chat:write scope.",
    docsUrl: "https://api.slack.com/authentication/token-types#bot",
    logo: "/logos/slack.svg",
    icon: KeyRoundIcon,
    fields: single("Bot token", "xoxb-…"),
    json: false,
  },
  [CredentialType.WHATSAPP]: {
    label: "WhatsApp Cloud API",
    description:
      "Credentials for the WhatsApp Business Cloud API. Create them in your Meta app under WhatsApp, API setup.",
    docsUrl:
      "https://developers.facebook.com/docs/whatsapp/cloud-api/get-started",
    logo: "/logos/whatsapp.svg",
    icon: MessageCircleIcon,
    fields: [
      {
        name: "accessToken",
        label: "Access token",
        kind: "password",
        section: "Connection",
        help: "Use a permanent token generated for a system user. Temporary tokens expire after 24 hours.",
      },
      {
        name: "phoneNumberId",
        label: "Phone number ID",
        kind: "text",
        section: "Connection",
        placeholder: "109876543210987",
        help: "Identifies the number messages are sent from. It is shown on the API setup page.",
      },
      {
        name: "businessAccountId",
        label: "Business account ID",
        kind: "text",
        optional: true,
        section: "Connection",
        placeholder: "102938475610293",
      },
      {
        name: "apiVersion",
        label: "Graph API version",
        kind: "text",
        optional: true,
        section: "Connection",
        defaultValue: "v21.0",
        placeholder: "v21.0",
      },
      {
        name: "appSecret",
        label: "App secret",
        kind: "password",
        optional: true,
        section: "Incoming messages (optional)",
        help: "Used to confirm that webhook requests really come from Meta. Required only for the WhatsApp trigger.",
      },
      {
        name: "verifyToken",
        label: "Webhook verify token",
        kind: "text",
        optional: true,
        section: "Incoming messages (optional)",
        placeholder: "A string you choose",
        help: "Enter the same value in Meta when you configure the webhook.",
      },
    ],
    json: true,
  },
  [CredentialType.SMTP]: {
    label: "SMTP account",
    description:
      "Connection details for an outgoing mail server, such as your provider's SMTP relay.",
    logo: "/logos/email.svg",
    icon: MailIcon,
    fields: [
      {
        name: "host",
        label: "Host",
        kind: "text",
        placeholder: "smtp.example.com",
      },
      {
        name: "port",
        label: "Port",
        kind: "text",
        defaultValue: "587",
        placeholder: "587",
      },
      {
        name: "secure",
        label: "Encryption",
        kind: "select",
        defaultValue: "false",
        options: [
          { label: "STARTTLS (usually port 587)", value: "false" },
          { label: "SSL/TLS (usually port 465)", value: "true" },
        ],
      },
      { name: "user", label: "Username", kind: "text" },
      { name: "pass", label: "Password", kind: "password" },
      {
        name: "from",
        label: "Default sender",
        kind: "text",
        optional: true,
        placeholder: "Ember <noreply@example.com>",
        help: "Used when a node does not set its own From address.",
      },
    ],
    json: true,
  },
  [CredentialType.NOTION]: {
    label: "Notion integration",
    description:
      "An internal integration token. Share the pages and databases you automate with the integration.",
    docsUrl: "https://www.notion.so/my-integrations",
    logo: "/logos/notion.svg",
    icon: KeyRoundIcon,
    fields: single("Integration token", "ntn_…"),
    json: false,
  },
  [CredentialType.TWILIO]: {
    label: "Twilio",
    description:
      "Account credentials and the phone number messages are sent from.",
    docsUrl: "https://console.twilio.com/",
    logo: "/logos/twilio.svg",
    icon: MessageCircleIcon,
    fields: [
      {
        name: "accountSid",
        label: "Account SID",
        kind: "text",
        placeholder: "AC…",
        section: "Account",
      },
      {
        name: "authToken",
        label: "Auth token",
        kind: "password",
        section: "Account",
      },
      {
        name: "from",
        label: "Default From number",
        kind: "text",
        optional: true,
        section: "Sending",
        placeholder: "+15551234567",
        help: "Used when a node does not set its own From number.",
      },
    ],
    json: true,
  },
  [CredentialType.SENDGRID]: {
    label: "SendGrid",
    description: "An API key with Mail Send permission.",
    docsUrl: "https://app.sendgrid.com/settings/api_keys",
    logo: "/logos/sendgrid.svg",
    icon: MailIcon,
    fields: single("API key", "SG.…"),
    json: false,
  },
  [CredentialType.GOOGLE_SERVICE_ACCOUNT]: {
    label: "Google service account",
    description:
      "A service account key (JSON) from Google Cloud. Share the sheets, folders and calendars you automate with the account's email address.",
    docsUrl: "https://cloud.google.com/iam/docs/keys-create-delete",
    logo: "/logos/google.svg",
    icon: ServerCogIcon,
    fields: single(
      "Service account key",
      '{ "type": "service_account", … }',
      "textarea",
    ),
    json: false,
  },
};

export const secretTypeOptions = (
  Object.keys(secretTypes) as CredentialType[]
).map((value) => ({
  value,
  ...secretTypes[value],
}));

/** Types whose stored value must parse as JSON. */
export const JSON_VALUE_TYPES: CredentialType[] = [
  CredentialType.WHATSAPP,
  CredentialType.SMTP,
  CredentialType.OLLAMA,
  CredentialType.GOOGLE_SERVICE_ACCOUNT,
  CredentialType.TWILIO,
];

/** Generic secrets are addressed by name in templates, so names must be identifiers. */
export const SECRET_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;
