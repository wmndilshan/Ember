"use client";

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Row, Section } from "./section";

const THEMES = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
] as const;

export const AppearanceSection = () => {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <Section
      id="appearance"
      title="Appearance"
      description="Choose how Ember looks on this device."
    >
      <Row
        label="Theme"
        description="System follows your operating system setting."
      >
        <div
          className="grid grid-cols-3 gap-2"
          role="radiogroup"
          aria-label="Theme"
        >
          {THEMES.map(({ value, label, icon: Icon }) => {
            const selected = mounted && theme === value;
            return (
              // biome-ignore lint/a11y/useSemanticElements: styled theme cards act as a radio group
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTheme(value)}
                className={cn(
                  "flex flex-col items-center gap-2 rounded-lg border bg-background px-3 py-3 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  selected && "border-primary bg-accent",
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            );
          })}
        </div>
      </Row>
    </Section>
  );
};

export const PreferencesSection = () => {
  const { data: session } = authClient.useSession();
  const stored =
    (session?.user as { timezone?: string | null } | undefined)?.timezone ?? "";
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return ["UTC"];
    }
  }, []);
  const detected = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    [],
  );
  const [timezone, setTimezone] = useState("");

  useEffect(() => setTimezone(stored || detected), [stored, detected]);

  const save = async (value: string) => {
    setTimezone(value);
    const { error } = await authClient.updateUser({ timezone: value });
    if (error) toast.error(error.message ?? "The timezone could not be saved.");
    else toast.success("Timezone saved.");
  };

  return (
    <Section
      id="preferences"
      title="Preferences"
      description="Defaults that apply to your workflows."
    >
      <Row
        label="Timezone"
        htmlFor="timezone"
        description={`Schedule triggers use this unless they set their own. Detected on this device: ${detected}.`}
      >
        <Select value={timezone} onValueChange={save}>
          <SelectTrigger id="timezone" className="w-full">
            <SelectValue placeholder="Select a timezone" />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {zones.map((zone) => (
              <SelectItem key={zone} value={zone}>
                {zone}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
    </Section>
  );
};
