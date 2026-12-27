import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { transformFileSync } from "@babel/core";

registerHooks({
  load(url, context, next) {
    if (!url.endsWith(".tsx")) return next(url, context);
    let { code } = transformFileSync(fileURLToPath(url), {
      presets: ["solid", "@babel/preset-typescript"],
      sourceMaps: "inline",
    });
    return { format: "module", source: code, shortCircuit: true };
  },
});
