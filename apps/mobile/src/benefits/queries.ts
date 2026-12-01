import { useCallback, useRef } from "react";
import { useFocusEffect } from "expo-router";
import {
  useQuery,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useSession } from "../auth/SessionProvider";
import { benefitKey, refreshBenefits, requireCompanyScope } from "./cache";
import { benefitsClient, needsSessionRefresh } from "./api";
import { demoHome, demoHistory, demoDetail, demoPolicy } from "./demo";
import type { HistoryInput, HistoryData } from "@chagok/contracts/benefits";

function useBenefitAccess(resource: string, filter: string, status?: string) {
  const { state, controller } = useSession();
  const queryClient = useQueryClient();
  const missingRecordChecked = useRef(false);
  const isDemo = state.status === "demo";
  const enabled = isDemo || state.status === "authenticated";
  useFocusEffect(
    useCallback(() => {
      if (!isDemo && enabled)
        void refreshBenefits(
          queryClient,
          benefitKey(state, resource, filter, ...(status ? [status] : [])),
        );
    }, [isDemo, enabled, queryClient, state, resource, filter, status]),
  );

  async function read<
    T extends { company: { id: string } | null } | { kind: "unassigned" },
  >(
    signal: AbortSignal,
    load: (client: Awaited<ReturnType<typeof benefitsClient>>) => Promise<T>,
  ) {
    try {
      const result = await load(await benefitsClient(signal));
      signal.throwIfAborted();
      requireCompanyScope(state, result, () => {
        void queryClient.cancelQueries();
        queryClient.clear();
        void controller.restore("retry");
      });
      missingRecordChecked.current = false;
      return result;
    } catch (error) {
      // Re-enabling an errored query after restore can fetch it again.
      // Recheck missing records once; authentication failures always recover.
      if (needsSessionRefresh(error, missingRecordChecked.current)) {
        missingRecordChecked.current = true;
        void controller.restore("retry");
      }
      throw error;
    }
  }

  return {
    isDemo,
    enabled,
    read,
    queryKey: benefitKey(state, resource, filter, ...(status ? [status] : [])),
  };
}

export function useHome(month: string) {
  const access = useBenefitAccess("home", month);
  return useQuery({
    queryKey: access.queryKey,
    enabled: access.enabled,

    queryFn: ({ signal }) =>
      access.isDemo
        ? demoHome(month)
        : access.read(signal, (client) =>
            client.benefits.home.query({ month }, { signal }),
          ),
  });
}

export function useHistory(input: Omit<HistoryInput, "cursor">) {
  const access = useBenefitAccess(
    "history",
    input.month,
    input.status ?? "ALL",
  );
  return useInfiniteQuery({
    queryKey: access.queryKey,
    enabled: access.enabled,
    initialPageParam: undefined as HistoryInput["cursor"],

    queryFn: ({ signal, pageParam }): Promise<HistoryData> | HistoryData =>
      access.isDemo
        ? demoHistory(input)
        : access.read(signal, (client) =>
            client.benefits.history.query(
              { ...input, cursor: pageParam },
              { signal },
            ),
          ),

    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useDetail(id: string) {
  const access = useBenefitAccess("detail", id);
  return useQuery({
    queryKey: access.queryKey,
    enabled: access.enabled,

    queryFn: ({ signal }) =>
      access.isDemo
        ? demoDetail(id)
        : access.read(signal, (client) =>
            client.benefits.detail.query({ id }, { signal }),
          ),
  });
}

export function usePolicy(month: string) {
  const access = useBenefitAccess("policy", month);
  return useQuery({
    queryKey: access.queryKey,
    enabled: access.enabled,

    queryFn: ({ signal }) =>
      access.isDemo
        ? demoPolicy(month)
        : access.read(signal, (client) =>
            client.benefits.policy.query({ month }, { signal }),
          ),
  });
}
