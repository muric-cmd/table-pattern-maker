import { expect, test } from "@playwright/test";

// Production smoke checks (009). Public behavior only: production is Google-only, so nothing signs in.
// Run with BASE_URL set (see docs/SETUP.md "Deploy (production)"); without it every check skips.
const BASE_URL = process.env.BASE_URL;
const DEV_REF = "juitvdkutbszprujluuu";
const BUTTON = { name: "Continue with Google" } as const;
const LINK_OFF = "This link is off or doesn't exist.";
const AUTHORIZE = /\.supabase\.co\/auth\/v1\/authorize/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

test.skip(!BASE_URL, "Set BASE_URL to run the production smoke checks.");

/** A local production build uses the dev project on purpose, so the "not dev" check only runs on a real host. */
const ON_LOCALHOST = BASE_URL ? LOCAL_HOSTS.has(new URL(BASE_URL).hostname) : false;

test("/ loads and shows the Continue with Google button", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("button", BUTTON)).toBeVisible();
});

test("the button heads to the prod Supabase Google sign-in", async ({ page }) => {
  // Stop at the first hop: we only check where the browser is sent.
  await page.route(AUTHORIZE, (route) =>
    route.fulfill({ status: 200, contentType: "text/plain", body: "ok" }),
  );
  await page.goto("/");
  const [request] = await Promise.all([
    page.waitForRequest(AUTHORIZE),
    page.getByRole("button", BUTTON).click(),
  ]);
  const url = new URL(request.url());
  expect(url.pathname).toBe("/auth/v1/authorize");
  expect(url.searchParams.get("provider")).toBe("google");
  if (!ON_LOCALHOST) {
    // Proves Vercel inlined the prod NEXT_PUBLIC_* values, not the dev ones.
    expect(url.hostname.split(".")[0]).not.toBe(DEV_REF);
  }
});

test("/patterns while signed out ends on / with the button", async ({ page }) => {
  await page.goto("/patterns");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", BUTTON)).toBeVisible();
});

test("/v/xyz shows the link-off message and is noindex", async ({ page }) => {
  await page.goto("/v/xyz");
  await expect(page.getByText(LINK_OFF)).toBeVisible();
  // The viewer layout and Next's own not-found page may each add a robots tag: any one with noindex is enough.
  const robots = page.locator('meta[name="robots"]');
  await expect
    .poll(() => robots.evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content") ?? "")))
    .toContainEqual(expect.stringContaining("noindex"));
});

test("/dev/editor returns 404", async ({ request }) => {
  const response = await request.get("/dev/editor");
  expect(response.status()).toBe(404);
});

test("GET /auth/signout returns 405", async ({ request }) => {
  const response = await request.get("/auth/signout", { maxRedirects: 0 });
  expect(response.status()).toBe(405);
});

test("GET /api/keep-alive returns 200 with ok: true", async ({ request }) => {
  const response = await request.get("/api/keep-alive");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});
