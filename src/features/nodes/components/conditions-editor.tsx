"use client";

import { PlusIcon, TrashIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CONDITION_OPERATORS, UNARY_OPERATORS } from "../_shared/condition";
import type { ConditionRow } from "../types";

interface Props {
  value: ConditionRow[];
  onChange: (rows: ConditionRow[]) => void;
  fieldName: string;
  onFocusField?: (el: HTMLInputElement, name: string) => void;
}

/** Rows of `value · operator · compare-to`. Combine them with AND/OR via the node's combinator field. */
export const ConditionsEditor = ({
  value,
  onChange,
  fieldName,
  onFocusField,
}: Props) => {
  const rows = value ?? [];
  const update = (index: number, patch: Partial<ConditionRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows have no stable id
        <div key={index} className="flex items-center gap-2">
          <Input
            className="flex-1"
            value={row.left}
            placeholder="{{variable}}"
            onChange={(e) => update(index, { left: e.target.value })}
            onFocus={(e) =>
              onFocusField?.(e.currentTarget, `${fieldName}.${index}.left`)
            }
          />
          <Select
            value={row.operator || "equals"}
            onValueChange={(operator) => update(index, { operator })}
          >
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONDITION_OPERATORS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {UNARY_OPERATORS.includes(row.operator) ? (
            <div className="flex-1" />
          ) : (
            <Input
              className="flex-1"
              value={row.right}
              placeholder="value"
              onChange={(e) => update(index, { right: e.target.value })}
              onFocus={(e) =>
                onFocusField?.(e.currentTarget, `${fieldName}.${index}.right`)
              }
            />
          )}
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
        onClick={() =>
          onChange([...rows, { left: "", operator: "equals", right: "" }])
        }
      >
        <PlusIcon className="size-4" /> Add condition
      </Button>
    </div>
  );
};
