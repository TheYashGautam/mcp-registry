#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const registryPath = path.join(__dirname, "..", "registry.json");

const raw = fs.readFileSync(registryPath, "utf8");
let registry;
try {
  registry = JSON.parse(raw);
} catch (err) {
  console.error(`registry.json is not valid JSON: ${err.message}`);
  process.exit(1);
}

if (!Array.isArray(registry)) {
  console.error("registry.json must be a JSON array of server entries.");
  process.exit(1);
}

const failures = [];
const seenNames = new Set();

function fail(name, message) {
  failures.push(`${name}: ${message}`);
}

async function checkNpm(entry) {
  const url = `https://registry.npmjs.org/${encodeURIComponent(entry.package)}/${encodeURIComponent(entry.version)}`;
  const res = await fetch(url);
  if (!res.ok) fail(entry.name, `npm package ${entry.package}@${entry.version} not found (HTTP ${res.status})`);
}

async function checkPypi(entry) {
  const res = await fetch(`https://pypi.org/pypi/${encodeURIComponent(entry.package)}/json`);
  if (!res.ok) {
    fail(entry.name, `PyPI package ${entry.package} not found (HTTP ${res.status})`);
    return;
  }
  const data = await res.json();
  if (!data.releases || !(entry.version in data.releases)) {
    fail(entry.name, `PyPI package ${entry.package} has no release ${entry.version}`);
  }
}

for (const entry of registry) {
  const name = typeof entry?.name === "string" ? entry.name : "(unnamed entry)";

  if (seenNames.has(name)) fail(name, "duplicate name in registry");
  seenNames.add(name);

  for (const field of ["name", "description", "command", "package", "version"]) {
    if (typeof entry[field] !== "string" || entry[field].length === 0) {
      fail(name, `missing/invalid required field "${field}"`);
    }
  }
  if (!["npx", "uvx"].includes(entry.command)) {
    fail(name, `unsupported command "${entry.command}" (must be "npx" or "uvx")`);
  }
  if (entry.extraArgs !== undefined && !Array.isArray(entry.extraArgs)) {
    fail(name, "extraArgs must be an array");
  }
  if (entry.env !== undefined && (typeof entry.env !== "object" || Array.isArray(entry.env))) {
    fail(name, "env must be an object");
  }
}

const upstreamChecks = registry
  .filter((e) => ["npx", "uvx"].includes(e.command) && typeof e.package === "string" && typeof e.version === "string")
  .map((e) => (e.command === "npx" ? checkNpm(e) : checkPypi(e)));

await Promise.all(upstreamChecks);

if (failures.length > 0) {
  console.error(`${failures.length} problem(s) found:\n`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`OK — ${registry.length} entries validated (schema + upstream package/version existence).`);
