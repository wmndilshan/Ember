import { PublicChat } from "@/features/chat/components/public-chat";

const Page = async ({
  params,
}: {
  params: Promise<{ workflowId: string }>;
}) => {
  const { workflowId } = await params;
  return <PublicChat workflowId={workflowId} />;
};

export default Page;
