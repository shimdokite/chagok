// Local synthetic recovery checks; no real account or receipt mutations.
// node --env-file=apps/web/.env.local --experimental-transform-types packages/api/scripts/verify-recovery.mjs
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { platform, release, arch } from "node:os";
import { createTRPCClient, httpLink } from "@trpc/client";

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
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE_PATH ?? "playwright"
);
const { getDb } = await import("../src/auth/store.ts");
const { assertLocalDatabase } = await import("../src/benefits/seed.ts");
const { SessionController } =
  await import("../../../apps/mobile/src/auth/session.ts");
assertLocalDatabase(process.env.DATABASE_URL);
const db = getDb();
const origin = "http://localhost:3001";
const red = process.argv.includes("--red");
const runId = `day-07-${Date.now()}${red ? "-red" : ""}`;
const dir = "docs/verification/day-07";
const month = "2026-11";
const users = [];
const samples = [];
const checks = [];
const routeErrors = [];
let company;
let browser;
let page;
let failure;
let before;
let preserved = false;

function hash(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

async function snapshot() {
  const result = {};
  for (const model of [
    "user",
    "session",
    "company",
    "membership",
    "benefitPolicy",
    "claim",
    "attachment",
  ])
    result[model] = (await db[model].findMany()).sort((a, b) =>
      JSON.stringify(a).localeCompare(JSON.stringify(b)),
    );
  return result;
}

async function createUser(role) {
  const token = randomBytes(32).toString("hex");
  const row = await db.user.create({
    data: {
      googleSub: `${runId}-${role}`,
      sessions: {
        create: {
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + 3600000),
        },
      },
    },
  });
  users.push(row.id);
  return { id: row.id, token };
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function employeeApi(token) {
  return createTRPCClient({
    links: [
      httpLink({
        url: `${origin}/api/trpc`,
        headers: { Authorization: `Bearer ${token}` },
      }),
    ],
  });
}

async function admin(token, input) {
  const response = await fetch(`${origin}/api/admin`, {
    method: "POST",
    headers: {
      cookie: `chagok_admin=${token}`,
      origin,
      "content-type": "application/json",
    },
    body: JSON.stringify({ action: "decide", input }),
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(response.status, 200);
  return response.json();
}

async function sample(scenario, index, action) {
  const start = performance.now();
  let success = false;
  try {
    await action();
    success = true;
  } finally {
    samples.push({
      scenario,
      index,
      success,
      durationMs: performance.now() - start,
    });
  }
}

try {
  await mkdir(dir, { recursive: true });
  before = await snapshot();
  const employee = await createUser("EMPLOYEE");
  const reviewer = await createUser("REVIEWER");
  company = await db.company.create({
    data: {
      slug: runId,
      name: "7일차 복구 검증 회사",
      isSample: true,
      policies: {
        create: {
          month,
          allowance: 100000,
          categories: ["도서비"],
          guidance: "합성 데이터",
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
      userId: employee.id,
      companyId: company.id,
      title: "복구 검증 신청",
      category: "도서비",
      amount: 1000,
      usedOn: `${month}-30`,
      status: "SUBMITTED",
    },
  });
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
  page = await context.newPage();
  page.setDefaultTimeout(10000);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${origin}/admin`);
  await page.getByLabel("사용 월").fill(month);
  await page.getByRole("button", { name: "검토하기", exact: true }).click();
  await page
    .getByLabel("반려 사유", { exact: true })
    .fill("증빙을 다시 확인해 주세요.");
  await page.route("**/api/admin", async (route) => {
    if (route.request().method() === "POST")
      await route.fulfill({
        status: 503,
        contentType: "text/html",
        body: "<h1>Unavailable</h1>",
      });
    else await route.continue();
  });
  await page.getByRole("button", { name: "반려하기", exact: true }).click();
  await page.locator('main [role="alert"]').waitFor();
  await page.getByLabel("반려 사유", { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel("반려 사유", { exact: true }).inputValue(),
    "증빙을 다시 확인해 주세요.",
  );
  console.log("checkpoint", checks.length, samples.length);
  checks.push("503 write failure preserves reason after detail refresh");
  await page.screenshot({ path: `${dir}/${runId}-retry.png`, fullPage: true });
  await page.unroute("**/api/admin");
  await sample("browser-write-retry", 0, async () => {
    await page.getByRole("button", { name: "반려하기", exact: true }).click();
    await page
      .getByText("반려했어요. 신청자의 사용 가능 한도가 복원됐어요.", {
        exact: true,
      })
      .waitFor();
    assert.equal(
      (await db.claim.findUniqueOrThrow({ where: { id: claim.id } })).status,
      "REJECTED",
    );
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    true,
  );
  console.log("checkpoint", checks.length, samples.length);
  checks.push("390px no horizontal overflow; manual write retry commits once");

  const second = await db.claim.create({
    data: {
      userId: employee.id,
      companyId: company.id,
      title: "결과 대기 검증",
      category: "도서비",
      amount: 1000,
      usedOn: `${month}-30`,
      status: "SUBMITTED",
    },
  });
  await page.reload();
  await page
    .getByRole("article")
    .filter({ hasText: "결과 대기 검증" })
    .getByRole("button", { name: "검토하기" })
    .click();
  await page
    .getByLabel("반려 사유", { exact: true })
    .fill("다른 담당자에게 넘기지 않을 사유");
  const otherReviewer = await createUser("REVIEWER-2");
  await db.membership.create({
    data: { userId: otherReviewer.id, companyId: company.id, role: "REVIEWER" },
  });
  await context.addCookies([
    {
      name: "chagok_admin",
      value: otherReviewer.token,
      url: `${origin}/api/admin`,
      httpOnly: true,
      sameSite: "Strict",
    },
  ]);
  const accountResponse = page.waitForResponse((response) =>
    response.url().includes(`/api/admin?id=${second.id}`),
  );
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await accountResponse;
  await page.getByLabel("반려 사유", { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel("반려 사유", { exact: true }).inputValue(),
    "",
  );
  console.log("checkpoint", checks.length, samples.length);
  checks.push("shared-cookie account change clears former reviewer reason");

  await page
    .getByLabel("반려 사유", { exact: true })
    .fill("확인 중인 반려 사유");
  let releaseWrite;
  let finishWrite;
  const writeGate = new Promise((resolve) => {
    releaseWrite = resolve;
  });
  const writeDone = new Promise((resolve) => {
    finishWrite = resolve;
  });
  await page.route("**/api/admin", async (route) => {
    await writeGate;
    try {
      await route.fetch();
      await route.abort().catch((error) => {
        if (!error.message.includes("Route is already handled"))
          routeErrors.push(error.message);
      });
    } catch (error) {
      routeErrors.push(error.message);
    } finally {
      finishWrite();
    }
  });
  try {
    await page.getByRole("button", { name: "반려하기", exact: true }).click();
    await page
      .locator('main [role="alert"]')
      .getByText(
        "처리 결과를 확인하지 못했어요. 다시 확인한 뒤 같은 내용으로 재시도해 주세요.",
        { exact: true },
      )
      .waitFor({ timeout: 12000 });
    await page.getByLabel("반려 사유", { exact: true }).waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "승인하기", exact: true })
        .isDisabled(),
      true,
    );
    assert.equal(
      await page.getByLabel("반려 사유", { exact: true }).isDisabled(),
      true,
    );
  } finally {
    releaseWrite();
    await writeDone;
    await page.unroute("**/api/admin");
  }
  await page.getByRole("button", { name: "다시 확인", exact: true }).click();
  await page
    .getByRole("region", { name: "신청 상세" })
    .getByText("반려 사유: 확인 중인 반려 사유", { exact: true })
    .waitFor();
  console.log("checkpoint", checks.length, samples.length);
  checks.push(
    "uncertain write locks opposite decision and exact reason until server settlement",
  );

  let offline = false;
  let slow = false;
  await page.route("**/api/admin?**", async (route) => {
    if (offline) await route.abort("internetdisconnected");
    else if (slow) {
      await new Promise((resolve) => setTimeout(resolve, 8500));
      await route.abort().catch((error) => {
        if (!error.message.includes("Route is already handled"))
          routeErrors.push(error.message);
      });
    } else await route.continue();
  });

  async function retryReads() {
    const listResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/admin?month=") &&
        response.status() === 200,
    );
    const detailResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/admin?id=") && response.status() === 200,
    );
    await page.getByRole("button", { name: "다시 확인", exact: true }).click();
    await Promise.all([listResponse, detailResponse]);
    await page.getByRole("region", { name: "신청 상세" }).waitFor();
    await page
      .getByRole("alert")
      .filter({
        has: page.getByRole("button", { name: "다시 확인", exact: true }),
      })
      .waitFor({ state: "hidden" });
  }

  offline = true;
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await page
    .getByRole("alert")
    .getByText("연결을 확인하고 다시 시도해 주세요.", { exact: true })
    .waitFor();
  offline = false;
  await sample("browser-offline-retry", 0, retryReads);
  slow = true;
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await page
    .getByRole("alert")
    .getByText("응답이 늦어지고 있어요. 잠시 후 다시 확인해 주세요.", {
      exact: true,
    })
    .waitFor({ timeout: 12000 });
  slow = false;
  await sample("browser-timeout-retry", 0, retryReads);
  console.log("checkpoint", checks.length, samples.length);
  checks.push("offline and 8s timeout recover through explicit retry");
  await page.unroute("**/api/admin?**");
  await db.session.updateMany({
    where: { userId: { in: [reviewer.id, otherReviewer.id] } },
    data: { expiresAt: new Date(0) },
  });
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await page
    .getByRole("alert")
    .getByText("로그인이 만료됐어요. 다시 로그인해 주세요.", { exact: true })
    .waitFor();
  assert.equal(
    await page.getByRole("region", { name: "신청 목록" }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("region", { name: "신청 상세" }).count(),
    0,
  );
  console.log("checkpoint", checks.length, samples.length);
  checks.push("actual HTTP 401 clears protected list and detail");
  await page.screenshot({
    path: `${dir}/${runId}-expired.png`,
    fullPage: true,
  });
  await db.session.updateMany({
    where: { userId: { in: [reviewer.id, otherReviewer.id] } },
    data: { expiresAt: new Date(Date.now() + 3600000) },
  });

  const api = employeeApi(employee.token);
  await api.auth.session.query(); // warm-up, excluded from timings
  for (let index = 0; index < 10; index++) {
    let disconnected = true;
    const controller = new SessionController({
      storage: {
        get: async () => employee.token,

        set: async () => {},

        remove: async () => {},
      },
      api: {
        session: async () => {
          if (disconnected) throw new TypeError("Injected offline");
          return api.auth.session.query();
        },

        signIn: async () => {
          throw new Error("Not used");
        },

        signOut: async () => api.auth.signOut.mutate(),
      },
      google: {
        signIn: async () => ({ type: "cancelled" }),

        signOut: async () => {},
      },

      now: () => performance.now(),

      wallNow: Date.now,

      onMeasurement: () => {},
    });
    await controller.restore("startup");
    assert.equal(controller.state.status, "error");
    disconnected = false;
    await sample("session-offline-retry", index, async () => {
      await controller.restore("retry");
      assert.equal(controller.state.status, "authenticated");
    });
    const input = {
      requestId: crypto.randomUUID(),
      title: `합성 재시도 ${index}`,
      category: "도서비",
      amount: 1000,
      usedOn: `${month}-30`,
    };
    await api.benefits.create.mutate(input); // delivered to server, result discarded by client
    await sample("claim-lost-response-retry", index, async () => {
      const saved = await api.benefits.create.mutate(input);
      assert.equal(
        await db.claim.count({
          where: { userId: employee.id, requestId: input.requestId },
        }),
        1,
      );
      const row = await db.claim.findFirstOrThrow({
        where: { userId: employee.id, requestId: input.requestId },
      });
      assert.equal(saved.id, row.id);
    });
    const target = await db.claim.findFirstOrThrow({
      where: { userId: employee.id, requestId: input.requestId },
    });
    const decision = {
      id: target.id,
      expectedCompanyId: company.id,
      decision: "REJECTED",
      reason: "합성 재시도",
    };
    await admin(reviewer.token, decision); // committed response deliberately discarded
    const audit = await db.claim.findUniqueOrThrow({
      where: { id: target.id },
    });
    await sample("decision-lost-response-retry", index, async () => {
      await admin(reviewer.token, decision);
      assert.deepEqual(
        await db.claim.findUniqueOrThrow({ where: { id: target.id } }),
        audit,
      );
      const home = await api.benefits.home.query({ month });
      assert.equal(home.kind, "ready");
      assert.equal(home.amounts.available, 100000);
    });
  }
  console.log("checkpoint", checks.length, samples.length);
  checks.push(
    "10 rounds each: session recovery, single claim, stable review audit and allowance",
  );
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(routeErrors, []);
} catch (error) {
  failure = { name: error.name, message: error.message };
  if (page) {
    failure.alerts = await page
      .locator('main [role="alert"]')
      .allTextContents();
    await page.screenshot({
      path: `${dir}/${runId}-failed.png`,
      fullPage: true,
    });
  }
  process.exitCode = 1;
} finally {
  await browser?.close();
  await db.user.deleteMany({ where: { id: { in: users } } });
  if (company) await db.company.delete({ where: { id: company.id } });
  const after = await snapshot();
  preserved = !!before && hash(before) === hash(after);
  if (!preserved) process.exitCode = 1;
  await db.$disconnect();
  const summary = {};
  for (const scenario of new Set(samples.map((row) => row.scenario))) {
    const rows = samples.filter((row) => row.scenario === scenario);
    const values = rows
      .filter((row) => row.success)
      .map((row) => row.durationMs)
      .sort((a, b) => a - b);
    summary[scenario] = {
      attempts: rows.length,
      successes: values.length,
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
      { runId, samples, checks, failure, preserved, summary },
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
        browser: "Chrome headless, 390x844",
        server: "Next development, loopback, PostgreSQL 18.6",
        timing:
          "performance.now; recovery call to verified state; excludes injected outage and user wait",
        scenarios:
          "synthetic local session; offline injected at port/browser; responses discarded after real DB commit",
        red,
        preserved,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    JSON.stringify({ runId, checks, failure, preserved, summary }, null, 2),
  );
}
