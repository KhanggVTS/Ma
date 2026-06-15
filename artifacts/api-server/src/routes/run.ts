import { Router } from "express";
import { LuaFactory } from "wasmoon";

const router = Router();

let runFactory: LuaFactory | null = null;
async function getFactory(): Promise<LuaFactory> {
  if (runFactory) return runFactory;
  runFactory = new LuaFactory();
  return runFactory;
}

router.post("/run", async (req, res) => {
  const code = req.body?.code;
  if (typeof code !== "string" || !code.trim()) {
    res.status(400).json({ success: false, output: "", error: "Invalid request: code is required" });
    return;
  }

  const factory = await getFactory();
  const lua = await factory.createEngine();
  const lines: string[] = [];

  try {
    lua.global.set("print", (...args: unknown[]) => {
      lines.push(
        args.map((a) => {
          if (a === null || a === undefined) return "nil";
          if (typeof a === "boolean") return a ? "true" : "false";
          return String(a);
        }).join("\t")
      );
    });

    await lua.doString(code);
    res.json({ success: true, output: lines.join("\n"), error: null });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    res.json({ success: false, output: lines.join("\n"), error: msg });
  } finally {
    lua.global.close();
  }
});

export default router;
