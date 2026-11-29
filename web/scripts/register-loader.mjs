// Registers the extensionless-TS resolve hook on the main thread.
import { register } from "node:module";
register("./ts-loader.mjs", import.meta.url);
