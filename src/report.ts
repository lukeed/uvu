import { enabled, paint } from "./color.js";
import * as diff from "./diff.js";
import { message } from "./message.js";

const INTERNAL = /^\s*at .*(?:\(|\s)(?:node:|internal\/)/;
const GUTTER = "\n        ";

export function write(text: string) {
  if (!enabled() && text.includes("\x1b"))
    text = text.replace(/\x1b\[[\d;:]*m/g, "");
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
    let description = message(error);
    if (!error || typeof error !== "object") return text + description + "\n";
    seen.add(error);
    try {
      let op =
        "operator" in error && typeof error.operator === "string"
          ? error.operator
          : "";
      let details = "details" in error ? error.details : undefined;
      if ("actual" in error && !op.includes("not")) {
        if (
          "expected" in error &&
          "code" in error &&
          error.code === "ERR_ASSERTION"
        ) {
          if ("generatedMessage" in error && error.generatedMessage)
            description = description.split("\n", 1)[0] ?? description;
          details = diff.compare(error.actual, error.expected);
        } else if (details === true && "expects" in error) {
          details = diff.compare(error.actual, error.expects);
        }
      }
      if (op) description += paint("dim", `  (${op})`);
      if (typeof details === "string" && details)
        description +=
          "\n" + GUTTER + details.trimEnd().split("\n").join(GUTTER);
      if ("stack" in error && typeof error.stack === "string") {
        let stack = error.stack.split("\n");
        let index = stack.findIndex((line) => /^\s*at /.test(line));
        let lines = stack
          .slice(index < 0 ? 1 : index)
          .map((line) => line.trim())
          .filter((line) => line && !INTERNAL.test(line));
        if (lines.length)
          description += paint("gray", "\n\n    " + lines.join("\n    "));
      }
      if (!("cause" in error)) return text + description + "\n";
      error = error.cause;
      text += description + "\n\n    Caused by: ";
    } catch {
      return text + description + "\n";
    }
  }
}
