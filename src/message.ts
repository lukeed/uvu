import { stringify } from "./diff.js";

/** A thrown value need not be an Error, or even have a toString(). */
export function message(value: unknown): string {
  try {
    if (!value || typeof value !== "object") return String(value);
    if ("message" in value && typeof value.message === "string")
      return value.message;
    return stringify(value);
  } catch {
    return "[Unprintable value]";
  }
}
