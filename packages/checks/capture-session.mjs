// Opens a real browser, waits for you to log in, then saves + prints a Playwright storageState
// ready to paste into the Authentication panel.  Usage:
//   node packages/checks/capture-session.mjs https://www.yoursite.com/account/login
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const url = process.argv[2];
if (!url) {
  console.error("Usage: node packages/checks/capture-session.mjs <login-url>");
  process.exit(1);
}

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();
await page.goto(url);

console.log("\n→ Log in to your TEST account in the browser window.");
console.log("→ When you're fully logged in, come back here and press Enter to capture…\n");
await new Promise((resolve) => process.stdin.once("data", resolve));

const state = await context.storageState();
await browser.close();

const json = JSON.stringify(state, null, 2);
writeFileSync("state.json", json);
console.log(`\nSaved ${state.cookies.length} cookie(s) to state.json.`);
console.log("Paste the following into the Authentication panel (or open state.json):\n");
console.log(json);
process.exit(0);
