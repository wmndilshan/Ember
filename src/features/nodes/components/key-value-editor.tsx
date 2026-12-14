"use client";

import { PlusIcon, TrashIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { KeyValueRow } from "../types";

interface Props {
  value: KeyValueRow[];
  onChange: (rows: KeyValueRow[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  onFocusField?: (el: HTMLInputElement, key: string) => void;
  fieldName: string;
}

/** Editable list of key/value rows (query params, headers, fields…). Values accept {{templates}}. */
export const KeyValueEditor = ({
  value,
  onChange,
  keyPlaceholder,
  valuePlaceholder,
  onFocusField,
  fieldName,
}: Props) => {
  const rows = value?.length ? value : [];

  const update = (index: number, patch: Partial<KeyValueRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows have no stable id
        <div key={index} className="flex gap-2">
          <Input
            value={row.key}
            placeholder={keyPlaceholder ?? "name"}
            onChange={(e) => update(index, { key: e.target.value })}
            onFocus={(e) =>
              onFocusField?.(e.currentTarget, `${fieldName}.${index}.key`)
            }
          />
          <Input
            value={row.value}
            placeholder={valuePlaceholder ?? "value or {{variable}}"}
            onChange={(e) => update(index, { value: e.target.value })}
            onFocus={(e) =>
              onFocusField?.(e.currentTarget, `${fieldName}.${index}.value`)
            }
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            <TrashIcon className="size-4" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange([...rows, { key: "", value: "" }])}
      >
        <PlusIcon className="size-4" /> Add
      </Button>
    </div>
  );
};
