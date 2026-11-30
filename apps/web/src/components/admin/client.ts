export class AdminError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function adminRequest<T>(
  query = "",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 8000);
  const combined = signal
    ? AbortSignal.any([signal, timeout.signal])
    : timeout.signal;
  const uncertain =
    "처리 결과를 확인하지 못했어요. 다시 확인한 뒤 같은 내용으로 재시도해 주세요.";
  try {
    combined.throwIfAborted();
    const response = await fetch(`/api/admin${query}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: combined,
    });
    combined.throwIfAborted();
    if (response.status === 401 || response.status === 403) {
      // Authorization is already known; a stalled error body must not mask it.
      timeout.abort();
      throw new AdminError(
        response.status === 401
          ? "로그인이 만료됐어요. 다시 로그인해 주세요."
          : "담당자 권한을 확인하고 다시 로그인해 주세요.",
        response.status,
      );
    }
    let result: unknown;
    try {
      result = await response.json();
    } catch {
      // A proxy can return HTML. Preserve its status for session recovery.
      combined.throwIfAborted();
      if (response.ok)
        throw new AdminError(
          body ? uncertain : "응답을 확인하지 못했어요. 다시 확인해 주세요.",
          502,
        );
    }
    combined.throwIfAborted();
    if (!response.ok) {
      let message = "요청을 처리하지 못했어요. 잠시 후 다시 확인해 주세요.";
      if (response.status >= 500 && body) message = uncertain;
      else if (
        response.status < 500 &&
        result &&
        typeof result === "object" &&
        "message" in result &&
        typeof result.message === "string"
      )
        message = result.message;
      throw new AdminError(message, response.status);
    }
    return result as T;
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof AdminError) throw error;
    let message = "연결을 확인하고 다시 시도해 주세요.";
    if (timeout.signal.aborted)
      message = "응답이 늦어지고 있어요. 잠시 후 다시 확인해 주세요.";
    if (body) message = uncertain;
    throw new AdminError(message, 0);
  } finally {
    clearTimeout(timer);
  }
}
