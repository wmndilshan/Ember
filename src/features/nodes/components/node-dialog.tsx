"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useReactFlow } from "@xyflow/react";
import { CopyIcon, FlaskConicalIcon, Loader2Icon } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import { nodeExtras } from "../registry/extras";
import {
  type ConditionRow,
  type FieldSpec,
  type KeyValueRow,
  type NodeData,
  type NodeSpec,
  VARIABLE_NAME_REGEX,
} from "../types";
import { ConditionsEditor } from "./conditions-editor";
import { resolveRunContext } from "../lib/build-run-context";
import {
  VARIABLE_DRAG_MIME,
  variableToken,
} from "../lib/variable-dnd";
import { CredentialSelect } from "./credential-select";
import { JsonTree } from "./json-tree";
import { KeyValueEditor } from "./key-value-editor";
import { KnowledgeSelect } from "./knowledge-select";
import { useNodeRun, useRun } from "./run-state";

type Values = Record<string, unknown>;
type Settings = {
  name?: string;
  notes?: string;
  continueOnError?: boolean;
  retries?: number;
};

const buildDefaults = (spec: NodeSpec, data: NodeData): Values =>
  Object.fromEntries(
    spec.fields.map((field) => {
      const stored = data[field.name];
      if (field.type === "keyvalue" || field.type === "conditions")
        return [field.name, Array.isArray(stored) ? stored : []];
      if (field.type === "boolean")
        return [
          field.name,
          stored === undefined
            ? field.defaultValue === "true"
            : stored === true || stored === "true",
        ];
      return [
        field.name,
        stored === undefined || stored === null
          ? (field.defaultValue ?? "")
          : String(stored),
      ];
    }),
  );

const getWebhookUrl = (path: string, workflowId: string) => {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}${path}?workflowId=${workflowId}`;
};

const CodeList = ({
  items,
}: {
  items: { expr: string; description: string }[];
}) => (
  <ul className="space-y-1 text-sm text-muted-foreground">
    {items.map((item) => (
      <li key={item.expr}>
        <code className="rounded bg-background px-1 py-0.5">{item.expr}</code> –{" "}
        {item.description}
      </li>
    ))}
  </ul>
);

const Pane = ({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <section className={cn("flex min-h-0 flex-col", className)}>
    <h3 className="border-b px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {title}
    </h3>
    <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
  </section>
);

interface Props {
  spec: NodeSpec;
  nodeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: NodeData;
  onSubmit: (values: NodeData) => void;
}

export const NodeDialog = ({
  spec,
  nodeId,
  open,
  onOpenChange,
  data,
  onSubmit,
}: Props) => {
  const trpc = useTRPC();
  const params = useParams();
  const workflowId = params.workflowId as string;
  const { getNodes } = useReactFlow();
  const { execution } = useRun();
  const lastRun = useNodeRun(nodeId);

  const form = useForm<Values>({ defaultValues: buildDefaults(spec, data) });
  const values = form.watch();
  const [tab, setTab] = useState<"parameters" | "settings">("parameters");
  const [settings, setSettings] = useState<Settings>(
    (data.__settings as Settings) ?? {},
  );
  const [sampleText, setSampleText] = useState<string | null>(null);
  const focused = useRef<{
    name: string;
    el: HTMLInputElement | HTMLTextAreaElement;
  } | null>(null);

  const testStep = useMutation(trpc.nodes.test.mutationOptions());
  const testResult = testStep.data;

  // Full step outputs (slim live polls omit them while RUNNING).
  const fullExecution = useQuery({
    ...trpc.executions.getOne.queryOptions({ id: execution?.id ?? "" }),
    enabled: open && !!execution?.id,
    staleTime: 800,
    refetchInterval: (query) =>
      open && query.state.data?.status === "RUNNING" ? 1000 : false,
  });

  // Re-seed from the node each time the dialog opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only reset on open
  useEffect(() => {
    if (!open) return;
    form.reset(buildDefaults(spec, data));
    setSettings((data.__settings as Settings) ?? {});
    setSampleText(null);
    setTab("parameters");
    testStep.reset();
  }, [open]);

  const Extra = nodeExtras[spec.type];
  const webhookUrl = useMemo(
    () =>
      spec.webhookPath
        ? getWebhookUrl(spec.webhookPath, workflowId)
        : undefined,
    [spec.webhookPath, workflowId],
  );

  const runContext = useMemo(() => {
    const output = fullExecution.data?.output ?? execution?.output;
    const steps = fullExecution.data?.steps ?? execution?.steps;
    return resolveRunContext(output, steps, getNodes());
  }, [
    fullExecution.data?.output,
    fullExecution.data?.steps,
    execution?.output,
    execution?.steps,
    getNodes,
  ]);

  const isVisible = (field: FieldSpec) =>
    !field.showWhen ||
    field.showWhen.in.includes(String(values[field.showWhen.field] ?? ""));

  const collect = (submitted: Values): NodeData => {
    const next: NodeData = {};
    for (const field of spec.fields)
      if (isVisible(field)) next[field.name] = submitted[field.name];
    const cleaned: Settings = {
      ...(settings.name?.trim() ? { name: settings.name.trim() } : {}),
      ...(settings.notes?.trim() ? { notes: settings.notes } : {}),
      ...(settings.continueOnError ? { continueOnError: true } : {}),
      ...(settings.retries ? { retries: settings.retries } : {}),
    };
    if (Object.keys(cleaned).length) next.__settings = cleaned;
    return next;
  };

  const handleSubmit = (submitted: Values) => {
    onSubmit(collect(submitted));
    onOpenChange(false);
  };

  const insertAtCaret = useCallback(
    (
      name: string,
      el: HTMLInputElement | HTMLTextAreaElement,
      token: string,
    ) => {
      const current = String(form.getValues(name) ?? "");
      const start = el.selectionStart ?? current.length;
      const end = el.selectionEnd ?? start;
      form.setValue(name, current.slice(0, start) + token + current.slice(end), {
        shouldDirty: true,
      });
      requestAnimationFrame(() => {
        el.focus();
        const caret = start + token.length;
        el.setSelectionRange(caret, caret);
      });
    },
    [form],
  );

  const insertVariable = (path: string) => {
    const target = focused.current;
    if (!target) {
      toast.info("Click into a field first, then pick or drag a variable");
      return;
    }
    insertAtCaret(target.name, target.el, variableToken(path));
  };

  const runTest = () => {
    let context = runContext;
    if (sampleText !== null) {
      try {
        context = JSON.parse(sampleText || "{}");
      } catch {
        toast.error("Sample data is not valid JSON");
        return;
      }
    }
    testStep.mutate({
      type: spec.type,
      data: collect(form.getValues()),
      context,
    });
  };

  const track = (name: string) => ({
    onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      focused.current = { name, el: e.currentTarget };
    },
    onDragOver: (e: React.DragEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (
        e.dataTransfer.types.includes(VARIABLE_DRAG_MIME) ||
        e.dataTransfer.types.includes("text/plain")
      ) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    },
    onDrop: (e: React.DragEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const path =
        e.dataTransfer.getData(VARIABLE_DRAG_MIME) ||
        e.dataTransfer.getData("text/plain").replace(/^\{\{|\}\}$/g, "");
      if (!path) return;
      e.preventDefault();
      const el = e.currentTarget;
      focused.current = { name, el };
      insertAtCaret(name, el, variableToken(path));
    },
  });

  const renderControl = (
    field: FieldSpec,
    value: unknown,
    onChange: (v: unknown) => void,
  ) => {
    switch (field.type) {
      case "textarea":
      case "code":
      case "json":
        return (
          <Textarea
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            rows={field.rows ?? 4}
            className="min-h-20 font-mono text-sm"
            {...track(field.name)}
          />
        );
      case "number":
        return (
          <Input
            type="number"
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            {...track(field.name)}
          />
        );
      case "boolean":
        return <Switch checked={value === true} onCheckedChange={onChange} />;
      case "select":
        return (
          <Select value={String(value ?? "")} onValueChange={onChange}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select…" />
            </SelectTrigger>
            <SelectContent>
              {field.options?.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      case "multiselect": {
        const selected = String(value ?? "")
          .split(",")
          .filter(Boolean);
        return (
          <div className="flex flex-wrap gap-2">
            {field.options?.map((option) => {
              const on = selected.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() =>
                    onChange(
                      (on
                        ? selected.filter((v) => v !== option.value)
                        : [...selected, option.value]
                      ).join(","),
                    )
                  }
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-sm",
                    on
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-accent",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        );
      }
      case "keyvalue":
        return (
          <KeyValueEditor
            fieldName={field.name}
            value={(value as KeyValueRow[]) ?? []}
            onChange={onChange}
            keyPlaceholder={field.keyPlaceholder}
            valuePlaceholder={field.valuePlaceholder}
            onFocusField={(el, name) => {
              focused.current = { name, el };
            }}
          />
        );
      case "knowledge":
        return (
          <KnowledgeSelect value={String(value ?? "")} onChange={onChange} />
        );
      case "conditions":
        return (
          <ConditionsEditor
            fieldName={field.name}
            value={(value as ConditionRow[]) ?? []}
            onChange={onChange}
            onFocusField={(el, name) => {
              focused.current = { name, el };
            }}
          />
        );
      case "credential":
        return field.credentialType ? (
          <CredentialSelect
            type={field.credentialType}
            value={String(value ?? "")}
            onChange={onChange}
            optional={!field.required}
          />
        ) : null;
      default:
        return (
          <Input
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            {...track(field.name)}
          />
        );
    }
  };

  const fieldRules = (field: FieldSpec) => ({
    validate: (v: unknown) => {
      if (!isVisible(field)) return true;
      const empty =
        field.type === "keyvalue"
          ? !(Array.isArray(v) && v.some((r) => r?.key))
          : field.type === "conditions"
            ? !(Array.isArray(v) && v.some((r) => r?.left))
            : !String(v ?? "").trim();
      if (field.required && field.type !== "boolean" && empty)
        return `${field.label} is required`;
      if (
        field.name === "variableName" &&
        !VARIABLE_NAME_REGEX.test(String(v ?? ""))
      ) {
        return "Use letters, numbers and underscores; must not start with a number";
      }
      if (field.type === "json" && String(v ?? "").trim()) {
        try {
          JSON.parse(String(v));
        } catch {
          return "Must be valid JSON";
        }
      }
      return true;
    },
  });

  const lastOutput = testResult
    ? testResult.ok
      ? testResult.output
      : undefined
    : lastRun?.output;
  const lastError =
    testResult && !testResult.ok
      ? testResult.error
      : testResult
        ? undefined
        : (lastRun?.error ?? undefined);
  const hasOutput = testResult ? testResult.ok : lastRun?.status === "SUCCESS";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[88vh] w-[96vw] flex-col gap-0 p-0 sm:max-w-[1280px]">
        <DialogHeader className="border-b px-5 py-3">
          <DialogTitle>{settings.name?.trim() || spec.label}</DialogTitle>
          <DialogDescription>{spec.description}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[18rem_minmax(0,1fr)_22rem] lg:divide-x">
          <Pane title="Input" className="hidden lg:flex">
            {Object.keys(runContext).length ? (
              <JsonTree data={runContext} onPick={insertVariable} />
            ) : (
              <p className="text-sm text-muted-foreground">
                No data yet. Run Test workflow — as soon as earlier nodes
                finish, their outputs appear here. Click or drag a value onto a
                field to insert {"{{variable}}"}.
              </p>
            )}
            <div className="mt-4 space-y-1 border-t pt-3">
              <Label className="text-xs">
                Sample data for “Test step” (JSON)
              </Label>
              <Textarea
                value={sampleText ?? JSON.stringify(runContext, null, 2)}
                onChange={(e) => setSampleText(e.target.value)}
                rows={6}
                className="font-mono text-xs"
              />
            </div>
          </Pane>

          <section className="flex min-h-0 flex-col">
            <div className="flex gap-1 border-b px-4 pt-2">
              {(["parameters", "settings"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTab(value)}
                  className={cn(
                    "border-b-2 px-3 py-1.5 text-sm capitalize",
                    tab === value
                      ? "border-primary font-medium"
                      : "border-transparent text-muted-foreground",
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {tab === "parameters" ? (
                <div className="space-y-4">
                  {webhookUrl && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Webhook URL</p>
                      <div className="flex gap-2">
                        <Input
                          value={webhookUrl}
                          readOnly
                          className="font-mono text-sm"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(webhookUrl);
                              toast.success("Webhook URL copied");
                            } catch {
                              toast.error("Failed to copy URL");
                            }
                          }}
                        >
                          <CopyIcon className="size-4" />
                        </Button>
                      </div>
                    </div>
                  )}

                  {spec.help && (
                    <div className="space-y-1 rounded-lg bg-muted p-4">
                      <h4 className="text-sm font-medium">Setup</h4>
                      <ol className="list-inside list-decimal space-y-1 text-sm text-muted-foreground">
                        {spec.help.map((step) => {
                          const text =
                            typeof step === "string" ? step : step.text;
                          return (
                            <li key={text}>
                              {text}
                              {typeof step !== "string" && (
                                <>
                                  {" "}
                                  <a
                                    href={step.href}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-medium text-primary hover:underline"
                                  >
                                    {step.linkLabel ?? "Learn more"}
                                  </a>
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  )}

                  {Extra && (
                    <Extra
                      webhookUrl={webhookUrl}
                      workflowId={workflowId}
                      values={values}
                    />
                  )}

                  <Form {...form}>
                    <form
                      id="node-form"
                      onSubmit={form.handleSubmit(handleSubmit)}
                      className="space-y-4"
                    >
                      {spec.fields.map((field) =>
                        isVisible(field) ? (
                          <FormField
                            key={field.name}
                            control={form.control}
                            name={field.name}
                            rules={fieldRules(field)}
                            render={({ field: rhf }) => (
                              <FormItem>
                                <FormLabel>{field.label}</FormLabel>
                                <FormControl>
                                  {renderControl(
                                    field,
                                    rhf.value,
                                    rhf.onChange,
                                  )}
                                </FormControl>
                                {field.description && (
                                  <FormDescription>
                                    {field.description}
                                  </FormDescription>
                                )}
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        ) : null,
                      )}
                    </form>
                  </Form>

                  {spec.variables && (
                    <div className="space-y-1 rounded-lg bg-muted p-4">
                      <h4 className="text-sm font-medium">Output variables</h4>
                      <CodeList items={spec.variables} />
                    </div>
                  )}
                </div>
              ) : (
                <div className="max-w-md space-y-4">
                  <div className="space-y-2">
                    <Label>Node name</Label>
                    <Input
                      value={settings.name ?? ""}
                      placeholder={spec.label}
                      onChange={(e) =>
                        setSettings({ ...settings, name: e.target.value })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                    <div>
                      <p className="text-sm font-medium">Continue on error</p>
                      <p className="text-xs text-muted-foreground">
                        Keep running; the error is stored as{" "}
                        {"{{variable.error}}"}.
                      </p>
                    </div>
                    <Switch
                      checked={!!settings.continueOnError}
                      onCheckedChange={(v) =>
                        setSettings({ ...settings, continueOnError: v })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Retries on failure</Label>
                    <Input
                      type="number"
                      min={0}
                      max={5}
                      value={settings.retries ?? 0}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          retries: Math.min(
                            5,
                            Math.max(0, Number(e.target.value) || 0),
                          ),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Notes</Label>
                    <Textarea
                      rows={4}
                      value={settings.notes ?? ""}
                      onChange={(e) =>
                        setSettings({ ...settings, notes: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          <Pane
            title={testResult ? "Output · test" : "Output · last run"}
            className="hidden lg:flex"
          >
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mb-3 w-full"
              onClick={runTest}
              disabled={testStep.isPending}
            >
              {testStep.isPending ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <FlaskConicalIcon className="size-4" />
              )}
              Test step
            </Button>
            {lastError && (
              <p className="mb-3 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                {lastError}
              </p>
            )}
            {hasOutput &&
            lastOutput !== undefined &&
            lastOutput !== null &&
            typeof lastOutput === "object" ? (
              <JsonTree
                data={
                  Array.isArray(lastOutput)
                    ? { items: lastOutput }
                    : (lastOutput as Record<string, unknown>)
                }
              />
            ) : hasOutput ? (
              <pre className="whitespace-pre-wrap rounded bg-muted p-2 text-xs">
                {String(lastOutput ?? "No output")}
              </pre>
            ) : !lastError ? (
              <p className="text-sm text-muted-foreground">
                Press “Test step” to run just this node with the sample data.
                Note: nodes that send messages or call APIs really do it.
              </p>
            ) : null}
            {testResult && (
              <p className="mt-3 text-xs text-muted-foreground">
                {testResult.durationMs} ms
              </p>
            )}
            {testResult?.ok && testResult.branches && (
              <p className="mt-1 text-xs text-muted-foreground">
                Branch: {testResult.branches.join(", ")}
              </p>
            )}
          </Pane>
        </div>

        <DialogFooter className="border-t px-5 py-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form="node-form">
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
