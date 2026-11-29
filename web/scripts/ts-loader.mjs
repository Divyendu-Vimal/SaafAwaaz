// Minimal ESM resolve hook (Node built-ins only, no dependencies) so that the
// app's extensionless TypeScript imports (e.g. `from "./cleanup"`) resolve to
// their `.ts` files when the test script runs under `--experimental-strip-types`.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  const relative = specifier.startsWith("./") || specifier.startsWith("../");
  const hasExt = /\.[cm]?[jt]sx?$/i.test(specifier);
  if (relative && !hasExt && context.parentURL) {
    const candidate = new URL(specifier + ".ts", context.parentURL);
    if (existsSync(fileURLToPath(candidate))) {
      return { url: candidate.href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}
