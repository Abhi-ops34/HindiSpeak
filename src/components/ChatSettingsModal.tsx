import { useState, useEffect } from 'react';
import {
  X,
  Wifi,
  WifiOff,
  Loader2,
  Copy,
  Check,
  Terminal,
  ChevronDown,
  ChevronUp,
  Volume2,
} from 'lucide-react';
import type { ApiFormat, CorrectionMode, LearnerProfile, TunnelConfig, TunnelStatus } from '../types';
import { getHindiVoices, speakHindi } from '../utils/speech';

interface ChatSettingsModalProps {
  open: boolean;
  onClose: () => void;
  tunnel: TunnelConfig;
  onUpdateTunnel: (next: TunnelConfig) => void;
  tunnelStatus: TunnelStatus;
  onTestConnection: (configOverride?: TunnelConfig) => Promise<void>;
  profile: LearnerProfile;
  onUpdateProfile: (next: LearnerProfile) => void;
}

const MODEL_PRESETS = ['gemma2:9b', 'gemma3:12b', 'qwen2.5:14b', 'qwen2.5:7b', 'gemma3:4b'];

const KAGGLE_SNIPPET = `# In a Kaggle Notebook cell (GPU T4 enabled):
!curl -fsSL https://ollama.com/install.sh | sh
!wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O /usr/local/bin/cloudflared
!chmod +x /usr/local/bin/cloudflared

import os, subprocess, time, re
env = {**os.environ, "OLLAMA_HOST": "0.0.0.0:11434", "OLLAMA_KEEP_ALIVE": "30m"}
subprocess.Popen(["ollama", "serve"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(3)
!ollama pull gemma2:9b

# Start Cloudflare quick tunnel pointing to Ollama (port 11434):
proc = subprocess.Popen(
    ["cloudflared", "tunnel", "--url", "http://127.0.0.1:11434"],
    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
)
for line in proc.stdout:
    m = re.search(r"https://[a-z0-9-]+\\.trycloudflare\\.com", line)
    if m:
        print("COPY THIS URL INTO HINDISPEAK:", m.group(0))`;

export function ChatSettingsModal({
  open,
  onClose,
  tunnel,
  onUpdateTunnel,
  tunnelStatus,
  onTestConnection,
  profile,
  onUpdateProfile,
}: ChatSettingsModalProps) {
  const [urlDraft, setUrlDraft] = useState(tunnel.url);
  const [modelDraft, setModelDraft] = useState(tunnel.model);
  const [showSnippet, setShowSnippet] = useState(false);
  const [copied, setCopied] = useState(false);
  const [hindiVoices, setHindiVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    setUrlDraft(tunnel.url);
    setModelDraft(tunnel.model);
  }, [tunnel.url, tunnel.model, open]);

  useEffect(() => {
    if (!open || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => setHindiVoices(getHindiVoices());
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, [open]);

  if (!open) return null;

  const handleSaveAndTest = async () => {
    const next: TunnelConfig = {
      ...tunnel,
      url: urlDraft.trim(),
      model: modelDraft.trim() || 'gemma2:9b',
    };
    onUpdateTunnel(next);
    await onTestConnection(next);
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(KAGGLE_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]">
      <div className="bg-white rounded-2xl shadow-2xl border border-neutral-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">Chat &amp; Kaggle Tunnel Settings</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Connect your Kaggle Ollama (Gemma 2 9B) notebook and fine-tune B1 Hindi coaching
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-neutral-500 hover:bg-neutral-100 transition-colors"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Cloudflare Tunnel URL */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="tunnel-url-input" className="text-sm font-semibold text-neutral-900">
                Cloudflare Tunnel Link
              </label>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                {tunnelStatus.state === 'checking' && (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-500" />
                    <span className="text-neutral-600">Checking…</span>
                  </>
                )}
                {tunnelStatus.state === 'connected' && (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">
                      Connected {tunnelStatus.latencyMs ? `· ${tunnelStatus.latencyMs}ms` : ''}
                    </span>
                  </>
                )}
                {tunnelStatus.state === 'offline' && (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                    <span className="text-amber-700">Offline</span>
                  </>
                )}
                {tunnelStatus.state === 'idle' && (
                  <span className="text-neutral-500">Not tested yet</span>
                )}
              </span>
            </div>

            <div className="flex gap-2">
              <input
                id="tunnel-url-input"
                type="url"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="https://your-link.trycloudflare.com"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E84D3D] focus:border-transparent text-sm font-mono text-neutral-900"
              />
              <button
                onClick={handleSaveAndTest}
                disabled={tunnelStatus.state === 'checking'}
                className="px-4 py-2.5 rounded-xl bg-[#E84D3D] hover:bg-[#D43E2F] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                {tunnelStatus.state === 'checking' ? 'Testing…' : 'Save & Test'}
              </button>
            </div>

            {tunnelStatus.state === 'connected' && (
              <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                {tunnelStatus.backendLabel || 'Connected to tunnel'}
                {tunnelStatus.models && tunnelStatus.models.length > 0 && (
                  <span className="block mt-1 text-emerald-700">
                    Models found: {tunnelStatus.models.join(', ')}
                  </span>
                )}
              </div>
            )}
            {tunnelStatus.state === 'offline' && tunnelStatus.error && (
              <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                {tunnelStatus.error}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor="model-name-input" className="block text-xs font-medium text-neutral-600 mb-1">
                  Model Name
                </label>
                <input
                  id="model-name-input"
                  type="text"
                  value={modelDraft}
                  onChange={(e) => {
                    setModelDraft(e.target.value);
                    onUpdateTunnel({ ...tunnel, model: e.target.value });
                  }}
                  placeholder="gemma2:9b"
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {MODEL_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setModelDraft(preset);
                        onUpdateTunnel({ ...tunnel, model: preset });
                      }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono transition-colors ${
                        modelDraft === preset
                          ? 'bg-[#E84D3D] text-white'
                          : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="api-format-select" className="block text-xs font-medium text-neutral-600 mb-1">
                  Endpoint Format
                </label>
                <select
                  id="api-format-select"
                  value={tunnel.apiFormat}
                  onChange={(e) =>
                    onUpdateTunnel({ ...tunnel, apiFormat: e.target.value as ApiFormat })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
                >
                  <option value="auto">Auto-detect (Recommended)</option>
                  <option value="ollama-chat">Ollama (/api/chat)</option>
                  <option value="ollama-generate">Ollama (/api/generate)</option>
                  <option value="openai">OpenAI / vLLM (/v1/chat/completions)</option>
                  <option value="custom">Custom FastAPI (/chat or /generate)</option>
                </select>
              </div>
            </div>

            {/* Kaggle Helper Snippet */}
            <div className="border border-neutral-200 rounded-xl overflow-hidden">
              <button
                onClick={() => setShowSnippet((s) => !s)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 bg-neutral-50 hover:bg-neutral-100 text-xs font-medium text-neutral-700 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Terminal className="w-3.5 h-3.5 text-neutral-500" />
                  Kaggle Notebook Restart Helper (Ollama + Gemma 2 9B)
                </span>
                {showSnippet ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showSnippet && (
                <div className="p-3 bg-neutral-900 text-neutral-100 relative">
                  <button
                    onClick={handleCopySnippet}
                    className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white transition-colors"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <pre className="text-[11px] leading-relaxed font-mono overflow-x-auto pr-16">
                    {KAGGLE_SNIPPET}
                  </pre>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-neutral-100 pt-5 space-y-4">
            <h3 className="text-sm font-semibold text-neutral-900">Teaching &amp; Voice Controls</h3>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-2">
                Correction Style
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-neutral-100 p-1 rounded-xl">
                {(
                  [
                    ['teaching', 'Teaching'],
                    ['instant', 'Instant'],
                    ['end-only', 'After Chat'],
                    ['off', 'Off'],
                  ] as Array<[CorrectionMode, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => onUpdateProfile({ ...profile, correctionMode: val })}
                    className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      profile.correctionMode === val
                        ? 'bg-white text-neutral-900 shadow-sm'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-neutral-600">Hindi Voice Speed</span>
                  <span className="font-mono tabular-nums text-neutral-900">
                    {profile.speechRate.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.25}
                  step={0.05}
                  value={profile.speechRate}
                  onChange={(e) =>
                    onUpdateProfile({ ...profile, speechRate: Number(e.target.value) })
                  }
                  className="w-full accent-[#E84D3D]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-neutral-600">AI Creativity (Temp)</span>
                  <span className="font-mono tabular-nums text-neutral-900">
                    {tunnel.temperature.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.0}
                  step={0.05}
                  value={tunnel.temperature}
                  onChange={(e) =>
                    onUpdateTunnel({ ...tunnel, temperature: Number(e.target.value) })
                  }
                  className="w-full accent-[#E84D3D]"
                />
              </div>
            </div>

            {/* Hindi Voice Picker */}
            <div className="space-y-1.5">
              <label htmlFor="hindi-voice-select" className="block text-xs font-medium text-neutral-600">
                Hindi AI Voice (Best natural voice auto-selected)
              </label>
              <div className="flex gap-2">
                <select
                  id="hindi-voice-select"
                  value={profile.preferredVoiceName || ''}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      preferredVoiceName: e.target.value || undefined,
                    })
                  }
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
                >
                  <option value="">Auto (Best Natural Hindi Voice)</option>
                  {hindiVoices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    speakHindi('नमस्ते! आज हम साथ में हिंदी बोलने का अभ्यास करेंगे।', {
                      rate: profile.speechRate,
                      preferredVoiceName: profile.preferredVoiceName,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-700 whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Test
                </button>
              </div>
              {hindiVoices.length === 0 && (
                <p className="text-[11px] text-neutral-500">
                  Tip: Microsoft Edge includes natural neural Hindi voices (Swara &amp; Madhur Online).
                </p>
              )}
            </div>

            <div className="space-y-2.5 pt-1">
              <ToggleRow
                label="Show English under Hindi text"
                description="Keep hidden by default—hover any Hindi word to instantly reveal its definition"
                checked={profile.showTranslationsUnderHindi}
                onChange={(v) =>
                  onUpdateProfile({ ...profile, showTranslationsUnderHindi: v })
                }
              />
              <ToggleRow
                label="Auto-play tutor Hindi replies"
                description="Automatically speak every tutor response aloud—no need to click Listen"
                checked={profile.autoPlayAudio}
                onChange={(v) => onUpdateProfile({ ...profile, autoPlayAudio: v })}
              />
              <ToggleRow
                label="Auto-reopen mic after tutor speaks"
                description="Reopen the mic after replies so you can speak right away (never sends until you click Send)"
                checked={profile.handsFreeMode === true}
                onChange={(v) => onUpdateProfile({ ...profile, handsFreeMode: v })}
              />
              <ToggleRow
                label="Show AI thinking notes"
                description="Expand <think> reasoning steps if using a reasoning model (never spoken aloud)"
                checked={profile.showAiThinking}
                onChange={(v) => onUpdateProfile({ ...profile, showAiThinking: v })}
              />
              <ToggleRow
                label="B1 Hindi clarity boost"
                description="Keep replies conversational and exam-friendly instead of overly formal"
                checked={profile.b1PromptBoost}
                onChange={(v) => onUpdateProfile({ ...profile, b1PromptBoost: v })}
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-neutral-100 bg-neutral-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-sm font-semibold transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-medium text-neutral-800">{label}</div>
        <div className="text-xs text-neutral-500">{description}</div>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
          checked ? 'bg-[#E84D3D]' : 'bg-neutral-300'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
