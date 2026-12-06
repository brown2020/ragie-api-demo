/* global URL */
// Browser half of the preview smoke gate: signs in through the real AuthModal
// (Firebase client SDK, same as a user), then checks signed-in-only content and
// the signed-out redirects. Read-only apart from the profile document the app
// itself creates for the QA user on first sign-in. Secrets are never printed.
import { chromium } from "playwright";

const NAV_TIMEOUT = 60000;
const UI_TIMEOUT = 30000;
const SIGNED_OUT_HOME = "Sign in to start exploring the features.";

export async function runUiChecks({ base, bypass, uid, email, password, record }) {
  const origin = new URL(base).origin;
  const scrub = (text) => [email, password, bypass].filter(Boolean).reduce((t, s) => t.split(s).join("***"), String(text));
  const browser = await chromium.launch();
  const serverErrors = [];
  const pageErrors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    if (bypass) {
      // Same-origin only: a custom header on Firebase calls would fail CORS preflight.
      await context.route((url) => url.origin === origin, (route) =>
        route.continue({ headers: { ...route.request().headers(), "x-vercel-protection-bypass": bypass } }));
    }
    const page = await context.newPage();
    page.setDefaultTimeout(UI_TIMEOUT);
    page.setDefaultNavigationTimeout(NAV_TIMEOUT);
    page.on("response", (res) => {
      if (res.status() >= 500 && new URL(res.url()).origin === origin) serverErrors.push(`${res.status()} ${new URL(res.url()).pathname}`);
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const check = async (kind, name, fn) => {
      const before = serverErrors.length;
      const beforePage = pageErrors.length;
      try {
        const detail = await fn();
        const newServer = serverErrors.slice(before);
        const newPage = pageErrors.slice(beforePage);
        if (newServer.length) throw new Error(`server error: ${newServer.join(", ")}`);
        if (newPage.length) throw new Error(`uncaught page error: ${newPage.join(" | ")}`);
        record(kind, name, true, detail);
      } catch (e) {
        record(kind, name, false, scrub(e?.message || e).split("\n")[0]);
      }
    };
    const expectVisible = (locator, what) => locator.waitFor({ state: "visible" }).catch(() => { throw new Error(`${what} not visible`); });
    const expectRedirectHome = async (path) => {
      await page.goto(base + path);
      await page.waitForURL((u) => u.pathname === "/", { timeout: UI_TIMEOUT }).catch(() => {
        throw new Error(`stayed on ${new URL(page.url()).pathname} instead of redirecting to /`);
      });
      await expectVisible(page.getByText(SIGNED_OUT_HOME), "signed-out home copy");
      if (await page.getByRole("heading", { name: "File Management" }).count()) throw new Error("dashboard content rendered while signed out");
      return `redirected to /`;
    };
    const nav = page.locator("nav");

    await check("signed-out", "UI /dashboard redirects to / when signed out", () => expectRedirectHome("/dashboard"));
    await check("signed-out", "UI /profile redirects to / when signed out", () => expectRedirectHome("/profile"));
    await check("signed-out", "UI /payment-attempt redirects to / when signed out", () => expectRedirectHome("/payment-attempt"));

    let signedIn = false;
    await check("signed-in", "UI sign-in through the Sign In modal", async () => {
      if (new URL(page.url()).pathname !== "/") await page.goto(base + "/");
      await nav.getByRole("button", { name: "Sign In", exact: true }).click();
      const dialog = page.locator("dialog[open]");
      await dialog.locator("#auth-email").fill(email);
      await dialog.locator("#auth-password").fill(password);
      await dialog.getByRole("button", { name: "Sign In", exact: true }).click();
      await expectVisible(nav.getByRole("link", { name: "Dashboard" }), "header Dashboard link after sign-in");
      await expectVisible(nav.getByRole("link", { name: "Profile" }), "header Profile link after sign-in");
      await expectVisible(page.getByRole("link", { name: "Go to Dashboard" }), "signed-in home card");
      await expectVisible(page.getByText(email, { exact: true }).first(), "signed-in email on home");
      signedIn = true;
      return "header and home switched to the signed-in view";
    });

    if (signedIn) {
      await check("signed-in", "UI /dashboard renders the signed-in workspace after a reload", async () => {
        await page.goto(base + "/dashboard");
        await expectVisible(page.getByRole("heading", { name: "File Management" }), "File Management heading");
        await expectVisible(page.getByRole("heading", { name: "Ask a Question of the Documents" }), "Ask heading");
        await expectVisible(page.getByRole("heading", { name: "Uploaded Documents" }), "Uploaded Documents heading");
        const upload = page.getByRole("button", { name: "Upload Document" });
        await expectVisible(upload, "Upload Document button");
        if (!(await upload.isEnabled())) throw new Error("Upload Document is disabled for a signed-in user");
        if (new URL(page.url()).pathname !== "/dashboard") throw new Error(`redirected to ${new URL(page.url()).pathname}`);
        return "session restored on reload; upload enabled";
      });

      await check("signed-in", "UI /profile shows this user's uid, email, credits and payments", async () => {
        await page.goto(base + "/profile");
        await expectVisible(page.getByText("User Profile", { exact: true }), "User Profile heading");
        await expectVisible(page.getByText(uid, { exact: true }), "uid from the Firebase REST sign-in");
        await expectVisible(page.getByText(email, { exact: true }).first(), "login email");
        await expectVisible(page.getByText("Available credits"), "credits card");
        const loaded = page.getByText("No payments yet.").or(page.getByText(/^ID: /).first());
        await expectVisible(loaded, "payments list loaded from Firestore");
        if (await page.getByText("Failed to load payments").count()) throw new Error("payments failed to load");
        return "profile and payments read for the signed-in uid";
      });

      await check("signed-out", "UI sign-out ends the session and /dashboard redirects again", async () => {
        await page.locator('nav button[aria-haspopup="menu"]').click();
        await page.getByRole("menuitem", { name: "Sign out" }).click();
        await expectVisible(nav.getByRole("button", { name: "Sign In", exact: true }), "header Sign In button after sign-out");
        return expectRedirectHome("/dashboard");
      });
    }
    await context.close();
  } finally {
    await browser.close();
  }
}
