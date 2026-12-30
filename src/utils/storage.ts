import type {
  LearnerProfile,
  TunnelConfig,
  VocabItem,
  ChatSession,
  TopicItem,
  SavedStory,
} from '../types';
import { INITIAL_SESSIONS, INITIAL_TOPICS, INITIAL_VOCAB } from '../data/curriculum';

const KEYS = {
  profile: 'vaani_profile_v1',
  tunnel: 'vaani_tunnel_v1',
  vocab: 'vaani_vocab_v1',
  sessions: 'vaani_sessions_v1',
  customTopics: 'vaani_custom_topics_v1',
  completedTopicIds: 'vaani_completed_topics_v1',
  stories: 'vaani_stories_v1',
  selectedTutorId: 'vaani_tutor_v1',
  streak: 'vaani_streak_v1',
};

export const DEFAULT_TUNNEL_URL = 'https://louis-stopping-lou-returns.trycloudflare.com';

export const DEFAULT_PROFILE: LearnerProfile = {
  name: 'Abhi Bhat',
  initials: 'AB',
  translationLanguage: 'English (American)',
  level: 'B1',
  goal: 'Exams / Study',
  frequency: 'Daily (5-7 days/week)',
  sessionLength: '30 mins or more',
  flashcardOrder: 'due-first',
  showTransliteration: true,
  showTranslationsUnderHindi: false,
  autoPlayAudio: true,
  handsFreeMode: false,
  speechRate: 0.94,
  correctionMode: 'teaching',
  showAiThinking: false,
  b1PromptBoost: true,
  customInstructions: '',
};

export const DEFAULT_TUNNEL: TunnelConfig = {
  url: DEFAULT_TUNNEL_URL,
  model: 'gemma2:9b',
  apiFormat: 'auto',
  temperature: 0.25,
  maxTokens: 520,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export const storage = {
  loadProfile: (): LearnerProfile => {
    const saved = readJson<Partial<LearnerProfile>>(KEYS.profile, {});
    const merged = { ...DEFAULT_PROFILE, ...saved };
    if (!localStorage.getItem('vaani_autoplay_v2')) {
      merged.autoPlayAudio = true;
      try {
        localStorage.setItem('vaani_autoplay_v2', '1');
      } catch {
        // Ignore storage write errors
      }
    }
    if (!localStorage.getItem('vaani_handsfree_v1')) {
      merged.autoPlayAudio = true;
      try {
        localStorage.setItem('vaani_handsfree_v1', '1');
      } catch {
        // Ignore storage write errors
      }
    }
    if (!localStorage.getItem('vaani_manual_send_v1')) {
      merged.handsFreeMode = false;
      try {
        localStorage.setItem('vaani_manual_send_v1', '1');
      } catch {
        // Ignore storage write errors
      }
    }
    return merged;
  },
  saveProfile: (profile: LearnerProfile) => writeJson(KEYS.profile, profile),

  loadTunnel: (): TunnelConfig => {
    const saved = readJson<Partial<TunnelConfig>>(KEYS.tunnel, {});
    const merged = { ...DEFAULT_TUNNEL, ...saved };
    if (merged.model === 'deepseek-r1:7b') {
      merged.model = 'gemma2:9b';
    }
    if (!localStorage.getItem('vaani_topic_lock_v1')) {
      if (merged.temperature === 0.55) {
        merged.temperature = 0.35;
      }
      try {
        localStorage.setItem('vaani_topic_lock_v1', '1');
      } catch {
        // Ignore storage write errors
      }
    }
    return merged;
  },
  saveTunnel: (tunnel: TunnelConfig) => writeJson(KEYS.tunnel, tunnel),

  loadVocab: (): VocabItem[] => readJson<VocabItem[]>(KEYS.vocab, INITIAL_VOCAB),
  saveVocab: (vocab: VocabItem[]) => writeJson(KEYS.vocab, vocab),

  loadSessions: (): ChatSession[] => readJson<ChatSession[]>(KEYS.sessions, INITIAL_SESSIONS),
  saveSessions: (sessions: ChatSession[]) => writeJson(KEYS.sessions, sessions),

  loadCustomTopics: (): TopicItem[] => readJson<TopicItem[]>(KEYS.customTopics, []),
  saveCustomTopics: (topics: TopicItem[]) => writeJson(KEYS.customTopics, topics),

  loadCompletedTopicIds: (): string[] => readJson<string[]>(KEYS.completedTopicIds, ['animal-rescue']),
  saveCompletedTopicIds: (ids: string[]) => writeJson(KEYS.completedTopicIds, ids),

  loadStories: (): SavedStory[] => readJson<SavedStory[]>(KEYS.stories, []),
  saveStories: (stories: SavedStory[]) => writeJson(KEYS.stories, stories),

  loadTutorId: (): string => readJson<string>(KEYS.selectedTutorId, 'shreya'),
  saveTutorId: (id: string) => writeJson(KEYS.selectedTutorId, id),

  getAllTopics: (customTopics: TopicItem[]): TopicItem[] => [...INITIAL_TOPICS, ...customTopics],

  reviewVocabCard: (item: VocabItem, quality: 'again' | 'hard' | 'good' | 'easy'): VocabItem => {
    let ease = item.ease || 2.5;
    let interval = item.interval || 1;
    let reps = item.reps || 0;
    let mastered = item.mastered || false;

    if (quality === 'again') {
      reps = 0;
      interval = 0.01; // review again very soon (~15 min)
      ease = Math.max(1.3, ease - 0.2);
      mastered = false;
    } else if (quality === 'hard') {
      reps = Math.max(1, reps);
      interval = Math.max(1, Math.round(interval * 1.2));
      ease = Math.max(1.3, ease - 0.15);
    } else if (quality === 'good') {
      reps += 1;
      interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(interval * ease);
      mastered = interval >= 14;
    } else {
      reps += 1;
      interval = reps === 1 ? 4 : Math.round(interval * ease * 1.3);
      ease += 0.15;
      mastered = interval >= 10;
    }

    const nextDate = new Date(Date.now() + interval * 86400000);
    return {
      ...item,
      ease: Number(ease.toFixed(2)),
      interval,
      reps,
      mastered,
      nextReview: nextDate.toISOString(),
    };
  },
};
