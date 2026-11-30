import { afterEach, expect, it, vi } from "vitest";
import { adminRequest, AdminError } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([401, 403, 503])(
  "preserves HTTP %s for non-JSON error pages",
  async (status) => {
    vi.stubGlobal(
      "fetch",
      async () => new Response("<html>proxy error</html>", { status }),
    );
    await expect(adminRequest()).rejects.toMatchObject({ status });
  },
);
it("does not expose proxy or network implementation details", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new TypeError("internal address and transport details");
  });
  await expect(adminRequest()).rejects.toMatchObject({
    status: 0,
    message: "연결을 확인하고 다시 시도해 주세요.",
  });
});
it("marks a failed write as uncertain without sending it again", async () => {
  let writes = 0;
  vi.stubGlobal("fetch", async () => {
    writes++;
    throw new TypeError("offline");
  });
  await expect(adminRequest("", { action: "decide" })).rejects.toMatchObject({
    status: 0,
    message:
      "처리 결과를 확인하지 못했어요. 다시 확인한 뒤 같은 내용으로 재시도해 주세요.",
  });
  expect(writes).toBe(1);
});
it("bounds response body loading to eight seconds and allows a subsequent retry", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => ({
    ok: true,
    status: 200,

    json: () =>
      new Promise((_resolve, reject) => {
        options.signal?.addEventListener(
          "abort",
          () => reject(options.signal?.reason),
          { once: true },
        );
      }),
  }));
  const request = adminRequest();
  const assertion = expect(request).rejects.toMatchObject({
    status: 0,
    message: "응답이 늦어지고 있어요. 잠시 후 다시 확인해 주세요.",
  });
  await vi.advanceTimersByTimeAsync(8000);
  await assertion;
  vi.stubGlobal("fetch", async () => Response.json({ recovered: true }));
  await expect(adminRequest()).resolves.toEqual({ recovered: true });
  expect(vi.getTimerCount()).toBe(0);
});
it("keeps caller cancellation separate and rejects a late successful response", async () => {
  const controller = new AbortController();
  vi.stubGlobal("fetch", async () => {
    controller.abort();
    return Response.json({ stale: true });
  });
  await expect(
    adminRequest("", undefined, controller.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
});
it("handles malformed success data and keeps useful validation messages", async () => {
  vi.stubGlobal("fetch", async () => new Response("not json"));
  await expect(adminRequest()).rejects.toBeInstanceOf(AdminError);
  vi.stubGlobal("fetch", async () =>
    Response.json({ message: "반려 사유를 확인해 주세요." }, { status: 400 }),
  );
  await expect(adminRequest()).rejects.toMatchObject({
    status: 400,
    message: "반려 사유를 확인해 주세요.",
  });
});

it.each([401, 403])(
  "handles HTTP %s before a stalled body can hide lost access",
  async (status) => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => ({
      ok: false,
      status,

      json: () =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener(
            "abort",
            () => reject(options.signal?.reason),
            { once: true },
          );
        }),
    }));
    const assertion = expect(adminRequest()).rejects.toMatchObject({ status });
    await vi.advanceTimersByTimeAsync(8000);
    await assertion;
  },
);
