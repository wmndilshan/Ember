import { spec as agentSpec } from "../ai/agent/spec";
import { spec as anthropicSpec } from "../ai/anthropic/spec";
import { spec as deepseekSpec } from "../ai/deepseek/spec";
import { spec as geminiSpec } from "../ai/gemini/spec";
import { spec as groqSpec } from "../ai/groq/spec";
import { spec as knowledgeQaSpec } from "../ai/knowledge-qa/spec";
import { spec as memorySpec } from "../ai/memory/spec";
import { spec as mistralSpec } from "../ai/mistral/spec";
import { modelSpecs } from "../ai/models/spec";
import { spec as ollamaSpec } from "../ai/ollama/spec";
import { spec as openaiSpec } from "../ai/openai/spec";
import { spec as openrouterSpec } from "../ai/openrouter/spec";
import { spec as toolCalculatorSpec } from "../ai/tools/calculator/spec";
import { spec as toolHttpSpec } from "../ai/tools/http/spec";
import { spec as toolKnowledgeSpec } from "../ai/tools/knowledge/spec";
import { spec as toolNodeSpec } from "../ai/tools/node/spec";
import { spec as vectorStoreSpec } from "../ai/vector-store/spec";
import { spec as xaiSpec } from "../ai/xai/spec";
import { spec as discordSpec } from "../apps/discord/spec";
import { spec as emailSpec } from "../apps/email/spec";
import { spec as githubSpec } from "../apps/github/spec";
import { spec as gmailSpec } from "../apps/gmail/spec";
import { spec as googleCalendarSpec } from "../apps/google-calendar/spec";
import { spec as googleDriveSpec } from "../apps/google-drive/spec";
import { spec as googleSheetsSpec } from "../apps/google-sheets/spec";
import { spec as slackSpec } from "../apps/slack/spec";
import { spec as telegramSpec } from "../apps/telegram/spec";
import { spec as whatsappSpec } from "../apps/whatsapp/spec";
import { spec as codeSpec } from "../data/code/spec";
import { spec as datetimeSpec } from "../data/datetime/spec";
import { spec as filterSpec } from "../data/filter/spec";
import { spec as httpRequestSpec } from "../data/http-request/spec";
import { spec as jsonParseSpec } from "../data/json-parse/spec";
import { spec as setSpec } from "../data/set/spec";
import { spec as ifSpec } from "../flow/if/spec";
import { spec as switchSpec } from "../flow/switch/spec";
import { spec as waitSpec } from "../flow/wait/spec";
import { spec as chatTriggerSpec } from "../triggers/chat/spec";
import { spec as googleFormSpec } from "../triggers/google-form/spec";
import { spec as manualSpec } from "../triggers/manual/spec";
import { spec as scheduleSpec } from "../triggers/schedule/spec";
import { spec as stripeSpec } from "../triggers/stripe/spec";
import { spec as telegramTriggerSpec } from "../triggers/telegram/spec";
import { spec as webhookSpec } from "../triggers/webhook/spec";
import { spec as whatsappTriggerSpec } from "../triggers/whatsapp/spec";
import type { NodeSpec } from "../types";

/** Every node available in the editor, in selector order. */
export const nodeSpecs: NodeSpec[] = [
  manualSpec,
  webhookSpec,
  scheduleSpec,
  googleFormSpec,
  stripeSpec,
  whatsappTriggerSpec,
  telegramTriggerSpec,
  chatTriggerSpec,
  ifSpec,
  switchSpec,
  waitSpec,
  httpRequestSpec,
  setSpec,
  codeSpec,
  jsonParseSpec,
  datetimeSpec,
  filterSpec,
  openaiSpec,
  anthropicSpec,
  deepseekSpec,
  groqSpec,
  mistralSpec,
  xaiSpec,
  openrouterSpec,
  ollamaSpec,
  agentSpec,
  knowledgeQaSpec,
  vectorStoreSpec,
  ...modelSpecs,
  memorySpec,
  toolKnowledgeSpec,
  toolHttpSpec,
  toolCalculatorSpec,
  toolNodeSpec,
  geminiSpec,
  discordSpec,
  slackSpec,
  telegramSpec,
  whatsappSpec,
  emailSpec,
  githubSpec,
  googleSheetsSpec,
  gmailSpec,
  googleDriveSpec,
  googleCalendarSpec,
];

export const specByType = new Map(nodeSpecs.map((spec) => [spec.type, spec]));
