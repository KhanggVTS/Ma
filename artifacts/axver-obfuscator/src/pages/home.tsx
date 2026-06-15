import React, { useState, useRef, useCallback, useEffect } from "react";
import { useObfuscate, useGetPresets, useHealthCheck } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Copy, Download, Upload, Shield, Code, Activity,
  AlertCircle, RefreshCw, Play, Terminal, Lock,
  Shuffle, GitCompare, X, Zap,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

const API_BASE = "/api";

async function runLuaCode(code: string) {
  const res = await fetch(`${API_BASE}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  return res.json() as Promise<{ success: boolean; output: string; error: string | null }>;
}

type LeftTab = "source" | "console";
type ConsoleSource = "source" | "obf";

export default function Home() {
  const { toast } = useToast();
  const { isError: healthError } = useHealthCheck();
  const { data: presets, isLoading: presetsLoading } = useGetPresets();
  const obfuscate = useObfuscate();

  // Code state
  const [code, setCode] = useState("");
  const [preset, setPreset] = useState("Medium");
  const [seed, setSeed] = useState("1337");
  const [luaVersion, setLuaVersion] = useState("Lua51");
  const [prettyPrint, setPrettyPrint] = useState(false);
  const [obfResult, setObfResult] = useState("");
  const [stats, setStats] = useState<{ input: number; output: number } | null>(null);

  // Console state
  const [leftTab, setLeftTab] = useState<LeftTab>("source");
  const [consoleOutput, setConsoleOutput] = useState("");
  const [consoleError, setConsoleError] = useState<string | null>(null);
  const [consoleSource, setConsoleSource] = useState<ConsoleSource>("source");
  const [runPending, setRunPending] = useState(false);

  // Compare mode
  const [compareMode, setCompareMode] = useState(false);

  // Large-file loading hint: show extra message after 4s of pending
  const [slowHint, setSlowHint] = useState(false);
  useEffect(() => {
    if (!obfuscate.isPending) { setSlowHint(false); return; }
    const t = setTimeout(() => setSlowHint(true), 4000);
    return () => clearTimeout(t);
  }, [obfuscate.isPending]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setCode(ev.target?.result as string);
    reader.readAsText(file);
  };

  const handleCopy = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    toast({ title: "Copied!", description: "Đã copy vào clipboard." });
  };

  const handleDownload = () => {
    if (!obfResult) return;
    const blob = new Blob([obfResult], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "obfuscated.lua";
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
  };

  const randomizeSeed = () => {
    const r = Math.floor(Math.random() * 999999) + 1;
    setSeed(String(r));
    toast({ title: "Seed mới: " + r, description: "Seed đã được random." });
  };

  const handleObfuscate = () => {
    if (!code.trim()) {
      toast({ title: "Lỗi", description: "Nhập code Lua trước.", variant: "destructive" });
      return;
    }
    obfuscate.mutate(
      { data: { code, preset, seed: parseInt(seed) || 1337, luaVersion, prettyPrint } },
      {
        onSuccess: (data) => {
          if (data.success) {
            setObfResult(data.output);
            setStats({ input: data.inputLines || 0, output: data.outputLines || 0 });
            toast({ title: "Thành công!", description: "Code đã được bảo vệ." });
          } else {
            toast({ title: "Thất bại", description: "Lỗi khi obfuscate.", variant: "destructive" });
          }
        },
        onError: (err: unknown) => {
          toast({ title: "Lỗi", description: (err as { error?: string })?.error || "Không thể obfuscate.", variant: "destructive" });
        },
      }
    );
  };

  const handleRun = useCallback(async (target: ConsoleSource = "source") => {
    const targetCode = target === "obf" ? obfResult : code;
    if (!targetCode.trim()) {
      toast({
        title: "Lỗi",
        description: target === "obf" ? "Chưa có code đã obf." : "Nhập code Lua trước.",
        variant: "destructive",
      });
      return;
    }
    setRunPending(true);
    setConsoleOutput("");
    setConsoleError(null);
    setConsoleSource(target);
    setLeftTab("console");
    try {
      const result = await runLuaCode(targetCode);
      setConsoleOutput(result.output || "");
      setConsoleError(result.error || null);
    } catch {
      setConsoleError("Không thể kết nối tới server.");
    } finally {
      setRunPending(false);
    }
  }, [code, obfResult, toast]);

  const linesCount = code.split("\n").length;
  const charCount = code.length;
  const obfLines = obfResult.split("\n").length;
  const obfChars = obfResult.length;
  const sizeRatio = code.length > 0 ? ((obfResult.length / code.length) * 100).toFixed(0) : null;

  const isLargeFile = linesCount > 300;
  const isHeavyPreset = preset === "Medium" || preset === "Strong";

  const fmtBytes = (n: number) => {
    if (n >= 1_048_576) return (n / 1_048_576).toFixed(2) + " MB";
    if (n >= 1_024) return (n / 1_024).toFixed(1) + " KB";
    return n + " B";
  };
  const fmtRatio = (from: number, to: number) => {
    if (from === 0) return null;
    const r = to / from;
    return r >= 10 ? r.toFixed(0) + "x" : r.toFixed(1) + "x";
  };
  const ratioLabel = obfResult && code ? fmtRatio(charCount, obfChars) : null;

  // ─── COMPARE MODE ───────────────────────────────────────────────────────────
  if (compareMode) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col font-sans overflow-x-hidden relative">
        <div className="fixed inset-0 pointer-events-none opacity-20">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/30 blur-[100px] rounded-full" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-primary/20 blur-[100px] rounded-full" />
        </div>

        <header className="border-b border-border/50 bg-card/50 backdrop-blur-md sticky top-0 z-50">
          <div className="container mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-primary-foreground" />
              </div>
              <span className="font-bold text-base truncate">AxverOBReavel</span>
              <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-mono border border-primary/20">v1.2</span>
              <span className="ml-1 px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-400 text-xs font-semibold border border-yellow-500/25">
                Compare Mode
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-2 h-8 text-xs border-border"
              onClick={() => setCompareMode(false)}
            >
              <X className="w-3 h-3" /> Thoát Compare
            </Button>
          </div>
        </header>

        <main className="flex-1 container mx-auto px-3 sm:px-4 py-4 flex flex-col gap-3 z-10">
          {/* Stats bar */}
          {stats && ratioLabel && (
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl bg-card/40 border border-border/40 backdrop-blur-sm">
              <div className="flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs text-muted-foreground">Preset:</span>
                <span className="text-xs font-semibold text-white">{preset}</span>
              </div>
              <div className="w-px h-3 bg-border/50" />
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Source:</span>
                <span className="text-xs font-mono text-gray-300">{fmtBytes(charCount)} / {linesCount}L</span>
              </div>
              <div className="w-px h-3 bg-border/50" />
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Output:</span>
                <span className="text-xs font-mono text-green-400">{fmtBytes(obfChars)} / {obfLines}L</span>
              </div>
              <div className="w-px h-3 bg-border/50" />
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Ratio:</span>
                <span className={`text-xs font-bold font-mono ${parseFloat(ratioLabel) > 5 ? "text-yellow-400" : "text-green-400"}`}>
                  {ratioLabel}
                </span>
              </div>
              <div className="w-px h-3 bg-border/50" />
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Seed:</span>
                <span className="text-xs font-mono text-primary">{seed}</span>
              </div>
            </div>
          )}

          {/* Side-by-side panels */}
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-[500px]">
            {/* Source */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-2 text-gray-300">
                  <Code className="w-3.5 h-3.5 text-muted-foreground" /> Source Lua
                  <span className="text-xs font-mono text-muted-foreground">{fmtBytes(charCount)} / {linesCount}L</span>
                </h3>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs border-green-500/40 text-green-400 hover:bg-green-500/10"
                    onClick={() => handleRun("source")}
                    disabled={runPending || !code.trim()}
                  >
                    <Play className="w-3 h-3" /> Run
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs border-border text-muted-foreground hover:text-white"
                    onClick={() => handleCopy(code)}
                    disabled={!code}
                  >
                    <Copy className="w-3 h-3" />
                  </Button>
                </div>
              </div>
              <div className="flex-1 border border-border/50 rounded-lg overflow-hidden bg-[#0d0d12] min-h-[400px]">
                <Textarea
                  readOnly
                  value={code}
                  placeholder="Source code sẽ hiển thị ở đây..."
                  className="w-full h-full min-h-[400px] resize-none border-0 focus-visible:ring-0 rounded-none font-mono text-sm p-4 text-gray-300 bg-transparent"
                  spellCheck={false}
                />
              </div>
            </div>

            {/* Obfuscated */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-2 text-green-400">
                  <Shield className="w-3.5 h-3.5" /> Protected Output
                  <span className="text-xs font-mono text-muted-foreground">{fmtBytes(obfChars)} / {obfLines}L</span>
                  {ratioLabel && (
                    <span className={`text-xs font-mono px-1.5 py-0.5 rounded-full ${parseFloat(ratioLabel) > 5 ? "bg-yellow-500/15 text-yellow-400" : "bg-green-500/15 text-green-400"}`}>
                      {ratioLabel}
                    </span>
                  )}
                </h3>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs border-green-500/40 text-green-400 hover:bg-green-500/10"
                    onClick={() => handleRun("obf")}
                    disabled={runPending || !obfResult.trim()}
                  >
                    <Play className="w-3 h-3" /> Run
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs border-border text-muted-foreground hover:text-white"
                    onClick={() => handleCopy(obfResult)}
                    disabled={!obfResult}
                  >
                    <Copy className="w-3 h-3" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 text-xs border-border text-muted-foreground hover:text-white"
                    onClick={handleDownload}
                    disabled={!obfResult}
                  >
                    <Download className="w-3 h-3" />
                  </Button>
                </div>
              </div>
              <div className="flex-1 border border-green-500/20 rounded-lg overflow-hidden bg-[#0d0d12] min-h-[400px]">
                {!obfResult ? (
                  <div className="w-full h-full min-h-[400px] flex items-center justify-center">
                    <div className="text-center text-muted-foreground/50">
                      <Shield className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      <p className="text-xs">Chưa obfuscate</p>
                    </div>
                  </div>
                ) : (
                  <Textarea
                    readOnly
                    value={obfResult}
                    className="w-full h-full min-h-[400px] resize-none border-0 focus-visible:ring-0 rounded-none font-mono text-sm p-4 text-green-400 bg-transparent selection:bg-green-500/30"
                    spellCheck={false}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Console output (shared) */}
          {(consoleOutput || consoleError || runPending) && (
            <div className={`border rounded-xl overflow-hidden bg-[#080c10] ${consoleError ? "border-red-500/40" : "border-border/40"}`}>
              <div className="flex items-center justify-between px-4 py-2 border-b border-border/30 bg-card/30">
                <div className="flex items-center gap-2 text-xs font-mono">
                  <Terminal className="w-3.5 h-3.5 text-green-400" />
                  <span className="text-green-400">lua console</span>
                  {consoleSource === "obf" && (
                    <span className="px-1.5 py-0.5 rounded bg-primary/20 text-primary text-xs">obfuscated</span>
                  )}
                </div>
                <button onClick={() => { setConsoleOutput(""); setConsoleError(null); }} className="text-xs text-muted-foreground hover:text-white transition-colors">
                  clear
                </button>
              </div>
              <div className="p-4 font-mono text-sm max-h-[180px] overflow-auto">
                {runPending && <div className="flex items-center gap-2 text-green-400 animate-pulse"><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang chạy...</div>}
                {!runPending && consoleOutput && <pre className="text-green-300 whitespace-pre-wrap break-words">{consoleOutput}</pre>}
                {!runPending && consoleError && <pre className="text-red-400 whitespace-pre-wrap break-words">{consoleError}</pre>}
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  // ─── NORMAL MODE ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans overflow-x-hidden relative">
      <div className="fixed inset-0 pointer-events-none opacity-20">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/30 blur-[100px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-primary/20 blur-[100px] rounded-full" />
      </div>

      {/* Header */}
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-primary flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />
            </div>
            <span className="font-bold text-base sm:text-xl tracking-tight truncate">AxverOBReavel</span>
            <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-mono border border-primary/20 shrink-0">v1.2</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className={`gap-1.5 h-8 text-xs border-border transition-all ${obfResult ? "text-yellow-400 border-yellow-500/40 hover:bg-yellow-500/10" : "text-muted-foreground"}`}
              onClick={() => {
                if (!obfResult) {
                  toast({ title: "Lỗi", description: "Obfuscate trước rồi mới Compare được.", variant: "destructive" });
                  return;
                }
                setCompareMode(true);
              }}
              title="Compare source vs obfuscated"
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Compare</span>
            </Button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground">
              {healthError
                ? <><div className="w-2 h-2 rounded-full bg-destructive animate-pulse" /><span>Offline</span></>
                : <><div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /><span>Prometheus</span></>}
            </div>
            <a href="https://discord.gg/JbUSh2tCR" target="_blank" rel="noreferrer"
              className="text-xs sm:text-sm text-muted-foreground hover:text-white transition-colors">
              Discord
            </a>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 container mx-auto px-3 sm:px-4 py-4 sm:py-6 flex flex-col gap-4 z-10">
        {obfuscate.isError && (
          <Alert variant="destructive" className="bg-destructive/10 border-destructive/30">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Lỗi Obfuscation</AlertTitle>
            <AlertDescription>
              {((obfuscate.error as { error?: string })?.error) || "Đã xảy ra lỗi không mong muốn."}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 lg:h-[calc(100vh-130px)] lg:min-h-[600px]">

          {/* ── LEFT: Source + Console Tabs ── */}
          <div className="col-span-1 lg:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              {/* Tabs */}
              <div className="flex items-center gap-1 bg-card/50 rounded-lg p-1 border border-border/40">
                <button
                  onClick={() => setLeftTab("source")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${leftTab === "source" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white"}`}
                >
                  <Code className="w-3.5 h-3.5" /> Source
                </button>
                <button
                  onClick={() => setLeftTab("console")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${leftTab === "console" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-white"}`}
                >
                  <Terminal className="w-3.5 h-3.5" /> Console
                  {consoleError && <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />}
                  {consoleSource === "obf" && !consoleError && consoleOutput && (
                    <span className="px-1 rounded bg-primary/20 text-primary text-xs leading-none">obf</span>
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground font-mono hidden sm:block">{fmtBytes(charCount)} | {linesCount}L</span>
                <input type="file" accept=".lua" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
                <Button variant="outline" size="sm" className="h-8 gap-1.5 bg-card hover:bg-card/80 border-border text-xs"
                  onClick={() => fileInputRef.current?.click()}>
                  <Upload className="w-3 h-3" />
                  <span className="hidden sm:inline">Upload .lua</span>
                  <span className="sm:hidden">Upload</span>
                </Button>
              </div>
            </div>

            {/* Source textarea */}
            <div className={`border border-border/50 rounded-lg overflow-hidden bg-[#0d0d12] focus-within:border-primary/50 transition-colors relative flex flex-col flex-1 min-h-[250px] lg:min-h-0 ${leftTab === "console" ? "hidden lg:flex" : "flex"}`}>
              <Textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Paste your Lua code here..."
                className="w-full h-full min-h-[250px] lg:min-h-0 resize-none border-0 focus-visible:ring-0 rounded-none font-mono text-sm p-4 text-gray-300 bg-transparent"
                spellCheck={false}
              />
            </div>

            {/* Console panel */}
            <div className={`border rounded-lg overflow-hidden bg-[#080c10] flex flex-col flex-1 min-h-[250px] lg:min-h-0 ${leftTab === "console" ? "flex" : "hidden lg:flex"} ${consoleError ? "border-red-500/40" : "border-border/50"}`}>
              <div className="flex items-center justify-between px-4 py-2 border-b border-border/30 bg-card/30">
                <div className="flex items-center gap-2 text-xs font-mono">
                  <Terminal className="w-3.5 h-3.5 text-green-400" />
                  <span className="text-green-400">lua console</span>
                  {consoleSource === "obf" && (
                    <span className="px-1.5 py-0.5 rounded bg-primary/20 text-primary text-xs">obfuscated</span>
                  )}
                </div>
                <button onClick={() => { setConsoleOutput(""); setConsoleError(null); }}
                  className="text-xs text-muted-foreground hover:text-white transition-colors">clear</button>
              </div>
              <div className="flex-1 overflow-auto p-4 font-mono text-sm">
                {runPending && <div className="flex items-center gap-2 text-green-400 animate-pulse"><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang chạy...</div>}
                {!runPending && !consoleOutput && !consoleError && (
                  <span className="text-muted-foreground/50 text-xs">Nhấn ▶ Run để chạy code Lua...</span>
                )}
                {!runPending && consoleOutput && <pre className="text-green-300 whitespace-pre-wrap break-words">{consoleOutput}</pre>}
                {!runPending && consoleError && <pre className="text-red-400 whitespace-pre-wrap break-words">{consoleError}</pre>}
              </div>
            </div>
          </div>

          {/* ── CENTER: Settings ── */}
          <div className="col-span-1 lg:col-span-2 flex flex-col gap-4 bg-card/30 rounded-xl border border-border/40 p-4 sm:p-5 backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              <h3 className="font-medium text-sm">Settings</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              {/* Preset */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Preset</Label>
                {presetsLoading ? <Skeleton className="h-9 w-full" /> : (
                  <Select value={preset} onValueChange={setPreset}>
                    <SelectTrigger className="w-full bg-[#0d0d12] border-border h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(presets?.length ? presets : [{ name: "Minify" }, { name: "Weak" }, { name: "Medium" }, { name: "Strong" }])
                        .map((p) => <SelectItem key={p.name} value={p.name}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Seed + random button */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Seed</Label>
                <div className="flex gap-1.5">
                  <Input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    className="bg-[#0d0d12] border-border font-mono h-9 text-sm flex-1 min-w-0"
                    placeholder="1337"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0 bg-[#0d0d12] border-border text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors"
                    onClick={randomizeSeed}
                    title="Random seed"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              {/* Lua Version */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Lua Version</Label>
                <Select value={luaVersion} onValueChange={setLuaVersion}>
                  <SelectTrigger className="w-full bg-[#0d0d12] border-border h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Lua51">Lua 5.1</SelectItem>
                    <SelectItem value="LuaU">Luau</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Pretty Print */}
              <div className="flex items-center justify-between pt-1">
                <Label className="text-xs text-muted-foreground cursor-pointer" htmlFor="pretty-print">Pretty Print</Label>
                <Switch id="pretty-print" checked={prettyPrint} onCheckedChange={setPrettyPrint}
                  className="data-[state=checked]:bg-primary scale-90" />
              </div>
            </div>

            {/* Large file warning */}
            {isLargeFile && isHeavyPreset && (
              <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-yellow-300 font-medium">File lớn ({linesCount}L)</p>
                  <p className="text-xs text-yellow-400/80 mt-0.5">
                    {preset} sẽ xử lý chậm.{" "}
                    <button
                      className="underline hover:text-yellow-200 transition-colors"
                      onClick={() => setPreset("Fast")}
                    >
                      Dùng Fast
                    </button>{" "}
                    để nhanh hơn 10–20x.
                  </p>
                </div>
              </div>
            )}

            {/* Buttons */}
            <div className="mt-auto pt-4 flex flex-col gap-2 sm:flex-row lg:flex-col">
              {/* Run Source */}
              <Button
                variant="outline"
                className="flex-1 h-10 gap-2 border-green-500/40 text-green-400 hover:bg-green-500/10 hover:text-green-300 hover:border-green-500/60 transition-all font-semibold text-sm"
                onClick={() => handleRun("source")}
                disabled={runPending || !code.trim()}
              >
                {runPending && consoleSource === "source" ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Run Source
              </Button>

              {/* Run Obf */}
              <Button
                variant="outline"
                className="flex-1 h-10 gap-2 border-blue-500/40 text-blue-400 hover:bg-blue-500/10 hover:text-blue-300 hover:border-blue-500/60 transition-all font-semibold text-sm"
                onClick={() => handleRun("obf")}
                disabled={runPending || !obfResult.trim()}
              >
                {runPending && consoleSource === "obf" ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Run Obf
              </Button>

              {/* Obfuscate */}
              <Button
                className="flex-1 h-10 sm:h-11 lg:h-12 text-sm sm:text-base font-bold bg-primary hover:bg-primary/90 text-primary-foreground transition-all duration-300 relative overflow-hidden group"
                onClick={handleObfuscate}
                disabled={obfuscate.isPending || !code.trim()}
              >
                {obfuscate.isPending ? (
                  <span className="flex items-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" /> Processing...</span>
                ) : (
                  <span className="flex items-center gap-2 relative z-10"><Lock className="w-4 h-4" /> OBFUSCATE</span>
                )}
                {!obfuscate.isPending && <div className="absolute inset-0 bg-white/20 blur-xl scale-150 opacity-0 group-hover:opacity-100 transition-opacity" />}
              </Button>
            </div>
          </div>

          {/* ── RIGHT: Protected Output ── */}
          <div className="col-span-1 lg:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" /> Protected Output
              </h2>
              <div className="flex items-center gap-2">
                {stats && (
                  <span className="text-xs text-primary font-mono">{fmtBytes(charCount)} → {fmtBytes(obfChars)}</span>
                )}
                {ratioLabel && obfResult && (
                  <span className={`text-xs font-mono px-1.5 py-0.5 rounded-full border ${parseFloat(ratioLabel) > 5 ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/30" : "bg-green-500/10 text-green-400 border-green-500/30"}`}>
                    {ratioLabel}
                  </span>
                )}
                <Button variant="outline" size="icon" className="w-8 h-8 bg-card hover:bg-card/80 border-border text-muted-foreground hover:text-white"
                  onClick={() => handleCopy(obfResult)} disabled={!obfResult} title="Copy">
                  <Copy className="w-3.5 h-3.5" />
                </Button>
                <Button variant="outline" size="icon" className="w-8 h-8 bg-card hover:bg-card/80 border-border text-muted-foreground hover:text-white"
                  onClick={handleDownload} disabled={!obfResult} title="Download .lua">
                  <Download className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex-1 border border-border/50 rounded-lg overflow-hidden bg-[#0d0d12] relative group min-h-[250px] lg:min-h-0">
              {obfuscate.isPending && (
                <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center gap-1">
                  <div className="w-14 h-14 relative">
                    <div className="absolute inset-0 rounded-full border-t-2 border-primary animate-spin" />
                    <div className="absolute inset-2 rounded-full border-r-2 border-primary/50 animate-spin" style={{ animationDuration: "0.7s" }} />
                    <Shield className="absolute inset-0 m-auto w-5 h-5 text-primary animate-pulse" />
                  </div>
                  <p className="mt-3 font-mono text-sm text-primary animate-pulse">Securing source...</p>
                  {slowHint && (
                    <p className="text-xs text-muted-foreground font-mono text-center px-4 animate-fade-in">
                      File lớn — đang xử lý, vui lòng chờ...
                    </p>
                  )}
                </div>
              )}
              <Textarea
                readOnly
                value={obfResult}
                placeholder="Obfuscated code will appear here..."
                className="w-full h-full min-h-[250px] lg:min-h-0 resize-none border-0 focus-visible:ring-0 rounded-none font-mono text-sm p-4 text-green-400 bg-transparent selection:bg-green-500/30"
                spellCheck={false}
              />
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
