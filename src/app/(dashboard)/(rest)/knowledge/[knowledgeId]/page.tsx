import { KnowledgeDetail } from "@/features/knowledge/components/knowledge-detail";
import { requireAuth } from "@/lib/auth-utils";

const Page = async ({
  params,
}: {
  params: Promise<{ knowledgeId: string }>;
}) => {
  await requireAuth();
  const { knowledgeId } = await params;
  return <KnowledgeDetail id={knowledgeId} />;
};

export default Page;
