"use client";

import { BadgeCheckIcon, Loader2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/user-menu";
import { authClient } from "@/lib/auth-client";
import { resizeAvatar } from "../lib/image";
import { Row, Section } from "./section";

export const ProfileSection = () => {
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (user) setName(user.name ?? "");
  }, [user]);

  const dirty =
    !!user && name.trim() !== (user.name ?? "") && name.trim().length > 0;

  const saveName = async () => {
    setSaving(true);
    const { error } = await authClient.updateUser({ name: name.trim() });
    setSaving(false);
    if (error) toast.error(error.message ?? "Your name could not be updated.");
    else toast.success("Profile updated.");
  };

  const setImage = async (image: string | null) => {
    setUploading(true);
    const { error } = await authClient.updateUser({ image });
    setUploading(false);
    if (error) toast.error(error.message ?? "Your photo could not be updated.");
    else toast.success(image ? "Photo updated." : "Photo removed.");
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      await setImage(await resizeAvatar(file));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not use that image.",
      );
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <Section
      id="profile"
      title="Profile"
      description="Your name and photo appear in the sidebar and on shared pages."
      footer={
        <Button onClick={saveName} disabled={!dirty || saving}>
          {saving && <Loader2Icon className="size-4 animate-spin" />}
          Save changes
        </Button>
      }
    >
      <Row label="Photo" description="JPG, PNG or WebP. Cropped to a square.">
        <div className="flex items-center gap-4">
          <UserAvatar
            name={user?.name}
            email={user?.email}
            image={user?.image}
            className="size-16"
          />
          <div className="flex gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => fileInput.current?.click()}
            >
              {uploading && <Loader2Icon className="size-4 animate-spin" />}
              Upload
            </Button>
            {user?.image && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploading}
                onClick={() => setImage(null)}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      </Row>
      <Row label="Full name" htmlFor="profile-name">
        <Input
          id="profile-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
        />
      </Row>
      <Row
        label="Email address"
        description="Used to sign in. Contact an administrator to change it."
      >
        <div className="flex items-center gap-2">
          <Input value={user?.email ?? ""} readOnly disabled />
          {user?.emailVerified && (
            <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
              <BadgeCheckIcon className="size-4 text-green-600" /> Verified
            </span>
          )}
        </div>
      </Row>
    </Section>
  );
};
