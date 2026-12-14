"use client";

import { usePathname } from "next/navigation";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";

const TITLES: [prefix: string, title: string, hint?: string][] = [
  ["/workflows", "Workflows", "Build and run automations"],
  ["/credentials", "Secrets", "API keys and connections"],
  ["/knowledge", "Knowledge", "Documents your agents can use"],
  ["/executions", "Executions", "Run history and results"],
  ["/settings", "Settings", "Account and appearance"],
];

/** Page header that stays pinned to the top of the viewport while the page scrolls. */
export const AppHeader = () => {
  const pathname = usePathname();
  const match = TITLES.find(([prefix]) => pathname.startsWith(prefix));
  const title = match?.[1];
  const hint = match?.[2];

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 h-4" />
      {title && (
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold tracking-tight">
            {title}
          </h1>
          {hint && (
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              {hint}
            </p>
          )}
        </div>
      )}
    </header>
  );
};
