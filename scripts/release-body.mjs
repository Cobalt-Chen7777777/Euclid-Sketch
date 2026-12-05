/**
 * 生成 GitHub Release 说明：从 CHANGELOG.md 提取当前版本段落。
 * 版本号读 mnaddon.json，避免每次发版改脚本。
 * 用法：node scripts/release-body.mjs（输出到 release-body.md）
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const version = JSON.parse(readFileSync(join(root, "mnaddon.json"), "utf8")).version;
const md = readFileSync(join(root, "CHANGELOG.md"), "utf8");

const esc = version.replace(/\./g, "\\.");
const re = new RegExp(`## ${esc}[\\s\\S]*?(?=\\n## |$)`);
const section = md.match(re)?.[0]?.trim() ?? `## ${version}\n\n见 CHANGELOG.md。`;

const note = [
  "安装包见附件，同一版本号只能装一个：",
  "- `-noai`：不含任何 AI 代码（推荐日常作图用）",
  "- `-ai`：多一个 AI 讲题页",
  "",
  "每个包都有 `.mnaddon` 与 `.mntemplate`，建议都装；只装插件时卡片菜单命令不出现。",
].join("\n");
writeFileSync(join(root, "release-body.md"), `${section}\n\n---\n\n${note}\n`);
console.log(`release-body.md 已生成（${version}，${section.length} 字符）`);
