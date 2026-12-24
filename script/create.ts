import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const templateDir = "./src/.template";
const templateTestFile = "./test/.template.json";

const rawId = Bun.argv[2] ?? prompt("Plugin ID:") ?? "";
const pluginId = rawId.trim();

if (!pluginId) {
  console.error("Usage: bun run create <plugin-id>");
  process.exit(1);
}

if (
  pluginId.startsWith(".") ||
  pluginId === "utils" ||
  pluginId.includes("/") ||
  pluginId.includes("\\") ||
  pluginId.includes("..")
) {
  console.error(`Invalid plugin ID: "${pluginId}"`);
  process.exit(1);
}

if (!existsSync(templateDir)) {
  console.error(`Template directory not found: ${templateDir}`);
  process.exit(1);
}

const targetDir = join("./src", pluginId);
const targetTestFile = join("./test", `${pluginId}.json`);

if (existsSync(targetDir)) {
  console.error(`Plugin directory already exists: ${targetDir}`);
  process.exit(1);
}

if (existsSync(targetTestFile)) {
  console.error(`Test file already exists: ${targetTestFile}`);
  process.exit(1);
}

cpSync(templateDir, targetDir, { recursive: true });

const metaPath = join(targetDir, "meta.json");
if (existsSync(metaPath)) {
  const meta = JSON.parse(readFileSync(metaPath, "utf8"));
  meta.id = pluginId;
  writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
}

if (existsSync(templateTestFile)) {
  mkdirSync("./test", { recursive: true });
  copyFileSync(templateTestFile, targetTestFile);
}

console.log(`✅ Created plugin "${pluginId}":`);
console.log(`   - ${targetDir}`);
if (existsSync(targetTestFile)) {
  console.log(`   - ${targetTestFile}`);
}
