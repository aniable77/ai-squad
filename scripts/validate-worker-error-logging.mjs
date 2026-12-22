import { readFileSync } from "node:fs";

const workerSource = readFileSync(new URL("../worker.js", import.meta.url), "utf8");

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
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      parenDepth += 1;
    } else if (ch === ")") {
      parenDepth -= 1;
      if (parenDepth === 0) {
        args.push(source.slice(argStart, i).trim());
        return args;
      }
    } else if (ch === "[") {
      bracketDepth += 1;
    } else if (ch === "]") {
      bracketDepth -= 1;
    } else if (ch === "{") {
      braceDepth += 1;
    } else if (ch === "}") {
      braceDepth -= 1;
    } else if (ch === "," && parenDepth === 1 && bracketDepth === 0 && braceDepth === 0) {
      args.push(source.slice(argStart, i).trim());
      argStart = i + 1;
    }
  }

  throw new Error("Unclosed console.error call in worker.js");
}

const calls = [];
const callPattern = /console\.error\s*\(/g;
let match;

while ((match = callPattern.exec(workerSource)) !== null) {
  const openParenIndex = match.index + match[0].lastIndexOf("(");
  calls.push(readCallArguments(workerSource, openParenIndex));
}

if (calls.length === 0) {
  throw new Error("Expected Worker console.error calls, but none were found.");
}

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

  if (args.length === 2 && !allowedMetadataArguments.has(args[1])) {
    invalid.push({ index, reason: "Additional log arguments must be explicitly allowlisted, non-content metadata.", args });
  }
}

if (invalid.length > 0) {
  console.error(JSON.stringify({ invalid }, null, 2));
  process.exitCode = 1;
} else {
  console.log(
    "Validated " +
      calls.length +
      " Worker console.error calls: static messages only; the only additional field is allowlisted HTTP status metadata."
  );
}
