import { KnowledgeList } from "@/features/knowledge/components/knowledge-list";
import { requireAuth } from "@/lib/auth-utils";

const Page = async () => {
  await requireAuth();
  return <KnowledgeList />;
};

export default Page;
