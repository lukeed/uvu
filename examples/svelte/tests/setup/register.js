import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { compile } from "svelte/compiler";

registerHooks({
  load(url, context, next) {
    if (!url.endsWith(".svelte")) return next(url, context);
    let filename = fileURLToPath(url);
    let { js, warnings } = compile(readFileSync(filename, "utf8"), {
      filename,
    });
    for (let warning of warnings) console.warn(warning.message, warning.frame);
    return { format: "module", source: js.code, shortCircuit: true };
  },
});
