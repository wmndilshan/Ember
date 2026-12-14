import vm from "node:vm";
import { createExecutor, fail, requireFields } from "../../_shared/executor";

export const executor = createExecutor<{ code?: string }>({
  name: "code",
  defaultVariable: "code",
  run: async ({ data, context }) => {
    requireFields("Code", data, { code: "Code" });

    // Structured-clone the input so the snippet can't mutate shared state.
    const sandbox = vm.createContext({ input: structuredClone(context) });
    let result: unknown;
    try {
      const script = new vm.Script(`(async () => {\n${data.code}\n})()`);
      result = await script.runInContext(sandbox, { timeout: 1000 });
    } catch (error) {
      return fail(
        `Code: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    // Normalise to JSON so non-serialisable values fail here, not in Inngest.
    return { output: JSON.parse(JSON.stringify(result ?? null)) };
  },
});
