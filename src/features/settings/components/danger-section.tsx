"use client";

import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { Row, Section } from "./section";

export const DangerSection = () => {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const email = session?.user.email ?? "";
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  const confirmed =
    !!email &&
    typed.trim().toLowerCase() === email.toLowerCase() &&
    password.length > 0;

  const reset = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setTyped("");
      setPassword("");
    }
  };

  const onDelete = async () => {
    setDeleting(true);
    const { error } = await authClient.deleteUser({ password });
    setDeleting(false);
    if (error) {
      toast.error(error.message ?? "The account could not be deleted.");
      return;
    }
    toast.success("Your account was deleted.");
    router.push("/signup");
  };

  return (
    <Section
      id="danger"
      title="Delete account"
      description="Permanently remove your account and everything in it."
      tone="danger"
    >
      <Row
        label="Delete this account"
        description="Workflows, secrets, knowledge bases and execution history are deleted immediately. This cannot be undone."
      >
        <AlertDialog open={open} onOpenChange={reset}>
          <AlertDialogTrigger asChild>
            <Button variant="destructive">Delete account</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes your data. To confirm, type your email
                address and enter your password.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="confirm-email">
                  Type <span className="font-mono">{email}</span>
                </Label>
                <Input
                  id="confirm-email"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-delete-password">Password</Label>
                <Input
                  id="confirm-delete-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <Button
                variant="destructive"
                disabled={!confirmed || deleting}
                onClick={onDelete}
              >
                {deleting && <Loader2Icon className="size-4 animate-spin" />}
                Delete permanently
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Row>
    </Section>
  );
};
