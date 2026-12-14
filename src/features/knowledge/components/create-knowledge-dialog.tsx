"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCredentialsByType } from "@/features/credentials/hooks/use-credentials";
import {
  EMBEDDING_PROVIDERS,
  providerById,
} from "@/features/nodes/ai/provider-meta";
import { useTRPC } from "@/trpc/client";

const Field = ({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  htmlFor?: string;
}) => (
  <div className="space-y-2">
    <Label htmlFor={htmlFor}>{label}</Label>
    {children}
    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
  </div>
);

export const CreateKnowledgeDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const create = useMutation(trpc.knowledge.create.mutationOptions());

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [providerId, setProviderId] = useState(EMBEDDING_PROVIDERS[0].id);
  const provider = providerById(providerId);
  const [model, setModel] = useState(
    EMBEDDING_PROVIDERS[0].embeddings?.defaultModel ?? "",
  );
  const [credentialId, setCredentialId] = useState("");
  const [chunkSize, setChunkSize] = useState("1000");
  const [chunkOverlap, setChunkOverlap] = useState("150");

  const { data: credentials } = useCredentialsByType(
    provider?.credentialType ?? "OPENAI",
  );
  useQuery(trpc.knowledge.list.queryOptions()); // keep the list warm for navigation

  // Reset the dependent fields whenever the provider changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on provider change
  useEffect(() => {
    setModel(provider?.embeddings?.defaultModel ?? "");
    setCredentialId("");
  }, [providerId]);

  const valid = name.trim() && model.trim() && credentialId;

  const submit = () =>
    create.mutate(
      {
        name,
        description,
        provider: providerId,
        model,
        credentialId,
        chunkSize: Number(chunkSize) || 1000,
        chunkOverlap: Number(chunkOverlap) || 0,
      },
      {
        onSuccess: (kb) => {
          toast.success(`Knowledge base “${kb.name}” created.`);
          queryClient.invalidateQueries(trpc.knowledge.list.queryOptions());
          onOpenChange(false);
          router.push(`/knowledge/${kb.id}`);
        },
        onError: (error) => toast.error(error.message),
      },
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New knowledge base</DialogTitle>
          <DialogDescription>
            Documents are split into passages and converted to embeddings so
            they can be searched by meaning.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Name" htmlFor="kb-name">
            <Input
              id="kb-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product documentation"
            />
          </Field>
          <Field label="Description (optional)" htmlFor="kb-description">
            <Textarea
              id="kb-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Embedding provider">
              <Select
                value={providerId}
                onValueChange={(v) => setProviderId(v as typeof providerId)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EMBEDDING_PROVIDERS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Embedding model" htmlFor="kb-model">
              <Input
                id="kb-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                list="kb-models"
              />
              <datalist id="kb-models">
                {provider?.embeddings?.models.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
          </div>

          <Field
            label={providerId === "ollama" ? "Ollama server" : "API key"}
            hint="The key is used for indexing and for every search. It is stored encrypted in your secrets."
          >
            <Select value={credentialId} onValueChange={setCredentialId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a secret" />
              </SelectTrigger>
              <SelectContent>
                {credentials?.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {credentials && credentials.length === 0 && (
              <p className="text-xs text-muted-foreground">
                You have no {provider?.label} secrets yet.{" "}
                <Link
                  href="/credentials/new"
                  className="underline"
                  target="_blank"
                >
                  Add one
                </Link>
                .
              </p>
            )}
          </Field>

          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">
              Chunking options
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field label="Passage size (characters)" htmlFor="kb-size">
                <Input
                  id="kb-size"
                  type="number"
                  value={chunkSize}
                  onChange={(e) => setChunkSize(e.target.value)}
                />
              </Field>
              <Field label="Overlap (characters)" htmlFor="kb-overlap">
                <Input
                  id="kb-overlap"
                  type="number"
                  value={chunkOverlap}
                  onChange={(e) => setChunkOverlap(e.target.value)}
                />
              </Field>
            </div>
          </details>
          <p className="text-xs text-muted-foreground">
            The embedding model cannot be changed later because every passage
            must use the same one.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || create.isPending}>
            {create.isPending && (
              <Loader2Icon className="size-4 animate-spin" />
            )}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
