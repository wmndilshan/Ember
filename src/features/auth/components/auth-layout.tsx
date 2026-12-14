import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { BRAND } from "@/config/brand";

export const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="auth-atmosphere relative flex min-h-svh flex-col items-center justify-center overflow-hidden p-6 md:p-10">
      <div className="animate-ember-rise relative z-10 flex w-full max-w-md flex-col gap-8">
        <Link
          href="/"
          className="flex flex-col items-center gap-3 self-center text-center"
        >
          <BrandMark size={40} withWordmark wordmarkClassName="text-2xl" />
          <p className="max-w-[18rem] text-sm text-muted-foreground">
            {BRAND.tagline}
          </p>
        </Link>
        {children}
      </div>
    </div>
  );
};
