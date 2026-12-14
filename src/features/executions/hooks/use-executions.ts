import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "@/trpc/client";
import { useExecutionsParams } from "./use-executions-params";

/**
 * Hook to fetch all executions using suspense
 */
export const useSuspenseExecutions = () => {
  const trpc = useTRPC();
  const [params] = useExecutionsParams();

  return useSuspenseQuery({
    ...trpc.executions.getMany.queryOptions(params),
    // Keep the list fresh while anything is still running.
    refetchInterval: (query) =>
      query.state.data?.items.some((e) => e.status === "RUNNING")
        ? 1500
        : false,
  });
};

/**
 * Hook to fetch a single execution using suspense
 */
export const useSuspenseExecution = (id: string) => {
  const trpc = useTRPC();
  return useSuspenseQuery({
    ...trpc.executions.getOne.queryOptions({ id }),
    refetchInterval: (query) =>
      query.state.data?.status === "RUNNING" ? 1000 : false,
  });
};

/**
 * Hook to delete an execution
 */
export const useRemoveExecution = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.executions.remove.mutationOptions({
      onSuccess: () => {
        toast.success("Execution deleted");
        queryClient.invalidateQueries(trpc.executions.getMany.queryOptions({}));
      },
    }),
  );
};

export const useCancelExecution = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.executions.cancel.mutationOptions({
      onSuccess: (data) => {
        toast.success("Execution cancelled");
        queryClient.invalidateQueries(trpc.executions.getMany.queryOptions({}));
        queryClient.invalidateQueries(
          trpc.executions.getOne.queryOptions({ id: data.id }),
        );
      },
      onError: (error) => {
        toast.error(error.message);
      },
    }),
  );
};

export const useRerunExecution = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.executions.rerun.mutationOptions({
      onSuccess: () => {
        toast.success("Execution started");
        queryClient.invalidateQueries(trpc.executions.getMany.queryOptions({}));
      },
      onError: (error) => {
        toast.error(error.message);
      },
    }),
  );
};
