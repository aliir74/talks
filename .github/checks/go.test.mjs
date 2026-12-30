// Tests for scripts/go.mjs. check.sh runs them in .checks/cli, a copy with its own registry files,
// because the script always writes next to itself.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { basename, dirname } from "node:path";
import { after, beforeEach, test } from "node:test";

assert.equal(basename(dirname(process.cwd())), ".checks", "run check.sh");

/** @param {string} path @param {unknown} value */
const write = (path, value) => writeFileSync(path, JSON.stringify(value));
/** @param {string} path */
const read = (path) => readFileSync(path, "utf8");

/** @typedef {{ created: string, note?: string, utm: Record<string, string> }} SavedLink */
const savedLinks = () => {
  /** @type {{ links: Record<string, SavedLink> }} */
  const registry = JSON.parse(read("links.json"));
  return registry.links;
};
/** @returns {{ redirects: { destination: string }[] }} */
const savedConfig = () => JSON.parse(read("vercel.json"));

/**
 * @param {string[]} args
 * @param {string[]} [nodeArgs]
 * @returns {Promise<{ code: number, stdout: string, stderr: string }>}
 */
const go = (args, nodeArgs = []) =>
  new Promise((resolve) => {
    execFile(
      process.execPath,
      [...nodeArgs, "scripts/go.mjs", ...args],
      { encoding: "utf8", timeout: 20_000 },
      (error, stdout, stderr) =>
        resolve({ code: error ? Number(error.code) : 0, stdout, stderr }),
    );
  });

const demo = {
  to: "/demo/",
  utm: { source: "x", medium: "social", content: "" },
};
const demoRedirect = {
  source: "/go/demo/",
  destination: "/demo/?utm_source=x&utm_medium=social",
  permanent: false,
};
const other = { source: "/old/", destination: "/new/", permanent: true };

beforeEach(() => {
  mkdirSync("decks/demo", { recursive: true });
  write("links.json", {
    links: { demo: { ...demo, created: "2026-01-01", note: "first" } },
  });
  write("vercel.json", { cleanUrls: true, redirects: [other, demoRedirect] });
});

/** @param {string[]} args @param {RegExp} message */
async function rejects(args, message) {
  const before = [read("links.json"), read("vercel.json")];
  const result = await go(args);
  assert.equal(result.code, 1);
  assert.match(result.stderr, message);
  assert.deepEqual([read("links.json"), read("vercel.json")], before);
}

test("unknown and missing commands list the commands", async () => {
  await rejects(["remove"], /commands: add, list, check, sync, verify/);
  await rejects([], /commands:/);
});

test("add rejects bad input and changes nothing", async () => {
  await rejects(["add"], /usage: add/);
  await rejects(["add", "new"], /usage: add/);
  await rejects(["add", "Bad_Code", "demo", "--source", "x"], /lowercase/);
  await rejects(["add", "new", "demo"], /--source is required/);
  await rejects(["add", "demo", "demo", "--source", "x"], /already exists/);
  await rejects(["add", "new", "missing", "--source", "x"], /no deck at/);
  await rejects(
    ["add", "new", "https://example.org/a", "--source", "x"],
    /--campaign is required/,
  );
});

test("add writes the link, its redirect and keeps other redirects", async () => {
  const result = await go(
    ["add", "ask", "/demo/", "--source", "linkedin"].concat([
      "--content",
      "first-comment",
      "--note",
      "a note",
    ]),
  );
  assert.equal(result.code, 0, result.stderr);
  const destination =
    "/demo/?utm_source=linkedin&utm_medium=social&utm_campaign=demo&utm_content=first-comment";
  assert.ok(result.stdout.includes(`/go/ask -> ${destination}`));

  const links = savedLinks();
  assert.deepEqual(Object.keys(links), ["ask", "demo"]);
  assert.match(links.ask.created, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(links.ask.note, "a note");
  assert.deepEqual(savedConfig(), {
    cleanUrls: true,
    redirects: [
      other,
      { source: "/go/ask/", destination, permanent: false },
      demoRedirect,
    ],
  });
  assert.equal((await go(["check"])).code, 0);
});

test("add picks the medium and accepts an outside URL", async () => {
  assert.equal((await go(["add", "a", "demo", "--source", "blog"])).code, 0);
  const args = ["add", "b", "https://example.org/p?q=1", "--source", "talk"];
  assert.equal(
    (await go([...args, "--medium", "qr", "--campaign", "c"])).code,
    0,
  );
  const links = savedLinks();
  assert.equal(links.a.utm.medium, "referral");
  assert.equal(
    savedConfig().redirects[2].destination,
    "https://example.org/p?q=1&utm_source=talk&utm_medium=qr&utm_campaign=c",
  );
});

test("list prints every link with its note", async () => {
  write("links.json", {
    links: {
      demo: { ...demo, created: "2026-01-01", note: "first" },
      plain: { ...demo, created: "2026-01-02" },
    },
  });
  const { stdout } = await go(["list"]);
  assert.equal(
    stdout,
    `go/demo\t${demoRedirect.destination}\t2026-01-01\tfirst\n` +
      `go/plain\t${demoRedirect.destination}\t2026-01-02\n`,
  );
});

test("check finds drift and invalid codes, and sync repairs drift", async () => {
  assert.match((await go(["check"])).stdout, /1 short links in step/);
  write("vercel.json", {});
  await rejects(["check"], /do not match links\.json/);
  assert.equal((await go(["sync"])).code, 0);
  assert.deepEqual(savedConfig(), {
    redirects: [demoRedirect],
  });
  write("links.json", { links: { "Bad Code": demo } });
  await rejects(["check"], /invalid codes in links\.json: Bad Code/);
});

test("a missing registry counts as empty", async () => {
  rmSync("links.json");
  write("vercel.json", {});
  assert.match((await go(["check"])).stdout, /0 short links in step/);
  assert.equal(existsSync("links.json"), false);
});

const server = createServer((request, response) => {
  const url = request.url ?? "";
  if (url === "/loop/go/demo") response.writeHead(307, { location: url });
  else if (url === "/go/demo")
    response.writeHead(308, { location: "/go/demo/" });
  else if (url === "/go/demo/")
    response.writeHead(307, { location: demoRedirect.destination });
  else if (url === "/go/away")
    response.writeHead(307, { location: "/elsewhere/" });
  else response.writeHead(url.startsWith("/go/") ? 404 : 200);
  response.end("body");
});
after(() => server.close());

test("verify follows the live redirects", async () => {
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(null));
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  write("links.json", { links: { demo, away: demo, gone: demo } });

  const ok = await go(["verify", "demo", "--base", `${base}/`]);
  assert.equal(ok.code, 0, ok.stderr);
  assert.equal(
    ok.stdout,
    `ok: ${base}/go/demo -> ${base}${demoRedirect.destination}\n`,
  );
  await rejects(["verify", "away", "--base", base], /ended at .*\/elsewhere\//);
  await rejects(["verify", "gone", "--base", base], /HTTP 404/);
  await rejects(["verify", "demo", "--base", `${base}/loop`], /too many/);
  await rejects(["verify", "nope"], /unknown code "nope"/);
});

test("verify checks the production site by default", async () => {
  const stub = `globalThis.fetch = async (url) => {
    const live = "https://talks.aliirani.com";
    if (url === live + "/go/demo") return new Response(null, { status: 307, headers: { location: "${demoRedirect.destination}" } });
    return new Response(null, { status: url.startsWith(live + "/demo/") ? 200 : 500 });
  };`;
  const result = await go(
    ["verify", "demo"],
    ["--import", `data:text/javascript,${encodeURIComponent(stub)}`],
  );
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /ok: https:\/\/talks\.aliirani\.com\/go\/demo/);
});
