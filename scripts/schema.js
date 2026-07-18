const REQUIRED_FIELDS = ["name", "description", "command", "package", "version"];
const SUPPORTED_COMMANDS = new Set(["npx", "uvx"]);

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateRegistryEntries(registry) {
  const failures = [];
  const seenNames = new Set();

  function fail(name, message) {
    failures.push(`${name}: ${message}`);
  }

  for (const [index, entry] of registry.entries()) {
    const fallbackName = `(entry ${index + 1})`;
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      fail(fallbackName, "entry must be an object");
      continue;
    }

    const name = isNonEmptyString(entry.name) ? entry.name : fallbackName;
    if (seenNames.has(name)) fail(name, "duplicate name in registry");
    seenNames.add(name);

    for (const field of REQUIRED_FIELDS) {
      if (!isNonEmptyString(entry[field])) {
        fail(name, `missing/invalid required field "${field}"`);
      }
    }

    if (!SUPPORTED_COMMANDS.has(entry.command)) {
      fail(name, `unsupported command "${entry.command}" (must be "npx" or "uvx")`);
    }

    if (
      entry.extraArgs !== undefined &&
      (!Array.isArray(entry.extraArgs) ||
        entry.extraArgs.some((argument) => !isNonEmptyString(argument)))
    ) {
      fail(name, "extraArgs must be an array of non-empty strings");
    }

    if (
      entry.env !== undefined &&
      (entry.env === null || typeof entry.env !== "object" || Array.isArray(entry.env))
    ) {
      fail(name, "env must be an object");
    } else if (
      entry.env !== undefined &&
      Object.values(entry.env).some((value) => !isNonEmptyString(value))
    ) {
      fail(name, "env values must be non-empty strings");
    }
  }

  return failures;
}
