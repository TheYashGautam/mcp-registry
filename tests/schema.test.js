import assert from "node:assert/strict";
import test from "node:test";

import { validateRegistryEntries } from "../scripts/schema.js";

function validEntry(overrides = {}) {
  return {
    name: "example",
    description: "Example MCP server.",
    command: "npx",
    package: "example-mcp",
    version: "1.0.0",
    extraArgs: ["--safe"],
    env: { EXAMPLE_TOKEN: "${EXAMPLE_TOKEN}" },
    ...overrides,
  };
}

test("accepts a valid registry entry", () => {
  assert.deepEqual(validateRegistryEntries([validEntry()]), []);
});

test("reports non-object entries without throwing", () => {
  assert.deepEqual(validateRegistryEntries([null]), [
    "(entry 1): entry must be an object",
  ]);
});

test("rejects null env and non-string extra arguments", () => {
  assert.deepEqual(
    validateRegistryEntries([
      validEntry({ env: null, extraArgs: ["--safe", 42] }),
    ]),
    [
      "example: extraArgs must be an array of non-empty strings",
      "example: env must be an object",
    ],
  );
});

test("rejects blank required fields", () => {
  assert.deepEqual(validateRegistryEntries([validEntry({ package: "  " })]), [
    'example: missing/invalid required field "package"',
  ]);
});
