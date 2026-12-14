"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { AppearanceSection, PreferencesSection } from "./appearance-section";
import { DangerSection } from "./danger-section";
import { ProfileSection } from "./profile-section";
import { SecuritySection } from "./security-section";
import { SessionsSection } from "./sessions-section";

const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "security", label: "Password" },
  { id: "sessions", label: "Sessions" },
  { id: "appearance", label: "Appearance" },
  { id: "preferences", label: "Preferences" },
  { id: "danger", label: "Delete account" },
] as const;

/** Highlights the nav item for the section currently in view. */
const useActiveSection = () => {
  const [active, setActive] = useState<string>(SECTIONS[0].id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    for (const { id } of SECTIONS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  return [active, setActive] as const;
};

export const SettingsView = () => {
  const [active, setActive] = useActiveSection();

  return (
    <div className="mx-auto w-full max-w-5xl p-4 md:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your account, security and preferences.
        </p>
      </div>

      <div className="grid gap-8 md:grid-cols-[12rem_minmax(0,1fr)]">
        <nav
          aria-label="Settings sections"
          className="md:sticky md:top-20 md:self-start"
        >
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {SECTIONS.map(({ id, label }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  onClick={() => setActive(id)}
                  aria-current={active === id ? "true" : undefined}
                  className={cn(
                    "block whitespace-nowrap rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                    active === id && "bg-accent font-medium text-foreground",
                  )}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          <ProfileSection />
          <SecuritySection />
          <SessionsSection />
          <AppearanceSection />
          <PreferencesSection />
          <DangerSection />
        </div>
      </div>
    </div>
  );
};
