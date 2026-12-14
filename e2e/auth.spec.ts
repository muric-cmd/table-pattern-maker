import { expect, test } from "@playwright/test";

const BUTTON = { name: "Continue with Google" } as const;
const ERROR_TEXT = "Sign-in didn't work. Please try again.";

test.describe("signed out", () => {
  for (const path of ["/patterns", "/patterns/123"]) {
    test(`${path} redirects to /`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole("button", BUTTON)).toBeVisible();
    });
  }

  test("/ shows a big Continue with Google button above the fold", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("button", BUTTON);
    await expect(button).toBeVisible();
    await expect(button).toBeInViewport({ ratio: 1 });
    const box = await button.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.getByText(ERROR_TEXT)).toHaveCount(0);
  });

  for (const path of ["/auth/callback", "/auth/callback?code=bogus"]) {
    test(`${path} ends on /?error=auth with the error line`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/\?error=auth$/);
      await expect(page.getByText(ERROR_TEXT)).toBeVisible();
      await expect(page.getByRole("button", BUTTON)).toBeEnabled();
    });
  }

  test("GET /auth/signout returns 405", async ({ request }) => {
    const response = await request.get("/auth/signout", { maxRedirects: 0 });
    expect(response.status()).toBe(405);
  });

  test("the button heads to Google sign-in", async ({ page }) => {
    const authorize = /accounts\.google\.com|\.supabase\.co\/auth\/v1\/authorize/;
    // Stop at the first hop: we only check where the browser is sent.
    await page.route(authorize, (route) =>
      route.fulfill({ status: 200, contentType: "text/plain", body: "ok" }),
    );
    await page.goto("/");
    const [request] = await Promise.all([
      page.waitForRequest(authorize),
      page.getByRole("button", BUTTON).click(),
    ]);
    const url = new URL(request.url());
    expect(url.searchParams.get("provider") ?? "google").toBe("google");
  });
});
