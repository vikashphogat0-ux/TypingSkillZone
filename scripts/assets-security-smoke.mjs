import { spawn } from "node:child_process";

const port = Number(process.env.ASSET_SECURITY_SMOKE_PORT || 8790);
const base = "http://127.0.0.1:" + port;
const persist = process.env.ASSET_SECURITY_PERSIST || ".wrangler/state";
const child = spawn(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "dev", "--local", "--ip", "127.0.0.1", "--port", String(port), "--persist-to", persist], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, WRANGLER_SEND_METRICS: "false" }
});
let output = "";
let childError = null;
child.on("error", error => { childError = error; });
child.stdout.on("data", chunk => { output += chunk.toString(); });
child.stderr.on("data", chunk => { output += chunk.toString(); });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function request(path) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(base + path, { redirect: "follow", signal: controller.signal });
    const finalUrl = new URL(response.url);
    if (finalUrl.origin !== base) throw new Error("Asset request redirected outside the local Worker origin: " + path);
    return response;
  } finally {
    clearTimeout(timeout);
  }
}
try {
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (childError) throw childError;
    if (child.exitCode !== null || child.signalCode !== null) throw new Error("wrangler dev exited early:\n" + output);
    try {
      const response = await request("/");
      if (response.status === 200) { ready = true; break; }
    } catch {}
    await sleep(500);
  }
  if (!ready) throw new Error("wrangler dev did not become ready:\n" + output);

  const home = await request("/");
  const homeHtml = await Promise.race([
    home.text(),
    sleep(5000).then(() => { throw new Error("Root frontend response body did not finish within five seconds."); })
  ]);
  if (home.status !== 200 || !homeHtml.includes("/frontend/app/main.js")) throw new Error("Root route did not execute the replacement frontend Worker route.");

  const publicAssets = [
    "/frontend/index.html",
    "/frontend/app/main.js",
    "/src/typing-evaluator.js",
    "/src/components/passage-parser/passage-extractors.js"
  ];
  for (const path of publicAssets) {
    const response = await request(path);
    if (response.status !== 200) throw new Error("Required browser asset is not publicly served: " + path + " (HTTP " + response.status + ")");
  }

  const privateAssets = [
    "/src/index.js",
    "/src/db.js",
    "/src/middleware/auth.js",
    "/migrations/0037_reconcile_capf_catalogue_typing_controls.sql",
    "/docs/PRODUCTION_D1_MIGRATIONS_VERIFIED.md",
    "/scripts/browser-smoke-clean.mjs",
    "/package.json",
    "/package-lock.json",
    "/wrangler.toml",
    "/schema.sql"
  ];
  for (const path of privateAssets) {
    const response = await request(path);
    if (response.status !== 404) throw new Error("Repository/server file leaked through static assets: " + path + " (HTTP " + response.status + ")");
  }
  console.log(JSON.stringify({ publicAssetsVerified: publicAssets.length, privatePathsBlocked: privateAssets.length, status: "passed" }, null, 2));
} catch (error) {
  console.error(error.stack || error);
  console.error(output);
  process.exitCode = 1;
} finally {
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  const exited = await Promise.race([
    new Promise(resolve => child.once("exit", () => resolve(true))),
    sleep(3000).then(() => false)
  ]);
  if (!exited && child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  child.stdout?.destroy();
  child.stderr?.destroy();
}
