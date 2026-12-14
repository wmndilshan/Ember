import { createAiExecutor } from "../executor-factory";
import { getProvider } from "../provider-meta";

export const executor = createAiExecutor(getProvider("openrouter"));
