import "server-only";
import type { NodeType } from "@/generated/prisma";
import type { NodeExecutor } from "../_shared/executor";
import type { SubNodeType } from "../_shared/subnode-types";
import { executor as agentExecutor } from "../ai/agent/executor";
import { executor as anthropicExecutor } from "../ai/anthropic/executor";
import { executor as deepseekExecutor } from "../ai/deepseek/executor";
import { executor as geminiExecutor } from "../ai/gemini/executor";
import { executor as groqExecutor } from "../ai/groq/executor";
import { executor as knowledgeQaExecutor } from "../ai/knowledge-qa/executor";
import { executor as mistralExecutor } from "../ai/mistral/executor";
import { executor as ollamaExecutor } from "../ai/ollama/executor";
import { executor as openaiExecutor } from "../ai/openai/executor";
import { executor as openrouterExecutor } from "../ai/openrouter/executor";
import { executor as vectorStoreExecutor } from "../ai/vector-store/executor";
import { executor as xaiExecutor } from "../ai/xai/executor";
import { executor as discordExecutor } from "../apps/discord/executor";
import { executor as emailExecutor } from "../apps/email/executor";
import { executor as githubExecutor } from "../apps/github/executor";
import { executor as gmailExecutor } from "../apps/gmail/executor";
import { executor as googleCalendarExecutor } from "../apps/google-calendar/executor";
import { executor as googleDriveExecutor } from "../apps/google-drive/executor";
import { executor as googleSheetsExecutor } from "../apps/google-sheets/executor";
import { executor as notionExecutor } from "../apps/notion/executor";
import { executor as sendgridExecutor } from "../apps/sendgrid/executor";
import { executor as slackExecutor } from "../apps/slack/executor";
import { executor as telegramExecutor } from "../apps/telegram/executor";
import { executor as twilioExecutor } from "../apps/twilio/executor";
import { executor as whatsappExecutor } from "../apps/whatsapp/executor";
import { executor as codeExecutor } from "../data/code/executor";
import { executor as datetimeExecutor } from "../data/datetime/executor";
import { executor as filterExecutor } from "../data/filter/executor";
import { executor as httpRequestExecutor } from "../data/http-request/executor";
import { executor as jsonParseExecutor } from "../data/json-parse/executor";
import { executor as rssExecutor } from "../data/rss/executor";
import { executor as setExecutor } from "../data/set/executor";
import { executor as templateExecutor } from "../data/template/executor";
import { executor as executeWorkflowExecutor } from "../flow/execute-workflow/executor";
import { executor as ifExecutor } from "../flow/if/executor";
import { executor as mergeExecutor } from "../flow/merge/executor";
import { executor as stopExecutor } from "../flow/stop/executor";
import { executor as switchExecutor } from "../flow/switch/executor";
import { executor as waitExecutor } from "../flow/wait/executor";
import { executor as webhookResponseExecutor } from "../flow/webhook-response/executor";
import { executor as chatTriggerExecutor } from "../triggers/chat/executor";
import { executor as googleFormExecutor } from "../triggers/google-form/executor";
import { executor as manualExecutor } from "../triggers/manual/executor";
import { executor as scheduleExecutor } from "../triggers/schedule/executor";
import { executor as stripeExecutor } from "../triggers/stripe/executor";
import { executor as telegramTriggerExecutor } from "../triggers/telegram/executor";
import { executor as webhookExecutor } from "../triggers/webhook/executor";
import { executor as whatsappTriggerExecutor } from "../triggers/whatsapp/executor";

/** INITIAL is the editor's placeholder node and is never executed. */
export const executors: Record<
  Exclude<NodeType, "INITIAL" | SubNodeType>,
  NodeExecutor
> = {
  MANUAL_TRIGGER: manualExecutor,
  WEBHOOK_TRIGGER: webhookExecutor,
  SCHEDULE_TRIGGER: scheduleExecutor,
  GOOGLE_FORM_TRIGGER: googleFormExecutor,
  STRIPE_TRIGGER: stripeExecutor,
  WHATSAPP_TRIGGER: whatsappTriggerExecutor,
  TELEGRAM_TRIGGER: telegramTriggerExecutor,
  CHAT_TRIGGER: chatTriggerExecutor,
  AI_AGENT: agentExecutor,
  VECTOR_STORE: vectorStoreExecutor,
  KNOWLEDGE_QA: knowledgeQaExecutor,
  IF: ifExecutor,
  SWITCH: switchExecutor,
  WAIT: waitExecutor,
  MERGE: mergeExecutor,
  STOP: stopExecutor,
  EXECUTE_WORKFLOW: executeWorkflowExecutor,
  WEBHOOK_RESPONSE: webhookResponseExecutor,
  HTTP_REQUEST: httpRequestExecutor,
  SET: setExecutor,
  CODE: codeExecutor,
  JSON_PARSE: jsonParseExecutor,
  DATETIME: datetimeExecutor,
  FILTER: filterExecutor,
  TEMPLATE: templateExecutor,
  RSS_READ: rssExecutor,
  OPENAI: openaiExecutor,
  ANTHROPIC: anthropicExecutor,
  DEEPSEEK: deepseekExecutor,
  GROQ: groqExecutor,
  MISTRAL: mistralExecutor,
  XAI: xaiExecutor,
  OPENROUTER: openrouterExecutor,
  OLLAMA: ollamaExecutor,
  GEMINI: geminiExecutor,
  DISCORD: discordExecutor,
  SLACK: slackExecutor,
  TELEGRAM: telegramExecutor,
  WHATSAPP: whatsappExecutor,
  EMAIL: emailExecutor,
  GITHUB: githubExecutor,
  NOTION: notionExecutor,
  TWILIO: twilioExecutor,
  SENDGRID: sendgridExecutor,
  GOOGLE_SHEETS: googleSheetsExecutor,
  GMAIL: gmailExecutor,
  GOOGLE_DRIVE: googleDriveExecutor,
  GOOGLE_CALENDAR: googleCalendarExecutor,
};

export const getExecutor = (type: NodeType): NodeExecutor => {
  const executor = executors[type as keyof typeof executors];
  if (!executor) {
    throw new Error(`No executor found for node type: ${type}`);
  }
  return executor;
};
