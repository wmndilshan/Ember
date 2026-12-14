import Image from "next/image";
import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";

export const BrandMark = ({
  size = 28,
  className,
  withWordmark = false,
  wordmarkClassName,
}: {
  size?: number;
  className?: string;
  withWordmark?: boolean;
  wordmarkClassName?: string;
}) => (
  <span className={cn("inline-flex items-center gap-2.5", className)}>
    <Image
      src={BRAND.logo}
      alt={BRAND.name}
      width={size}
      height={size}
      className="shrink-0 rounded-[22%] shadow-sm"
      priority
    />
    {withWordmark && (
      <span
        className={cn(
          "font-[family-name:var(--font-display-loaded)] text-[1.05em] font-semibold tracking-[-0.03em]",
          wordmarkClassName,
        )}
      >
        {BRAND.name}
      </span>
    )}
  </span>
);
