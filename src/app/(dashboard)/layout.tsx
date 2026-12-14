import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="relative overflow-hidden bg-[radial-gradient(1200px_420px_at_0%_-10%,color-mix(in_oklab,var(--primary)_8%,transparent),transparent_55%),linear-gradient(180deg,color-mix(in_oklab,var(--muted)_55%,transparent),transparent_28%)]">
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
};

export default Layout;
