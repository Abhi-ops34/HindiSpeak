import type { LearnerProfile, TopicItem, TutorPersona } from '../types';
import type { StructuredQuestion } from '../data/structuredQuestions';

function getScenePhase(params: {
  turnNumber?: number;
  targetTurns?: number;
  isFinalTurn: boolean;
  topicTitle: string;
}): string {
  const { turnNumber, targetTurns, isFinalTurn, topicTitle } = params;
  if (isFinalTurn) {
    return `FINAL WRAP-UP (${turnNumber}/${targetTurns}): React briefly to the student's last message, finish "${topicTitle}" naturally (goodbye/thank you/agreement/conclusion), and ask ZERO questions.`;
  }
  if (!turnNumber || !targetTurns) {
    return `Stay inside "${topicTitle}" and move the conversation one clear step forward.`;
  }
  const ratio = turnNumber / targetTurns;
  if (turnNumber === 1) {
    return `PHASE — OPENING (Turn ${turnNumber}/${targetTurns}): Respond directly to the student's opening answer inside "${topicTitle}" and ask ONE concrete follow-up about the core detail of the scene.`;
  }
  if (ratio < 0.55) {
    return `PHASE — CORE SCENE (Turn ${turnNumber}/${targetTurns}): Push "${topicTitle}" deeper with ONE realistic detail, follow-up option, price/time/reason, or counter-point inside this exact scenario.`;
  }
  if (turnNumber < targetTurns - 1) {
    return `PHASE — COMPLICATION OR SPECIFICS (Turn ${turnNumber}/${targetTurns}): Focus on the specific problem, preference, or decision needed to resolve "${topicTitle}". Do NOT open a brand new topic.`;
  }
  return `PHASE — CLOSING SOON (Turn ${turnNumber}/${targetTurns}, next turn is the finale): Move "${topicTitle}" toward a final choice, agreement, or summary so it wraps up cleanly next turn.`;
}

export function buildSystemPrompt(params: {
  tutor: TutorPersona;
  topic: TopicItem;
  profile: LearnerProfile;
  mode: 'chat' | 'call' | 'teaching';
  activeStructuredQuestion?: StructuredQuestion | null;
  turnNumber?: number;
  targetTurns?: number;
  isFinalTurn?: boolean;
}): string {
  const {
    tutor,
    topic,
    profile,
    mode,
    activeStructuredQuestion,
    turnNumber,
    targetTurns,
    isFinalTurn = false,
  } = params;
  const isB2Topic = topic.level === 'B2';

  const levelGuide: Record<LearnerProfile['level'], string> = {
    A1: 'Language level: A1 — use 1-2 short, clear everyday Hindi sentences.',
    A2: 'Language level: A2 — use 2 simple everyday Hindi sentences in basic tenses.',
    B1: isB2Topic
      ? 'Language level: B1 stretching toward B2 (Intermediate High) — speak clear, natural Hindi (2 concise sentences) using connectors like हालाँकि, इसके बावजूद, जबकि, मेरे विचार से. No literary jargon.'
      : 'Language level: B1 heading toward B2 — speak clear, natural spoken Hindi (2 concise sentences) with connectors like क्योंकि, इसलिए, हालाँकि, जबकि, मेरे हिसाब से.',
    B2: 'Language level: B2 (Intermediate High) — speak fluent, nuanced Hindi (2-3 concise sentences) with varied tenses, participles (कर / हुए), and logical reasoning.',
  };

  const vocabList =
    topic.keyVocab && topic.keyVocab.length > 0
      ? topic.keyVocab.map((v) => `${v.hindi} (${v.english})`).join(', ')
      : '';

  if (activeStructuredQuestion) {
    return [
      `YOU ARE ${tutor.name}, a sharp, accurate Hindi tutor helping ${profile.name} understand ONE specific test/quiz question.`,
      `LESSON: "${topic.title}" (${topic.titleHindi}) | Level: ${topic.level}`,
      `CURRENT FIXED QUESTION: "${activeStructuredQuestion.hindi}" (${activeStructuredQuestion.english})`,
      `FOCUS SKILL: ${activeStructuredQuestion.focusSkill}`,
      activeStructuredQuestion.targetHint ? `RULE HINT: ${activeStructuredQuestion.targetHint}` : '',
      levelGuide[profile.level],
      `STRICT RULES:`,
      `1. Answer the student's exact message or doubt directly using their actual Hindi words and exact earlier graded answer if shown in memory.`,
      `2. Never invent a new quiz/exam question — the app controls all questions.`,
      `3. Never give vague generic praise ("अच्छा प्रयास है" alone) when the student asked a specific question — explain concretely!`,
      `4. Write in clean Devanagari Hindi (2 concise sentences). If the student wrote in English asking for a grammar explanation, reply clearly in concise English with Hindi examples.`,
      `5. Never output meta-labels like "Tutor:", "Student:", or "Teaching tip:".`,
      profile.customInstructions?.trim() ? `Extra preference: ${profile.customInstructions.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const lengthRule =
    mode === 'call'
      ? 'STRICT LENGTH: 1-2 short natural spoken Devanagari Hindi sentences ONLY.'
      : 'STRICT LENGTH: 2 concise Devanagari Hindi sentences ONLY (never write paragraphs or lists!).';

  const scenePhase = getScenePhase({
    turnNumber,
    targetTurns,
    isFinalTurn,
    topicTitle: topic.title,
  });

  const isQuizOrExam = /test|quiz|exam|drill/i.test(`${topic.title} ${topic.category}`);

  return [
    `YOU ARE ${tutor.name}, strictly locked into ONE Hindi scene/discussion.`,
    `LOCKED SCENE: "${topic.title}" (${topic.titleHindi}) | Category: ${topic.category} | Level: ${topic.level}`,
    `YOUR EXACT CHARACTER & GOAL: ${topic.scenarioPrompt}`,
    vocabList ? `SCENE VOCABULARY (use when natural): ${vocabList}` : '',
    `STUDENT: ${profile.name} (starting B1, aiming for B2 / Intermediate High).`,
    levelGuide[profile.level],
    scenePhase,
    ``,
    `NON-NEGOTIABLE SCRIPT LOCK RULES:`,
    `1. DIRECTLY ANSWER FIRST: Sentence 1 MUST directly react to the exact concrete fact, choice, or question in the student's latest message (forgive small speech-to-text typos by inferring intent from context).`,
    `2. NEVER BREAK CHARACTER OR TOPIC: Do NOT switch to weather, hobbies, favorite food, hometown, happiness, daily life, or random small talk unless that IS "${topic.title}".`,
    !isQuizOrExam
      ? `3. NO FAKE EXAM TALK: This is NOT a test/exam — NEVER say "अगला सवाल", "परीक्षा के नियम", "सही प्रश्न", or act like you are grading them.`
      : `3. STAY ON THIS EXACT DRILL: Never change the subject or invent unrelated questions.`,
    `4. KEEP MEMORY STRICT: Track every name, number, price, complaint, opinion, and detail from the chat history. NEVER contradict earlier facts and NEVER repeat a question you already asked.`,
    isFinalTurn
      ? `5. CLOSE NOW: End "${topic.title}" warmly in 1-2 short sentences ending with "।". ZERO question marks ("?").`
      : `5. EXACTLY ONE ON-TOPIC QUESTION: Sentence 2 MUST end with ONE specific follow-up question directly advancing "${topic.title}". NEVER ask generic "और बताओ?" / "कुछ और?" and NEVER ask 2 questions.`,
    `6. OUTPUT FORMAT: ${lengthRule} Pure Devanagari Hindi only — NO English, NO "Teaching tip:", NO Roman Hindi, NO emojis, NO "Tutor:" / "Student:" labels.`,
    profile.customInstructions?.trim() ? `Extra preference: ${profile.customInstructions.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildTopicAnchor(params: {
  topic: TopicItem;
  mode: 'chat' | 'call' | 'teaching';
  userTurnCount: number;
  activeStructuredQuestion?: StructuredQuestion | null;
  lastGradedSummary?: string;
  targetTurns?: number;
  isFinalTurn?: boolean;
}): string {
  const {
    topic,
    userTurnCount,
    activeStructuredQuestion,
    lastGradedSummary,
    targetTurns,
    isFinalTurn = false,
  } = params;
  if (activeStructuredQuestion) {
    return [
      `Active fixed question: "${activeStructuredQuestion.hindi}" (${activeStructuredQuestion.english}).`,
      `Skill: ${activeStructuredQuestion.focusSkill}.`,
      lastGradedSummary || '',
      `Respond directly to the student's latest message about this exact question. Do not invent a new exam question.`,
    ]
      .filter(Boolean)
      .join(' ');
  }

  const phase = getScenePhase({
    turnNumber: userTurnCount,
    targetTurns,
    isFinalTurn,
    topicTitle: `${topic.title} (${topic.titleHindi})`,
  });

  if (isFinalTurn) {
    return `${phase} Pure Devanagari Hindi only. No English, no labels, NO "?".`;
  }

  const vocabHint =
    topic.keyVocab && topic.keyVocab.length > 0
      ? ` Stay anchored around: ${topic.keyVocab.slice(0, 6).map((v) => v.hindi).join(', ')}.`
      : '';

  return `${phase} Role: ${topic.scenarioPrompt.slice(0, 180)}.${vocabHint} Sentence 1 responds to the student's exact words; Sentence 2 asks ONE specific question inside "${topic.title}". NEVER switch topics, mention exams/rules, or say "और बताओ?". Pure Devanagari Hindi ONLY.`;
}
