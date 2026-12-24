import { BATCH, host } from "./state.js";

const styles = {
  dim: 2,
  red: 31,
  green: 32,
  yellow: 33,
  gray: 90,
  file: "1;4;37",
  suite: "1;30;47",
  fail: "1;37;41",
  name: "1;31",
  actual: "2;3;4;31",
  expected: "2;3;4;32",
};

const runtime = typeof process === "undefined" ? undefined : process;
const env = runtime?.versions?.deno ? undefined : runtime?.env;
let active =
  env?.NO_COLOR == null &&
  !env?.NODE_DISABLE_COLORS &&
  env?.TERM !== "dumb" &&
  (env?.FORCE_COLOR != null
    ? env.FORCE_COLOR !== "0"
    : !!runtime?.stdout?.isTTY);

export function configure(color: boolean) {
  active = color;
}

export function enabled(): boolean {
  return host[BATCH]?.color ?? active;
}

export function paint(style: keyof typeof styles, text: string) {
  return enabled() ? `\x1b[${styles[style]}m${text}\x1b[0m` : text;
}
