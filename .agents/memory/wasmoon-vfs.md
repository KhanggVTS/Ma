---
name: Wasmoon virtual filesystem
description: wasmoon (WebAssembly Lua) does not read from the host filesystem for require(); all files must be mounted explicitly with factory.mountFile(virtualPath, content).
---

## Rule
When using `wasmoon` (npm) to run Lua code in Node.js, `require()` uses a virtual filesystem (Emscripten). You MUST call `factory.mountFile(relPath, content)` for every `.lua` file before calling `createEngine()`.

**Why:** wasmoon's Lua VM is compiled to WebAssembly via Emscripten, which uses its own virtual FS. Even though `io.open` may work with absolute paths in some modes, `require()` and `package.path` only search the virtual FS. Files on the host are invisible to require() unless explicitly mounted.

**How to apply:**
- Walk the directory with `readdir({ withFileTypes: true })` recursively
- For each `.lua` file, read it with `readFile(absPath, 'utf-8')` and call `factory.mountFile(relPath, content)` where relPath is relative to your module root
- Set `package.path = "?.lua;src/?.lua;" .. package.path` inside your Lua script to match the mounted relative paths
- Also set `arg = {}` before requiring any CLI-targeted Lua modules (they often iterate `arg` which is nil in programmatic contexts)
- Cache the factory+mounted-files after first load; don't remount on every request
