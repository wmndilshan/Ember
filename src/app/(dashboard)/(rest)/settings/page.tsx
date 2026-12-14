import { SettingsView } from "@/features/settings/components/settings-view";
import { requireAuth } from "@/lib/auth-utils";

const Page = async () => {
  await requireAuth();
  return <SettingsView />;
};

export default Page;
