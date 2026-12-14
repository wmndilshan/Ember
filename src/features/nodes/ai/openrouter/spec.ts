import { getProvider } from "../provider-meta";
import { createAiSpec } from "../spec-factory";

export const spec = createAiSpec(getProvider("openrouter"));
