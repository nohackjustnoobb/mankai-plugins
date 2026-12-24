import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";

interface ConfigValue {
  key: string;
  value: unknown;
}

interface TestCase {
  function: string;
  args?: unknown[];
  configs?: Record<string, unknown> | ConfigValue[];
}

interface MetaConfigItem {
  key?: string;
  defaultValue?: unknown;
  group?: { items?: MetaConfigItem[] };
  page?: { items?: MetaConfigItem[] };
}

interface PluginMeta {
  id: string;
  configs?: MetaConfigItem[];
}

function collectDefaultConfigs(
  items: MetaConfigItem[] = [],
  out = new Map<string, unknown>(),
): Map<string, unknown> {
  for (const item of items) {
    if (item.key && "defaultValue" in item) {
      out.set(item.key, item.defaultValue);
    }
    if (Array.isArray(item.group?.items)) {
      collectDefaultConfigs(item.group.items, out);
    }
    if (Array.isArray(item.page?.items)) {
      collectDefaultConfigs(item.page.items, out);
    }
  }
  return out;
}

function findPlugin(pluginId: string): { folder: string; meta: PluginMeta } {
  const srcDir = resolve("./src");
  const available: string[] = [];

  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "utils") continue;
    const folder = join(srcDir, entry.name);
    const metaPath = join(folder, "meta.json");
    if (!existsSync(metaPath)) continue;

    const meta = JSON.parse(readFileSync(metaPath, "utf8")) as PluginMeta;
    available.push(meta.id);
    if (meta.id === pluginId || entry.name === pluginId) {
      return { folder, meta };
    }
  }

  throw new Error(
    `Plugin "${pluginId}" not found. Available plugins: ${available.join(", ") || "(none)"}`,
  );
}

function buildConfigValues(
  meta: PluginMeta,
  overrides?: Record<string, unknown> | ConfigValue[],
): ConfigValue[] {
  const map = collectDefaultConfigs(meta.configs);

  if (Array.isArray(overrides)) {
    for (const item of overrides) {
      map.set(item.key, item.value);
    }
  } else if (overrides && typeof overrides === "object") {
    for (const [key, value] of Object.entries(overrides)) {
      map.set(key, value);
    }
  }

  return Array.from(map, ([key, value]) => ({ key, value }));
}

async function main() {
  const [pluginId, testFilePath] = Bun.argv.slice(2);
  if (!pluginId || !testFilePath) {
    console.error("Usage: bun run test <plugin-id> <path-to-json>");
    process.exit(1);
  }

  const { folder, meta } = findPlugin(pluginId);
  const testCases = JSON.parse(readFileSync(resolve(testFilePath), "utf8"));

  if (!Array.isArray(testCases) || testCases.length === 0) {
    throw new Error("Test JSON must be a non-empty array of test cases.");
  }

  const bundles = new Map<string, string>();
  for (const [index, testCase] of (testCases as TestCase[]).entries()) {
    if (!testCase?.function || typeof testCase.function !== "string") {
      throw new Error(
        `Test case #${index + 1} must include a "function" string.`,
      );
    }
    if (testCase.args !== undefined && !Array.isArray(testCase.args)) {
      throw new Error(`Test case #${index + 1} "args" must be an array.`);
    }
    if (!bundles.has(testCase.function)) {
      const entryPoint = join(folder, `${testCase.function}.ts`);
      if (!existsSync(entryPoint)) {
        throw new Error(`Function file not found: ${entryPoint}`);
      }
      const bundleResult = await build({
        entryPoints: [entryPoint],
        platform: "browser",
        format: "esm",
        bundle: true,
        write: false,
      });
      bundles.set(testCase.function, bundleResult.outputFiles[0].text);
    }
  }

  const browser = await chromium.launch({
    headless: true,
    args: ["--disable-web-security"],
  });

  let hasFailure = false;

  try {
    const context = await browser.newContext({
      bypassCSP: true,
      ignoreHTTPSErrors: true,
    });
    const page = await context.newPage();

    page.on("console", (msg) => {
      const text = msg.text();
      if (msg.type() === "error") console.error(`[plugin] ${text}`);
      else if (msg.type() === "warning") console.warn(`[plugin] ${text}`);
      else console.log(`[plugin] ${text}`);
    });
    page.on("pageerror", (err) => {
      console.error("[plugin error]", err);
    });

    await page.addInitScript(() => {
      let configs: ConfigValue[] = [];
      const storage = new Map<string, string>();

      const g = globalThis as Record<string, unknown>;
      g.__setConfigs = (next: ConfigValue[]) => {
        configs = next;
      };
      g.getConfigs = () => structuredClone(configs);
      g.t2s = async (text: string) => text;
      g.s2t = async (text: string) => text;
      g.setValue = async (key: string, value: string) => {
        storage.set(key, String(value));
      };
      g.getValue = async (key: string) =>
        storage.has(key) ? storage.get(key)! : null;
      g.removeValue = async (key: string) => storage.delete(key);
    });

    const originUrl = "http://localhost/";
    await page.route(originUrl, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: "<!doctype html><html><head><meta charset='utf-8'></head><body></body></html>",
      }),
    );
    await page.goto(originUrl);

    for (const [index, testCase] of (testCases as TestCase[]).entries()) {
      const label = `[${index + 1}/${testCases.length}] ${testCase.function}`;
      console.log(`\n=== ${label} ===`);

      const configValues = buildConfigValues(meta, testCase.configs);
      const scriptCode = bundles.get(testCase.function)!;
      const args = testCase.args ?? [];

      try {
        const result = await page.evaluate(
          async ({ code, fnArgs, nextConfigs }) => {
            (
              globalThis as Record<string, (c: ConfigValue[]) => void>
            ).__setConfigs(nextConfigs);
            const blob = new Blob([code], { type: "text/javascript" });
            const url = URL.createObjectURL(blob);
            try {
              const mod = await import(url);
              if (typeof mod.default !== "function") {
                throw new Error(
                  "Plugin script does not have a default export function.",
                );
              }
              return await mod.default(...fnArgs);
            } finally {
              URL.revokeObjectURL(url);
            }
          },
          { code: scriptCode, fnArgs: args, nextConfigs: configValues },
        );

        console.log(
          result === undefined ? "undefined" : JSON.stringify(result, null, 2),
        );
      } catch (err) {
        hasFailure = true;
        console.error(`Error in ${label}:`, err);
      }
    }
  } finally {
    await browser.close();
  }

  if (hasFailure) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
