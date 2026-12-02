import assert from "node:assert/strict";

// Run against a local dev server; all admin API traffic stays inside this context.
const origin = process.env.ADMIN_TEST_ORIGIN ?? "http://localhost:3000";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE_PATH ?? "playwright"
);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const company = { id: "test-company", name: "검증 회사", isSample: true };
const first = {
  id: "first-claim",
  title: "첫 페이지 신청",
  category: "도서",
  amount: 10000,
  status: "SUBMITTED",
  usedOn: "2026-12-01",
  submittedAt: "2026-12-02T10:00:00.000Z",
  rejectionReason: null,
  applicantLabel: "테스트 직원",
  isOwn: false,
  hasReceipt: false,
  reviewedBy: null,
  reviewedAt: null,
};

try {
  for (const decision of ["APPROVED", "REJECTED"]) {
    for (const failure of ["network", "503"]) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        const selected = {
          ...first,
          id: "second-claim",
          title: "둘째 페이지 신청",
        };
        const requests = [];
        const errors = [];
        let displaced = false;
        page.on("pageerror", (error) => errors.push(error.message));
        await context.route("**/api/admin**", async (route) => {
          const request = route.request();
          const url = new URL(request.url());
          if (request.method() === "POST") {
            const body = request.postDataJSON();
            assert.equal(body.action, "decide");
            requests.push(body.input);
            if (requests.length === 1) {
              if (failure === "network") return route.abort("failed");
              return route.fulfill({ status: 503, json: { message: "test" } });
            }
            selected.status = body.input.decision;
            selected.rejectionReason = body.input.reason ?? null;
            selected.reviewedBy = "test-reviewer";
            selected.reviewedAt = "2026-12-02T11:00:00.000Z";
            return route.fulfill({ json: { claim: selected } });
          }
          if (url.searchParams.has("id")) {
            assert.equal(url.searchParams.get("id"), selected.id);
            return route.fulfill({
              json: { company, claim: selected, reviewerId: "test-reviewer" },
            });
          }
          const secondPage = url.searchParams.has("cursor");
          return route.fulfill({
            json: {
              company,
              items: secondPage && !displaced ? [selected] : [first],
              pendingCount: selected.status === "SUBMITTED" ? 2 : 1,
              nextCursor: secondPage
                ? null
                : { id: first.id, submittedAt: first.submittedAt },
            },
          });
        });
        await page.goto(`${origin}/admin`);
        await page
          .getByRole("button", { name: "다음 페이지", exact: true })
          .click();
        const row = page
          .getByRole("article")
          .filter({ hasText: selected.title });
        await row
          .getByRole("button", { name: "검토하기", exact: true })
          .click();
        const action = decision === "APPROVED" ? "승인하기" : "반려하기";
        if (decision === "REJECTED") {
          await row
            .getByLabel("반려 사유", { exact: true })
            .fill("영수증 확인 필요");
        }
        await row.getByRole("button", { name: action, exact: true }).click();
        await page.getByRole("main").getByRole("alert").waitFor();
        await page.waitForFunction(
          () => {
            const panel = document.querySelector(
              'section[aria-label="신청 상세"]',
            );
            return panel?.textContent.includes("같은 요청을 다시");
          },
          null,
          { timeout: 5000 },
        );
        assert.equal(
          await row
            .getByRole("button", { name: action, exact: true })
            .isEnabled(),
          true,
        );
        assert.equal(
          await page
            .getByRole("button", { name: "처음으로", exact: true })
            .count(),
          1,
        );
        assert.equal(
          await page
            .getByRole("button", { name: "처음으로", exact: true })
            .isDisabled(),
          true,
        );
        // Concurrent changes may remove the selected item from a refreshed page.
        displaced = true;
        await page
          .getByRole("button", { name: "새로고침", exact: true })
          .click();
        await page
          .getByRole("heading", { name: first.title, exact: true })
          .waitFor();
        await row.getByRole("button", { name: action, exact: true }).waitFor();
        await row.getByRole("button", { name: action, exact: true }).click();
        await page
          .getByText(decision === "APPROVED" ? "승인했어요." : "반려했어요.", {
            exact: false,
          })
          .waitFor();
        assert.equal(requests.length, 2);
        const expected = {
          id: "second-claim",
          expectedCompanyId: "test-company",
          decision,
        };
        if (decision === "REJECTED") expected.reason = "영수증 확인 필요";
        assert.deepEqual(requests, [expected, expected]);
        assert.deepEqual(errors, []);
        console.log(
          `PASS ${decision}/${failure}: page retained, displaced detail retried with same input`,
        );
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
