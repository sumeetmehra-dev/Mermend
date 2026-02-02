import { defineConfig } from "tsup";

export default defineConfig([
  // Library entry
  {
    entry: ["src/index.ts"],
    format: ["esm"],
    dts: true,
    clean: true,
    sourcemap: true,
    target: "es2022",
    outDir: "dist",
  },
  // CLI binary entry
  {
    entry: ["src/bin/mermend.ts"],
    format: ["esm"],
    dts: false,
    clean: false,
    sourcemap: true,
    target: "es2022",
    outDir: "dist/bin",
    banner: {
      js: "#!/usr/bin/env node",
    },
  },
]);
