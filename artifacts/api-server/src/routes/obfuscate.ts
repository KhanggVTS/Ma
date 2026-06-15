import { Router } from "express";
import { readdir, readFile } from "fs/promises";
import { join, relative } from "path";
import { ObfuscateBody } from "@workspace/api-zod";
import { LuaFactory } from "wasmoon";

const router = Router();

const PROMETHEUS_DIR = join(process.cwd(), "prometheus");
const HEADER_COMMENT = "-- This file was protected using Axver Obfuscator v1.2 [https://discord.gg/JbUSh2tCR]";

const PRESETS = [
  { name: "Minify", description: "Minifies code without obfuscation. No performance loss.", performanceLoss: "None" },
  { name: "Fast", description: "Fast obfuscation. Medium-level protection, skips Vmify & NumbersToExpressions — up to 20x faster on large files.", performanceLoss: "Low" },
  { name: "Weak", description: "Weak obfuscation. Readable output, minimal performance loss.", performanceLoss: "Low" },
  { name: "Medium", description: "Medium obfuscation. Balanced protection with moderate performance loss.", performanceLoss: "Medium" },
  { name: "Strong", description: "Strong obfuscation. Maximum protection with high performance loss.", performanceLoss: "High" },
];

async function walkLuaFiles(dir: string): Promise<{ absPath: string; relPath: string }[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: { absPath: string; relPath: string }[] = [];
  for (const entry of entries) {
    const absPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = await walkLuaFiles(absPath);
      files.push(...sub);
    } else if (entry.name.endsWith(".lua")) {
      const relPath = relative(PROMETHEUS_DIR, absPath);
      files.push({ absPath, relPath });
    }
  }
  return files;
}

let luaFactory: LuaFactory | null = null;
let prometheusFilesLoaded = false;

async function initFactory(): Promise<LuaFactory> {
  if (luaFactory && prometheusFilesLoaded) return luaFactory;
  luaFactory = new LuaFactory();
  const files = await walkLuaFiles(PROMETHEUS_DIR);
  for (const { absPath, relPath } of files) {
    const content = await readFile(absPath, "utf-8");
    await luaFactory.mountFile(relPath, content);
  }
  prometheusFilesLoaded = true;
  return luaFactory;
}

async function obfuscateWithPrometheus(
  code: string,
  preset: string,
  seed: number,
  luaVersion: string,
  prettyPrint: boolean
): Promise<string> {
  const factory = await initFactory();
  const lua = await factory.createEngine();

  try {
    lua.global.set("_AXVER_CODE", code);
    lua.global.set("_AXVER_PRESET", preset || "Medium");
    lua.global.set("_AXVER_SEED", seed || 0);
    lua.global.set("_AXVER_LUA_VERSION", luaVersion || "Lua51");
    lua.global.set("_AXVER_PRETTY", prettyPrint || false);

    await lua.doString(`
      package.path = "?.lua;src/?.lua;" .. package.path

      -- Ensure arg table exists (needed by config.lua)
      if not arg then arg = {} end

      -- Polyfill loadstring for Lua 5.4
      if not loadstring then
        loadstring = function(str, name)
          return load(str, name)
        end
      end

      -- Polyfill setfenv/getfenv for Lua 5.4
      if not setfenv then
        setfenv = function(fn, env)
          local i = 1
          while true do
            local name = debug.getupvalue(fn, i)
            if name == "_ENV" then
              debug.setupvalue(fn, i, env)
              return fn
            elseif not name then
              break
            end
            i = i + 1
          end
          return fn
        end
      end

      if not getfenv then
        getfenv = function() return _ENV or {} end
      end

      local ok, Prometheus = pcall(require, "src.prometheus")
      if not ok then
        ok, Prometheus = pcall(require, "prometheus")
        if not ok then
          error("Failed to load Prometheus: " .. tostring(Prometheus))
        end
      end

      local presetName = tostring(_AXVER_PRESET) or "Medium"
      local basePreset = Prometheus.Presets[presetName]
      if not basePreset then
        basePreset = Prometheus.Presets["Medium"]
      end

      -- Deep copy config
      local config = {}
      for k, v in pairs(basePreset) do
        config[k] = v
      end
      if basePreset.Steps then
        config.Steps = {}
        for i, step in ipairs(basePreset.Steps) do
          config.Steps[i] = step
        end
      end

      config.LuaVersion = tostring(_AXVER_LUA_VERSION) or "Lua51"
      config.PrettyPrint = (_AXVER_PRETTY == true)
      local seedVal = tonumber(_AXVER_SEED) or 0
      if seedVal ~= 0 then
        config.Seed = math.floor(seedVal)
      end

      local source = tostring(_AXVER_CODE)
      local pipeline = Prometheus.Pipeline:fromConfig(config)
      _AXVER_RESULT = tostring(pipeline:apply(source, "@source.lua"))
    `);

    const result = lua.global.get("_AXVER_RESULT") as string;
    return result || "";
  } finally {
    lua.global.close();
  }
}

// Wrap code in a load([====[...]====])() so it becomes valid Lua even with syntax errors.
// The level count in the long-bracket is chosen to avoid conflicts with the source text.
function wrapInLoad(code: string): string {
  // Pick a long-bracket level that doesn't appear in the code
  let level = 0;
  while (code.includes(`]${"=".repeat(level)}]`)) level++;
  const eq = "=".repeat(level);
  return `load([${eq}[\n${code}\n]${eq}])()`;
}

router.get("/presets", (_req, res) => {
  res.json(PRESETS);
});

/** Wrap a promise with a timeout; rejects with a readable error if exceeded. */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout after ${ms / 1000}s: ${label}`)), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

const OBFUSCATE_TIMEOUT_MS = 90_000; // 90 seconds

router.post("/obfuscate", async (req, res) => {
  const parsed = ObfuscateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: "Invalid request: " + parsed.error.message });
    return;
  }

  const { code, preset = "Medium", seed = 0, luaVersion = "Lua51", prettyPrint = false } = parsed.data;

  const p = preset ?? "Medium";
  const s = seed ?? 0;
  const lv = luaVersion ?? "Lua51";
  const pp = prettyPrint ?? false;

  let output: string;

  try {
    output = await withTimeout(
      obfuscateWithPrometheus(code, p, s, lv, pp),
      OBFUSCATE_TIMEOUT_MS,
      "direct obfuscation"
    );
  } catch (err) {
    // If it's a hard timeout, surface it immediately — no point retrying
    if (err instanceof Error && err.message.startsWith("Timeout")) {
      res.status(504).json({ success: false, error: "Obfuscation timed out — file quá lớn hoặc preset quá nặng. Thử dùng Minify hoặc Weak cho file lớn." });
      return;
    }

    // Syntax-error fallback: wrap in load([[...]]) so it becomes valid Lua,
    // then run the wrapper through Prometheus — only Prometheus is used.
    const wrapped = wrapInLoad(code);
    try {
      output = await withTimeout(
        obfuscateWithPrometheus(wrapped, p, s, lv, pp),
        OBFUSCATE_TIMEOUT_MS,
        "wrapped obfuscation"
      );
    } catch (err2) {
      if (err2 instanceof Error && err2.message.startsWith("Timeout")) {
        res.status(504).json({ success: false, error: "Obfuscation timed out — file quá lớn hoặc preset quá nặng. Thử dùng Minify hoặc Weak cho file lớn." });
        return;
      }
      // Last resort: Medium preset — includes string encoding so source is never visible
      output = await withTimeout(
        obfuscateWithPrometheus(wrapped, "Medium", s, lv, false),
        OBFUSCATE_TIMEOUT_MS,
        "fallback Medium"
      );
    }
  }

  output = HEADER_COMMENT + "\n" + output;

  const inputLines = code.split("\n").length;
  const outputLines = output.split("\n").length;

  res.json({ success: true, output, inputLines, outputLines });
});

export default router;
