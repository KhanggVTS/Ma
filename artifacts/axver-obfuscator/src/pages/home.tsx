import React, { useState, useRef, useEffect } from "react";
import { useObfuscate, useGetPresets, useHealthCheck } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Copy, Download, Upload, Shield, Code, Activity, AlertCircle, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

export default function Home() {
  const { toast } = useToast();
  
  // Queries & Mutations
  const { data: healthData, isError: healthError } = useHealthCheck();
  const { data: presets, isLoading: presetsLoading } = useGetPresets();
  const obfuscate = useObfuscate();

  // State
  const [code, setCode] = useState("");
  const [preset, setPreset] = useState<string>("Medium");
  const [seed, setSeed] = useState<string>("0");
  const [luaVersion, setLuaVersion] = useState<string>("Lua51");
  const [prettyPrint, setPrettyPrint] = useState<boolean>(false);
  const [obfuscatedResult, setObfuscatedResult] = useState<string>("");
  const [stats, setStats] = useState<{input: number, output: number} | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setCode(e.target?.result as string);
      };
      reader.readAsText(file);
    }
  };

  const handleCopy = () => {
    if (!obfuscatedResult) return;
    navigator.clipboard.writeText(obfuscatedResult);
    toast({ title: "Copied to clipboard", description: "The obfuscated code has been copied." });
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
      toast({ title: "Error", description: "Please enter some code to obfuscate.", variant: "destructive" });
      return;
    }

    obfuscate.mutate(
      {
        data: {
          code,
          preset,
          seed: parseInt(seed) || 0,
          luaVersion,
          prettyPrint
        }
      },
      {
        onSuccess: (data) => {
          if (data.success) {
            setObfuscatedResult(data.output);
            setStats({
              input: data.inputLines || 0,
              output: data.outputLines || 0
            });
            toast({ title: "Success", description: "Code obfuscated successfully." });
          } else {
            toast({ title: "Obfuscation Failed", description: "An error occurred during obfuscation.", variant: "destructive" });
          }
        },
        onError: (err: any) => {
          toast({ 
            title: "Error", 
            description: err?.error || "Failed to obfuscate code", 
            variant: "destructive" 
          });
        }
      }
    );
  };

  const linesCount = code.split("\n").length;
  const charCount = code.length;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans overflow-x-hidden relative">
      {/* Background elements */}
      <div className="fixed inset-0 pointer-events-none opacity-20">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/30 blur-[100px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-primary/20 blur-[100px] rounded-full" />
      </div>

      {/* Header */}
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center glow-primary">
              <Shield className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-bold text-xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-white/70">
                AxverOBReavel
              </h1>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-mono border border-primary/20">
              v1.2
            </span>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {healthError ? (
                <><div className="w-2 h-2 rounded-full bg-destructive animate-pulse" /> Offline</>
              ) : (
                <><div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /> Prometheus Engine</>
              )}
            </div>
            <a 
              href="https://discord.gg/JbUSh2tCR" 
              target="_blank" 
              rel="noreferrer"
              className="text-sm text-muted-foreground hover:text-white transition-colors flex items-center gap-2"
            >
              Discord
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 container mx-auto px-4 py-8 flex flex-col gap-6 z-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
        
        {obfuscate.isError && (
          <Alert variant="destructive" className="bg-destructive/10 border-destructive/30">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Obfuscation Error</AlertTitle>
            <AlertDescription>
              {((obfuscate.error as any)?.error) || "An unexpected error occurred while processing your code."}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-140px)] min-h-[600px]">
          
          {/* Left Panel: Input */}
          <div className="col-span-1 lg:grid-cols-1 lg:col-span-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Code className="w-4 h-4 text-primary" /> Source Lua
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground font-mono">
                  {charCount} chars | {linesCount} lines
                </span>
                <input 
                  type="file" 
                  accept=".lua" 
                  className="hidden" 
                  ref={fileInputRef} 
                  onChange={handleFileUpload} 
                />
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="h-8 gap-2 bg-card hover:bg-card/80 border-border"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-3 h-3" /> Upload .lua
                </Button>
              </div>
            </div>
            <div className="flex-1 border border-border/50 rounded-lg overflow-hidden bg-[#0d0d12] focus-within:border-primary/50 transition-colors relative">
              <Textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Paste your Lua code here..."
                className="w-full h-full min-h-[300px] resize-none border-0 focus-visible:ring-0 rounded-none font-mono text-sm p-4 text-gray-300 bg-transparent"
                spellCheck={false}
              />
            </div>
          </div>

          {/* Center Panel: Settings */}
          <div className="col-span-1 lg:col-span-2 flex flex-col gap-4 bg-card/30 rounded-xl border border-border/40 p-5 backdrop-blur-sm overflow-y-auto">
            <div className="flex items-center gap-2 mb-2">
              <Activity className="w-4 h-4 text-primary" />
              <h3 className="font-medium">Settings</h3>
            </div>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Preset</Label>
                {presetsLoading ? (
                  <Skeleton className="h-10 w-full" />
                ) : (
                  <Select value={preset} onValueChange={setPreset}>
                    <SelectTrigger className="w-full bg-[#0d0d12] border-border">
                      <SelectValue placeholder="Select preset" />
                    </SelectTrigger>
                    <SelectContent>
                      {presets?.map(p => (
                        <SelectItem key={p.name} value={p.name}>{p.name}</SelectItem>
                      ))}
                      {!presets?.length && (
                        <>
                          <SelectItem value="Minify">Minify</SelectItem>
                          <SelectItem value="Weak">Weak</SelectItem>
                          <SelectItem value="Medium">Medium</SelectItem>
                          <SelectItem value="Strong">Strong</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Seed (0 = Random)</Label>
                <Input 
                  type="number" 
                  value={seed} 
                  onChange={(e) => setSeed(e.target.value)}
                  className="bg-[#0d0d12] border-border font-mono"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Lua Version</Label>
                <Select value={luaVersion} onValueChange={setLuaVersion}>
                  <SelectTrigger className="w-full bg-[#0d0d12] border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Lua51">Lua 5.1</SelectItem>
                    <SelectItem value="LuaU">Luau</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between pt-2">
                <Label className="text-xs text-muted-foreground cursor-pointer" htmlFor="pretty-print">Pretty Print</Label>
                <Switch 
                  id="pretty-print" 
                  checked={prettyPrint} 
                  onCheckedChange={setPrettyPrint}
                  className="data-[state=checked]:bg-primary"
                />
              </div>
            </div>

            <div className="mt-auto pt-6 pb-2">
              <Button 
                className="w-full h-12 text-base font-bold bg-primary hover:bg-primary/90 text-primary-foreground transition-all duration-300 relative overflow-hidden group"
                onClick={handleObfuscate}
                disabled={obfuscate.isPending || !code.trim()}
              >
                {obfuscate.isPending ? (
                  <span className="flex items-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin" /> Processing...
                  </span>
                ) : (
                  <span className="flex items-center gap-2 relative z-10">
                    <Shield className="w-5 h-5" /> OBFUSCATE
                  </span>
                )}
                {!obfuscate.isPending && (
                  <div className="absolute inset-0 bg-white/20 blur-xl scale-150 opacity-0 group-hover:opacity-100 transition-opacity" />
                )}
              </Button>
            </div>
          </div>

          {/* Right Panel: Output */}
          <div className="col-span-1 lg:col-span-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" /> Protected Output
              </h2>
              <div className="flex items-center gap-2">
                {stats && (
                  <span className="text-xs text-primary font-mono mr-2">
                    {stats.input}L → {stats.output}L
                  </span>
                )}
                <Button 
                  variant="outline" 
                  size="icon" 
                  className="w-8 h-8 bg-card hover:bg-card/80 border-border text-muted-foreground hover:text-white"
                  onClick={handleCopy}
                  disabled={!obfuscatedResult}
                  title="Copy to clipboard"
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
            <div className="flex-1 border border-border/50 rounded-lg overflow-hidden bg-[#0d0d12] relative group">
              {obfuscate.isPending && (
                <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center">
                  <div className="w-16 h-16 relative">
                    <div className="absolute inset-0 rounded-full border-t-2 border-primary animate-spin" />
                    <div className="absolute inset-2 rounded-full border-r-2 border-primary/50 animate-spin animation-delay-150" />
                    <Shield className="absolute inset-0 m-auto w-6 h-6 text-primary animate-pulse" />
                  </div>
                  <p className="mt-4 font-mono text-sm text-primary animate-pulse">Securing source code...</p>
                </div>
              )}
              <Textarea
                readOnly
                value={obfuscatedResult}
                placeholder="Obfuscated code will appear here..."
                className="w-full h-full min-h-[300px] resize-none border-0 focus-visible:ring-0 rounded-none font-mono text-sm p-4 text-green-400 bg-transparent selection:bg-green-500/30"
                spellCheck={false}
              />
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
