import { paint } from "./color.js";
import * as diff from "./diff.js";
import { message } from "./message.js";

const INTERNAL = /^\s*at .*(?:\(|\s)(?:node:|internal\/)/;
const GUTTER = "\n        ";

export function write(text: string) {
  if (typeof process !== "undefined" && process.stdout?.write)
    process.stdout.write(text);
  else console.log(text);
}

/** Render one error and its causes, even if a cause links back to its parent. */
export function format(name: string, suite: string, error: unknown): string {
  let text = "  " + paint("fail", " FAIL ");
  if (suite) text += paint("suite", ` ${suite} `);
  text += ` "${paint("name", name)}"\n    `;
  let seen = new Set<object>();
  while (true) {
    if (error && typeof error === "object" && seen.has(error))
      return text + "[Circular]\n";
    text += message(error);
    if (!error || typeof error !== "object") break;
    seen.add(error);
    try {
      let op =
        "operator" in error && typeof error.operator === "string"
          ? error.operator
          : "";
      if (op) text += paint("dim", `  (${op})`);
      let details = "details" in error ? error.details : undefined;
      if ("actual" in error && !op.includes("not")) {
        if (
          "expected" in error &&
          "code" in error &&
          error.code === "ERR_ASSERTION"
        ) {
          details = diff.compare(error.actual, error.expected);
        } else if (details === true && "expects" in error) {
          details = diff.compare(error.actual, error.expects);
        }
      }
      if (typeof details === "string" && details)
        text += "\n" + GUTTER + details.trimEnd().split("\n").join(GUTTER);
      if ("stack" in error && typeof error.stack === "string") {
        let lines = error.stack
          .split("\n")
          .slice(1)
          .map((line) => line.trim())
          .filter((line) => line && !INTERNAL.test(line));
        if (lines.length)
          text += paint("gray", "\n\n    " + lines.join("\n    "));
      }
      if (!("cause" in error)) break;
      error = error.cause;
      text += "\n\n    Caused by: ";
    } catch {
      break;
    }
  }
  return text + "\n";
}
