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
const allowedMetadataArguments = [["ph", ".", "status"]];

function skipQuotedString(source, start, quote) {
  let index = start + 1;
  let escaped = false;

  while (index < source.length) {
    const current = source[index];
    if (escaped) {
      escaped = false;
    } else if (current === "\\") {
      escaped = true;
    } else if (current === quote) {
      return index + 1;
    } else if (current === "\n" || current === "\r") {
      throw new Error("Unterminated string literal in Worker source.");
    }
    index += 1;
  }

  throw new Error("Unterminated string literal in Worker source.");
}

function findMatchingTemplateBrace(source, start) {
  let depth = 1;
  let index = start;

  while (index < source.length) {
    if (source.startsWith("//", index)) {
      const newline = source.indexOf("\n", index + 2);
      index = newline === -1 ? source.length : newline + 1;
      continue;
    }

    if (source.startsWith("/*", index)) {
      const end = source.indexOf("*/", index + 2);
      if (end === -1) throw new Error("Unclosed block comment in Worker template expression.");
      index = end + 2;
      continue;
    }

    const ch = source[index];
    if (ch === "'" || ch === '"') {
      index = skipQuotedString(source, index, ch);
      continue;
    }

    if (ch.charCodeAt(0) === 96) {
      index = readTemplateLiteral(source, index).end;
      continue;
    }

    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
    index += 1;
  }

  throw new Error("Unclosed template expression in Worker source.");
}

function readTemplateLiteral(source, start) {
  const expressions = [];
  let index = start + 1;
  let escaped = false;

  while (index < source.length) {
    const current = source[index];

    if (escaped) {
      escaped = false;
      index += 1;
      continue;
    }

    if (current === "\\") {
      escaped = true;
      index += 1;
      continue;
    }

    if (current.charCodeAt(0) === 96) {
      return { end: index + 1, expressions };
    }

    if (current === "$" && source[index + 1] === "{") {
      const expressionStart = index + 2;
      const expressionEnd = findMatchingTemplateBrace(source, expressionStart);
      expressions.push(source.slice(expressionStart, expressionEnd));
      index = expressionEnd + 1;
      continue;
    }

    index += 1;
  }

  throw new Error("Unterminated template literal in Worker source.");
}

function tokenizeSource(source) {
  const tokens = [];
  let index = 0;

  while (index < source.length) {
    const ch = source[index];

    if (/\s/.test(ch)) {
      index += 1;
      continue;
    }

    if (source.startsWith("//", index)) {
      const newline = source.indexOf("\n", index + 2);
      index = newline === -1 ? source.length : newline + 1;
      continue;
    }

    if (source.startsWith("/*", index)) {
      const end = source.indexOf("*/", index + 2);
      if (end === -1) throw new Error("Unclosed block comment in Worker source.");
      index = end + 2;
      continue;
    }

    if (ch === "'" || ch === '"') {
      const end = skipQuotedString(source, index, ch);
      tokens.push({ type: "string", value: source.slice(index, end) });
      index = end;
      continue;
    }

    if (ch.charCodeAt(0) === 96) {
      const template = readTemplateLiteral(source, index);
      tokens.push({ type: "template-boundary", value: "template-start" });
      for (const expression of template.expressions) {
        tokens.push({ type: "template-boundary", value: "template-expression-start" });
        tokens.push(...tokenizeSource(expression));
        tokens.push({ type: "template-boundary", value: "template-expression-end" });
      }
      tokens.push({ type: "template-boundary", value: "template-end" });
      index = template.end;
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      const start = index;
      index += 1;
      while (index < source.length && /[A-Za-z0-9_$]/.test(source[index])) index += 1;
      tokens.push({ type: "identifier", value: source.slice(start, index) });
      continue;
    }

    const pair = source.slice(index, index + 2);
    if (pair === "?." || pair === "&&" || pair === "||" || pair === "??" || pair === "=>") {
      tokens.push({ type: "punctuator", value: pair });
      index += 2;
      continue;
    }

    tokens.push({ type: "punctuator", value: ch });
    index += 1;
  }

  return tokens;
}

function readCallArguments(tokens, openParenIndex) {
  const args = [];
  let current = [];
  let parenDepth = 1;
  let bracketDepth = 0;
  let braceDepth = 0;

  for (let index = openParenIndex + 1; index < tokens.length; index += 1) {
    const token = tokens[index];
    const value = token.value;

    if (value === "(") {
      parenDepth += 1;
      current.push(token);
    } else if (value === ")") {
      if (parenDepth === 1 && bracketDepth === 0 && braceDepth === 0) {
        if (current.length > 0 || args.length > 0) args.push(current);
        return args;
      }
      parenDepth -= 1;
      current.push(token);
    } else if (value === "[") {
      bracketDepth += 1;
      current.push(token);
    } else if (value === "]") {
      bracketDepth -= 1;
      current.push(token);
    } else if (value === "{") {
      braceDepth += 1;
      current.push(token);
    } else if (value === "}") {
      braceDepth -= 1;
      current.push(token);
    } else if (value === "," && parenDepth === 1 && bracketDepth === 0 && braceDepth === 0) {
      args.push(current);
      current = [];
    } else {
      current.push(token);
    }
  }

  throw new Error("Unclosed console.error call in Worker source.");
}

function findConsoleErrorCalls(source) {
  const tokens = tokenizeSource(source);
  const calls = [];

  for (let index = 0; index < tokens.length; index += 1) {
    if (tokens[index].type !== "identifier" || tokens[index].value !== "console") continue;

    let memberIndex = index + 1;
    const optionalAccess = tokens[memberIndex]?.value === "?.";
    if (optionalAccess) memberIndex += 1;

    if (optionalAccess && tokens[memberIndex]?.type === "identifier" && tokens[memberIndex].value === "error") {
      memberIndex += 1;
    } else if (tokens[memberIndex]?.value === "." || tokens[memberIndex]?.value === "?.") {
      memberIndex += 1;
      if (tokens[memberIndex]?.type !== "identifier" || tokens[memberIndex].value !== "error") continue;
      memberIndex += 1;
    } else if (tokens[memberIndex]?.value === "[") {
      const property = tokens[memberIndex + 1];
      if (property?.type !== "string" || !/^(['"])error\1$/.test(property.value)) continue;
      if (tokens[memberIndex + 2]?.value !== "]") continue;
      memberIndex += 3;
    } else {
      continue;
    }

    if (tokens[memberIndex]?.value === "?.") memberIndex += 1;
    if (tokens[memberIndex]?.value !== "(") {
      calls.push([]);
      continue;
    }

    calls.push(readCallArguments(tokens, memberIndex));
  }

  return calls;
}

function validateCalls(calls) {
  const invalid = [];

  for (const [index, args] of calls.entries()) {
    const first = args[0] || [];
    if (first.length !== 1 || first[0].type !== "string") {
      invalid.push({ index, reason: "First argument must be one static string literal." });
      continue;
    }

    if (args.length > 2) {
      invalid.push({ index, reason: "Only a static message and one allowlisted metadata value are permitted." });
      continue;
    }

    if (args.length === 2) {
      const metadata = args[1].map(token => token.value);
      if (!allowedMetadataArguments.some(allowed =>
        allowed.length === metadata.length && allowed.every((value, i) => value === metadata[i])
      )) {
        invalid.push({ index, reason: "Additional log arguments must be explicitly allowlisted, non-content metadata." });
      }
    }
  }

  return invalid;
}

const templateDelimiter = String.fromCharCode(96);
const fixtures = [
  {
    name: "ignores strings and comments",
    source: 'const text = "console.error(errorObject)"; // console.error(errorObject)\n/* console.error(errorObject) */',
    calls: 0,
    invalid: 0
  },
  {
    name: "ignores template-literal text",
    source: "const text = " + templateDelimiter + "console.error(errorObject)" + templateDelimiter + ";",
    calls: 0,
    invalid: 0
  },
  {
    name: "detects calls inside template interpolations",
    source: "const text = " + templateDelimiter + "${({ item: 1 }, console.error(errorObject))}" + templateDelimiter + ";",
    calls: 1,
    invalid: 1
  },
  {
    name: "recognizes comments between call tokens",
    source: 'console /*a*/ . /*b*/ error /*c*/ ("safe message")',
    calls: 1,
    invalid: 0
  },
  {
    name: "recognizes optional chaining",
    source: "console?.error?.(errorObject)",
    calls: 1,
    invalid: 1
  },
  {
    name: "recognizes computed property calls",
    source: 'console["error"](errorObject)',
    calls: 1,
    invalid: 1
  },
  {
    name: "rejects aliased or indirect logger references",
    source: "const logError = console.error; logError(errorObject)",
    calls: 1,
    invalid: 1
  },
  {
    name: "allows the explicit status metadata",
    source: 'console.error("request failed", ph.status)',
    calls: 1,
    invalid: 0
  },
  {
    name: "rejects arbitrary metadata",
    source: 'console.error("request failed", errorObject)',
    calls: 1,
    invalid: 1
  }
];

for (const fixture of fixtures) {
  const calls = findConsoleErrorCalls(fixture.source);
  const invalid = validateCalls(calls);
  if (calls.length !== fixture.calls || invalid.length !== fixture.invalid) {
    throw new Error(
      "Worker logging scanner regression failed (" + fixture.name + "): found " +
      calls.length + " call(s), " + invalid.length + " invalid call(s)."
    );
  }
}

let totalCalls = 0;

for (const file of files) {
  const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const calls = findConsoleErrorCalls(source);

  if (calls.length === 0) {
    throw new Error(file + ": expected at least one console.error call.");
  }

  const invalid = validateCalls(calls);
  if (invalid.length > 0) {
    throw new Error(file + ": unsafe console.error usage: " + JSON.stringify(invalid));
  }

  totalCalls += calls.length;
  console.log("Validated " + file + ": " + calls.length + " console.error calls");
}

console.log(
  "Validated " + totalCalls + " console.error calls across " + files.length +
  " review snapshots; " + fixtures.length + " scanner regression fixtures passed."
);
