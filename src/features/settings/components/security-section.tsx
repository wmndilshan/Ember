"use client";

import {
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  Loader2Icon,
  MinusIcon,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import {
  checkPassword,
  isAcceptablePassword,
  passwordStrength,
} from "../lib/password";
import { Row, Section } from "./section";

const PasswordInput = ({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  invalid?: boolean;
}) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        autoComplete={autoComplete}
        aria-invalid={invalid}
        onChange={(e) => onChange(e.target.value)}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
        aria-label={visible ? "Hide password" : "Show password"}
      >
        {visible ? (
          <EyeOffIcon className="size-4" />
        ) : (
          <EyeIcon className="size-4" />
        )}
      </button>
    </div>
  );
};

const STRENGTH_COLOR = [
  "bg-muted",
  "bg-destructive",
  "bg-orange-500",
  "bg-yellow-500",
  "bg-green-500",
];

export const SecuritySection = () => {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = passwordStrength(next);
  const checks = checkPassword(next);
  const mismatch = confirm.length > 0 && confirm !== next;
  const sameAsCurrent = next.length > 0 && next === current;
  const ready =
    !!current &&
    isAcceptablePassword(next) &&
    confirm === next &&
    !sameAsCurrent;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setSaving(true);
    setError(null);
    const { error: apiError } = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: signOutOthers,
    });
    setSaving(false);
    if (apiError) {
      setError(apiError.message ?? "The password could not be changed.");
      return;
    }
    toast.success(
      signOutOthers
        ? "Password changed. Other devices were signed out."
        : "Password changed.",
    );
    setCurrent("");
    setNext("");
    setConfirm("");
  };

  return (
    <form onSubmit={onSubmit}>
      <Section
        id="security"
        title="Password"
        description="Use a strong password that you don't use anywhere else."
        footer={
          <Button type="submit" disabled={!ready || saving}>
            {saving && <Loader2Icon className="size-4 animate-spin" />}
            Update password
          </Button>
        }
      >
        <Row label="Current password" htmlFor="current-password">
          <PasswordInput
            id="current-password"
            value={current}
            onChange={setCurrent}
            autoComplete="current-password"
          />
        </Row>
        <Row label="New password" htmlFor="new-password">
          <div className="space-y-3">
            <PasswordInput
              id="new-password"
              value={next}
              onChange={setNext}
              autoComplete="new-password"
              invalid={sameAsCurrent}
            />
            {next && (
              <>
                <div className="space-y-1.5">
                  <Progress
                    value={strength.score * 25}
                    aria-label="Password strength"
                    className="h-1.5 bg-muted"
                    indicatorClassName={STRENGTH_COLOR[strength.score]}
                  />
                  <p className="text-xs text-muted-foreground">
                    Strength:{" "}
                    <span className="font-medium text-foreground">
                      {strength.label}
                    </span>
                  </p>
                </div>
                <ul className="space-y-1">
                  {checks.map((check) => (
                    <li
                      key={check.id}
                      className={cn(
                        "flex items-center gap-2 text-xs",
                        check.met ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {check.met ? (
                        <CheckIcon className="size-3.5 text-green-600" />
                      ) : (
                        <MinusIcon className="size-3.5" />
                      )}
                      {check.label}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {sameAsCurrent && (
              <p className="text-xs text-destructive">
                The new password must be different from the current one.
              </p>
            )}
          </div>
        </Row>
        <Row label="Confirm new password" htmlFor="confirm-password">
          <PasswordInput
            id="confirm-password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            invalid={mismatch}
          />
          {mismatch && (
            <p className="mt-2 text-xs text-destructive">
              The passwords don't match.
            </p>
          )}
        </Row>
        <Row
          label="Sign out other devices"
          description="Ends every other session once the password is changed."
        >
          <Switch
            checked={signOutOthers}
            onCheckedChange={setSignOutOthers}
            aria-label="Sign out other devices"
          />
        </Row>
        {error && (
          <div className="border-t px-6 py-4">
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </div>
        )}
      </Section>
    </form>
  );
};
