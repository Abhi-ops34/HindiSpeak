import { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Square,
  Languages,
  Lightbulb,
  BookOpen,
  Phone,
  MessageSquare,
  GraduationCap,
  Settings,
  CheckCircle2,
  Loader2,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  ClipboardList,
  Sparkles,
  Award,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ChatSession,
  GrammarCorrection,
  LearnerProfile,
  SessionReport,
  TopicItem,
  TunnelConfig,
  TutorPersona,
  VocabItem,
} from '../types';
import {
  detectNextQuestionIntent,
  getLatestStructuredQuestionIndex,
  getStructuredQuestionsForTopic,
} from '../data/structuredQuestions';
import { buildSystemPrompt, buildTopicAnchor } from '../utils/prompts';
import {
  speakHindi,
  stopSpeaking,
  unlockSpeechSynthesis,
  startHindiListening,
  isSpeechRecognitionSupported,
  type RecognitionHandle,
} from '../utils/speech';
import { TutorAvatar } from './Icons';
import { HoverHindiText } from './HoverHindiText';

interface ActiveConversationProps {
  session: ChatSession;
  topic: TopicItem;
  tutor: TutorPersona;
  profile: LearnerProfile;
  tunnel: TunnelConfig;
  vocab: VocabItem[];
  isTopicCompleted: boolean;
  onUpdateProfile: (next: LearnerProfile) => void;
  onUpdateSession: (next: ChatSession) => void;
  onMarkTopicCompleted: (topicId: string) => void;
  onToggleTopicCompleted: (topicId: string) => void;
  onBack: () => void;
  onOpenSettings: () => void;
  onLookupWord: (word: string, contextSentence: string, sourceLabel: string) => void;
}

export function ActiveConversation({
  session,
  topic,
  tutor,
  profile,
  tunnel,
  vocab,
  isTopicCompleted,
  onUpdateProfile,
  onUpdateSession,
  onMarkTopicCompleted,
  onToggleTopicCompleted,
  onBack,
  onOpenSettings,
  onLookupWord,
}: ActiveConversationProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [vocabDrawerOpen, setVocabDrawerOpen] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>({});
  const [revealedTranslations, setRevealedTranslations] = useState<Record<string, boolean>>({});
  const [callTranscript, setCallTranscript] = useState('');
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [replyIntent, setReplyIntent] = useState<'grade' | 'chat'>('grade');
  const [showQuestionEnglish, setShowQuestionEnglish] = useState(false);
  const [bonusChatUnlocked, setBonusChatUnlocked] = useState(false);
  const [autoFinishing, setAutoFinishing] = useState(false);

  const structuredQuestions = getStructuredQuestionsForTopic(topic.id);
  const currentQuestionIndex = structuredQuestions
    ? getLatestStructuredQuestionIndex(session.messages, structuredQuestions.length)
    : 0;
  const activeStructuredQuestion = structuredQuestions
    ? structuredQuestions[currentQuestionIndex] || structuredQuestions[0]
    : null;
  const hasNextQuestion = Boolean(
    structuredQuestions && currentQuestionIndex < structuredQuestions.length - 1
  );

  // Clear end goal for open roleplays/debates so lessons wrap up naturally and auto-finish
  const targetTurns = structuredQuestions
    ? structuredQuestions.length
    : topic.category === 'Debates' || topic.category === 'My Interests' || topic.category === 'Everyday Life'
      ? 5
      : 6;
  const completedUserTurns = session.messages.filter((m) => m.role === 'user').length;
  const progressRatio = structuredQuestions
    ? Math.min(1, (currentQuestionIndex + 1) / Math.max(1, structuredQuestions.length))
    : Math.min(1, completedUserTurns / Math.max(1, targetTurns));

  const recognitionRef = useRef<RecognitionHandle | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const sessionRef = useRef<ChatSession>(session);
  const profileRef = useRef<LearnerProfile>(profile);
  const hasAutoSpokenInitRef = useRef<string | null>(null);
  const liveTranscriptRef = useRef('');
  const inputRef = useRef(input);
  const callTranscriptRef = useRef(callTranscript);
  const speechBaseTextRef = useRef('');
  const silenceTimerRef = useRef<number | null>(null);
  const autoListenTimerRef = useRef<number | null>(null);
  const lastTurnWasVoiceRef = useRef(false);
  const manualStopRef = useRef(false);
  const isSendingRef = useRef(false);
  const isListeningRef = useRef(false);
  const sendMessageRef = useRef<(textOverride?: string, fromVoice?: boolean) => Promise<void>>(async () => {});
  const startListeningRef = useRef<() => void>(() => {});

  sessionRef.current = session;
  profileRef.current = profile;
  inputRef.current = input;
  callTranscriptRef.current = callTranscript;
  isSendingRef.current = sending;
  isListeningRef.current = isListening;

  const handsFreeEnabled = profile.handsFreeMode === true;

  const tutorGender: 'female' | 'male' =
    tutor.id === 'aarav' || tutor.id === 'kabir' ? 'male' : 'female';

  const clearVoiceTimers = () => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session.messages.length, sending]);

  const scheduleAutoListenIfReady = () => {
    if (manualStopRef.current) return;
    if (profileRef.current.handsFreeMode !== true) return;
    const shouldReopen = sessionRef.current.mode === 'call' || lastTurnWasVoiceRef.current;
    if (!shouldReopen) return;
    if (!isSpeechRecognitionSupported()) return;
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
    }
    autoListenTimerRef.current = window.setTimeout(() => {
      autoListenTimerRef.current = null;
      if (manualStopRef.current || isSendingRef.current || isListeningRef.current) return;
      startListeningRef.current();
    }, 450);
  };

  // Automatically speak the tutor's opening Hindi line when launching a session
  useEffect(() => {
    if (hasAutoSpokenInitRef.current === session.id) return;
    if (!profile.autoPlayAudio && session.mode !== 'call') return;
    const firstMsg = session.messages[0];
    if (session.messages.length === 1 && firstMsg?.role === 'assistant') {
      hasAutoSpokenInitRef.current = session.id;
      manualStopRef.current = false;
      const timer = window.setTimeout(() => {
        setSpeakingMsgId(firstMsg.id);
        speakHindi(firstMsg.content, {
          rate: Math.max(0.7, profile.speechRate + tutor.voiceRateOffset),
          pitch: tutor.voicePitch,
          preferredVoiceName: profile.preferredVoiceName,
          gender: tutorGender,
          onStart: () => setAutoplayBlocked(false),
          onEnd: () => {
            setSpeakingMsgId(null);
            if (sessionRef.current.mode === 'call') {
              scheduleAutoListenIfReady();
            }
          },
          onBlocked: () => {
            setSpeakingMsgId(null);
            setAutoplayBlocked(true);
          },
          onError: () => setSpeakingMsgId(null),
        });
      }, 180);
      return () => window.clearTimeout(timer);
    }
  }, [
    session.id,
    session.messages,
    session.mode,
    profile.autoPlayAudio,
    profile.speechRate,
    profile.preferredVoiceName,
    tutor.voiceRateOffset,
    tutor.voicePitch,
    tutorGender,
  ]);

  useEffect(() => {
    return () => {
      clearVoiceTimers();
      manualStopRef.current = true;
      recognitionRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const persistMessages = (
    messages: ChatMessage[],
    extra?: Partial<ChatSession>
  ) => {
    const elapsed = Math.round((Date.now() - sessionStartRef.current) / 1000);
    const userWords = messages
      .filter((m) => m.role === 'user')
      .reduce((sum, m) => sum + m.content.trim().split(/\s+/).filter(Boolean).length, 0);
    const next: ChatSession = {
      ...sessionRef.current,
      messages,
      updatedAt: new Date().toISOString(),
      durationSeconds: Math.max(sessionRef.current.durationSeconds, elapsed),
      wordsPracticed: userWords,
      ...extra,
    };
    onUpdateSession(next);
    return next;
  };

  const handlePlayAudio = (msgId: string, text: string, autoContinueAfter = false) => {
    if (speakingMsgId === msgId && !autoContinueAfter) {
      manualStopRef.current = true;
      clearVoiceTimers();
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    unlockSpeechSynthesis();
    manualStopRef.current = false;
    setAutoplayBlocked(false);
    setSpeakingMsgId(msgId);
    speakHindi(text, {
      rate: Math.max(0.7, profileRef.current.speechRate + tutor.voiceRateOffset),
      pitch: tutor.voicePitch,
      preferredVoiceName: profileRef.current.preferredVoiceName,
      gender: tutorGender,
      onStart: () => setAutoplayBlocked(false),
      onEnd: () => {
        setSpeakingMsgId(null);
        if (autoContinueAfter) {
          scheduleAutoListenIfReady();
        }
      },
      onBlocked: () => {
        setSpeakingMsgId(null);
        setAutoplayBlocked(true);
      },
      onError: () => setSpeakingMsgId(null),
    });
  };

  const requestCorrection = async (msgId: string, userText: string, currentMessages: ChatMessage[]) => {
    const markLoading = currentMessages.map((m) =>
      m.id === msgId ? { ...m, correctionLoading: true } : m
    );
    persistMessages(markLoading);

    try {
      const res = await fetch('/api/kaggle/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tunnelUrl: tunnel.url,
          model: tunnel.model,
          apiFormat: tunnel.apiFormat,
          task: 'correct',
          text: userText,
          context: `${topic.title} (${topic.titleHindi}) — ${topic.scenarioPrompt}`,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.data) {
        const updated = sessionRef.current.messages.map((m) =>
          m.id === msgId
            ? { ...m, correction: data.data as GrammarCorrection, correctionLoading: false }
            : m
        );
        persistMessages(updated);
      } else {
        const updated = sessionRef.current.messages.map((m) =>
          m.id === msgId ? { ...m, correctionLoading: false } : m
        );
        persistMessages(updated);
      }
    } catch {
      const updated = sessionRef.current.messages.map((m) =>
        m.id === msgId ? { ...m, correctionLoading: false } : m
      );
      persistMessages(updated);
    }
  };

  const advanceToStructuredQuestion = (targetIdx: number, speakNow = true) => {
    if (!structuredQuestions) return;
    const clampedIdx = Math.max(0, Math.min(structuredQuestions.length - 1, targetIdx));
    const q = structuredQuestions[clampedIdx];
    const now = Date.now();
    const qMsg: ChatMessage = {
      id: `sq_${clampedIdx}_${now}`,
      role: 'assistant',
      content: q.hindi,
      translation: q.english,
      timestamp: new Date(now).toISOString(),
    };
    const nextMsgs = [...sessionRef.current.messages, qMsg];
    persistMessages(nextMsgs);
    setReplyIntent('grade');
    if (speakNow && (profileRef.current.autoPlayAudio || sessionRef.current.mode === 'call')) {
      handlePlayAudio(qMsg.id, qMsg.content, sessionRef.current.mode === 'call');
    }
  };

  const sendMessage = async (textOverride?: string, fromVoice = false) => {
    const content = (textOverride ?? input).trim();
    if (!content || isSendingRef.current) return;

    unlockSpeechSynthesis();
    clearVoiceTimers();
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      setIsListening(false);
    }
    lastTurnWasVoiceRef.current = fromVoice;
    manualStopRef.current = false;
    setAutoplayBlocked(false);
    setErrorBanner('');
    setInput('');
    setCallTranscript('');
    liveTranscriptRef.current = '';
    speechBaseTextRef.current = '';

    // In structured test/drill mode, let the app control moving to the next question
    const navIntent = structuredQuestions
      ? detectNextQuestionIntent(content)
      : { wantsNext: false, answerWithoutCommand: content };

    if (structuredQuestions && navIntent.wantsNext && !navIntent.answerWithoutCommand) {
      const userMsg: ChatMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        content,
        timestamp: new Date().toISOString(),
      };
      persistMessages([...sessionRef.current.messages, userMsg]);
      if (hasNextQuestion) {
        advanceToStructuredQuestion(currentQuestionIndex + 1, true);
      } else {
        void handleGenerateReport();
      }
      return;
    }

    const effectiveAnswer = navIntent.answerWithoutCommand || content;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };

    const withUser = [...sessionRef.current.messages, userMsg];
    persistMessages(withUser);
    setSending(true);
    isSendingRef.current = true;

    try {
      // Structured Test / Drill: Gemma ONLY grades & responds warmly without inventing questions
      if (structuredQuestions && activeStructuredQuestion && replyIntent === 'grade') {
        const res = await fetch('/api/kaggle/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tunnelUrl: tunnel.url,
            model: tunnel.model,
            apiFormat: tunnel.apiFormat,
            task: 'grade',
            text: effectiveAnswer,
            context: `${topic.title} (${topic.titleHindi}) — ${topic.category}`,
            questionHindi: activeStructuredQuestion.hindi,
            questionEnglish: activeStructuredQuestion.english,
            focusSkill: activeStructuredQuestion.focusSkill,
            targetHint: activeStructuredQuestion.targetHint,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          setErrorBanner(
            data.error ||
              `Could not reach your tunnel (${tunnel.model}) to grade your answer. Check Tunnel Settings.`
          );
          return;
        }

        const graded = data?.data as (GrammarCorrection & { replyHindi?: string }) | null;
        if (graded) {
          const correctionPayload: GrammarCorrection = {
            hasError: Boolean(graded.hasError),
            corrected: graded.corrected || effectiveAnswer,
            romanized: graded.romanized || '',
            englishMeaning: graded.englishMeaning || '',
            explanation: graded.explanation || 'Answer evaluated.',
            grammarTag: graded.grammarTag || (graded.hasError ? 'Grammar Fix' : 'Natural!'),
            score: typeof graded.score === 'number' ? graded.score : graded.hasError ? 3 : 5,
            verdict: graded.verdict || (graded.hasError ? 'Developing' : 'Strong B1/B2'),
            onTopic: typeof graded.onTopic === 'boolean' ? graded.onTopic : true,
            focusChecks: Array.isArray(graded.focusChecks) ? graded.focusChecks : [],
          };

          const replyText =
            (typeof graded.replyHindi === 'string' && graded.replyHindi.trim()) ||
            'अच्छा प्रयास है! मैंने आपका उत्तर जाँच लिया है।';

          const assistantMsg: ChatMessage = {
            id: `a_${Date.now()}`,
            role: 'assistant',
            content: replyText,
            thinking: data.thinking || undefined,
            timestamp: new Date().toISOString(),
          };

          const withGraded = sessionRef.current.messages.map((m) =>
            m.id === userMsg.id ? { ...m, correction: correctionPayload, correctionLoading: false } : m
          );
          persistMessages([...withGraded, assistantMsg]);

          if (navIntent.wantsNext && hasNextQuestion) {
            advanceToStructuredQuestion(currentQuestionIndex + 1, true);
          } else if (profileRef.current.autoPlayAudio || sessionRef.current.mode === 'call') {
            handlePlayAudio(assistantMsg.id, assistantMsg.content, true);
          } else if (fromVoice) {
            scheduleAutoListenIfReady();
          }
          return;
        }
        // Fallback if model did not return valid JSON: fall through to locked chat reply below
      }

      const userTurnCount = withUser.filter((m) => m.role === 'user').length;
      const isFinalTurn = !activeStructuredQuestion && !bonusChatUnlocked && userTurnCount >= targetTurns;

      const systemPrompt = buildSystemPrompt({
        tutor,
        topic,
        profile: profileRef.current,
        mode: sessionRef.current.mode,
        activeStructuredQuestion,
        turnNumber: userTurnCount,
        targetTurns,
        isFinalTurn,
      });

      const lastGradedMsg = [...sessionRef.current.messages]
        .reverse()
        .find((m) => m.role === 'user' && m.correction && typeof m.correction.score === 'number');
      const lastGradedSummary = lastGradedMsg?.correction
        ? `Student's previous graded answer: "${lastGradedMsg.content}" | Score: ${lastGradedMsg.correction.score}/5 | Fixed version: "${lastGradedMsg.correction.corrected}"${
            lastGradedMsg.correction.focusChecks?.length
              ? ` | Exact errors: ${lastGradedMsg.correction.focusChecks
                  .map((fc) => `"${fc.original}" -> "${fc.better}" (${fc.reason})`)
                  .join('; ')}`
              : ''
          }`
        : undefined;

      const topicAnchor = buildTopicAnchor({
        topic,
        mode: sessionRef.current.mode,
        userTurnCount,
        activeStructuredQuestion,
        lastGradedSummary,
        targetTurns,
        isFinalTurn,
      });

      // Extract distinctive Devanagari keywords from the active topic for the server's self-correction watchdog
      const topicKeywords = Array.from(
        new Set(
          [
            topic.titleHindi,
            topic.openingMessageHindi,
            ...(topic.keyVocab || []).map((kv) => kv.hindi),
          ]
            .join(' ')
            .replace(/[.,?!।—"'()[\]:;…]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 2 && /[\u0900-\u097F]/.test(w))
        )
      ).slice(0, 32);

      // Keep assistant history clean of English "Teaching tip:" blocks so the model stays in-character on topic.
      // When inside a structured quiz/exam/drill, scope history to the ACTIVE question so Gemma never confuses older questions!
      let historySource = withUser;
      if (activeStructuredQuestion) {
        const sqPrefix = `sq_${currentQuestionIndex}_`;
        let startIdx = -1;
        for (let i = withUser.length - 1; i >= 0; i--) {
          if (withUser[i].id.startsWith(sqPrefix)) {
            startIdx = i;
            break;
          }
        }
        if (startIdx >= 0) {
          historySource = withUser.slice(startIdx);
        }
      }

      const cleanedMessages = historySource.map((m) => {
        if (m.role === 'assistant') {
          const tipSplit = m.content.search(/\n?\s*teaching tip\s*:/i);
          return {
            role: m.role,
            content: tipSplit !== -1 ? m.content.slice(0, tipSplit).trim() : m.content,
          };
        }
        return { role: m.role, content: m.content };
      });

      const res = await fetch('/api/kaggle/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tunnelUrl: tunnel.url,
          model: tunnel.model,
          apiFormat: tunnel.apiFormat,
          temperature: tunnel.temperature,
          maxTokens: tunnel.maxTokens,
          systemPrompt,
          topicAnchor,
          topicTitle: `${topic.title} (${topic.titleHindi})`,
          scenarioPrompt: topic.scenarioPrompt,
          topicKeywords,
          mode: sessionRef.current.mode,
          isFinalTurn,
          isStructuredQuestion: Boolean(activeStructuredQuestion),
          messages: cleanedMessages,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setErrorBanner(
          data.error ||
            `Could not reach your Kaggle Ollama (${tunnel.model}) tunnel. Click Tunnel Settings to paste your latest trycloudflare.com URL.`
        );
        return;
      }

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        thinking: data.thinking || undefined,
        timestamp: new Date().toISOString(),
        latencyMs: data.rawLatencyMs,
        endpointUsed: data.endpointUsed,
      };

      const withReply = [...sessionRef.current.messages, assistantMsg];
      persistMessages(withReply);

      if (navIntent.wantsNext && hasNextQuestion) {
        advanceToStructuredQuestion(currentQuestionIndex + 1, true);
      } else if (isFinalTurn) {
        // Automatically complete the lesson and open the feedback report after the wrap-up line!
        setAutoFinishing(true);
        onMarkTopicCompleted(topic.id);
        if (profileRef.current.autoPlayAudio || sessionRef.current.mode === 'call') {
          handlePlayAudio(assistantMsg.id, assistantMsg.content, false);
        }
        window.setTimeout(() => {
          setAutoFinishing(false);
          void handleGenerateReport();
        }, profileRef.current.autoPlayAudio ? 3200 : 1800);
      } else if (profileRef.current.autoPlayAudio || sessionRef.current.mode === 'call') {
        handlePlayAudio(assistantMsg.id, assistantMsg.content, true);
      } else if (fromVoice) {
        scheduleAutoListenIfReady();
      }

      // Trigger structured correction in Teaching Mode (after main reply so GPU isn't contested)
      if (
        !activeStructuredQuestion &&
        (sessionRef.current.mode === 'teaching' || profileRef.current.correctionMode === 'instant')
      ) {
        void requestCorrection(userMsg.id, userMsg.content, withReply);
      }
    } catch {
      setErrorBanner(
        'Network error reaching your Kaggle tunnel proxy. Verify your Cloudflare URL in Chat Settings.'
      );
    } finally {
      setSending(false);
      isSendingRef.current = false;
    }
  };
  sendMessageRef.current = sendMessage;

  const startListeningInternal = () => {
    unlockSpeechSynthesis();
    clearVoiceTimers();
    stopSpeaking();
    setSpeakingMsgId(null);
    manualStopRef.current = false;

    if (!isSpeechRecognitionSupported()) {
      setErrorBanner('Speech recognition requires Chrome, Edge, or Safari.');
      return;
    }

    setErrorBanner('');
    // Preserve any text the user already typed or manually corrected — append new speech after it
    const existingText = (
      sessionRef.current.mode === 'call' ? callTranscriptRef.current : inputRef.current
    ).trim();
    speechBaseTextRef.current = existingText;
    liveTranscriptRef.current = existingText;
    const handle = startHindiListening({
      lang: 'hi-IN',
      onFinal: (finalSegment) => {
        const cleanSegment = finalSegment.trim();
        if (!cleanSegment) return;
        const base = speechBaseTextRef.current.trim();
        const committed = base ? `${base} ${cleanSegment}` : cleanSegment;
        speechBaseTextRef.current = committed;
        liveTranscriptRef.current = committed;
        if (sessionRef.current.mode === 'call') {
          callTranscriptRef.current = committed;
          setCallTranscript(committed);
        } else {
          inputRef.current = committed;
          setInput(committed);
        }
      },
      onInterim: (interimText) => {
        const cleanInterim = interimText.trim();
        const base = speechBaseTextRef.current.trim();
        const displayed = base
          ? cleanInterim
            ? `${base} ${cleanInterim}`
            : base
          : cleanInterim;
        liveTranscriptRef.current = displayed;
        if (sessionRef.current.mode === 'call') {
          callTranscriptRef.current = displayed;
          setCallTranscript(displayed);
        } else {
          inputRef.current = displayed;
          setInput(displayed);
        }
      },
      onEnd: () => {
        setIsListening(false);
        recognitionRef.current = null;
        speechBaseTextRef.current = '';
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
      },
      onError: (msg) => {
        setErrorBanner(msg);
        setIsListening(false);
        recognitionRef.current = null;
        speechBaseTextRef.current = '';
      },
    });
    if (handle) {
      recognitionRef.current = handle;
      setIsListening(true);
    }
  };
  startListeningRef.current = startListeningInternal;

  const toggleListening = (autoSendOnStop = false) => {
    if (isListening) {
      clearVoiceTimers();
      manualStopRef.current = !autoSendOnStop;
      const spoken = (liveTranscriptRef.current || callTranscriptRef.current || inputRef.current).trim();
      liveTranscriptRef.current = '';
      speechBaseTextRef.current = '';
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setIsListening(false);
      if (autoSendOnStop && spoken) {
        void sendMessage(spoken, true);
      }
      return;
    }

    startListeningInternal();
  };

  const handleTranslate = async (msg: ChatMessage) => {
    if (msg.translation) return;
    setTranslatingIds((prev) => ({ ...prev, [msg.id]: true }));
    try {
      const res = await fetch('/api/kaggle/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tunnelUrl: tunnel.url,
          model: tunnel.model,
          apiFormat: tunnel.apiFormat,
          task: 'translate',
          text: msg.content,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.translation) {
        const updated = sessionRef.current.messages.map((m) =>
          m.id === msg.id ? { ...m, translation: data.translation as string } : m
        );
        persistMessages(updated);
      } else {
        setErrorBanner(data?.error || 'Tunnel offline — translation unavailable right now.');
      }
    } catch {
      setErrorBanner('Could not reach Kaggle tunnel for translation.');
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [msg.id]: false }));
    }
  };

  const handleGetHint = async () => {
    if (hintLoading || sending) return;
    setHintLoading(true);
    setErrorBanner('');
    try {
      const lastTutor = [...session.messages].reverse().find((m) => m.role === 'assistant');
      const hintTarget = activeStructuredQuestion
        ? `Fixed question: "${activeStructuredQuestion.hindi}" (${activeStructuredQuestion.english})\nTip: ${activeStructuredQuestion.targetHint}`
        : `Last tutor message: "${lastTutor?.content || topic.openingMessageHindi}"`;
      const res = await fetch('/api/kaggle/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tunnelUrl: tunnel.url,
          model: tunnel.model,
          apiFormat: tunnel.apiFormat,
          temperature: 0.25,
          maxTokens: 160,
          systemPrompt: `Suggest ONE natural B1 Hindi sentence (Devanagari only) that directly answers the ${
            activeStructuredQuestion ? 'fixed test question' : "tutor's last message"
          } on the topic "${topic.title}". Reply with ONLY the Hindi sentence, nothing else.`,
          topicAnchor: `[STRICT TOPIC: "${topic.title}" (${topic.titleHindi}) — ${
            activeStructuredQuestion ? activeStructuredQuestion.hindi : topic.scenarioPrompt
          }]`,
          messages: [
            {
              role: 'user',
              content: `Topic: ${topic.title} (${topic.titleHindi})\n${hintTarget}\nGive me ONE on-topic B1 Hindi reply I can say.`,
            },
          ],
        }),
      });
      const data = await res.json();
      if (res.ok && data?.reply) {
        setInput(data.reply.replace(/^["']|["']$/g, '').trim());
      } else {
        // Quick useful B1 starter if tunnel is busy
        setInput(
          topic.keyVocab[0]
            ? `मेरे हिसाब से ${topic.keyVocab[0].hindi} के बारे में `
            : 'मेरे हिसाब से यह बहुत दिलचस्प विषय है, क्योंकि '
        );
      }
    } catch {
      setInput(
        topic.keyVocab[0]
          ? `मेरे हिसाब से ${topic.keyVocab[0].hindi} के बारे में `
          : 'मेरे हिसाब से यह बहुत दिलचस्प विषय है, क्योंकि '
      );
    } finally {
      setHintLoading(false);
    }
  };

  const handleGenerateReport = async () => {
    setReportLoading(true);
    setShowReportModal(true);
    setErrorBanner('');
    const transcript = session.messages
      .map((m) => `${m.role === 'user' ? 'Student' : tutor.name}: ${m.content}`)
      .join('\n');

    try {
      const res = await fetch('/api/kaggle/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tunnelUrl: tunnel.url,
          model: tunnel.model,
          apiFormat: tunnel.apiFormat,
          task: 'report',
          text: transcript,
          context: `${topic.title} (${topic.titleHindi}) — ${topic.category}: ${topic.scenarioPrompt}`,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.data) {
        const report: SessionReport = {
          ...(data.data as Omit<SessionReport, 'generatedAt'>),
          generatedAt: new Date().toISOString(),
        };
        persistMessages(sessionRef.current.messages, { completed: true, report });
        onMarkTopicCompleted(topic.id);
      } else {
        setErrorBanner(
          data?.error || 'Could not generate AI report while tunnel is offline. Session saved!'
        );
        persistMessages(sessionRef.current.messages, { completed: true });
        onMarkTopicCompleted(topic.id);
      }
    } catch {
      setErrorBanner('Tunnel unreachable for feedback report. Session saved to History!');
      persistMessages(sessionRef.current.messages, { completed: true });
      onMarkTopicCompleted(topic.id);
    } finally {
      setReportLoading(false);
    }
  };

  const renderClickableHindi = (text: string, sourceLabel: string) => {
    const tipSplitIdx = text.search(/\n?\s*teaching tip\s*:/i);
    const hindiPart = tipSplitIdx !== -1 ? text.slice(0, tipSplitIdx).trim() : text;
    const tipPart = tipSplitIdx !== -1 ? text.slice(tipSplitIdx).trim() : '';

    return (
      <div className="space-y-2.5">
        <HoverHindiText
          text={hindiPart}
          sourceLabel={sourceLabel}
          tunnel={tunnel}
          vocab={vocab}
          onClickWord={onLookupWord}
          hoverDelayMs={0}
        />
        {tipPart && (
          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-[13px] text-[#78350F] leading-relaxed">
            {tipPart}
          </div>
        )}
      </div>
    );
  };

  const lastAssistantMsg = [...session.messages].reverse().find((m) => m.role === 'assistant');

  return (
    <div className="h-[calc(100vh)] flex flex-col bg-[#FAFAFA]">
      {/* Top Conversation Header */}
      <header className="shrink-0 bg-white border-b border-neutral-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => {
              clearVoiceTimers();
              manualStopRef.current = true;
              stopSpeaking();
              recognitionRef.current?.stop();
              onBack();
            }}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-neutral-600 hover:bg-neutral-100 shrink-0"
            aria-label="Back to topics"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <TutorAvatar tutor={tutor} size="md" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-neutral-900 truncate">{topic.title}</div>
            <div className="text-xs text-neutral-500 truncate">
              {tutor.name} · {topic.category} · {topic.level}{' '}
              <span className="font-semibold text-neutral-700 tabular-nums">
                · {structuredQuestions
                  ? `Q${currentQuestionIndex + 1}/${structuredQuestions.length}`
                  : bonusChatUnlocked
                    ? `Bonus turn ${completedUserTurns}`
                    : `Turn ${Math.min(completedUserTurns, targetTurns)}/${targetTurns}`}
              </span>
            </div>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="hidden md:flex items-center gap-1 bg-neutral-100 p-1 rounded-xl shrink-0">
          {(
            [
              ['chat', 'Chat', MessageSquare],
              ['teaching', 'Teaching', GraduationCap],
              ['call', 'Call', Phone],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              onClick={() => {
                unlockSpeechSynthesis();
                clearVoiceTimers();
                stopSpeaking();
                recognitionRef.current?.stop();
                setIsListening(false);
                setSpeakingMsgId(null);
                onUpdateSession({ ...sessionRef.current, mode: m });
                if (m === 'call') {
                  manualStopRef.current = false;
                  const latestAssistant = [...sessionRef.current.messages]
                    .reverse()
                    .find((msg) => msg.role === 'assistant');
                  if (latestAssistant && sessionRef.current.messages.length > 1) {
                    handlePlayAudio(latestAssistant.id, latestAssistant.content, true);
                  } else if (latestAssistant) {
                    scheduleAutoListenIfReady();
                  }
                } else {
                  manualStopRef.current = true;
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                session.mode === m
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => {
              const next = !profile.autoPlayAudio;
              unlockSpeechSynthesis();
              if (!next) {
                manualStopRef.current = true;
                clearVoiceTimers();
                stopSpeaking();
                setSpeakingMsgId(null);
              }
              onUpdateProfile({
                ...profile,
                autoPlayAudio: next,
              });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
              profile.autoPlayAudio
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-600'
            }`}
            title="Automatically speak every AI reply aloud without clicking Listen"
          >
            {profile.autoPlayAudio ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {profile.autoPlayAudio ? 'Auto-Voice' : 'Muted'}
            </span>
          </button>
          <button
            onClick={() =>
              onUpdateProfile({
                ...profile,
                showTranslationsUnderHindi: !profile.showTranslationsUnderHindi,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
              profile.showTranslationsUnderHindi
                ? 'border-[#E84D3D] bg-[#FFF3F2] text-[#C5392A]'
                : 'border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700'
            }`}
            title="Show or hide full English translations under Hindi messages"
          >
            <Languages className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {profile.showTranslationsUnderHindi ? 'Hide English' : 'Show English'}
            </span>
          </button>
          <button
            onClick={() => setVocabDrawerOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Key Vocab</span>
          </button>
          <button
            onClick={() => {
              onToggleTopicCompleted(topic.id);
              if (!isTopicCompleted) {
                persistMessages(sessionRef.current.messages, { completed: true });
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
              isTopicCompleted
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700'
            }`}
            title={isTopicCompleted ? 'Marked as done (click to undo)' : 'Mark this lesson as done'}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isTopicCompleted ? 'Done' : 'Mark Done'}
            </span>
          </button>
          <button
            onClick={handleGenerateReport}
            disabled={session.messages.length < 2}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 text-xs font-semibold text-white whitespace-nowrap"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Finish &amp; Report</span>
          </button>
          <button
            onClick={onOpenSettings}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
            aria-label="Chat and Tunnel settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Thin lesson progress bar */}
      <div className="shrink-0 h-[3px] w-full bg-neutral-100 overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            isTopicCompleted || autoFinishing ? 'bg-emerald-500' : 'bg-[#E84D3D]'
          }`}
          style={{ width: `${Math.round(progressRatio * 100)}%` }}
        />
      </div>

      {/* Auto-finish banner */}
      {autoFinishing && (
        <div className="shrink-0 bg-emerald-50 border-b border-emerald-200 px-4 sm:px-6 py-2 flex items-center justify-center gap-2 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Lesson complete! Opening your feedback report…</span>
        </div>
      )}

      {/* Subtle browser autoplay unlock strip (only shown if browser blocked initial un-gestured voice) */}
      {autoplayBlocked && lastAssistantMsg && (
        <div className="shrink-0 bg-emerald-50 border-b border-emerald-200 px-4 sm:px-6 py-2 flex items-center justify-center gap-3 text-xs text-emerald-900">
          <span>Your browser paused automatic audio on load.</span>
          <button
            onClick={() => handlePlayAudio(lastAssistantMsg.id, lastAssistantMsg.content, session.mode === 'call')}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Enable Auto-Voice
          </button>
        </div>
      )}

      {/* Error banner */}
      {errorBanner && (
        <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900">
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span className="truncate sm:whitespace-normal">{errorBanner}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onOpenSettings}
              className="font-semibold underline text-amber-950 whitespace-nowrap"
            >
              Edit Tunnel URL
            </button>
            <button onClick={() => setErrorBanner('')} aria-label="Dismiss alert">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content + Optional Vocab Side Drawer */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {session.mode === 'call' ? (
          /* CALL MODE STAGE */
          <div className="flex-1 flex flex-col items-center justify-between p-6 sm:p-10 bg-white overflow-y-auto">
            <div className="flex items-center gap-3 flex-wrap justify-center">
              <div className="text-xs font-medium text-neutral-500">
                {structuredQuestions && activeStructuredQuestion
                  ? `Question ${currentQuestionIndex + 1} of ${structuredQuestions.length} · ${activeStructuredQuestion.focusSkill}`
                  : 'Voice Call · Click any Hindi word below to save it'}
              </div>
              {structuredQuestions && hasNextQuestion && (
                <button
                  type="button"
                  onClick={() => advanceToStructuredQuestion(currentQuestionIndex + 1, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] font-semibold"
                >
                  Next Q
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-col items-center text-center max-w-2xl my-auto py-4">
              <div className="relative">
                <TutorAvatar tutor={tutor} size="xl" />
                {speakingMsgId && (
                  <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E84D3D] text-white shadow">
                    {[0, 1, 2, 3].map((bar) => (
                      <span
                        key={bar}
                        className="w-1 h-3 bg-white rounded-full voice-bar"
                        style={{ animationDelay: `${bar * 0.14}s` }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <h2 className="mt-5 text-xl font-bold text-neutral-900">
                {tutor.name}{' '}
                <span className="font-hindi font-normal text-neutral-500 text-base">
                  {tutor.nameHindi}
                </span>
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                {sending
                  ? `Replying with ${tunnel.model}…`
                  : isListening
                    ? 'Listening… tap the send button when you are ready'
                    : speakingMsgId
                      ? handsFreeEnabled
                        ? 'Speaking… mic will open automatically when finished'
                        : 'Speaking…'
                      : 'Tap the mic to speak, then tap send when you are finished'}
              </p>

              {/* Latest spoken Hindi line */}
              {lastAssistantMsg && (
                <div className="mt-6 w-full bg-[#FAFAFA] border border-neutral-200 rounded-2xl p-5 text-left">
                  {renderClickableHindi(lastAssistantMsg.content, topic.title)}
                  {lastAssistantMsg.translation &&
                    (profile.showTranslationsUnderHindi || revealedTranslations[lastAssistantMsg.id]) && (
                      <p className="text-xs text-neutral-500 mt-2 border-t border-neutral-200 pt-2">
                        {lastAssistantMsg.translation}
                      </p>
                    )}
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      onClick={() => handlePlayAudio(lastAssistantMsg.id, lastAssistantMsg.content)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-[#E84D3D]"
                    >
                      {speakingMsgId === lastAssistantMsg.id ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      {speakingMsgId === lastAssistantMsg.id ? 'Stop' : 'Replay'}
                    </button>
                    <button
                      onClick={() => {
                        if (lastAssistantMsg.translation) {
                          setRevealedTranslations((p) => ({
                            ...p,
                            [lastAssistantMsg.id]: !p[lastAssistantMsg.id],
                          }));
                        } else {
                          setRevealedTranslations((p) => ({ ...p, [lastAssistantMsg.id]: true }));
                          void handleTranslate(lastAssistantMsg);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-[#E84D3D]"
                    >
                      <Languages className="w-3.5 h-3.5" />
                      {lastAssistantMsg.translation &&
                      (profile.showTranslationsUnderHindi || revealedTranslations[lastAssistantMsg.id])
                        ? 'Hide English'
                        : 'Show English'}
                    </button>
                  </div>
                </div>
              )}

              {/* Live mic transcript preview */}
              {(isListening || callTranscript) && (
                <div className="mt-4 w-full px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-sm font-hindi text-blue-950">
                  {callTranscript || 'बोलिए… (Speak in Hindi now)'}
                </div>
              )}
            </div>

            {/* Call Controls */}
            <div className="flex items-center gap-4 pt-4">
              <button
                onClick={() => {
                  stopSpeaking();
                  setSpeakingMsgId(null);
                  toggleListening(true);
                }}
                className={`w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95 ${
                  isListening
                    ? 'bg-[#E84D3D] text-white ring-4 ring-[#FFE0DC]'
                    : 'bg-neutral-900 hover:bg-neutral-800 text-white'
                }`}
                aria-label={isListening ? 'Send spoken message' : 'Start speaking'}
              >
                {isListening ? <Send className="w-6 h-6" /> : <Mic className="w-7 h-7" />}
              </button>
              {isListening && (
                <button
                  onClick={() => {
                    clearVoiceTimers();
                    manualStopRef.current = true;
                    liveTranscriptRef.current = '';
                    recognitionRef.current?.stop();
                    recognitionRef.current = null;
                    setIsListening(false);
                    setCallTranscript('');
                  }}
                  className="px-4 py-3 rounded-full border border-neutral-300 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  Pause Mic
                </button>
              )}
              <button
                onClick={() => {
                  clearVoiceTimers();
                  manualStopRef.current = true;
                  recognitionRef.current?.stop();
                  setIsListening(false);
                  onUpdateSession({ ...sessionRef.current, mode: 'chat' });
                }}
                className="px-4 py-3 rounded-full border border-neutral-300 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Switch to Text
              </button>
            </div>
          </div>
        ) : (
          /* CHAT & TEACHING MODE STREAM */
          <div className="flex-1 flex flex-col min-w-0">
            {/* Pinned Structured Question Card (app-controlled so Gemma only grades & chats) */}
            {structuredQuestions && activeStructuredQuestion && (
              <div className="shrink-0 bg-white border-b border-neutral-200 px-4 sm:px-6 py-3.5">
                <div className="max-w-4xl mx-auto space-y-2">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-[#C5392A] bg-[#FFF3F2] px-2 py-0.5 rounded-md whitespace-nowrap">
                        Question {currentQuestionIndex + 1} of {structuredQuestions.length}
                      </span>
                      <span className="text-[11px] font-medium text-neutral-500 truncate">
                        {activeStructuredQuestion.focusSkill}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handlePlayAudio(
                            `card_q_${currentQuestionIndex}`,
                            activeStructuredQuestion.hindi
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50"
                        title="Hear this question"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Listen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQuestionEnglish((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50"
                      >
                        <Languages className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {showQuestionEnglish ? 'Hide EN' : 'English'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={currentQuestionIndex === 0}
                        onClick={() => advanceToStructuredQuestion(currentQuestionIndex - 1, false)}
                        className="w-7 h-7 rounded-lg border border-neutral-200 flex items-center justify-center text-neutral-600 hover:bg-neutral-50 disabled:opacity-35"
                        title="Previous question"
                        aria-label="Previous question"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      {hasNextQuestion ? (
                        <button
                          type="button"
                          onClick={() => advanceToStructuredQuestion(currentQuestionIndex + 1, true)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-[11px] font-semibold"
                        >
                          Next Q
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleGenerateReport}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#E84D3D] hover:bg-[#D43E2F] text-white text-[11px] font-semibold"
                        >
                          Finish
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Step progress dots */}
                  <div className="flex items-center gap-1.5">
                    {structuredQuestions.map((q, idx) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => advanceToStructuredQuestion(idx, true)}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === currentQuestionIndex
                            ? 'w-7 bg-[#E84D3D]'
                            : idx < currentQuestionIndex
                              ? 'w-4 bg-emerald-500'
                              : 'w-4 bg-neutral-200 hover:bg-neutral-300'
                        }`}
                        title={`Go to Question ${idx + 1}: ${q.focusSkill}`}
                        aria-label={`Go to Question ${idx + 1}`}
                      />
                    ))}
                  </div>

                  <div className="text-[14px] text-neutral-900 leading-snug">
                    <HoverHindiText
                      text={activeStructuredQuestion.hindi}
                      sourceLabel={`${topic.title} — Q${currentQuestionIndex + 1}`}
                      tunnel={tunnel}
                      vocab={vocab}
                      onClickWord={onLookupWord}
                      hoverDelayMs={0}
                    />
                  </div>
                  {(showQuestionEnglish || profile.showTranslationsUnderHindi) && (
                    <p className="text-xs text-neutral-600 leading-relaxed">
                      {activeStructuredQuestion.english}
                    </p>
                  )}
                  <p className="text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/70 rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold">Tip:</span> {activeStructuredQuestion.targetHint}
                  </p>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-5 max-w-4xl w-full mx-auto">
              {/* Quiet scenario briefing strip */}
              {!structuredQuestions && (
                <div className="text-center pb-2">
                  <div className="inline-block px-3.5 py-1.5 rounded-full bg-white border border-neutral-200 text-xs text-neutral-600">
                    {session.mode === 'teaching'
                      ? `Teaching Mode · ${profile.autoPlayAudio ? 'Auto-voice on' : 'Voice muted'} · Hover any Hindi word for its meaning`
                      : `Conversation Mode · ${profile.autoPlayAudio ? 'Auto-voice on' : 'Voice muted'} · Hover any Hindi word for its meaning`}
                  </div>
                </div>
              )}

              {session.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`flex items-end gap-2.5 max-w-[90%] sm:max-w-[78%] ${
                      msg.role === 'user' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    {msg.role === 'assistant' && <TutorAvatar tutor={tutor} size="sm" />}
                    <div
                      className={`rounded-2xl px-4 py-3 ${
                        msg.role === 'user'
                          ? 'bg-[#1F2937] text-white'
                          : 'bg-white border border-neutral-200 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                      }`}
                    >
                      {msg.role === 'assistant' ? (
                        renderClickableHindi(msg.content, topic.title)
                      ) : (
                        <div className="font-hindi text-[15px] leading-relaxed">{msg.content}</div>
                      )}

                      {msg.translation &&
                        (profile.showTranslationsUnderHindi || revealedTranslations[msg.id]) && (
                          <div
                            className={`mt-2 pt-2 border-t text-xs leading-relaxed ${
                              msg.role === 'user'
                                ? 'border-white/15 text-neutral-300'
                                : 'border-neutral-100 text-neutral-500'
                            }`}
                          >
                            {msg.translation}
                          </div>
                        )}
                    </div>
                  </div>

                  {/* Message action row */}
                  {msg.role === 'assistant' && (
                    <div className="mt-1.5 ml-10 flex items-center flex-wrap gap-3 text-[12px] text-neutral-500">
                      <button
                        onClick={() => handlePlayAudio(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 hover:text-[#E84D3D] transition-colors"
                      >
                        {speakingMsgId === msg.id ? (
                          <Square className="w-3.5 h-3.5 fill-current text-[#E84D3D]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>{speakingMsgId === msg.id ? 'Stop' : 'Listen'}</span>
                      </button>
                      <button
                        onClick={() => {
                          if (msg.translation) {
                            setRevealedTranslations((p) => ({
                              ...p,
                              [msg.id]: !(profile.showTranslationsUnderHindi ? p[msg.id] !== false : p[msg.id]),
                            }));
                            if (profile.showTranslationsUnderHindi) {
                              onUpdateProfile({ ...profile, showTranslationsUnderHindi: false });
                            }
                          } else {
                            setRevealedTranslations((p) => ({ ...p, [msg.id]: true }));
                            void handleTranslate(msg);
                          }
                        }}
                        disabled={translatingIds[msg.id]}
                        className="inline-flex items-center gap-1 hover:text-[#E84D3D] transition-colors"
                      >
                        {translatingIds[msg.id] ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Languages className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {msg.translation &&
                          (profile.showTranslationsUnderHindi || revealedTranslations[msg.id])
                            ? 'Hide English'
                            : 'Show English'}
                        </span>
                      </button>
                      {profile.showAiThinking && msg.thinking && (
                        <button
                          onClick={() =>
                            setExpandedThinking((p) => ({ ...p, [msg.id]: !p[msg.id] }))
                          }
                          className="inline-flex items-center gap-1 hover:text-neutral-800 transition-colors"
                        >
                          {expandedThinking[msg.id] ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          <span>AI Thought</span>
                        </button>
                      )}
                      {msg.latencyMs && (
                        <span className="text-[11px] text-neutral-400 tabular-nums">
                          {(msg.latencyMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                  )}

                  {/* Collapsible Reasoning Thinking Block */}
                  {profile.showAiThinking && msg.thinking && expandedThinking[msg.id] && (
                    <div className="mt-2 ml-10 max-w-[78%] rounded-xl bg-neutral-100 border border-neutral-200 px-3.5 py-2.5 text-xs text-neutral-600 font-mono whitespace-pre-wrap">
                      {msg.thinking}
                    </div>
                  )}

                  {/* Inline Correction Card for user messages */}
                  {msg.role === 'user' && msg.correctionLoading && (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-neutral-500">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Checking Hindi grammar &amp; gender…
                    </div>
                  )}
                  {msg.role === 'user' && msg.correction && (
                    <div
                      className={`mt-2 max-w-[85%] sm:max-w-[74%] rounded-xl px-3.5 py-2.5 text-xs border ${
                        msg.correction.onTopic === false
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : msg.correction.hasError
                            ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 font-semibold">
                          {typeof msg.correction.score === 'number' ? (
                            <Award className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {typeof msg.correction.score === 'number'
                              ? `${msg.correction.score}/5 · ${msg.correction.verdict || 'Graded'}`
                              : msg.correction.grammarTag}
                          </span>
                          {typeof msg.correction.score === 'number' && (
                            <span className="font-normal opacity-80">
                              · {msg.correction.grammarTag}
                            </span>
                          )}
                        </div>
                        {msg.correction.onTopic === false && (
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-100 text-red-800">
                            Off-topic
                          </span>
                        )}
                      </div>
                      {msg.correction.focusChecks && msg.correction.focusChecks.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {msg.correction.focusChecks.map((fc, fcIdx) => (
                            <div
                              key={fcIdx}
                              className="rounded-lg bg-white/75 border border-black/10 px-2.5 py-1.5 text-[11px] leading-snug"
                            >
                              <div className="font-hindi flex items-center gap-1.5 flex-wrap">
                                <span className="line-through text-red-700/80">{fc.original}</span>
                                <span className="text-neutral-400">→</span>
                                <span className="font-semibold text-emerald-800">{fc.better}</span>
                              </div>
                              {fc.reason && (
                                <div className="text-neutral-600 mt-0.5">{fc.reason}</div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {msg.correction.hasError && (
                        <div className="mt-1.5 font-hindi text-sm font-semibold text-neutral-900">
                          {msg.correction.corrected}
                        </div>
                      )}
                      <p className="mt-1 leading-relaxed">{msg.correction.explanation}</p>
                      {structuredQuestions &&
                        hasNextQuestion &&
                        typeof msg.correction.score === 'number' && (
                          <div className="mt-2 pt-2 border-t border-black/5 flex items-center justify-between gap-2">
                            <span className="text-[11px] opacity-75">
                              Ready to continue or reply to keep chatting?
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                advanceToStructuredQuestion(currentQuestionIndex + 1, true)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-900 hover:text-[#E84D3D] whitespace-nowrap"
                            >
                              Next Question
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="flex items-center gap-2.5">
                  <TutorAvatar tutor={tutor} size="sm" />
                  <div className="bg-white border border-neutral-200 rounded-2xl px-4 py-3 text-xs text-neutral-500 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E84D3D]" />
                    {tutor.name} is replying via {tunnel.model}…
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Composer Bar */}
            <div className="shrink-0 bg-white border-t border-neutral-200 px-4 sm:px-6 py-3">
              <div className="max-w-4xl mx-auto flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
                  <div className="flex items-center gap-2">
                    {structuredQuestions && (
                      <div className="inline-flex items-center bg-neutral-100 p-0.5 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setReplyIntent('grade')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            replyIntent === 'grade'
                              ? 'bg-white text-neutral-900 shadow-sm'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          Grade Answer
                        </button>
                        <button
                          type="button"
                          onClick={() => setReplyIntent('chat')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            replyIntent === 'chat'
                              ? 'bg-white text-neutral-900 shadow-sm'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          Chat / Ask Tutor
                        </button>
                      </div>
                    )}
                    <button
                      onClick={handleGetHint}
                      disabled={hintLoading || sending}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 transition-colors"
                    >
                      {hintLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                      )}
                      <span>Stuck? Suggest a reply</span>
                    </button>
                    {input.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          recognitionRef.current?.discardInFlight();
                          inputRef.current = '';
                          speechBaseTextRef.current = '';
                          liveTranscriptRef.current = '';
                          setInput('');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 transition-colors"
                        title="Clear message box"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>
                  <div className="md:hidden flex items-center gap-1">
                    {(['chat', 'teaching', 'call'] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => onUpdateSession({ ...sessionRef.current, mode: m })}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold capitalize ${
                          session.mode === m
                            ? 'bg-neutral-900 text-white'
                            : 'text-neutral-500 bg-neutral-100'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage();
                  }}
                  className="flex items-end gap-2"
                >
                  <button
                    type="button"
                    onClick={() => toggleListening(false)}
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isListening
                        ? 'bg-[#E84D3D] text-white'
                        : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700'
                    }`}
                    aria-label={isListening ? 'Stop voice input' : 'Speak in Hindi'}
                  >
                    {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>
                  <textarea
                    rows={1}
                    value={input}
                    onChange={(e) => {
                      const edited = e.target.value;
                      // User manual edits always win — discard any in-flight speech result so old misheard words never revert
                      if (recognitionRef.current) {
                        recognitionRef.current.discardInFlight();
                      }
                      inputRef.current = edited;
                      speechBaseTextRef.current = edited;
                      liveTranscriptRef.current = edited;
                      setInput(edited);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendMessage();
                      }
                    }}
                    placeholder={
                      isListening
                        ? 'Listening in Hindi… click Send when ready'
                        : structuredQuestions && replyIntent === 'grade'
                          ? `Answer Question ${currentQuestionIndex + 1} in Hindi (Gemma will grade it)…`
                          : structuredQuestions
                            ? 'Ask a doubt or chat with the tutor about this question…'
                            : 'Speak with the mic or type in Hindi / Hinglish, then click Send…'
                    }
                    className="flex-1 min-w-0 resize-none px-4 py-3 rounded-xl border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E84D3D] text-sm font-hindi leading-snug max-h-32"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || sending}
                    className="w-11 h-11 rounded-xl bg-[#E84D3D] hover:bg-[#D43E2F] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Right Key Vocab Drawer */}
        {vocabDrawerOpen && (
          <aside className="w-72 border-l border-neutral-200 bg-white overflow-y-auto p-4 shrink-0 hidden sm:block">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-neutral-900">Topic Vocabulary</h3>
              <button
                onClick={() => setVocabDrawerOpen(false)}
                className="text-neutral-400 hover:text-neutral-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-500 mb-3">
              Try weaving these B1 phrases into your answers. Click any phrase to insert or hear it.
            </p>
            {topic.keyVocab.length === 0 ? (
              <p className="text-xs text-neutral-400">
                Click any Hindi word in the chat to look it up and save to flashcards!
              </p>
            ) : (
              <div className="space-y-2.5">
                {topic.keyVocab.map((v, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => setInput((prev) => (prev ? `${prev} ${v.hindi}` : v.hindi))}
                        className="font-hindi text-[15px] font-semibold text-neutral-900 hover:text-[#E84D3D] text-left"
                      >
                        {v.hindi}
                      </button>
                      <button
                        onClick={() => speakHindi(v.hindi, { rate: profile.speechRate })}
                        className="text-neutral-500 hover:text-[#E84D3D]"
                        aria-label={`Hear ${v.hindi}`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[11px] text-neutral-500">{v.romanized}</div>
                    <div className="text-xs text-neutral-700">{v.english}</div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Post-Chat Feedback Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#E84D3D]" />
                <h3 className="text-lg font-bold text-neutral-900">Hindi Feedback Report (B1 → B2)</h3>
              </div>
              <button
                onClick={() => setShowReportModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {reportLoading ? (
                <div className="py-12 flex flex-col items-center gap-3 text-sm text-neutral-600">
                  <Loader2 className="w-6 h-6 animate-spin text-[#E84D3D]" />
                  <span>Evaluating your Hindi transcript with {tunnel.model}…</span>
                </div>
              ) : session.report ? (
                <>
                  <div className="p-4 rounded-2xl bg-[#FFF3F2] border border-[#FECACA]">
                    <div className="text-xs font-semibold text-[#C5392A]">
                      Level Check: {session.report.b1LevelCheck}
                    </div>
                    <p className="text-sm text-neutral-800 mt-1 leading-relaxed">
                      {session.report.overallSummary}
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-emerald-700 mb-2">Strengths</h4>
                      <ul className="space-y-1.5 text-xs text-neutral-700">
                        {session.report.strengths.map((s, i) => (
                          <li key={i} className="leading-relaxed">• {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-amber-700 mb-2">Focus Areas</h4>
                      <ul className="space-y-1.5 text-xs text-neutral-700">
                        {session.report.focusAreas.map((f, i) => (
                          <li key={i} className="leading-relaxed">• {f}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {session.report.keyMistakes?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-neutral-800 mb-2">Key Fixes</h4>
                      <div className="space-y-2">
                        {session.report.keyMistakes.map((km, i) => (
                          <div
                            key={i}
                            className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs"
                          >
                            <div className="text-neutral-500 line-through font-hindi">
                              {km.original}
                            </div>
                            <div className="text-emerald-700 font-semibold font-hindi mt-0.5">
                              {km.better}
                            </div>
                            <div className="text-neutral-600 mt-1">{km.why}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-6 text-center space-y-2">
                  <p className="text-sm font-medium text-neutral-800">
                    Session marked complete and saved to History!
                  </p>
                  <p className="text-xs text-neutral-500">
                    Connect your Kaggle Cloudflare tunnel in settings whenever you’d like {tunnel.model} to generate a detailed B1 report.
                  </p>
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 bg-neutral-50 border-t border-neutral-100 flex justify-end gap-2">
              <button
                onClick={() => {
                  setBonusChatUnlocked(true);
                  setShowReportModal(false);
                }}
                className="px-4 py-2 rounded-xl text-sm font-medium text-neutral-600 hover:bg-neutral-200/70"
              >
                Keep Chatting
              </button>
              <button
                onClick={() => {
                  setShowReportModal(false);
                  onBack();
                }}
                className="px-5 py-2 rounded-xl bg-neutral-900 text-white text-sm font-semibold"
              >
                Back to My Path
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
