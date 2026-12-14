"use client";

import {
  CheckCircle2Icon,
  ExternalLinkIcon,
  Loader2Icon,
  XCircleIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CredentialType } from "@/generated/prisma";
import { SECRET_NAME_REGEX, secretTypeOptions, secretTypes } from "../config";
import {
  useCreateCredential,
  useSuspenseCredential,
  useTestCredential,
  useUpdateCredential,
} from "../hooks/use-credentials";

type FormValues = {
  name: string;
  type: CredentialType;
  fields: Record<string, string>;
};

interface CredentialFormProps {
  initialData?: {
    id: string;
    name: string;
    type: CredentialType;
  };
}

export const CredentialForm = ({ initialData }: CredentialFormProps) => {
  const router = useRouter();
  const createCredential = useCreateCredential();
  const updateCredential = useUpdateCredential();

  const isEdit = !!initialData?.id;

  const form = useForm<FormValues>({
    defaultValues: {
      name: initialData?.name ?? "",
      type: initialData?.type ?? CredentialType.SECRET,
      fields: {},
    },
  });

  const type = form.watch("type");
  const config = secretTypes[type];
  const testCredential = useTestCredential();

  // Prefill type defaults (e.g. SMTP port) when creating; editing leaves blanks to mean "keep current".
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-seed on type change
  useEffect(() => {
    if (isEdit) return;
    form.setValue(
      "fields",
      Object.fromEntries(
        config.fields
          .filter((f) => f.defaultValue)
          .map((f) => [f.name, f.defaultValue as string]),
      ),
    );
    testCredential.reset();
  }, [type]);

  /** Serialise the entered fields; null when something required is missing. */
  const buildValue = (
    fields: Record<string, string>,
  ): { value?: string; anyEntered: boolean; missing?: string } => {
    const entered = config.fields.map(
      (f) => [f, fields[f.name]?.trim() ?? ""] as const,
    );
    // Defaults alone don't count as "entered" when editing.
    const anyEntered = entered.some(
      ([f, v]) => v && (!isEdit || v !== f.defaultValue || !f.defaultValue),
    );
    const missing = entered.find(([f, v]) => !f.optional && !v)?.[0];
    if (missing) return { anyEntered, missing: missing.name };
    const value = config.json
      ? JSON.stringify(
          Object.fromEntries(
            entered.filter(([, v]) => v).map(([f, v]) => [f.name, v]),
          ),
        )
      : entered[0][1];
    return { value, anyEntered };
  };

  const onTest = () => {
    const { value, missing } = buildValue(form.getValues("fields"));
    if (missing && !(isEdit && initialData)) {
      form.setError(`fields.${missing}`, {
        message: "Fill in the required fields first",
      });
      return;
    }
    testCredential.mutate({
      id: initialData?.id,
      type,
      value: missing ? undefined : value,
    });
  };

  const onSubmit = async (values: FormValues) => {
    const { value, anyEntered, missing } = buildValue(values.fields);

    if (isEdit && !anyEntered) {
      // Nothing re-entered: keep the stored value.
      await updateCredential.mutateAsync({
        id: initialData.id,
        name: values.name,
        type: values.type,
      });
      return;
    }
    if (missing) {
      const label = config.fields.find((f) => f.name === missing)?.label;
      form.setError(`fields.${missing}`, { message: `${label} is required` });
      return;
    }

    if (isEdit) {
      await updateCredential.mutateAsync({
        id: initialData.id,
        name: values.name,
        type: values.type,
        value,
      });
    } else {
      await createCredential.mutateAsync(
        { name: values.name, type: values.type, value: value as string },
        { onSuccess: (data) => router.push(`/credentials/${data.id}`) },
      );
    }
  };

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>{isEdit ? "Edit secret" : "Create secret"}</CardTitle>
        <CardDescription>
          Values are encrypted at rest and never shown again after saving.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <Select
                    onValueChange={(next) => {
                      field.onChange(next);
                      form.setValue("fields", {});
                    }}
                    value={field.value}
                    disabled={isEdit}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {secretTypeOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          <div className="flex items-center gap-2">
                            {option.logo ? (
                              <Image
                                src={option.logo}
                                alt={option.label}
                                width={16}
                                height={16}
                              />
                            ) : (
                              <option.icon className="size-4 text-muted-foreground" />
                            )}
                            {option.label}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    {config.description}
                    {config.docsUrl && (
                      <>
                        {" "}
                        <a
                          href={config.docsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          Where to find this{" "}
                          <ExternalLinkIcon className="size-3" />
                        </a>
                      </>
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name"
              rules={{
                validate: (v) => {
                  if (!v.trim()) return "Name is required";
                  if (
                    type === CredentialType.SECRET &&
                    !SECRET_NAME_REGEX.test(v)
                  ) {
                    return "Use letters, numbers and underscores (e.g. MY_API_KEY)";
                  }
                  return true;
                },
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        type === CredentialType.SECRET
                          ? "MY_API_KEY"
                          : "My account"
                      }
                      {...field}
                    />
                  </FormControl>
                  {type === CredentialType.SECRET && (
                    <FormDescription>
                      Reference it in any template as {"{{secrets.NAME}}"}.
                    </FormDescription>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            {config.fields.map((spec, index) => (
              <div key={`${type}-${spec.name}`} className="space-y-6">
                {spec.section &&
                  spec.section !== config.fields[index - 1]?.section && (
                    <h3 className="border-t pt-6 text-sm font-semibold first:border-0 first:pt-0">
                      {spec.section}
                    </h3>
                  )}
                <FormField
                  key={`${type}-${spec.name}`}
                  control={form.control}
                  name={`fields.${spec.name}`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {spec.label}
                        {spec.optional && (
                          <span className="ml-1 text-xs font-normal text-muted-foreground">
                            (optional)
                          </span>
                        )}
                      </FormLabel>
                      <FormControl>
                        {spec.kind === "textarea" ? (
                          <Textarea
                            rows={8}
                            className="font-mono text-sm"
                            placeholder={
                              isEdit
                                ? "Leave blank to keep the current value"
                                : spec.placeholder
                            }
                            {...field}
                            value={field.value ?? ""}
                          />
                        ) : spec.kind === "select" ? (
                          <Select
                            value={field.value || spec.defaultValue || ""}
                            onValueChange={field.onChange}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {spec.options?.map((o) => (
                                <SelectItem key={o.value} value={o.value}>
                                  {o.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input
                            type={
                              spec.kind === "password" ? "password" : "text"
                            }
                            autoComplete="off"
                            placeholder={
                              isEdit
                                ? "Leave blank to keep the current value"
                                : spec.placeholder
                            }
                            {...field}
                            value={field.value ?? ""}
                          />
                        )}
                      </FormControl>
                      {spec.help && (
                        <FormDescription>{spec.help}</FormDescription>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            ))}

            {testCredential.data && (
              <p
                className={`flex items-start gap-2 rounded-md p-3 text-sm ${
                  testCredential.data.ok
                    ? "bg-green-500/10 text-green-700 dark:text-green-400"
                    : "bg-destructive/10 text-destructive"
                }`}
              >
                {testCredential.data.ok ? (
                  <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" />
                ) : (
                  <XCircleIcon className="mt-0.5 size-4 shrink-0" />
                )}
                {testCredential.data.message}
              </p>
            )}
            {testCredential.error && (
              <p className="text-sm text-destructive">
                {testCredential.error.message}
              </p>
            )}

            <div className="flex gap-4">
              <Button
                type="submit"
                disabled={
                  createCredential.isPending || updateCredential.isPending
                }
              >
                {isEdit ? "Update" : "Create"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={onTest}
                disabled={testCredential.isPending}
              >
                {testCredential.isPending && (
                  <Loader2Icon className="size-4 animate-spin" />
                )}
                Test connection
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/credentials" prefetch>
                  Cancel
                </Link>
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
};

export const CredentialView = ({ credentialId }: { credentialId: string }) => {
  const { data: credential } = useSuspenseCredential(credentialId);

  return <CredentialForm initialData={credential} />;
};
