import React, { useState, useRef, useCallback } from "react";
import { useObfuscate, useGetPresets, useHealthCheck } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Copy, Download, Upload, Shield, Code, Activity, AlertCircle, RefreshCw, Play, Terminal, Lock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

const API_BASE = "/api";

async function runLuaCode(code: string): Promise<{ success: boolean; output: string; error: string | null }> {
  const res = await fetch(`${API_BASE}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  return res.json();
}

type Tab = "obfuscate" | "run";

export default function Home() {
  const { toast } = useToast();

  const { data: healthData, isError: healthError } = useHealthCheck();
  const { data: presets, isLoading: presetsLoading } = useGetPresets();
  const obfuscate = useObfuscate();

  const [code, setCode] = useState("");
  const [preset, setPreset] = useState<string>("Medium");
  const [seed, setSeed] = useState<string>("1337");
  const [luaVersion, setLuaVersion] = useState<string>("Lua51");
  const [prettyPrint, setPrettyPrint] = useState<boolean>(false);
  const [obfuscatedResult, setObfuscatedResult] = useState<string>("");
  const [stats, setStats] = useState<{ input: number; output: number } | null>(null);

  const [activeTab, setActiveTab] = useState<Tab>("obfuscate");
  const [consoleOutput, setConsoleOutput] = useState<string>("");
  const [consoleError, setConsoleError] = useState<string | null>(null);
  const [runPending, setRunPending] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => setCode(ev.target?.result as string);
      reader.readAsText(file);
    }
  };

  const handleCopy = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    toast({ title: "Copied!", description: "Code copied to clipboard." });
  };

  const handleDownload = () => {
    if (!obfuscatedResult) return;
    const blob = new Blob([obfuscatedResult], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "obfuscated.lua";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
            setObfuscatedResult(data.output);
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

  const handleRun = useCallback(async () => {
    if (!code.trim()) {
      toast({ title: "Lỗi", description: "Nhập code Lua trước.", variant: "destructive" });
      return;
    }
    setRunPending(true);
    setConsoleOutput("");
    setConsoleError(null);
    setActiveTab("run");
    try {
      const result = await runLuaCode(code);
      setConsoleOutput(result.output || "");
      setConsoleError(result.error || null);
    } catch {
      setConsoleError("Không thể kết nối tới server.");
    } finally {
      setRunPending(false);
    }
  }, [code, toast]);

  const linesCount = code.split("\n").length;
  const charCount = code.length;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans overflow-x-hidden relative">
      {/* Background glow */}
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
          <div className="flex items-center gap-3 sm:gap-6 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground">
              {healthError ? (
                <><div className="w-2 h-2 rounded-full bg-destructive animate-pulse" /><span>Offline</span></>
              ) : (
                <><div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /><span>Prometheus</span></>
              )}
            </div>
            <a
              href="https://discord.gg/JbUSh2tCR"
              target="_blank"
              rel="noreferrer"
              className="text-xs sm:text-sm text-muted-foreground hover:text-white transition-colors"
            >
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

        {/* Mobile layout: stacked. Desktop: 3-col grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 lg:h-[calc(100vh-130px)] lg:min-h-[600px]">

          {/* ── LEFT: Source + Console Tabs ── */}
          <div className="col-span-1 lg:col-span-5 flex flex-col gap-3">
            {/* Panel header */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1 bg-card/50 rounded-lg p-1 border border-border/40">
                <button
                  onClick={() => setActiveTab("obfuscate")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    activeTab === "obfuscate"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-white"
                  }`}
                >
                  <Code className="w-3.5 h-3.5" /> Source
                </button>
                <button
                  onClick={() => setActiveTab("run")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    activeTab === "run"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-white"
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" /> Console
                  {consoleError && <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground font-mono hidden sm:block">
                  {charCount}c | {linesCount}L
                </span>
                <input type="file" accept=".lua" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 bg-card hover:bg-card/80 border-border text-xs"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-3 h-3" />
                  <span className="hidden sm:inline">Upload .lua</span>
                  <span className="sm:hidden">Upload</span>
                </Button>
              </div>
            </div>

            {/* Source textarea */}
            <div
              className={`border border-border/50 rounded-lg overflow-hidden bg-[#0d0d12] focus-within:border-primary/50 transition-colors relative ${
                activeTab === "run" ? "hidden lg:flex lg:flex-col" : "flex flex-col"
              } flex-1 min-h-[250px] lg:min-h-0`}
            >
              <Textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Paste your Lua code here..."
                className="w-full h-full min-h-[250px] lg:min-h-0 resize-none border-0 focus-visible:ring-0 rounded-none font-mono text-sm p-4 text-gray-300 bg-transparent"
                spellCheck={false}
              />
            </div>

            {/* Console panel */}
            <div
              className={`border rounded-lg overflow-hidden bg-[#080c10] flex flex-col flex-1 min-h-[250px] lg:min-h-0 ${
                activeTab === "run" ? "flex" : "hidden lg:flex"
              } ${consoleError ? "border-red-500/40" : "border-border/50"}`}
            >
              <div className="flex items-center justify-between px-4 py-2 border-b border-border/30 bg-card/30">
                <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
                  <Terminal className="w-3.5 h-3.5 text-green-400" />
                  <span className="text-green-400">lua console</span>
                </div>
                <button
                  onClick={() => { setConsoleOutput(""); setConsoleError(null); }}
                  className="text-xs text-muted-foreground hover:text-white transition-colors"
                >
                  clear
                </button>
              </div>
              <div className="flex-1 overflow-auto p-4 font-mono text-sm">
                {runPending && (
                  <div className="flex items-center gap-2 text-green-400 animate-pulse">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang chạy...
                  </div>
                )}
                {!runPending && !consoleOutput && !consoleError && (
                  <span className="text-muted-foreground/50 text-xs">Nhấn ▶ Run để chạy code Lua...</span>
                )}
                {!runPending && consoleOutput && (
                  <pre className="text-green-300 whitespace-pre-wrap break-words">{consoleOutput}</pre>
                )}
                {!runPending && consoleError && (
                  <pre className="text-red-400 whitespace-pre-wrap break-words">{consoleError}</pre>
                )}
              </div>
            </div>
          </div>

          {/* ── CENTER: Settings ── */}
          <div className="col-span-1 lg:col-span-2 flex flex-col gap-4 bg-card/30 rounded-xl border border-border/40 p-4 sm:p-5 backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              <h3 className="font-medium text-sm">Settings</h3>
            </div>

            {/* Mobile: 2-col grid for settings */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Preset</Label>
                {presetsLoading ? (
                  <Skeleton className="h-9 w-full" />
                ) : (
                  <Select value={preset} onValueChange={setPreset}>
                    <SelectTrigger className="w-full bg-[#0d0d12] border-border h-9 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(presets?.length ? presets : [
                        { name: "Minify" }, { name: "Weak" }, { name: "Medium" }, { name: "Strong" }
                      ]).map((p) => (
                        <SelectItem key={p.name} value={p.name}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Seed</Label>
                <Input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  className="bg-[#0d0d12] border-border font-mono h-9 text-sm"
                  placeholder="1337"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Lua Version</Label>
                <Select value={luaVersion} onValueChange={setLuaVersion}>
                  <SelectTrigger className="w-full bg-[#0d0d12] border-border h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Lua51">Lua 5.1</SelectItem>
                    <SelectItem value="LuaU">Luau</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between pt-1">
                <Label className="text-xs text-muted-foreground cursor-pointer" htmlFor="pretty-print">
                  Pretty Print
                </Label>
                <Switch
                  id="pretty-print"
                  checked={prettyPrint}
                  onCheckedChange={setPrettyPrint}
                  className="data-[state=checked]:bg-primary scale-90"
                />
              </div>
            </div>

            {/* Action buttons */}
            <div className="mt-auto pt-4 flex flex-col gap-2 sm:flex-row lg:flex-col">
              {/* Run button */}
              <Button
                variant="outline"
                className="flex-1 h-10 gap-2 border-green-500/40 text-green-400 hover:bg-green-500/10 hover:text-green-300 hover:border-green-500/60 transition-all font-semibold text-sm"
                onClick={handleRun}
                disabled={runPending || !code.trim()}
              >
                {runPending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                {runPending ? "Running..." : "Run Code"}
              </Button>

              {/* Obfuscate button */}
              <Button
                className="flex-1 h-10 sm:h-11 lg:h-12 text-sm sm:text-base font-bold bg-primary hover:bg-primary/90 text-primary-foreground transition-all duration-300 relative overflow-hidden group"
                onClick={handleObfuscate}
                disabled={obfuscate.isPending || !code.trim()}
              >
                {obfuscate.isPending ? (
                  <span className="flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin" /> Processing...
                  </span>
                ) : (
                  <span className="flex items-center gap-2 relative z-10">
                    <Lock className="w-4 h-4" /> OBFUSCATE
                  </span>
                )}
                {!obfuscate.isPending && (
                  <div className="absolute inset-0 bg-white/20 blur-xl scale-150 opacity-0 group-hover:opacity-100 transition-opacity" />
                )}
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
                  <span className="text-xs text-primary font-mono">
                    {stats.input}L → {stats.output}L
                  </span>
                )}
                <Button
                  variant="outline"
                  size="icon"
                  className="w-8 h-8 bg-card hover:bg-card/80 border-border text-muted-foreground hover:text-white"
                  onClick={() => handleCopy(obfuscatedResult)}
                  disabled={!obfuscatedResult}
                  title="Copy"
                >
                  <Copy className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="w-8 h-8 bg-card hover:bg-card/80 border-border text-muted-foreground hover:text-white"
                  onClick={handleDownload}
                  disabled={!obfuscatedResult}
                  title="Download .lua"
                >
                  <Download className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex-1 border border-border/50 rounded-lg overflow-hidden bg-[#0d0d12] relative group min-h-[250px] lg:min-h-0">
              {obfuscate.isPending && (
                <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center">
                  <div className="w-14 h-14 relative">
                    <div className="absolute inset-0 rounded-full border-t-2 border-primary animate-spin" />
                    <div className="absolute inset-2 rounded-full border-r-2 border-primary/50 animate-spin" style={{ animationDuration: "0.7s" }} />
                    <Shield className="absolute inset-0 m-auto w-5 h-5 text-primary animate-pulse" />
                  </div>
                  <p className="mt-3 font-mono text-sm text-primary animate-pulse">Securing source...</p>
                </div>
              )}
              <Textarea
                readOnly
                value={obfuscatedResult}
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
