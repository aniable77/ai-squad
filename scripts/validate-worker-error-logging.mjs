import { readFileSync } from "node:fs";

const staticString = /^(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')$/;
const allowedMetadataArguments = new Set(["ph.status"]);

function readCallArguments(source, openParenIndex, file) {
  const args = [];
  let argStart = openParenIndex + 1;
  let parenDepth = 1;
  let bracketDepth = 0;
  let braceDepth = 0;
  let quote = null;
  let escaped = false;

  for (let i = argStart; i < source.length; i += 1) {
    const ch = source[i];
    if (quote !== null) {
      if (escaped) escaped = false;
      else if (ch === "\\\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") parenDepth += 1;
    else if (ch === ")") {
      parenDepth -= 1;
      if (parenDepth === 0) {
        args.push(source.slice(argStart, i).trim());
        return args;
      }
    } else if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth -= 1;
    else if (ch === "{") braceDepth += 1;
    else if (ch === "}") braceDepth -= 1;
    else if (ch === "," && parenDepth === 1 && bracketDepth === 0 && braceDepth === 0) {
      args.push(source.slice(argStart, i).trim());
      argStart = i + 1;
    }
  }
  throw new Error("Unclosed console.error call in " + file);
}

function validate(file, { allowHttpStatus = false } = {}) {
  const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const calls = [];
  const pattern = /console\\.error\\s*\\(/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const openParenIndex = match.index + match[0].lastIndexOf("(");
    calls.push(readCallArguments(source, openParenIndex, file));
  }
  if (calls.length === 0) throw new Error("Expected console.error calls in " + file);

  const invalid = [];
  for (const [index, args] of calls.entries()) {
    if (args.length === 0 || !staticString.test(args[0])) {
      invalid.push({ index, reason: "First argument must be a static string literal.", args });
      continue;
    }
    if (args.length > 2) {
      invalid.push({ index, reason: "Only a static message and one allowlisted metadata value are permitted.", args });
      continue;
    }
    if (args.length === 2 && (!allowHttpStatus || !allowedMetadataArguments.has(args[1]))) {
      invalid.push({ index, reason: "Additional arguments must be allowlisted non-content metadata.", args });
    }
  }
  if (invalid.length) throw new Error(file + ": unsafe console.error calls: " + JSON.stringify(invalid));
  return calls.length;
}

const productionCalls = validate("worker.js", { allowHttpStatus: true });
const stagingCalls = validate("staging/account-deletion-worker.js");
console.log("Validated " + productionCalls + " production-router and " + stagingCalls +
  " staging account-deletion console.error calls: static messages only; production keeps only the allowlisted ph.status field.");
