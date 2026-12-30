import { useState, useEffect } from 'react';
import { Wifi, WifiOff, Loader2, Volume2 } from 'lucide-react';
import type {
  ApiFormat,
  CefrLevel,
  FlashcardOrder,
  LearnerProfile,
  LearningGoal,
  PracticeFrequency,
  SessionLength,
  TunnelConfig,
  TunnelStatus,
} from '../types';
import { HINDI_GRAMMAR_CHEATSHEET } from '../data/curriculum';
import { speakHindi } from '../utils/speech';

interface SettingsSectionProps {
  profile: LearnerProfile;
  onUpdateProfile: (next: LearnerProfile) => void;
  tunnel: TunnelConfig;
  onUpdateTunnel: (next: TunnelConfig) => void;
  tunnelStatus: TunnelStatus;
  onTestConnection: (configOverride?: TunnelConfig) => Promise<void>;
}

const LEVELS: Array<{ id: CefrLevel; label: string }> = [
  { id: 'A1', label: "Beginner - I'm only just getting started" },
  { id: 'A2', label: 'Basic - I can handle relatively simple conversations (A2)' },
  { id: 'B1', label: 'Intermediate - I can chat about many things but struggle with fast/complex language (B1)' },
  { id: 'B2', label: 'Upper-Intermediate or Advanced - I want to get closer to a native level (B2 or above)' },
];

const GOALS: LearningGoal[] = [
  'Travel',
  'Work / Career',
  'Exams / Study',
  'Fun / Personal Interest',
  'Living abroad / integration',
  'Family / Friends',
  'Other',
];

const FREQUENCIES: PracticeFrequency[] = [
  'Daily (5-7 days/week)',
  'Every other day',
  '1-2 times per week',
];

const SESSION_LENGTHS: SessionLength[] = [
  '5 mins',
  '10 mins',
  '15 mins',
  '30 mins or more',
];

export function SettingsSection({
  profile,
  onUpdateProfile,
  tunnel,
  onUpdateTunnel,
  tunnelStatus,
  onTestConnection,
}: SettingsSectionProps) {
  const [urlDraft, setUrlDraft] = useState(tunnel.url);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setUrlDraft(tunnel.url);
  }, [tunnel.url]);

  const handleSaveTunnel = async () => {
    const next = { ...tunnel, url: urlDraft.trim() };
    onUpdateTunnel(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
    await onTestConnection(next);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-neutral-900">Learning Settings &amp; Kaggle AI</h1>
        <p className="text-sm text-neutral-500 mt-0.5">
          Pre-tuned to your Intermediate to Intermediate High (B1 → B2) Hindi goals and your editable tunnel URL
        </p>
      </div>

      {/* Kaggle Cloudflare Tunnel Card */}
      <section className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-neutral-900">
              Kaggle {tunnel.model || 'gemma2:9b'} Tunnel URL (Ollama)
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Whenever your Kaggle notebook restarts, paste the new <code className="font-mono">trycloudflare.com</code> link here.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0">
            {tunnelStatus.state === 'checking' && (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-500" />
                <span className="text-neutral-600">Testing…</span>
              </>
            )}
            {tunnelStatus.state === 'connected' && (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700">Connected</span>
              </>
            )}
            {tunnelStatus.state === 'offline' && (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                <span className="text-amber-700">Offline</span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="https://your-tunnel.trycloudflare.com"
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-neutral-50 focus:bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
          />
          <button
            onClick={handleSaveTunnel}
            disabled={tunnelStatus.state === 'checking'}
            className="px-5 py-2.5 rounded-xl bg-[#E84D3D] hover:bg-[#D43E2F] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap"
          >
            {savedNotice ? 'Saved!' : tunnelStatus.state === 'checking' ? 'Testing…' : 'Save & Test'}
          </button>
        </div>

        {tunnelStatus.state === 'connected' && tunnelStatus.backendLabel && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
            {tunnelStatus.backendLabel}
            {tunnelStatus.latencyMs ? ` · ${tunnelStatus.latencyMs}ms ping` : ''}
          </div>
        )}
        {tunnelStatus.state === 'offline' && tunnelStatus.error && (
          <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
            {tunnelStatus.error}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">Model Name</label>
            <input
              type="text"
              value={tunnel.model}
              onChange={(e) => onUpdateTunnel({ ...tunnel, model: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              Endpoint Format
            </label>
            <select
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
              <option value="custom">Custom FastAPI</option>
            </select>
          </div>
        </div>
      </section>

      {/* Langua Profile Preferences (matching screenshot #2) */}
      <section className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-6">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-neutral-800 mb-1.5">
              Your name
            </label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => {
                const name = e.target.value;
                const initials = name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0].toUpperCase())
                  .join('') || 'AB';
                onUpdateProfile({ ...profile, name, initials });
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-800 mb-1.5">
              What language should we show translations in?
            </label>
            <select
              value={profile.translationLanguage}
              onChange={(e) =>
                onUpdateProfile({ ...profile, translationLanguage: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
            >
              <option>English (American)</option>
              <option>English (British)</option>
              <option>Hinglish (Simple)</option>
            </select>
          </div>
        </div>

        {/* Level */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-neutral-800 mb-1">
            What&apos;s your current level?
          </legend>
          {LEVELS.map((lvl) => (
            <label key={lvl.id} className="flex items-start gap-2.5 cursor-pointer text-sm text-neutral-700">
              <input
                type="radio"
                name="level"
                checked={profile.level === lvl.id}
                onChange={() => onUpdateProfile({ ...profile, level: lvl.id })}
                className="mt-1 accent-[#2563EB]"
              />
              <span>{lvl.label}</span>
            </label>
          ))}
        </fieldset>

        {/* Reason */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-neutral-800 mb-1">
            What&apos;s your main reason for learning?
          </legend>
          {GOALS.map((g) => (
            <label key={g} className="flex items-center gap-2.5 cursor-pointer text-sm text-neutral-700">
              <input
                type="radio"
                name="goal"
                checked={profile.goal === g}
                onChange={() => onUpdateProfile({ ...profile, goal: g })}
                className="accent-[#2563EB]"
              />
              <span>{g}</span>
            </label>
          ))}
        </fieldset>

        {/* Frequency */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-neutral-800 mb-1">
            How often do you want to practice?
          </legend>
          {FREQUENCIES.map((f) => (
            <label key={f} className="flex items-center gap-2.5 cursor-pointer text-sm text-neutral-700">
              <input
                type="radio"
                name="frequency"
                checked={profile.frequency === f}
                onChange={() => onUpdateProfile({ ...profile, frequency: f })}
                className="accent-[#2563EB]"
              />
              <span>{f}</span>
            </label>
          ))}
        </fieldset>

        {/* Session Length */}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-neutral-800 mb-1">
            How long do you want to practice each session?
          </legend>
          {SESSION_LENGTHS.map((len) => (
            <label key={len} className="flex items-center gap-2.5 cursor-pointer text-sm text-neutral-700">
              <input
                type="radio"
                name="sessionLength"
                checked={profile.sessionLength === len}
                onChange={() => onUpdateProfile({ ...profile, sessionLength: len })}
                className="accent-[#2563EB]"
              />
              <span>{len}</span>
            </label>
          ))}
        </fieldset>

        {/* Flashcard Ordering Mode */}
        <div>
          <label className="block text-sm font-medium text-neutral-800 mb-1.5">
            Flashcard ordering mode:
          </label>
          <select
            value={profile.flashcardOrder}
            onChange={(e) =>
              onUpdateProfile({
                ...profile,
                flashcardOrder: e.target.value as FlashcardOrder,
              })
            }
            className="w-full max-w-sm px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
          >
            <option value="due-first">Spaced Repetition (Due First)</option>
            <option value="newest-first">Newest Words First</option>
            <option value="random">Mixed Order</option>
          </select>
        </div>

        {/* Custom AI instructions */}
        <div>
          <label className="block text-sm font-medium text-neutral-800 mb-1.5">
            Custom AI Tutor Instructions (Optional)
          </label>
          <textarea
            rows={3}
            value={profile.customInstructions}
            onChange={(e) =>
              onUpdateProfile({ ...profile, customInstructions: e.target.value })
            }
            placeholder="e.g., Always highlight masculine vs feminine gender mistakes gently and quiz me with STAMP exam follow-ups."
            className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
          />
        </div>
      </section>
    </div>
  );
}

export function HelpSection({ speechRate }: { speechRate: number }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-neutral-900">Hindi B1 → B2 Help &amp; Grammar Tips</h1>
        <p className="text-sm text-neutral-500 mt-0.5">
          Quick reference sheets built to take you from Intermediate (B1) to Intermediate High (B2) exams and fluency
        </p>
      </div>

      <div className="space-y-4">
        {HINDI_GRAMMAR_CHEATSHEET.map((section) => (
          <div
            key={section.title}
            className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-3"
          >
            <h2 className="text-lg font-bold text-neutral-900">{section.title}</h2>
            <p className="text-sm text-neutral-600 leading-relaxed">{section.summary}</p>
            <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 overflow-hidden">
              {section.examples.map((ex, i) => (
                <div
                  key={i}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-neutral-50/50"
                >
                  <div>
                    <div className="font-hindi text-[15px] font-semibold text-neutral-900">
                      {ex.hi}
                    </div>
                    <div className="text-xs text-neutral-500">{ex.en}</div>
                  </div>
                  <button
                    onClick={() => speakHindi(ex.hi, { rate: speechRate })}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:text-[#E84D3D] hover:bg-neutral-200/60 shrink-0"
                    aria-label={`Play ${ex.hi}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              <strong>Exam tip:</strong> {section.tip}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
