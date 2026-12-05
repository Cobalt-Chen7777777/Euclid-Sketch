/**
 * 构建两个变体：ai（带 AI）与 noai（不带 AI）。
 * 用法：node scripts/build-variant.mjs ai|noai
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const variant = process.argv[2];
if (variant !== "ai" && variant !== "noai") {
  console.error("用法：node scripts/build-variant.mjs ai|noai");
  process.exit(1);
}

const version = JSON.parse(readFileSync(join(root, "mnaddon.json"), "utf8")).version;
const env = { ...process.env, VITE_AI: variant === "ai" ? "1" : "0" };

function run(args) {
  const result = spawnSync("pnpm", args, { cwd: root, stdio: "inherit", shell: true, env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(["exec", "mn-rails", "build"]);
run(["exec", "mn-rails", "package"]);

for (const ext of ["mnaddon", "mntemplate"]) {
  const source = join(root, "release", `Euclid Sketch-${version}.${ext}`);
  const target = join(root, "release", `Euclid Sketch-${version}-${variant}.${ext}`);
  if (!existsSync(source)) {
    console.error(`缺少打包产物：${source}`);
    process.exit(1);
  }
  rmSync(target, { force: true });
  renameSync(source, target);
  console.log(`输出：${target}`);
}
