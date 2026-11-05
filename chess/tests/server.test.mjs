import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

test("local preview serves modules and Wasm with browser-compatible MIME types", async t => {
  const server = spawn(process.execPath, [fileURLToPath(new URL("../tools/serve.mjs", import.meta.url)), "18870"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => { server.kill(); });
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw new Error("Preview server exited before becoming ready"); })]);
  const origin = "http://127.0.0.1:18870";
  await t.test("HTML exposes the seven-mode application entry point", async () => {
    const response = await fetch(origin);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /type="module" src="modes\/app\.mjs"/);
  });
  await t.test("ES modules are served as JavaScript", async () => {
    const response = await fetch(`${origin}/modes/app.mjs`);
    assert.match(response.headers.get("content-type"), /text\/javascript/);
    assert.match(await response.text(), /selectMode/);
  });
  await t.test("bundled Stockfish is served as WebAssembly", async () => {
    const response = await fetch(`${origin}/stockfish/stockfish-18-lite-single.wasm`, { method: "HEAD" });
    assert.equal(response.headers.get("content-type"), "application/wasm");
    assert.equal(Number(response.headers.get("content-length")), 7295411);
  });
  await t.test("missing assets return 404 instead of an HTML module", async () => {
    assert.equal((await fetch(`${origin}/modes/missing.mjs`)).status, 404);
  });
  await t.test("preview cannot read files outside the chess directory", async () => {
    assert.equal((await fetch(`${origin}/..%2Findex.html`)).status, 403);
  });
  await t.test("preview rejects write requests", async () => {
    assert.equal((await fetch(origin, { method: "POST", body: "test" })).status, 405);
  });
});
