"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { LibraryIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { providerById } from "@/features/nodes/ai/provider-meta";
import { useTRPC } from "@/trpc/client";
import { CreateKnowledgeDialog } from "./create-knowledge-dialog";

export const KnowledgeList = () => {
  const trpc = useTRPC();
  const { data, isLoading } = useQuery(trpc.knowledge.list.queryOptions());
  const [open, setOpen] = useState(false);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Knowledge</h1>
          <p className="text-sm text-muted-foreground">
            Upload documents once, then let agents and workflows search them to
            answer questions.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <PlusIcon className="size-4" /> New knowledge base
        </Button>
      </div>

      {isLoading && (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      )}

      {data && data.length === 0 && (
        <Card className="border-dashed shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <LibraryIcon className="size-8 text-muted-foreground" />
            <div>
              <p className="font-medium">No knowledge bases yet</p>
              <p className="text-sm text-muted-foreground">
                Create one, add your documents, and connect it to an AI Agent.
              </p>
            </div>
            <Button onClick={() => setOpen(true)}>
              Create a knowledge base
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((kb) => (
          <Link key={kb.id} href={`/knowledge/${kb.id}`} prefetch>
            <Card className="h-full shadow-none transition-colors hover:bg-accent/50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <LibraryIcon className="size-4 text-muted-foreground" />
                  {kb.name}
                </CardTitle>
                <CardDescription className="line-clamp-2">
                  {kb.description || "No description"}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>{kb._count.documents} documents</span>
                <span>{kb._count.chunks} passages</span>
                <span>
                  {providerById(kb.embeddingProvider)?.label ??
                    kb.embeddingProvider}{" "}
                  · {kb.embeddingModel}
                </span>
                <span>
                  Updated{" "}
                  {formatDistanceToNow(kb.updatedAt, { addSuffix: true })}
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <CreateKnowledgeDialog open={open} onOpenChange={setOpen} />
    </div>
  );
};
