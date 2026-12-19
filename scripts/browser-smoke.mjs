import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseURL = (process.env.COMBINZE_BASE_URL || "https://aniable77.github.io/ai-squad/").replace(/\/$/, "");
const browser = await chromium.launch({ headless: true });
const failures = [];
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
page.on("pageerror", error => failures.push(error.message));

try {
  const response = await page.goto(baseURL + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  assert.ok(response && response.ok(), `Workspace returned HTTP ${response?.status()}`);
  await assert.doesNotReject(() => page.locator("#introGetStarted").waitFor({ state: "visible", timeout: 20000 }));
  await page.getByRole("heading", { name: /Four minds\./ }).waitFor({ state: "visible" });

  // Verify the first-run intro uses a genuine one-column phone composition.
  const introLayout = await page.evaluate(() => {
    const hero = document.querySelector(".intro-hero");
    const copy = document.querySelector(".intro-copy");
    const stage = document.querySelector(".intro-stage");
    const columns = getComputedStyle(hero).gridTemplateColumns.trim().split(/\s+/).length;
    return {
      columns,
      copyBottom: copy.getBoundingClientRect().bottom,
      stageTop: stage.getBoundingClientRect().top,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  });
  assert.equal(introLayout.columns, 1, "Phone intro must stack headline and squad artwork");
  assert.ok(introLayout.stageTop >= introLayout.copyBottom - 1, "Phone intro artwork must sit below the headline");
  assert.equal(introLayout.horizontalOverflow, false, "Phone intro must not overflow horizontally");

  await page.locator("#introGetStarted").click();
  await page.locator("#guestMode").waitFor({ state: "visible", timeout: 10000 });

  // Exercise the login/signup UI without creating an account or sending credentials.
  await page.locator("#authHeading").waitFor({ state: "visible" });
  assert.equal((await page.locator("#authHeading").textContent()).trim(), "Choose your username");
  assert.equal(await page.locator("#forgotPasswordLink").isVisible(), false, "Forgot-password link must stay hidden during signup");
  assert.equal(await page.locator("#recoveryResetPanel").isVisible(), false, "Recovery panel must start hidden");
  assert.equal(await page.locator("#authEmail").getAttribute("placeholder"), "Choose a username");
  await page.locator("#togglePasswordVisibility").click();
  assert.equal(await page.locator("#authPassword").getAttribute("type"), "text");
  await page.locator("#togglePasswordVisibility").click();
  assert.equal(await page.locator("#authPassword").getAttribute("type"), "password");
  await page.locator("#authSwitch").click();
  assert.equal((await page.locator("#authHeading").textContent()).trim(), "Welcome back");
  assert.equal(await page.locator("#authEmail").getAttribute("placeholder"), "Username (or email)");
  assert.equal(await page.locator("#forgotPasswordLink").isVisible(), true, "Forgot-password link must appear in login mode");
  assert.equal(await page.locator("#recoveryResetPanel").isVisible(), false, "Recovery panel must remain collapsed in login mode");

  // Exercise the recovery screen and its client-side guard without sending
  // a recovery request or touching a real account.
  const recoveryRequests = [];
  page.on("request", request => {
    if (request.url().includes("account-recovery-reset") || request.url().includes("/recovery/reset")) recoveryRequests.push(request.url());
  });
  await page.locator("#forgotPasswordLink").click();
  await page.locator("#recoveryResetPanel").waitFor({ state: "visible" });
  assert.equal(await page.locator("#authForm").isVisible(), false, "Recovery view must replace the login form");
  assert.equal(await page.locator("#forgotPasswordLink").isVisible(), false, "Forgot-password link must hide while recovery is open");
  for (const [selector, accessibleName] of [
    ["#recoveryUsername", "Username"],
    ["#recoveryCode", "Recovery code"],
    ["#recoveryNewPassword", "New password"]
  ]) {
    assert.equal(await page.locator(selector).getAttribute("aria-label"), accessibleName);
  }
  await page.locator("#recoveryUsername").fill("test_user");
  await page.locator("#recoveryCode").fill("too-short");
  await page.locator("#recoveryNewPassword").fill("short");
  await page.locator("#recoveryResetSubmit").click();
  assert.equal(
    (await page.locator("#recoveryResetStatus").textContent()).trim(),
    "Check the username, 32-character recovery code, and password length.",
    "Invalid recovery input must show local validation feedback"
  );
  assert.deepEqual(recoveryRequests, [], "Invalid recovery input must not send a network request");

  let interceptedRecovery;
  await page.route("**/functions/v1/account-recovery-reset", async route => {
    interceptedRecovery = {
      url: route.request().url(),
      method: route.request().method(),
      payload: route.request().postDataJSON(),
      hasApiKey: Boolean(route.request().headers()["apikey"])
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true })
    });
  });
  await page.locator("#recoveryCode").fill("a".repeat(32));
  await page.locator("#recoveryNewPassword").fill("safe-test-password");
  await page.locator("#recoveryResetSubmit").click();
  await page.waitForFunction(() =>
    document.getElementById("recoveryResetStatus")?.textContent.includes("Return to sign in")
  );
  assert.equal(interceptedRecovery?.method, "POST");
  assert.ok(interceptedRecovery?.url.endsWith("/functions/v1/account-recovery-reset"));
  assert.deepEqual(interceptedRecovery?.payload, {
    username: "test_user",
    recovery_code: "a".repeat(32),
    new_password: "safe-test-password"
  });
  assert.equal(interceptedRecovery?.hasApiKey, true, "pre-proxy compatibility mode must include the public Supabase API key");
  assert.equal(recoveryRequests.length, 1, "Valid input should issue exactly one intercepted recovery request");
  await page.unroute("**/functions/v1/account-recovery-reset");
  await page.locator("#recoveryResetCancel").click();
  assert.equal(await page.locator("#recoveryResetPanel").isVisible(), false);
  assert.equal(await page.locator("#authForm").isVisible(), true);
  assert.equal(await page.locator("#forgotPasswordLink").isVisible(), true, "Back to sign-in must restore the forgot-password link");

  await page.locator("#authSwitch").click();
  assert.equal((await page.locator("#authHeading").textContent()).trim(), "Choose your username");

  await page.locator("#guestMode").click();
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  // A fresh browser context starts the first-visit tour; dismiss it before testing navigation.
  const onboardingSkip = page.locator("#onboardingSkip");
  if (await onboardingSkip.isVisible()) await onboardingSkip.click();
  await page.locator("#userInput").waitFor({ state: "visible" });
  assert.equal(await page.locator("#userInput").getAttribute("aria-label"), "Message your squad");

  // On phones, chat metadata/actions live in the sidebar rather than a full-width top row.
  assert.equal(await page.locator("#mobileChatControls").isVisible(), true, "Mobile chat controls should live in the sidebar");
  assert.equal(await page.locator("#mobileRenameChat").isVisible(), true, "Mobile rename action should be available");
  assert.equal(await page.locator("#topbar").count(), 0, "Topbar has no duplicate mobile-only ID");
  const mobileHeaderHeight = await page.locator(".topbar").evaluate(el => el.getBoundingClientRect().height);
  assert.ok(mobileHeaderHeight <= 1, `Mobile topbar should not consume chat height (got ${mobileHeaderHeight}px)`);
  assert.equal(await page.locator("#menuBtn").isVisible(), true, "Floating menu button should remain available");
  await page.locator("#menuBtn").click();
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), true, "Menu button should open the sidebar");
  await page.locator("#menuBtn").click();
  assert.equal(await page.locator("#app").evaluate(el => el.classList.contains("menu-open")), false, "Menu button should close the sidebar");

  // Specialist selection stays collapsed until the user asks for it.
  const specialistButton = page.locator("#specialistTrigger");
  assert.equal(await specialistButton.isVisible(), true, "Choose specialists button should be visible");
  assert.equal(await specialistButton.getAttribute("aria-expanded"), "false", "Specialist panel should start collapsed");
  assert.equal(await page.locator("#agentOptions").isVisible(), false, "Specialist choices should be hidden by default");
  await specialistButton.click();
  assert.equal(await specialistButton.getAttribute("aria-expanded"), "true", "Specialist panel should open on tap");
  assert.equal(await page.locator("#agentOptions").isVisible(), true, "Specialist choices should appear when opened");
  await specialistButton.click();
  assert.equal(await page.locator("#agentOptions").isVisible(), false, "Specialist panel should collapse on second tap");

  // Audit visible workspace descendants, not just document scrollWidth (the
  // phone shell intentionally clips overflow at the body level).
  const workspaceOverflow = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    return [...document.querySelectorAll("#app *")].flatMap(el => {
      if (el.closest(".sidebar") || el.id === "backdrop") return [];
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return [];
      if (rect.width === 0 || rect.height === 0) return [];
      return rect.left < -2 || rect.right > viewport + 2
        ? [{tag:el.tagName, id:el.id, className:typeof el.className==="string"?el.className:"", left:Math.round(rect.left), right:Math.round(rect.right), width:Math.round(rect.width)}]
        : [];
    }).slice(0,20);
  });
  assert.deepEqual(workspaceOverflow, [], `Visible chat workspace elements extend beyond the phone viewport: ${JSON.stringify(workspaceOverflow)}`);

  const compactPicker = await page.locator(".agent-picker").evaluate(el => ({
    height: Math.ceil(el.getBoundingClientRect().height),
    width: Math.ceil(el.getBoundingClientRect().width),
    viewport: window.innerWidth,
    chipHeights: [...el.querySelectorAll(".agent-options label,.agent-all")].map(node => Math.ceil(node.getBoundingClientRect().height))
  }));
  assert.ok(compactPicker.width <= compactPicker.viewport + 1, `Specialist picker overflows phone width: ${JSON.stringify(compactPicker)}`);
  assert.ok(compactPicker.height <= 120, `Specialist picker is too tall on phone: ${JSON.stringify(compactPicker)}`);
  assert.ok(compactPicker.chipHeights.every(height => height <= 32), `Specialist controls are not compact: ${JSON.stringify(compactPicker)}`);

  // The composer must be docked even before the first message exists.
  const emptyChatDock = await page.locator(".composer-wrap").evaluate(el => {
    const rect = el.getBoundingClientRect();
    const main = document.querySelector(".main").getBoundingClientRect();
    return {
      position: getComputedStyle(el).position,
      bottomGap: Math.round(main.bottom - rect.bottom),
      viewportBottomGap: Math.round(window.innerHeight - rect.bottom)
    };
  });
  assert.equal(emptyChatDock.position, "absolute", "Phone composer must be anchored to the workspace in an empty chat");
  assert.ok(emptyChatDock.bottomGap <= 2, `Empty-chat composer must sit at workspace bottom: ${JSON.stringify(emptyChatDock)}`);

  // Simulate an existing assistant turn with feedback actions. The scroll area
  // must reserve the measured height of the full dock, not a fixed guess.
  const activeChatClearance = await page.evaluate(async () => {
    const messages = document.getElementById("messages");
    const turn = document.createElement("div");
    turn.className = "turn assistant-turn";
    turn.innerHTML = '<div class="turn-body"><div class="turn-text">Existing chat test message</div><div class="turn-action-row"><button>Helpful</button><button>Not helpful</button></div></div>';
    messages.appendChild(turn);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const dock = document.querySelector(".composer-wrap");
    return {
      dockHeight: Math.ceil(dock.getBoundingClientRect().height),
      reserved: parseFloat(getComputedStyle(messages).paddingBottom),
      dockTop: Math.round(dock.getBoundingClientRect().top),
      turnBottom: Math.round(turn.getBoundingClientRect().bottom)
    };
  });
  assert.ok(activeChatClearance.reserved >= activeChatClearance.dockHeight + 15,
    `Existing-chat transcript must reserve the complete dock height: ${JSON.stringify(activeChatClearance)}`);

  // Verify guest chat creation is persisted locally without sending a paid AI request.
  await page.locator("#menuBtn").click();
  await page.locator("#newChat").click();
  await page.waitForFunction(() => document.getElementById("chatCount")?.textContent === "1");
  const guestState = await page.evaluate(() => ({
    guestMode: localStorage.getItem("combinze_guest_mode"),
    chats: JSON.parse(localStorage.getItem("combinze_ai_squad_chats_v2") || "[]")
  }));
  assert.equal(guestState.guestMode, "1", "Guest mode should remain active");
  assert.equal(guestState.chats.length, 1, "A new guest chat should be saved locally");
  assert.equal(typeof guestState.chats[0].id, "string", "Saved chat should have an ID");
  assert.equal(guestState.chats[0].title, "New chat", "Saved chat should retain its title");
  assert.deepEqual(guestState.chats[0].messages, [], "New chat should start with no messages");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#app").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction(() => document.getElementById("chatCount")?.textContent === "1");
  assert.equal(await page.locator("#chatList .chat-item").count(), 1, "Guest chat should reappear after reload");

  // Sweep real phone widths, including narrow devices and the wider modern phones.
  for (const width of [320, 360, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      columns: getComputedStyle(document.getElementById("app")).gridTemplateColumns.trim().split(/\s+/).length,
      menuDisplay: getComputedStyle(document.getElementById("menuBtn")).display,
      sidebarPosition: getComputedStyle(document.querySelector(".sidebar")).position
    }));
    assert.ok(layout.document <= layout.viewport + 1, `Phone horizontal overflow at ${width}px: ${JSON.stringify(layout)}`);
    assert.equal(layout.columns, 1, `Phone app must use one column at ${width}px`);
    assert.notEqual(layout.menuDisplay, "none", `Phone menu must be visible at ${width}px`);
    assert.equal(layout.sidebarPosition, "fixed", `Phone navigation must use an off-canvas drawer at ${width}px`);
  }
  // Tablet widths get their own overflow check; their layout is intentionally distinct from phones.
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    assert.ok(dimensions.width <= dimensions.viewport + 1, `Horizontal overflow at ${width}px viewport: ${JSON.stringify(dimensions)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  await page.locator("#menuBtn").click();
  await page.locator("#app").evaluate(el => { if (!el.classList.contains("menu-open")) throw new Error("Mobile navigation did not open"); });
  await page.locator("#backdrop").click({ position: { x: 380, y: 420 }, force: true });
  await page.locator("#app").evaluate(el => { if (el.classList.contains("menu-open")) throw new Error("Mobile navigation did not close"); });

  const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  assert.ok(dimensions.width <= dimensions.viewport + 1, `Mobile horizontal overflow: ${JSON.stringify(dimensions)}`);

  for (const path of ["/status.html", "/support.html"]) {
    const result = await page.request.get(baseURL + path);
    assert.ok(result.ok(), `${path} returned HTTP ${result.status()}`);
    const body = await result.text();
    assert.ok(body.includes("<title>"), `${path} is missing a document title`);
  }

  assert.deepEqual(failures, [], "Browser runtime errors were reported");

  // Confirm the desktop layout remains separate and is not forced into phone mode.
  const desktopPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const desktopFailures = [];
  desktopPage.on("pageerror", error => desktopFailures.push(error.message));
  try {
    const desktopResponse = await desktopPage.goto(baseURL + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.ok(desktopResponse && desktopResponse.ok(), `Desktop workspace returned HTTP ${desktopResponse?.status()}`);
    await desktopPage.locator("#introGetStarted").waitFor({ state: "visible", timeout: 20000 });
    const desktopIntroColumns = await desktopPage.locator(".intro-hero").evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
    assert.ok(desktopIntroColumns >= 2, "Desktop intro must retain its side-by-side composition");
    await desktopPage.locator("#introGetStarted").click();
    await desktopPage.locator("#guestMode").waitFor({ state: "visible", timeout: 10000 });
    await desktopPage.locator("#guestMode").click();
    await desktopPage.locator("#app").waitFor({ state: "visible", timeout: 15000 });
    const desktopLayout = await desktopPage.evaluate(() => ({
      columns: getComputedStyle(document.getElementById("app")).gridTemplateColumns.trim().split(/\s+/).length,
      menuDisplay: getComputedStyle(document.getElementById("menuBtn")).display,
      sidebarPosition: getComputedStyle(document.querySelector(".sidebar")).position
    }));
    assert.ok(desktopLayout.columns >= 2, "Desktop workspace must retain a sidebar column");
    assert.equal(desktopLayout.menuDisplay, "none", "Desktop must not show the phone menu button");
    assert.notEqual(desktopLayout.sidebarPosition, "fixed", "Desktop sidebar must remain in the workspace grid");
    assert.deepEqual(desktopFailures, [], "Desktop browser runtime errors were reported");
  } finally {
    await desktopPage.close();
  }
  console.log("Browser smoke checks passed: mobile intro stacking, auth/recovery UI validation, auth/guest entry, chat persistence, phone viewport sweep, mobile drawer, desktop separation, no horizontal overflow, status/support routes, and no uncaught page errors.");
} finally {
  await browser.close();
}
