"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2Icon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  Loader2Icon,
  ServerCogIcon,
  SparklesIcon,
  XCircleIcon,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CredentialType } from "@/generated/prisma";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

export interface ActiveAIProviderConfig {
  provider: string;
  model: string;
  apiKey?: string;
  baseURL?: string;
}

export const PROVIDERS = [
  {
    id: "deepseek",
    type: CredentialType.DEEPSEEK,
    name: "DeepSeek",
    badge: "Recommended",
    logo: "/logos/deepseek.svg",
    defaultModel: "deepseek-chat",
    models: [
      { id: "deepseek-chat", label: "DeepSeek-V3" },
      { id: "deepseek-reasoner", label: "DeepSeek-R1" },
    ],
    description: "Highly capable and cost-effective models for workflow generation.",
    docsUrl: "https://platform.deepseek.com/api_keys",
    placeholder: "sk-...",
  },
  {
    id: "gemini",
    type: CredentialType.GEMINI,
    name: "Google Gemini",
    logo: "/logos/gemini.svg",
    defaultModel: "gemini-2.5-flash",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-1.5-pro", label: "Gemini 1.5 Pro" },
    ],
    description: "Fast multimodal AI with large context window from Google.",
    docsUrl: "https://aistudio.google.com/apikey",
    placeholder: "AIza...",
  },
  {
    id: "groq",
    type: CredentialType.GROQ,
    name: "Groq",
    logo: "/logos/groq.svg",
    defaultModel: "llama-3.3-70b-versatile",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" },
      { id: "mixtral-8x7b-32768", label: "Mixtral 8x7B" },
    ],
    description: "Ultra-fast low-latency LPU inference.",
    docsUrl: "https://console.groq.com/keys",
    placeholder: "gsk_...",
  },
  {
    id: "openai",
    type: CredentialType.OPENAI,
    name: "OpenAI",
    logo: "/logos/openai.svg",
    defaultModel: "gpt-4o",
    models: [
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-4o-mini", label: "GPT-4o mini" },
    ],
    description: "Flagship GPT models for agent reasoning and tool usage.",
    docsUrl: "https://platform.openai.com/api-keys",
    placeholder: "sk-...",
  },
  {
    id: "anthropic",
    type: CredentialType.ANTHROPIC,
    name: "Anthropic",
    logo: "/logos/anthropic.svg",
    defaultModel: "claude-3-5-sonnet-latest",
    models: [
      { id: "claude-3-5-sonnet-latest", label: "Claude 3.5 Sonnet" },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku" },
    ],
    description: "High-accuracy code and tool execution with Claude.",
    docsUrl: "https://console.anthropic.com/settings/keys",
    placeholder: "sk-ant-...",
  },
  {
    id: "openrouter",
    type: CredentialType.OPENROUTER,
    name: "OpenRouter",
    logo: "/logos/openrouter.svg",
    defaultModel: "google/gemini-2.0-flash-001",
    models: [
      { id: "google/gemini-2.0-flash-001", label: "Gemini 2.0 Flash" },
      { id: "deepseek/deepseek-chat", label: "DeepSeek V3" },
    ],
    description: "Unified API gateway supporting hundreds of leading models.",
    docsUrl: "https://openrouter.ai/keys",
    placeholder: "sk-or-...",
  },
  {
    id: "ollama",
    type: CredentialType.OLLAMA,
    name: "Ollama (Local)",
    logo: "/logos/ollama.svg",
    defaultModel: "llama3.2",
    models: [
      { id: "llama3.2", label: "Llama 3.2" },
      { id: "deepseek-r1:8b", label: "DeepSeek R1 8B" },
    ],
    description: "Run local open-weight models privately on your machine.",
    docsUrl: "https://ollama.com",
    placeholder: "http://localhost:11434",
  },
] as const;

export const LOCAL_STORAGE_PROVIDER_KEY = "ember_active_ai_provider";

export function getStoredActiveProvider(): ActiveAIProviderConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PROVIDER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredActiveProvider(config: ActiveAIProviderConfig) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_STORAGE_PROVIDER_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

interface ProviderSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProviderActivated?: (config: ActiveAIProviderConfig) => void;
}

export function ProviderSettingsDialog({
  open,
  onOpenChange,
  onProviderActivated,
}: ProviderSettingsDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const { data: statusData, isLoading: isStatusLoading } = useQuery(
    trpc.chat.getProviderStatus.queryOptions(),
  );

  const testMutation = useMutation(trpc.credentials.test.mutationOptions());
  const createMutation = useMutation(trpc.credentials.create.mutationOptions());
  const updateMutation = useMutation(trpc.credentials.update.mutationOptions());

  const [selectedProviderId, setSelectedProviderId] = useState<string>("deepseek");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState("deepseek-chat");
  const [baseURL, setBaseURL] = useState("");
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);

  const activeProvider =
    PROVIDERS.find((p) => p.id === selectedProviderId) ?? PROVIDERS[0];

  // Match saved credential for current provider
  const savedCred = statusData?.savedCredentials?.find(
    (c) => c.type === activeProvider.type,
  );
  const hasEnv = Boolean(
    statusData?.envConfigured?.[selectedProviderId as keyof typeof statusData.envConfigured],
  );

  // Sync initial configuration on open or provider change
  useEffect(() => {
    if (!open) return;
    const stored = getStoredActiveProvider();
    if (stored?.provider) {
      setSelectedProviderId(stored.provider);
      setModel(stored.model || "deepseek-chat");
      setBaseURL(stored.baseURL || "");
    } else if (statusData?.defaultProvider) {
      setSelectedProviderId(statusData.defaultProvider);
      const defP = PROVIDERS.find((p) => p.id === statusData.defaultProvider);
      setModel(defP?.defaultModel || "deepseek-chat");
    }
  }, [open, statusData]);

  // Handle provider switch
  const handleSelectProvider = (provId: string) => {
    setSelectedProviderId(provId);
    const p = PROVIDERS.find((x) => x.id === provId) ?? PROVIDERS[0];
    setModel(p.defaultModel);
    setApiKey("");
    setTestResult(null);
    if (provId === "ollama") {
      setBaseURL("http://localhost:11434/v1");
    } else {
      setBaseURL("");
    }
  };

  // Test connection
  const handleTestConnection = async () => {
    setTestResult(null);
    const keyToTest = apiKey.trim();

    if (!keyToTest && !savedCred && !hasEnv && selectedProviderId !== "ollama") {
      setTestResult({
        ok: false,
        message: "Please enter an API key to test.",
      });
      return;
    }

    try {
      let res: { ok: boolean; message: string };
      if (keyToTest) {
        res = await testMutation.mutateAsync({
          type: activeProvider.type,
          value: keyToTest,
        });
      } else if (savedCred) {
        res = await testMutation.mutateAsync({
          id: savedCred.id,
          type: activeProvider.type,
        });
      } else {
        // Test fallback env
        res = await testMutation.mutateAsync({
          type: activeProvider.type,
          value: "test",
        });
      }

      setTestResult(res);
      if (res.ok) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestResult({ ok: false, message: msg });
      toast.error(msg);
    }
  };

  // Save & Activate
  const handleSaveAndActivate = async () => {
    setIsSaving(true);
    try {
      const trimmedKey = apiKey.trim();

      // If user entered a new key, save or update in database
      if (trimmedKey) {
        if (savedCred?.id) {
          await updateMutation.mutateAsync({
            id: savedCred.id,
            name: `${activeProvider.name} (Workflow Builder)`,
            type: activeProvider.type,
            value: trimmedKey,
          });
        } else {
          await createMutation.mutateAsync({
            name: `${activeProvider.name} (Workflow Builder)`,
            type: activeProvider.type,
            value: trimmedKey,
          });
        }
      }

      const activeConfig: ActiveAIProviderConfig = {
        provider: activeProvider.id,
        model: model.trim() || activeProvider.defaultModel,
        apiKey: trimmedKey || undefined,
        baseURL: baseURL.trim() || undefined,
      };

      setStoredActiveProvider(activeConfig);
      onProviderActivated?.(activeConfig);

      // Refresh cache
      void queryClient.invalidateQueries(trpc.chat.getProviderStatus.queryFilter());
      void queryClient.invalidateQueries(trpc.credentials.getMany.queryFilter());

      toast.success(`${activeProvider.name} activated for Workflow Builder!`);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save provider");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <SparklesIcon className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">
                AI Provider & API Key Settings
              </DialogTitle>
              <DialogDescription className="text-xs">
                Configure DeepSeek, OpenAI, Gemini, or Groq for Ember Assistant.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Provider Selection Tabs */}
        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-muted-foreground">
              Select AI Provider
            </Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PROVIDERS.map((p) => {
                const isSelected = p.id === selectedProviderId;
                const isConfigured =
                  statusData?.savedCredentials?.some((c) => c.type === p.type) ||
                  Boolean(
                    statusData?.envConfigured?.[
                      p.id as keyof typeof statusData.envConfigured
                    ],
                  );

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectProvider(p.id)}
                    className={cn(
                      "flex items-center gap-2 p-2.5 rounded-lg border text-left transition-all",
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/20 shadow-xs"
                        : "border-border hover:bg-muted/50",
                    )}
                  >
                    <div className="relative size-5 shrink-0 flex items-center justify-center">
                      <Image
                        src={p.logo}
                        alt={p.name}
                        width={20}
                        height={20}
                        className="object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-medium truncate">
                          {p.name}
                        </span>
                        {"badge" in p && p.badge ? (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-primary/15 text-primary font-semibold">
                            ★
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        {isConfigured ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-0.5">
                            <span className="size-1 rounded-full bg-emerald-500" />
                            Ready
                          </span>
                        ) : (
                          "Needs Key"
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Provider Details & Status */}
          <div className="rounded-lg border bg-muted/30 p-3.5 space-y-3">
            <div className="flex items-start justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-semibold">{activeProvider.name}</h4>
                  {savedCred && (
                    <Badge variant="outline" className="text-[10px] py-0 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                      Saved in Credentials
                    </Badge>
                  )}
                  {hasEnv && (
                    <Badge variant="outline" className="text-[10px] py-0 text-blue-600 dark:text-blue-400 border-blue-500/30">
                      Found in .env
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {activeProvider.description}
                </p>
              </div>

              {activeProvider.docsUrl && (
                <a
                  href={activeProvider.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-primary hover:underline flex items-center gap-1 shrink-0"
                >
                  Get API Key
                  <ExternalLinkIcon className="size-3" />
                </a>
              )}
            </div>

            {/* API Key Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="provider-api-key" className="text-xs">
                  {activeProvider.name} API Key
                </Label>
                {savedCred && !apiKey && (
                  <span className="text-[10px] text-muted-foreground">
                    Using saved encrypted key
                  </span>
                )}
              </div>
              <div className="relative">
                <Input
                  id="provider-api-key"
                  type={showKey ? "text" : "password"}
                  placeholder={
                    savedCred
                      ? "•••••••••••••••••••••••• (saved - leave blank to keep)"
                      : activeProvider.placeholder
                  }
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setTestResult(null);
                  }}
                  className="pr-10 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showKey ? (
                    <EyeOffIcon className="size-3.5" />
                  ) : (
                    <EyeIcon className="size-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Model Selection & Pills */}
            <div className="space-y-1.5">
              <Label htmlFor="provider-model" className="text-xs">
                Model Name
              </Label>
              <Input
                id="provider-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={activeProvider.defaultModel}
                className="text-xs font-mono"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeProvider.models.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModel(m.id)}
                    className={cn(
                      "text-[10px] px-2 py-0.5 rounded-md border transition-colors",
                      model === m.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background hover:bg-muted text-muted-foreground",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Base URL (Optional) */}
            <div className="space-y-1.5">
              <Label htmlFor="provider-base-url" className="text-xs text-muted-foreground">
                Base URL <span className="text-[10px]">(Optional / Custom Proxy)</span>
              </Label>
              <Input
                id="provider-base-url"
                value={baseURL}
                onChange={(e) => setBaseURL(e.target.value)}
                placeholder={
                  selectedProviderId === "ollama"
                    ? "http://localhost:11434/v1"
                    : "Default provider endpoint"
                }
                className="text-xs font-mono"
              />
            </div>
          </div>

          {/* Test Result Message */}
          {testResult && (
            <Alert
              variant={testResult.ok ? "default" : "destructive"}
              className={cn(
                "py-2.5",
                testResult.ok &&
                  "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
              )}
            >
              {testResult.ok ? (
                <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <XCircleIcon className="size-4" />
              )}
              <AlertTitle className="text-xs font-semibold">
                {testResult.ok ? "Connection Successful" : "Connection Failed"}
              </AlertTitle>
              <AlertDescription className="text-xs">
                {testResult.message}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0 pt-3 border-t">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTestConnection}
            disabled={testMutation.isPending}
            className="text-xs gap-1.5"
          >
            {testMutation.isPending ? (
              <>
                <Loader2Icon className="size-3.5 animate-spin" />
                Testing...
              </>
            ) : (
              <>
                <ServerCogIcon className="size-3.5" />
                Test Connection
              </>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleSaveAndActivate}
            disabled={isSaving || testMutation.isPending}
            className="text-xs gap-1.5"
          >
            {isSaving ? (
              <>
                <Loader2Icon className="size-3.5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <KeyRoundIcon className="size-3.5" />
                Save & Use Provider
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
