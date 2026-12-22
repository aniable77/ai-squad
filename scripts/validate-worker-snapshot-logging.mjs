import { readFileSync } from "node:fs";

const files = [
  "worker-snapshots/combinze-account-deletion-staging/worker.mjs",
  "worker-snapshots/combinze-agent-router-staging/worker.mjs",
  "worker-snapshots/combinze-builder/worker.mjs",
  "worker-snapshots/combinze-chat-staging/worker.mjs",
  "worker-snapshots/combinze-creator/worker.mjs",
  "worker-snapshots/combinze-maker/worker.mjs",
  "worker-snapshots/combinze-researcher/worker.mjs",
  "worker-snapshots/combinze-thinker/worker.mjs"
];

const staticString = /^(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')$/;
const allowedMetadataArguments = new Set(["ph.status"]);

function readCallArguments(source, openParenIndex) {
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
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "\`") quote = ch;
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
  throw new Error("Unclosed console.error call");
}

let totalCalls = 0;
for (const file of files) {
  const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const calls = [];
  const pattern = /console\.error\s*\(/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const open = match.index + match[0].lastIndexOf("(");
    calls.push(readCallArguments(source, open));
  }
  if (calls.length === 0) throw new Error(file + ": expected at least one console.error call");
  for (const [index, args] of calls.entries()) {
    if (!args.length || !staticString.test(args[0])) {
      throw new Error(file + ": call " + index + " must start with a static string");
    }
    if (args.length > 2) {
      throw new Error(file + ": call " + index + " has too many arguments");
    }
    if (args.length === 2 && !allowedMetadataArguments.has(args[1])) {
      throw new Error(file + ": call " + index + " has a non-allowlisted metadata argument");
    }
  }
  totalCalls += calls.length;
  console.log("Validated " + file + ": " + calls.length + " console.error calls");
}
console.log("Validated " + totalCalls + " console.error calls across " + files.length + " review snapshots.");
