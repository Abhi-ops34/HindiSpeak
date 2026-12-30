// Enhanced Browser Web Speech API helpers for natural Hindi (hi-IN) TTS and Voice Recognition

let isSpeakingNow = false;
let currentRunToken = 0;
let startDelayTimer: number | null = null;
let resumeHeartbeatTimer: number | null = null;
let speechUnlocked = false;

function clearTimers(): void {
  if (startDelayTimer !== null) {
    window.clearTimeout(startDelayTimer);
    startDelayTimer = null;
  }
  if (resumeHeartbeatTimer !== null) {
    window.clearInterval(resumeHeartbeatTimer);
    resumeHeartbeatTimer = null;
  }
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  // Warm up Chromium's lazy voice list so neural voices (Google हिन्दी / Microsoft Swara / Lekha) are ready immediately
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      window.speechSynthesis.getVoices();
    });
  } catch {
    // Ignore environments without voiceschanged
  }
}

export function unlockSpeechSynthesis(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.resume();
    if (!speechUnlocked) {
      const primer = new SpeechSynthesisUtterance(' ');
      primer.volume = 0;
      primer.rate = 10;
      primer.lang = 'hi-IN';
      window.speechSynthesis.speak(primer);
      speechUnlocked = true;
    }
  } catch {
    // Ignore unlock failures
  }
}

function waitForVoicesIfNeeded(cb: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    cb();
    return;
  }
  if (window.speechSynthesis.getVoices().length > 0) {
    cb();
    return;
  }
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    window.speechSynthesis.removeEventListener?.('voiceschanged', done);
    cb();
  };
  window.speechSynthesis.addEventListener?.('voiceschanged', done);
  window.setTimeout(done, 350);
}

function scoreHindiVoice(
  voice: SpeechSynthesisVoice,
  preferredGender?: 'female' | 'male'
): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (lang === 'hi-in') score += 50;
  else if (lang.startsWith('hi')) score += 35;
  else if (name.includes('hindi')) score += 25;
  else return -1;

  // Strongly prefer modern neural / natural voices
  if (name.includes('natural')) score += 60;
  if (name.includes('neural')) score += 55;
  if (name.includes('online')) score += 40;
  if (name.includes('enhanced') || name.includes('premium')) score += 45;
  if (name.includes('google')) score += 38;
  if (name.includes('swara') || name.includes('madhur') || name.includes('ananya') || name.includes('neerja')) score += 35;
  if (name.includes('lekha') || name.includes('kiyara')) score += 22;

  // Prefer matching tutor gender when multiple Hindi voices are available
  const looksFemale =
    name.includes('swara') ||
    name.includes('lekha') ||
    name.includes('kalpana') ||
    name.includes('ananya') ||
    name.includes('neerja') ||
    name.includes('kiyara') ||
    name.includes('female');
  const looksMale =
    name.includes('madhur') ||
    name.includes('hemant') ||
    name.includes('rishi') ||
    name.includes('prabhat') ||
    name.includes('male');

  if (preferredGender === 'female' && looksFemale) score += 20;
  if (preferredGender === 'male' && looksMale) score += 20;

  return score;
}

export function getHindiVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices
    .map((v) => ({ v, score: scoreHindiVoice(v) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.v);
}

export function pickBestHindiVoice(options?: {
  preferredVoiceName?: string;
  gender?: 'female' | 'male';
}): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (options?.preferredVoiceName) {
    const exact = voices.find((v) => v.name === options.preferredVoiceName);
    if (exact) return exact;
  }
  const ranked = voices
    .map((v) => ({ v, score: scoreHindiVoice(v, options?.gender) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.v ?? null;
}

export function stopSpeaking(): void {
  currentRunToken += 1;
  isSpeakingNow = false;
  if (typeof window === 'undefined') return;
  clearTimers();
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore synth cancel errors
  }
}

export function stripForSpeech(text: string): string {
  // Remove teaching tip English block when speaking aloud, keep Devanagari reply crisp
  const tipIndex = text.toLowerCase().indexOf('teaching tip:');
  const clean = tipIndex > 0 ? text.slice(0, tipIndex) : text;
  return clean
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\([^)]*[A-Za-z][^)]*\)/g, '')
    .replace(/[*_#`~>]/g, '')
    .replace(/—/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoNaturalChunks(clean: string): string[] {
  // Split at Hindi danda (।), question mark, exclamation mark, or period so each sentence gets natural breath pacing
  const raw = clean
    .split(/(?<=[।?!.])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (raw.length === 0) return clean ? [clean] : [];
  return raw;
}

export function speakHindi(
  text: string,
  options?: {
    rate?: number;
    pitch?: number;
    preferredVoiceName?: string;
    gender?: 'female' | 'male';
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
    onBlocked?: () => void;
  }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options?.onError?.();
    return false;
  }

  const wasActive =
    isSpeakingNow ||
    window.speechSynthesis.speaking ||
    window.speechSynthesis.pending;
  stopSpeaking();

  const clean = stripForSpeech(text);
  const chunks = splitIntoNaturalChunks(clean);
  if (chunks.length === 0) {
    options?.onEnd?.();
    return false;
  }

  const runToken = currentRunToken;
  const baseRate = Math.min(Math.max(options?.rate ?? 0.94, 0.65), 1.3);
  const basePitch = Math.min(Math.max(options?.pitch ?? 1.0, 0.8), 1.2);

  isSpeakingNow = true;
  let startedNotified = false;

  const beginPlayback = () => {
    if (runToken !== currentRunToken) return;
    waitForVoicesIfNeeded(() => {
      if (runToken !== currentRunToken) return;

      const chosenVoice = pickBestHindiVoice({
        preferredVoiceName: options?.preferredVoiceName,
        gender: options?.gender,
      });

      // Slightly relax pitch shift on neural voices so they stay warm and human instead of robotic
      const isNeural = chosenVoice
        ? /natural|neural|online|google/i.test(chosenVoice.name)
        : false;
      const effectivePitch = isNeural
        ? 1 + (basePitch - 1) * 0.45
        : basePitch;

      // Chromium/Edge pause workaround for longer utterances
      resumeHeartbeatTimer = window.setInterval(() => {
        if (runToken !== currentRunToken || !isSpeakingNow) {
          clearTimers();
          return;
        }
        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {
          // Ignore resume errors
        }
      }, 4500);

      const speakChunk = (idx: number) => {
        if (runToken !== currentRunToken) return;
        if (idx >= chunks.length) {
          clearTimers();
          isSpeakingNow = false;
          options?.onEnd?.();
          return;
        }

        const chunkText = chunks[idx];
        const isQuestion = chunkText.endsWith('?');
        const utterance = new SpeechSynthesisUtterance(chunkText);
        utterance.lang = 'hi-IN';
        utterance.rate = isQuestion ? Math.max(0.75, baseRate - 0.03) : baseRate;
        utterance.pitch = isQuestion ? Math.min(1.18, effectivePitch + 0.03) : effectivePitch;
        if (chosenVoice) {
          utterance.voice = chosenVoice;
          utterance.lang = chosenVoice.lang || 'hi-IN';
        }

        utterance.onstart = () => {
          if (runToken !== currentRunToken) return;
          speechUnlocked = true;
          if (!startedNotified) {
            startedNotified = true;
            options?.onStart?.();
          }
        };

        utterance.onend = () => {
          if (runToken !== currentRunToken) return;
          if (idx < chunks.length - 1) {
            // Gentle breath pause between sentences
            startDelayTimer = window.setTimeout(() => speakChunk(idx + 1), 190);
          } else {
            clearTimers();
            isSpeakingNow = false;
            options?.onEnd?.();
          }
        };

        utterance.onerror = (ev) => {
          if (runToken !== currentRunToken) return;
          clearTimers();
          isSpeakingNow = false;
          const errCode = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
          if (errCode === 'canceled' || errCode === 'interrupted') {
            return;
          }
          if (errCode === 'not-allowed') {
            options?.onBlocked?.();
            options?.onError?.();
            return;
          }
          options?.onError?.();
        };

        try {
          window.speechSynthesis.resume();
          window.speechSynthesis.speak(utterance);
        } catch {
          clearTimers();
          isSpeakingNow = false;
          options?.onError?.();
        }
      };

      speakChunk(0);
    });
  };

  if (wasActive) {
    // Allow Chromium's cancel() queue flush to complete so speak() is never silently dropped
    startDelayTimer = window.setTimeout(beginPlayback, 65);
  } else {
    beginPlayback();
  }
  return true;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export interface RecognitionHandle {
  stop: () => void;
  discardInFlight: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: {
    resultIndex: number;
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
  }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

let activeRecognitionCleanup: (() => void) | null = null;
let activeRecognitionToken = 0;

export function startHindiListening(handlers: {
  lang?: string;
  onFinal?: (finalSegment: string) => void;
  onInterim?: (interimText: string) => void;
  onResult?: (transcript: string, isFinal: boolean) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}): RecognitionHandle | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };

  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) {
    handlers.onError('Voice input is not supported in this browser. Try Chrome or Edge.');
    return null;
  }

  // Always detach and abort any lingering previous recognition session so stale results never overwrite edits
  if (activeRecognitionCleanup) {
    activeRecognitionCleanup();
    activeRecognitionCleanup = null;
  }

  const sessionToken = ++activeRecognitionToken;
  const recognition = new Ctor();
  recognition.lang = handlers.lang || 'hi-IN';
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;

  let stopped = false;
  let consumedUpTo = 0;
  let latestResultsLength = 0;
  let allFinalSoFar = '';

  const detachAndStop = (notifyEnd: boolean) => {
    if (stopped) return;
    stopped = true;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try {
      recognition.abort?.();
    } catch {
      // Ignore abort errors
    }
    try {
      recognition.stop();
    } catch {
      // Ignore stop errors
    }
    if (activeRecognitionToken === sessionToken) {
      activeRecognitionCleanup = null;
    }
    if (notifyEnd) {
      handlers.onEnd();
    }
  };

  activeRecognitionCleanup = () => detachAndStop(false);

  recognition.onresult = (event) => {
    if (stopped || activeRecognitionToken !== sessionToken) return;
    latestResultsLength = event.results.length;

    let newFinalText = '';
    let interimText = '';

    for (let i = consumedUpTo; i < event.results.length; i++) {
      const res = event.results[i];
      const text = res?.[0]?.transcript || '';
      if (res.isFinal) {
        newFinalText += text + ' ';
        consumedUpTo = i + 1;
      } else {
        interimText += text;
      }
    }

    const cleanFinal = newFinalText.trim();
    const cleanInterim = interimText.trim();

    if (cleanFinal) {
      allFinalSoFar = allFinalSoFar ? `${allFinalSoFar} ${cleanFinal}` : cleanFinal;
      handlers.onFinal?.(cleanFinal);
    }
    handlers.onInterim?.(cleanInterim);

    if (handlers.onResult) {
      const combined = [allFinalSoFar, cleanInterim].filter(Boolean).join(' ').trim();
      handlers.onResult(combined, Boolean(cleanFinal) && !cleanInterim);
    }
  };

  recognition.onerror = (event) => {
    if (stopped || activeRecognitionToken !== sessionToken) return;
    if (event.error === 'no-speech' || event.error === 'aborted') return;
    if (event.error === 'not-allowed') {
      handlers.onError('Microphone permission blocked. Allow mic access in your browser bar.');
      return;
    }
    handlers.onError(`Voice input error: ${event.error}`);
  };

  recognition.onend = () => {
    if (stopped || activeRecognitionToken !== sessionToken) return;
    stopped = true;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    activeRecognitionCleanup = null;
    handlers.onEnd();
  };

  try {
    recognition.start();
    return {
      stop: () => detachAndStop(true),
      discardInFlight: () => {
        // Ignore already-spoken/in-progress result slots so user's manual edits stay intact
        consumedUpTo = latestResultsLength;
        allFinalSoFar = '';
      },
    };
  } catch {
    detachAndStop(false);
    handlers.onError('Could not start microphone.');
    return null;
  }
}

export function isActiveSpeech(): boolean {
  return isSpeakingNow;
}
