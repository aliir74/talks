#!/usr/bin/env node
// Short links for talks.aliirani.com: /go/<code>/ redirects to a page with UTM tags.
//
// links.json is the source of truth. This script writes the matching `redirects` block in
// vercel.json, and the build runs `check` so the two can never drift apart.
//
//   node scripts/go.mjs add <code> <deck-slug|/path/|https://url> --source linkedin [--content first-comment]
//                           [--medium social] [--campaign <slug>] [--note "..."]
//   node scripts/go.mjs list
//   node scripts/go.mjs check                 # exit 1 if vercel.json is out of step
//   node scripts/go.mjs verify <code> [--base https://talks.aliirani.com]   # live redirect check
//
// Codes are meaningful, lowercase: <deck code>[-<channel>], e.g. ask2, ask2-tg, ask2-x.
// An existing code is never changed or removed: a posted link must keep pointing where it did.
// No dependencies; runs on Vercel's build image (node only).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LINKS = join(ROOT, "links.json");
const VERCEL = join(ROOT, "vercel.json");
const CODE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** @typedef {{ to: string, utm: Record<string, string>, created?: string, note?: string }} Link */
/** @typedef {{ links: Record<string, Link> }} Registry */
/** @typedef {{ source: string, destination: string, permanent: boolean }} Redirect */

/** @type {Record<string, string>} */
const MEDIUM = {
  linkedin: "social",
  telegram: "social",
  x: "social",
  bluesky: "social",
  mastodon: "social",
  substack: "newsletter",
  email: "email",
  talk: "slides",
};

/** @type {(msg: string) => never} */
const die = (msg) => {
  console.error(`go: ${msg}`);
  process.exit(1);
};
/** @type {(p: string) => unknown} */
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
/** @type {(p: string, v: unknown) => void} */
const writeJson = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + "\n");

/** @returns {Registry} */
function loadLinks() {
  return existsSync(LINKS)
    ? /** @type {Registry} */ (readJson(LINKS))
    : { links: {} };
}

/** @param {Link} link */
export function destination(link) {
  const base = /^https?:\/\//.test(link.to)
    ? link.to
    : `https://talks.aliirani.com${link.to}`;
  const u = new URL(base);
  for (const [k, v] of Object.entries(link.utm))
    if (v) u.searchParams.set(`utm_${k}`, v);
  // Same-site targets stay relative so preview deploys redirect within themselves.
  return /^https?:\/\//.test(link.to) ? u.toString() : u.pathname + u.search;
}

/** @param {Registry} data @returns {Redirect[]} */
export function redirectsFor(data) {
  return Object.keys(data.links)
    .sort()
    .map((code) => ({
      source: `/go/${code}/`,
      destination: destination(data.links[code]),
      permanent: false,
    }));
}

const loadVercel = () =>
  /** @type {{ redirects?: Redirect[] }} */ (readJson(VERCEL));

/** @param {Registry} data */
function writeVercel(data) {
  const v = loadVercel();
  const others = (v.redirects || []).filter(
    (r) => !r.source.startsWith("/go/"),
  );
  v.redirects = [...others, ...redirectsFor(data)];
  writeJson(VERCEL, v);
}

/** @param {string[]} args */
function parseFlags(args) {
  /** @type {string[]} */
  const pos = [];
  /** @type {Record<string, string | undefined>} */
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) flags[args[i].slice(2)] = args[++i];
    else pos.push(args[i]);
  }
  return { pos, flags };
}

/** @param {string[]} args */
function add(args) {
  const {
    pos: [code, target],
    flags,
  } = parseFlags(args);
  if (!code || !target)
    die(
      "usage: add <code> <deck-slug|/path/|https://url> --source <platform> [--content <placement>]",
    );
  if (!CODE_RE.test(code))
    die(`code "${code}" must be lowercase letters, digits and single dashes`);
  if (!flags.source)
    die("--source is required (linkedin, telegram, x, email, talk, ...)");
  const data = loadLinks();
  if (data.links[code])
    die(
      `code "${code}" already exists -> ${destination(data.links[code])}. Codes are never changed; pick a new one.`,
    );

  let to = target;
  if (!/^https?:\/\//.test(to)) {
    to = "/" + to.replace(/^\/+|\/+$/g, "") + "/";
    const slug = to.split("/")[1];
    if (!existsSync(join(ROOT, "decks", slug)))
      die(`no deck at decks/${slug}/`);
  }
  const campaign =
    flags.campaign || (to.startsWith("/") ? to.split("/")[1] : "");
  if (!campaign) die("--campaign is required for an outside URL");
  const medium = flags.medium || MEDIUM[flags.source] || "referral";
  data.links[code] = {
    to,
    utm: {
      source: flags.source,
      medium,
      campaign,
      ...(flags.content ? { content: flags.content } : {}),
    },
    created: new Date().toISOString().slice(0, 10),
    ...(flags.note ? { note: flags.note } : {}),
  };
  data.links = Object.fromEntries(
    Object.entries(data.links).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeJson(LINKS, data);
  writeVercel(data);
  console.log(
    `added https://talks.aliirani.com/go/${code} -> ${destination(data.links[code])}`,
  );
  console.log(
    "Live after the next production deploy. Then run: node scripts/go.mjs verify " +
      code,
  );
}

function list() {
  const { links } = loadLinks();
  for (const [code, l] of Object.entries(links))
    console.log(
      `go/${code}\t${destination(l)}\t${l.created}${l.note ? "\t" + l.note : ""}`,
    );
}

function check() {
  const data = loadLinks();
  const bad = Object.keys(data.links).filter((c) => !CODE_RE.test(c));
  if (bad.length) die(`invalid codes in links.json: ${bad.join(", ")}`);
  const want = JSON.stringify(redirectsFor(data));
  const got = JSON.stringify(
    (loadVercel().redirects || []).filter((r) => r.source.startsWith("/go/")),
  );
  if (want !== got)
    die(
      "vercel.json /go/ redirects do not match links.json. Run `node scripts/go.mjs sync` and commit both.",
    );
  console.log(`go: ${Object.keys(data.links).length} short links in step`);
}

/** @param {string[]} args */
async function verify(args) {
  const {
    pos: [code],
    flags,
  } = parseFlags(args);
  const data = loadLinks();
  if (!data.links[code]) die(`unknown code "${code}"`);
  const base = (flags.base || "https://talks.aliirani.com").replace(/\/$/, "");
  const want = new URL(destination(data.links[code]), base + "/");
  let url = `${base}/go/${code}`;
  for (let hop = 0; hop < 5; hop++) {
    const r = await fetch(url, { redirect: "manual" });
    await r.body?.cancel(); // an unread body keeps the socket open and node never exits
    if (r.status >= 300 && r.status < 400) {
      url = new URL(String(r.headers.get("location")), url).toString();
      continue;
    }
    const got = new URL(url);
    if (
      r.status === 200 &&
      got.pathname === want.pathname &&
      got.search === want.search
    ) {
      console.log(`ok: ${base}/go/${code} -> ${url}`);
      process.exit(0);
    }
    die(`go/${code} ended at ${url} (HTTP ${r.status}); expected ${want}`);
  }
  die(`go/${code}: too many redirects`);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "add") add(rest);
else if (cmd === "list") list();
else if (cmd === "check") check();
else if (cmd === "sync") {
  writeVercel(loadLinks());
  check();
} else if (cmd === "verify") await verify(rest);
else die("commands: add, list, check, sync, verify");
