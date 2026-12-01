import { expect, it } from "vitest";
import { InfiniteQueryObserver, QueryObserver } from "@tanstack/react-query";
import { BenefitsCache, benefitKey } from "./cache";
import type { AuthState } from "../auth/session";

const state: AuthState = {
  status: "authenticated",
  session: {
    user: { id: "alice", companyId: "grove" },
    expiresAt: "2099-01-01T00:00:00Z",
  },
};
const session = {
  user: { id: "alice", companyId: "grove" },
  expiresAt: "2099-01-01T00:00:00Z",
};
it("30초 재방문은 재사용하고 수동 invalidate는 새로 조회한다", async () => {
  const cache = new BenefitsCache(state);
  let calls = 0;
  const options = {
    queryKey: benefitKey(state, "home", "2026-11"),

    queryFn: async () => ++calls,
  };
  expect(await cache.client.fetchQuery(options)).toBe(1);
  expect(await cache.client.fetchQuery(options)).toBe(1);
  await cache.client.invalidateQueries({ queryKey: options.queryKey });
  expect(await cache.client.fetchQuery(options)).toBe(2);
  cache.dispose();
});
it("사용자·회사·월·필터 캐시 키를 분리한다", () => {
  const base = benefitKey(state, "history", "2026-11", "SUBMITTED");
  const otherUser = {
    ...state,
    session: { ...session, user: { id: "bob", companyId: "grove" } },
  };
  const otherCompany = {
    ...state,
    session: { ...session, user: { id: "alice", companyId: "wave" } },
  };
  expect(benefitKey(otherUser, "history", "2026-11", "SUBMITTED")).not.toEqual(
    base,
  );
  expect(
    benefitKey(otherCompany, "history", "2026-11", "SUBMITTED"),
  ).not.toEqual(base);
  expect(benefitKey(state, "history", "2026-10", "SUBMITTED")).not.toEqual(
    base,
  );
  expect(benefitKey(state, "history", "2026-11", "APPROVED")).not.toEqual(base);
});
it.each<AuthState>([
  { status: "signedOut" },
  { status: "busy", retry: "signOut" },
  { status: "error" },
  { status: "demo" },
  {
    status: "authenticated",
    session: { user: { id: "bob" }, expiresAt: "2099-01-01T00:00:00Z" },
  },
])("인증 경계 %j에서 취소 무시 늦은 응답도 복구하지 않는다", async (next) => {
  const cache = new BenefitsCache(state);

  let complete: (value: string) => void = () => {};

  const promise = cache.client
    .fetchQuery({
      queryKey: benefitKey(state, "home", "2026-11"),

      queryFn: ({ signal }) => {
        expect(signal.aborted).toBe(false);
        return new Promise<string>((resolve) => {
          complete = resolve;
        });
      },
    })
    .catch(() => "cancelled");
  cache.observe(next);
  complete("alice private data");
  await promise;
  expect(cache.client.getQueryCache().getAll()).toHaveLength(0);
});
it("정상 foreground 확인 중에는 캐시를 유지하고 만료 시 지운다", () => {
  const cache = new BenefitsCache(state);
  cache.client.setQueryData(["home"], "private");
  cache.observe({ status: "busy", session: state.session });
  expect(cache.client.getQueryData(["home"])).toBe("private");
  cache.observe({
    ...state,
    session: { ...session, expiresAt: "2000-01-01T00:00:00Z" },
  });
  expect(cache.client.getQueryData(["home"])).toBeUndefined();
});

it("페이지 응답에서 소속 해제·변경이 발견되면 기존 캐시를 지우고 세션을 다시 확인한다", async () => {
  const { requireCompanyScope } = await import("./cache");
  for (const company of [null, { id: "wave" }]) {
    const cache = new BenefitsCache(state);
    cache.client.setQueryData(benefitKey(state, "history", "2026-11"), {
      pages: [{ company: { id: "grove" }, items: ["old-claim"] }],
    });
    let refreshes = 0;
    expect(() =>
      requireCompanyScope(state, { company }, () => {
        cache.dispose();
        refreshes++;
      }),
    ).toThrow("소속");
    expect(cache.client.getQueryCache().getAll()).toHaveLength(0);
    expect(refreshes).toBe(1);
  }
});

it("외부 검토 후 갱신은 30초 캐시도 무효화하고 새 상태를 읽는다", async () => {
  const cache = new BenefitsCache(state);
  let status = "SUBMITTED";
  const options = {
    queryKey: benefitKey(state, "detail", "claim"),

    queryFn: async () => status,
  };
  expect(await cache.client.fetchQuery(options)).toBe("SUBMITTED");
  status = "REJECTED";
  await cache.refresh();
  expect(await cache.client.fetchQuery(options)).toBe("REJECTED");
  cache.dispose();
});

it("mutation 완료는 겹친 생명주기 읽기를 교체하고 이전 잔액을 복원하지 않는다", async () => {
  const cache = new BenefitsCache(state);
  const queryKey = benefitKey(state, "home", "2026-11");
  const reads: { signal: AbortSignal; complete: (amount: number) => void }[] =
    [];
  const observer = new QueryObserver(cache.client, {
    queryKey,
    initialData: 99000,

    queryFn: ({ signal }) =>
      new Promise<number>((complete) => {
        reads.push({ signal, complete });
      }),
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    const foreground = cache.refresh();
    expect(reads).toHaveLength(1);
    // A write settles after the read started. Existing ClaimHost invalidation
    // must cancel that stale read even though lifecycle events share reads.
    const afterMutation = cache.client.invalidateQueries({
      queryKey: ["benefits"],
    });
    expect(reads).toHaveLength(2);
    expect(reads[0].signal.aborted).toBe(true);
    reads[1].complete(100000);
    await afterMutation;
    reads[0].complete(99000);
    await foreground;
    expect(observer.getCurrentResult().data).toBe(100000);
  } finally {
    unsubscribe();
    observer.destroy();
    cache.dispose();
  }
});

it("생명주기 조회 실패 뒤 다음 복귀는 다시 요청하고 반려 상태를 반영한다", async () => {
  const cache = new BenefitsCache(state);
  let fail = true;
  const observer = new QueryObserver(cache.client, {
    queryKey: benefitKey(state, "detail", "claim"),
    initialData: "SUBMITTED",

    queryFn: async () => {
      if (fail) throw new Error("offline");
      return "REJECTED";
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    await cache.refresh();
    expect(observer.getCurrentResult().status).toBe("error");
    fail = false;
    await cache.refresh();
    expect(observer.getCurrentResult().status).toBe("success");
    expect(observer.getCurrentResult().data).toBe("REJECTED");
  } finally {
    unsubscribe();
    observer.destroy();
    cache.dispose();
  }
});

it("더 보기 중 복귀하면 첫 페이지도 다시 읽어 외부 승인 상태를 반영한다", async () => {
  const cache = new BenefitsCache(state);
  const queryKey = benefitKey(state, "history", "2026-11", "ALL");
  let status = "SUBMITTED";
  let finishPage: (() => void) | undefined;
  let pageSignal: AbortSignal | undefined;
  const observer = new InfiniteQueryObserver(cache.client, {
    queryKey,
    initialPageParam: 0,

    queryFn: async ({ pageParam, signal }) => {
      if (pageParam === 1) {
        pageSignal = signal;
        await new Promise<void>((resolve) => {
          finishPage = resolve;
        });
      }
      return { status, nextCursor: pageParam === 0 ? 1 : undefined };
    },

    getNextPageParam: (last) => last.nextCursor,
  });
  const unsubscribe = observer.subscribe(() => {});
  try {
    await observer.refetch();
    const more = observer.fetchNextPage();
    status = "APPROVED";
    const refresh = cache.refresh();
    finishPage?.();
    await Promise.all([more, refresh]);
    expect(pageSignal?.aborted).toBe(true);
    expect(observer.getCurrentResult().data?.pages[0].status).toBe("APPROVED");
  } finally {
    finishPage?.();
    unsubscribe();
    observer.destroy();
    cache.dispose();
  }
});
