"use client";

import Link from "next/link";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCredentialsByType } from "@/features/credentials/hooks/use-credentials";
import type { CredentialType } from "@/generated/prisma";

const NONE = "__none__";

interface Props {
  type: CredentialType;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
}

export const CredentialSelect = ({
  type,
  value,
  onChange,
  optional,
}: Props) => {
  const { data: credentials, isLoading } = useCredentialsByType(type);

  return (
    <div className="space-y-1">
      <Select
        value={value || (optional ? NONE : undefined)}
        onValueChange={(next) => onChange(next === NONE ? "" : next)}
        disabled={isLoading}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select a secret" />
        </SelectTrigger>
        <SelectContent>
          {optional && <SelectItem value={NONE}>None</SelectItem>}
          {credentials?.map((credential) => (
            <SelectItem key={credential.id} value={credential.id}>
              {credential.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!isLoading && !credentials?.length && (
        <p className="text-xs text-muted-foreground">
          No matching secrets yet.{" "}
          <Link href="/credentials/new" target="_blank" className="underline">
            Create one
          </Link>
          .
        </p>
      )}
    </div>
  );
};
