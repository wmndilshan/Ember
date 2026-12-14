import type { ReactNode } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

/** A settings section built from the shared Card. Rows are separated by dividers. */
export const Section = ({
  id,
  title,
  description,
  children,
  footer,
  tone = "default",
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  tone?: "default" | "danger";
}) => (
  <Card
    id={id}
    className={cn(
      "scroll-mt-24 gap-0 py-0 shadow-none",
      tone === "danger" && "border-destructive/40",
    )}
  >
    <CardHeader className="border-b px-6 py-5">
      <CardTitle className={cn(tone === "danger" && "text-destructive")}>
        {title}
      </CardTitle>
      <CardDescription>{description}</CardDescription>
    </CardHeader>
    <CardContent className="p-0">{children}</CardContent>
    {footer && (
      <CardFooter className="justify-end gap-3 border-t bg-muted/30 px-6 py-3">
        {footer}
      </CardFooter>
    )}
  </Card>
);

/** Label and help text on the left, control on the right. Rows after the first get a divider. */
export const Row = ({
  label,
  description,
  htmlFor,
  children,
}: {
  label: string;
  description?: string;
  htmlFor?: string;
  children: ReactNode;
}) => (
  <div className="[&:not(:first-child)]:border-t">
    <div className="grid gap-3 px-6 py-5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-8">
      <div className="space-y-1">
        <Label htmlFor={htmlFor}>{label}</Label>
        {description && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div className="min-w-0 max-w-md">{children}</div>
    </div>
  </div>
);

export { Separator };
