// Local synthetic production measurements. Tokens and database rows are never written.
// node --env-file=apps/web/.env.local --experimental-transform-types packages/api/scripts/measure-day08.mjs before|after
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { platform, release, arch } from "node:os";
import { registerHooks } from "node:module";
import { QueryObserver } from "@tanstack/react-query";

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith("."))
        throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});
const cacheModule = await import("../../../apps/mobile/src/benefits/cache.ts");
const { BenefitsCache, benefitKey } = cacheModule;
const { getDb } = await import("../src/auth/store.ts");
const { assertLocalDatabase } = await import("../src/benefits/seed.ts");
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE_PATH ?? "playwright"
);
const phase = process.argv[2];
assert.ok(["before", "after"].includes(phase));
assert.equal(
  typeof cacheModule.refreshBenefits === "function",
  phase === "after",
);
assertLocalDatabase(process.env.DATABASE_URL);
const origin = "http://127.0.0.1:3002";
const runId = `day-08-${phase}-${Date.now()}`;
const dir = "docs/verification/day-08";
const db = getDb();
const samples = [];
const users = [];
const checks = [];
let company;
let browser;
let before;
let failure;
let preserved = null;
const cleanupErrors = [];
const sourceHashes = {};
for (const file of [
  "apps/mobile/src/benefits/cache.ts",
  "apps/mobile/src/benefits/queries.ts",
  "packages/api/scripts/measure-day08.mjs",
])
  sourceHashes[file] = hash(await readFile(file));

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function snapshot() {
  const result = {};
  for (const name of [
    "user",
    "session",
    "company",
    "membership",
    "benefitPolicy",
    "claim",
    "attachment",
  ])
    result[name] = (await db[name].findMany()).sort((a, b) =>
      JSON.stringify(a).localeCompare(JSON.stringify(b)),
    );
  return hash(JSON.stringify(result));
}

async function user(role) {
  const token = randomBytes(32).toString("hex");
  const row = await db.user.create({
    data: {
      googleSub: `${runId}-${role}`,
      sessions: {
        create: {
          tokenHash: hash(token),
          expiresAt: new Date(Date.now() + 3600000),
        },
      },
    },
  });
  users.push(row.id);
  return { id: row.id, token };
}

async function measure(scenario, index, action) {
  const sample = {
    scenario,
    index,
    warmup: index < 0,
    success: false,
    requests: [],
    durationMs: null,
  };
  samples.push(sample);
  const start = performance.now();
  try {
    await action(sample);
    sample.success = true;
  } catch (error) {
    sample.error = { name: error.name, message: error.message };
    throw error;
  } finally {
    sample.durationMs = performance.now() - start;
  }
}

try {
  await mkdir(dir, { recursive: true });
  before = await snapshot();
  const employee = await user("employee");
  const reviewer = await user("reviewer");
  company = await db.company.create({
    data: {
      slug: runId,
      name: "8일차 합성 측정 회사",
      isSample: true,
      policies: {
        create: {
          month: "2026-11",
          allowance: 100000,
          categories: ["도서비"],
          guidance: "합성 측정",
        },
      },
      memberships: {
        create: [
          { userId: employee.id },
          { userId: reviewer.id, role: "REVIEWER" },
        ],
      },
    },
  });
  const claim = await db.claim.create({
    data: {
      companyId: company.id,
      userId: employee.id,
      title: "8일차 측정 신청",
      category: "도서비",
      amount: 1000,
      usedOn: "2026-11-30",
      status: "SUBMITTED",
    },
  });
  const state = {
    status: "authenticated",
    session: {
      user: { id: employee.id, companyId: company.id },
      expiresAt: "2099-01-01T00:00:00Z",
    },
  };
  for (const scenario of [
    "focus-only",
    "active-focus-overlap",
    "focus-active-overlap",
  ]) {
    for (let index = -3; index < 20; index++) {
      const cache = new BenefitsCache(state);
      const observers = [];
      const pending = [];
      let sample;

      function options(resource) {
        const queryKey = benefitKey(state, resource, "2026-11");
        return {
          queryKey,

          queryFn: ({ signal }) => {
            const record = { resource, outcome: "pending", responseBytes: 0 };
            sample?.requests.push(record);
            const task = (async () => {
              try {
                const response = await fetch(
                  `${origin}/api/trpc/benefits.${resource}?input=${encodeURIComponent(JSON.stringify({ month: "2026-11" }))}`,
                  {
                    headers: { Authorization: `Bearer ${employee.token}` },
                    signal,
                  },
                );
                const text = await response.text();
                record.responseBytes = Buffer.byteLength(text);
                assert.equal(response.status, 200);
                // Deterministic event overlap, not a real network latency model.
                if (sample && scenario !== "focus-only")
                  await new Promise((resolve) => setTimeout(resolve, 40));
                signal.throwIfAborted();
                const result = JSON.parse(text).result.data;
                if (resource === "home")
                  assert.equal(result.amounts.available, 99000);
                else assert.equal(result.items[0].status, "SUBMITTED");
                record.outcome = "success";
                return result;
              } catch (error) {
                record.outcome = signal.aborted ? "cancelled" : "failed";
                throw error;
              }
            })();
            pending.push(task);
            // Query owns rejection handling; also settle cancelled transport tasks below.
            void task.catch(() => {});
            return task;
          },
        };
      }

      function focus() {
        if (phase === "before")
          return cache.client.invalidateQueries({ queryKey: ["benefits"] });
        return cacheModule.refreshBenefits(
          cache.client,
          benefitKey(state, "home", "2026-11"),
        );
      }

      try {
        for (const resource of ["home", "history"]) {
          const config = options(resource);
          await cache.client.fetchQuery(config);
          const observer = new QueryObserver(cache.client, config);
          observer.subscribe(() => {});
          observers.push(observer);
        }
        await measure(scenario, index, async (row) => {
          sample = row;
          if (scenario === "focus-only") await focus();
          else {
            const first =
              scenario === "active-focus-overlap" ? cache.refresh() : focus();
            await new Promise((resolve) => setTimeout(resolve, 5));
            const second =
              scenario === "active-focus-overlap" ? focus() : cache.refresh();
            await Promise.all([first, second]);
          }
          await Promise.allSettled(pending);
          assert.equal(
            observers[0].getCurrentResult().data.amounts.available,
            99000,
          );
          assert.equal(
            observers[1].getCurrentResult().data.items[0].status,
            "SUBMITTED",
          );
          assert.ok(
            row.requests.every((request) =>
              ["success", "cancelled"].includes(request.outcome),
            ),
          );
          const expected =
            phase === "before"
              ? scenario === "focus-only"
                ? 2
                : 4
              : scenario === "focus-only"
                ? 1
                : 2;
          assert.equal(row.requests.length, expected);
        });
      } finally {
        for (const observer of observers) observer.destroy();
        cache.dispose();
        await Promise.allSettled(pending);
      }
    }
  }
  checks.push(
    "all employee reads preserve 99000 available and SUBMITTED claim",
  );
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  await context.addCookies([
    {
      name: "chagok_admin",
      value: reviewer.token,
      url: `${origin}/api/admin`,
      httpOnly: true,
      sameSite: "Strict",
    },
  ]);
  const page = await context.newPage();
  const pageErrors = [];
  const adminRequests = new Map();
  const responseTasks = [];
  let adminSample;
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("request", (request) => {
    if (!adminSample || !request.url().startsWith(`${origin}/api/admin?`))
      return;
    const record = {
      resource: request.url().includes("?month=") ? "list" : "detail",
      outcome: "pending",
      responseBytes: 0,
    };
    adminRequests.set(request, record);
    adminSample.requests.push(record);
  });
  page.on("response", (response) => {
    const record = adminRequests.get(response.request());
    if (!record) return;
    const task = (async () => {
      record.httpStatus = response.status();
      try {
        record.responseBytes = (await response.body()).length;
        record.outcome = response.ok() ? "success" : "failed";
      } catch {
        record.outcome = "failed";
      }
    })();
    responseTasks.push(task);
  });
  page.on("requestfailed", (request) => {
    const record = adminRequests.get(request);
    if (!record) return;
    record.outcome = request.failure()?.errorText.includes("ABORTED")
      ? "cancelled"
      : "failed";
  });
  await page.goto(`${origin}/admin`);
  await page.getByLabel("사용 월").fill("2026-11");
  await page.getByRole("button", { name: "검토하기", exact: true }).click();
  await page.getByRole("region", { name: "신청 상세" }).waitFor();
  for (let index = -3; index < 20; index++) {
    await measure("admin-refresh", index, async (row) => {
      adminSample = row;
      const responses = [
        page.waitForResponse((res) => res.url().includes("/api/admin?month=")),
        page.waitForResponse((res) => res.url().includes("/api/admin?id=")),
      ];
      await page.getByRole("button", { name: "새로고침", exact: true }).click();
      for (const response of await Promise.all(responses))
        assert.equal(response.status(), 200);
      await page.getByRole("region", { name: "신청 상세" }).waitFor();
      await page
        .getByText("신청을 불러오는 중…", { exact: true })
        .waitFor({ state: "hidden" });
      assert.equal(
        await page
          .getByRole("region", { name: "신청 상세" })
          .getByText("검토 중", { exact: true })
          .count(),
        1,
      );
      assert.equal(await page.locator('main [role="alert"]').count(), 0);
      await Promise.all(responseTasks);
      assert.equal(row.requests.length, 2);
      assert.ok(row.requests.every((request) => request.outcome === "success"));
      adminSample = undefined;
    });
  }
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
    );
    await page.screenshot({
      path: `${dir}/${runId}-${width}.png`,
      fullPage: true,
    });
  }
  assert.deepEqual(pageErrors, []);
  assert.equal(
    (await db.claim.findUniqueOrThrow({ where: { id: claim.id } })).status,
    "SUBMITTED",
  );
  checks.push(
    "admin 20 refreshes, 320/390/768px no overflow, no pageerror, no writes",
  );
} catch (error) {
  failure = { name: error.name, message: error.message };
  process.exitCode = 1;
} finally {
  async function cleanup(label, action) {
    try {
      await action();
    } catch (error) {
      cleanupErrors.push({
        step: label,
        name: error.name,
        message: error.message,
      });
      process.exitCode = 1;
    }
  }

  await cleanup("browser", async () => {
    await browser?.close();
  });
  await cleanup("users", async () => {
    if (users.length)
      await db.user.deleteMany({ where: { id: { in: users } } });
  });
  await cleanup("company", async () => {
    if (company) await db.company.delete({ where: { id: company.id } });
  });
  await cleanup("snapshot", async () => {
    if (before) preserved = before === (await snapshot());
  });
  if (preserved !== true) process.exitCode = 1;
  await cleanup("disconnect", async () => {
    await db.$disconnect();
  });
  const summary = {};
  for (const scenario of new Set(samples.map((row) => row.scenario))) {
    const rows = samples.filter(
      (row) => row.scenario === scenario && !row.warmup,
    );
    const values = rows
      .filter((row) => row.success)
      .map((row) => row.durationMs)
      .sort((a, b) => a - b);
    const requests = rows.flatMap((row) => row.requests);
    summary[scenario] = {
      attempts: rows.length,
      successes: values.length,
      requests: requests.length,
      cancelled: requests.filter((row) => row.outcome === "cancelled").length,
      responseBytes: requests.reduce((sum, row) => sum + row.responseBytes, 0),
      medianMs: values.length
        ? (values[Math.floor((values.length - 1) / 2)] +
            values[Math.floor(values.length / 2)]) /
          2
        : null,
      p95Ms: values.length ? values[Math.ceil(values.length * 0.95) - 1] : null,
    };
  }
  await writeFile(
    `docs/metrics/raw/${runId}.json`,
    JSON.stringify(
      {
        runId,
        phase,
        samples,
        summary,
        checks,
        failure,
        cleanupErrors,
        preserved,
      },
      null,
      2,
    ) + "\n",
  );
  await writeFile(
    `docs/metrics/environments/${runId}.json`,
    JSON.stringify(
      {
        runId,
        measuredAt: new Date().toISOString(),
        node: process.version,
        os: `${platform()} ${release()} ${arch()}`,
        sourceRef: execFileSync("git", ["rev-parse", "HEAD"], {
          encoding: "utf8",
        }).trim(),
        sourceHashes,
        buildId: (await readFile("apps/web/.next/BUILD_ID", "utf8")).trim(),
        server: `${origin}, Next production webpack, PostgreSQL local`,
        browser: "Chrome headless 390x844; layout 320/390/768",
        method:
          "3 warmups + 20 samples each; real QueryObserver/tRPC HTTP, focus lifecycle invoked deterministically (not RN renderer); two active cached screens; overlap starts 5ms apart and holds received response 40ms; no other builds/tests concurrent",
        timing:
          "performance.now from lifecycle invocation to validated cache; admin click to two HTTP200 bodies + list loading hidden + detail visible; no paint guarantee",
        bytes:
          "received uncompressed JSON body bytes, includes bodies received before cancellation; not wire bytes; initial cache fills excluded",
        preserved,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    JSON.stringify(
      { runId, summary, checks, failure, cleanupErrors, preserved },
      null,
      2,
    ),
  );
}
