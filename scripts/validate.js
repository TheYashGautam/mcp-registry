#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { validateRegistryEntries } from "./schema.js";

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

const failures = validateRegistryEntries(registry);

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

const upstreamChecks = registry
  .filter(
    (entry) =>
      entry !== null &&
      typeof entry === "object" &&
      !Array.isArray(entry) &&
      ["npx", "uvx"].includes(entry.command) &&
      typeof entry.package === "string" &&
      typeof entry.version === "string",
  )
  .map((entry) => (entry.command === "npx" ? checkNpm(entry) : checkPypi(entry)));

await Promise.all(upstreamChecks);

if (failures.length > 0) {
  console.error(`${failures.length} problem(s) found:\n`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`OK — ${registry.length} entries validated (schema + upstream package/version existence).`);
