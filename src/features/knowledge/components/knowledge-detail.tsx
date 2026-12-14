"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CheckCircle2Icon,
  FileTextIcon,
  GlobeIcon,
  Loader2Icon,
  SearchIcon,
  TrashIcon,
  TypeIcon,
  UploadCloudIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { providerById } from "@/features/nodes/ai/provider-meta";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

const STATUS: Record<
  string,
  { label: string; variant: "secondary" | "outline" | "destructive" }
> = {
  PENDING: { label: "Queued", variant: "outline" },
  PROCESSING: { label: "Indexing", variant: "outline" },
  READY: { label: "Ready", variant: "secondary" },
  FAILED: { label: "Failed", variant: "destructive" },
};

const SOURCE_ICON = {
  file: FileTextIcon,
  text: TypeIcon,
  url: GlobeIcon,
} as const;

const formatBytes = (bytes: number) =>
  bytes > 1_000_000
    ? `${(bytes / 1_000_000).toFixed(1)} MB`
    : bytes > 1000
      ? `${Math.round(bytes / 1000)} KB`
      : `${bytes} B`;

export const KnowledgeDetail = ({ id }: { id: string }) => {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: kb, error } = useQuery(
    trpc.knowledge.getOne.queryOptions(
      { id },
      // Poll while any document is still being indexed.
      {
        refetchInterval: (query) =>
          query.state.data?.documents.some(
            (d) => d.status === "PENDING" || d.status === "PROCESSING",
          )
            ? 1500
            : false,
      },
    ),
  );
  const refresh = () =>
    queryClient.invalidateQueries(trpc.knowledge.getOne.queryOptions({ id }));

  const removeKb = useMutation(trpc.knowledge.remove.mutationOptions());
  const removeDoc = useMutation(
    trpc.knowledge.removeDocument.mutationOptions({ onSuccess: refresh }),
  );

  if (error) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <p className="text-sm text-muted-foreground">
          This knowledge base could not be found.
        </p>
        <Button asChild variant="link" className="px-0">
          <Link href="/knowledge">Back to knowledge bases</Link>
        </Button>
      </div>
    );
  }
  if (!kb)
    return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;

  const provider = providerById(kb.embeddingProvider);
  const busy = kb.documents.some(
    (d) => d.status === "PENDING" || d.status === "PROCESSING",
  );

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-8">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/knowledge">
            <ArrowLeftIcon className="size-4" /> Knowledge
          </Link>
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">
              {kb.name}
            </h1>
            {kb.description && (
              <p className="text-sm text-muted-foreground">{kb.description}</p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {kb.documents.length} documents · {kb._count.chunks} passages ·{" "}
              {provider?.label ?? kb.embeddingProvider} {kb.embeddingModel}
              {kb.dimensions ? ` · ${kb.dimensions} dimensions` : ""}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={removeKb.isPending}
            onClick={() => {
              if (
                !confirm(
                  `Delete “${kb.name}” and all of its documents? Agents using it will stop working.`,
                )
              )
                return;
              removeKb.mutate(
                { id },
                {
                  onSuccess: () => router.push("/knowledge"),
                  onError: (e) => toast.error(e.message),
                },
              );
            }}
          >
            <TrashIcon className="size-4" /> Delete
          </Button>
        </div>
      </div>

      <AddContent knowledgeBaseId={id} onAdded={refresh} />

      <Card className="gap-0 py-0 shadow-none">
        <CardHeader className="border-b px-6 py-4">
          <CardTitle className="flex items-center gap-2 text-base">
            Documents{" "}
            {busy && (
              <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
            )}
          </CardTitle>
          <CardDescription>
            Everything an agent can find in this knowledge base.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {kb.documents.length === 0 && (
            <p className="px-6 py-8 text-center text-sm text-muted-foreground">
              No documents yet. Add some above.
            </p>
          )}
          {kb.documents.map((doc) => {
            const Icon =
              SOURCE_ICON[doc.sourceType as keyof typeof SOURCE_ICON] ??
              FileTextIcon;
            const status = STATUS[doc.status];
            return (
              <div
                key={doc.id}
                className="flex items-start gap-3 px-6 py-3.5 [&:not(:first-child)]:border-t"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{doc.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {doc.bytes ? `${formatBytes(doc.bytes)} · ` : ""}
                    {doc.status === "READY"
                      ? `${doc.chunkCount} passages · `
                      : ""}
                    added{" "}
                    {formatDistanceToNow(doc.createdAt, { addSuffix: true })}
                  </p>
                  {doc.error && (
                    <p className="mt-1 text-xs text-destructive">{doc.error}</p>
                  )}
                </div>
                <Badge variant={status.variant}>{status.label}</Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${doc.name}`}
                  disabled={removeDoc.isPending}
                  onClick={() =>
                    removeDoc.mutate(
                      { id: doc.id },
                      { onError: (e) => toast.error(e.message) },
                    )
                  }
                >
                  <TrashIcon className="size-4" />
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <SearchTest knowledgeBaseId={id} disabled={kb._count.chunks === 0} />
    </div>
  );
};

const AddContent = ({
  knowledgeBaseId,
  onAdded,
}: {
  knowledgeBaseId: string;
  onAdded: () => void;
}) => {
  const trpc = useTRPC();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [mode, setMode] = useState<"text" | "url">("text");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");

  const addText = useMutation(trpc.knowledge.addText.mutationOptions());
  const addUrl = useMutation(trpc.knowledge.addUrl.mutationOptions());

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setUploading(true);
    try {
      const form = new FormData();
      for (const file of list) form.append("files", file);
      const response = await fetch(
        `/api/knowledge/${knowledgeBaseId}/documents`,
        { method: "POST", body: form },
      );
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        results?: { name: string; error?: string }[];
      };
      if (!response.ok) throw new Error(body.error ?? "Upload failed");
      const failed = body.results?.filter((r) => r.error) ?? [];
      if (failed.length) toast.error(`${failed[0].name}: ${failed[0].error}`);
      const ok = (body.results?.length ?? 0) - failed.length;
      if (ok > 0)
        toast.success(
          `${ok} file${ok === 1 ? "" : "s"} uploaded. Indexing has started.`,
        );
      onAdded();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  const done = () => {
    onAdded();
    toast.success("Added. Indexing has started.");
  };

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-base">Add content</CardTitle>
        <CardDescription>
          Text, Markdown, CSV, JSON, HTML and PDF files up to 15 MB each.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* biome-ignore lint/a11y/useSemanticElements: drop zone also opens the file picker */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => input.current?.click()}
          onKeyDown={(e) =>
            (e.key === "Enter" || e.key === " ") && input.current?.click()
          }
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void upload(e.dataTransfer.files);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center transition-colors hover:bg-accent/50",
            dragging && "border-primary bg-accent",
          )}
        >
          {uploading ? (
            <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
          ) : (
            <UploadCloudIcon className="size-6 text-muted-foreground" />
          )}
          <p className="text-sm font-medium">
            {uploading ? "Uploading…" : "Drop files here or click to browse"}
          </p>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept=".txt,.md,.markdown,.csv,.json,.html,.htm,.pdf,.log,.xml,.yaml,.yml"
            onChange={(e) => e.target.files && upload(e.target.files)}
          />
        </div>

        <div className="space-y-3">
          <div className="inline-flex rounded-md border p-0.5 text-sm">
            {(["text", "url"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                className={cn(
                  "rounded px-3 py-1",
                  mode === value
                    ? "bg-accent font-medium"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {value === "text" ? "Paste text" : "From a web page"}
              </button>
            ))}
          </div>

          {mode === "text" ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                addText.mutate(
                  { knowledgeBaseId, name, text },
                  {
                    onSuccess: () => {
                      setName("");
                      setText("");
                      done();
                    },
                    onError: (error) => toast.error(error.message),
                  },
                );
              }}
            >
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Document name"
                aria-label="Document name"
              />
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={5}
                placeholder="Paste the text to index"
                aria-label="Text to index"
              />
              <Button
                type="submit"
                disabled={!name.trim() || !text.trim() || addText.isPending}
              >
                {addText.isPending && (
                  <Loader2Icon className="size-4 animate-spin" />
                )}
                Add text
              </Button>
            </form>
          ) : (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addUrl.mutate(
                  { knowledgeBaseId, url },
                  {
                    onSuccess: () => {
                      setUrl("");
                      done();
                    },
                    onError: (error) => toast.error(error.message),
                  },
                );
              }}
            >
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/docs/getting-started"
                aria-label="Page URL"
              />
              <Button type="submit" disabled={!url.trim() || addUrl.isPending}>
                {addUrl.isPending && (
                  <Loader2Icon className="size-4 animate-spin" />
                )}
                Import
              </Button>
            </form>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

const SearchTest = ({
  knowledgeBaseId,
  disabled,
}: {
  knowledgeBaseId: string;
  disabled: boolean;
}) => {
  const trpc = useTRPC();
  const [query, setQuery] = useState("");
  const search = useMutation(trpc.knowledge.search.mutationOptions());

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-base">Try a search</CardTitle>
        <CardDescription>
          See which passages an agent would find for a question.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            search.mutate(
              { knowledgeBaseId, query, topK: 5 },
              { onError: (error) => toast.error(error.message) },
            );
          }}
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="What is the refund policy?"
            aria-label="Search query"
            disabled={disabled}
          />
          <Button
            type="submit"
            disabled={disabled || !query.trim() || search.isPending}
          >
            {search.isPending ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <SearchIcon className="size-4" />
            )}
            Search
          </Button>
        </form>
        {disabled && (
          <p className="text-xs text-muted-foreground">
            Add and index a document first.
          </p>
        )}
        {search.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">No passages matched.</p>
        )}
        <div className="space-y-3">
          {search.data?.map((hit) => (
            <div key={hit.id} className="rounded-lg border p-3">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1 truncate">
                  <CheckCircle2Icon className="size-3.5" /> {hit.documentName}
                </span>
                <span className="shrink-0 font-mono">
                  {hit.score.toFixed(3)}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm">{hit.content}</p>
            </div>
          ))}
        </div>
        {search.error && (
          <p className="flex items-center gap-2 text-sm text-destructive">
            <AlertCircleIcon className="size-4" /> {search.error.message}
          </p>
        )}
      </CardContent>
    </Card>
  );
};
