import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = await mkdtemp(join(tmpdir(), "ohiya-business-"));
try {
  const outfile = join(dir, "business.test.mjs");
  await build({
    entryPoints: ["scripts/business.integration.ts"], bundle: true, platform: "node", format: "esm", outfile,
    external: ["pg-native"], logLevel: "warning",
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  });
  const result = spawnSync(process.execPath, ["--test", outfile], { stdio: "inherit", timeout: 60000, env: { ...process.env, NODE_ENV: "production" } });
  process.exitCode = result.status ?? 1;
} finally {
  await rm(dir, { recursive: true, force: true });
}
