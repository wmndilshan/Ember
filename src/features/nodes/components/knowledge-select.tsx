"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTRPC } from "@/trpc/client";

interface Props {
  value: string;
  onChange: (value: string) => void;
}

/** Picks one of the user's knowledge bases. */
export const KnowledgeSelect = ({ value, onChange }: Props) => {
  const trpc = useTRPC();
  const { data: bases, isLoading } = useQuery(
    trpc.knowledge.list.queryOptions(),
  );

  return (
    <div className="space-y-1">
      <Select
        value={value || undefined}
        onValueChange={onChange}
        disabled={isLoading}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select a knowledge base" />
        </SelectTrigger>
        <SelectContent>
          {bases?.map((kb) => (
            <SelectItem key={kb.id} value={kb.id}>
              {kb.name} ({kb._count.documents} documents)
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!isLoading && !bases?.length && (
        <p className="text-xs text-muted-foreground">
          You have no knowledge bases yet.{" "}
          <Link href="/knowledge" target="_blank" className="underline">
            Create one
          </Link>
          .
        </p>
      )}
    </div>
  );
};
