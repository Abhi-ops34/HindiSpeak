import { useState, useMemo } from 'react';
import {
  Settings,
  ChevronDown,
  Play,
  Check,
  Search,
  Plus,
  Phone,
  GraduationCap,
  MessageSquare,
  RotateCcw,
  X,
  Clock,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import type {
  ChatSession,
  SpeakTab,
  TopicCategory,
  TopicItem,
  TutorPersona,
} from '../types';
import { IndiaFlag, TopicIcon, TutorAvatar } from './Icons';

interface SpeakHubProps {
  tutors: TutorPersona[];
  selectedTutor: TutorPersona;
  onSelectTutor: (tutorId: string) => void;
  topics: TopicItem[];
  completedTopicIds: string[];
  sessions: ChatSession[];
  onStartTopic: (topic: TopicItem, mode: 'chat' | 'call' | 'teaching') => void;
  onToggleTopicCompleted: (topicId: string) => void;
  onCreateCustomTopic: (topic: Omit<TopicItem, 'id'>) => void;
  onOpenChatSettings: () => void;
  onOpenSession: (session: ChatSession) => void;
}

const CATEGORIES: Array<'All' | TopicCategory> = [
  'All',
  'Roleplay',
  'Exams & Study',
  'Grammar Practice',
  'My Interests',
  'Debates',
  'Travel & Culture',
  'Everyday Life',
  'Career & Tech',
];

const CATEGORY_COLORS: Record<TopicCategory, { bg: string; text: string }> = {
  'My Interests': { bg: '#F3E8FF', text: '#7E22CE' },
  Roleplay: { bg: '#FEF3C7', text: '#B45309' },
  'Exams & Study': { bg: '#DBEAFE', text: '#1D4ED8' },
  'Grammar Practice': { bg: '#FCE7F3', text: '#BE185D' },
  'Everyday Life': { bg: '#E0F2FE', text: '#0369A1' },
  Debates: { bg: '#FEE2E2', text: '#B91C1C' },
  'Travel & Culture': { bg: '#DCFCE7', text: '#15803D' },
  'Career & Tech': { bg: '#E0E7FF', text: '#4338CA' },
};

export function SpeakHub({
  tutors,
  selectedTutor,
  onSelectTutor,
  topics,
  completedTopicIds,
  sessions,
  onStartTopic,
  onToggleTopicCompleted,
  onCreateCustomTopic,
  onOpenChatSettings,
  onOpenSession,
}: SpeakHubProps) {
  const [tab, setTab] = useState<SpeakTab>('path');
  const [tutorMenuOpen, setTutorMenuOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'All' | TopicCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const pathTopics = useMemo(
    () =>
      topics
        .filter((t) => typeof t.pathOrder === 'number')
        .sort((a, b) => (a.pathOrder ?? 99) - (b.pathOrder ?? 99)),
    [topics]
  );

  const defaultSelectedTopic = useMemo(() => {
    return (
      pathTopics.find((t) => !completedTopicIds.includes(t.id)) ||
      pathTopics[0] ||
      topics[0]
    );
  }, [pathTopics, completedTopicIds, topics]);

  const [focusedTopicId, setFocusedTopicId] = useState<string>(defaultSelectedTopic.id);
  const activeTopic =
    topics.find((t) => t.id === focusedTopicId) || defaultSelectedTopic;

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topics.filter((t) => {
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.titleHindi.includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [topics, categoryFilter, searchQuery]);

  const reviewCorrections = useMemo(() => {
    const items: Array<{
      id: string;
      topicTitle: string;
      original: string;
      corrected: string;
      explanation: string;
      grammarTag: string;
      sessionId: string;
    }> = [];
    for (const s of sessions) {
      for (const m of s.messages) {
        if (m.role === 'user' && m.correction && m.correction.hasError) {
          items.push({
            id: m.id,
            topicTitle: s.topicTitle,
            original: m.content,
            corrected: m.correction.corrected,
            explanation: m.correction.explanation,
            grammarTag: m.correction.grammarTag,
            sessionId: s.id,
          });
        }
      }
    }
    return items;
  }, [sessions]);

  return (
    <div className="relative min-h-full flex flex-col">
      {/* Top Floating Bar matching screenshot */}
      <div className="pt-5 pb-3 px-4 sm:px-8 flex flex-col items-center">
        <div className="relative flex items-center justify-between gap-3 sm:gap-6 px-4 sm:px-5 py-2.5 bg-white border border-neutral-200 rounded-2xl shadow-[0_2px_10px_rgba(0,0,0,0.03)] w-full max-w-[680px]">
          <button
            onClick={onOpenChatSettings}
            className="inline-flex items-center gap-2 text-sm font-medium text-neutral-700 hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-4 h-4 text-neutral-500" />
            <span>Chat Settings</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setTutorMenuOpen((o) => !o)}
              className="inline-flex items-center gap-2.5 px-2 py-1 rounded-xl hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
            >
              <TutorAvatar tutor={selectedTutor} size="sm" />
              <span className="text-sm font-semibold text-neutral-900">{selectedTutor.name}</span>
              <ChevronDown className="w-4 h-4 text-neutral-400" />
            </button>

            {tutorMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setTutorMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute left-1/2 -translate-x-1/2 mt-2 w-80 bg-white rounded-2xl border border-neutral-200 shadow-xl z-30 p-2">
                  <div className="px-3 py-1.5 text-[11px] font-medium text-neutral-500">
                    Choose your Hindi tutor
                  </div>
                  {tutors.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        onSelectTutor(t.id);
                        setTutorMenuOpen(false);
                      }}
                      className={`w-full flex items-start gap-3 p-2.5 rounded-xl text-left transition-colors ${
                        t.id === selectedTutor.id
                          ? 'bg-[#FFF3F2]'
                          : 'hover:bg-neutral-50'
                      }`}
                    >
                      <TutorAvatar tutor={t} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-neutral-900">
                            {t.name}{' '}
                            <span className="font-hindi font-normal text-neutral-500 text-xs">
                              {t.nameHindi}
                            </span>
                          </span>
                          {t.id === selectedTutor.id && (
                            <Check className="w-4 h-4 text-[#E84D3D]" />
                          )}
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          {t.style} · {t.city}
                        </div>
                        <p className="text-xs text-neutral-600 mt-0.5 line-clamp-2">
                          {t.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <IndiaFlag className="w-7 h-5" />
          </div>
        </div>

        {/* Underline Tabs: My Path | Explore | Review */}
        <div className="flex items-center gap-8 mt-4 border-b border-neutral-200 w-full max-w-[680px] justify-center sm:justify-start">
          {(
            [
              ['path', 'My Path'],
              ['explore', `Explore (${topics.length})`],
              ['review', 'Review'],
            ] as Array<[SpeakTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`pb-3 text-[15px] font-semibold transition-colors border-b-2 whitespace-nowrap ${
                tab === id
                  ? 'text-[#E84D3D] border-[#E84D3D]'
                  : 'text-neutral-500 border-transparent hover:text-neutral-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: MY PATH (5-Section, 50-Lesson Winding Path) */}
      {tab === 'path' && (() => {
        const PATH_SECTIONS = [
          {
            id: 'path-sec-1',
            num: 1,
            short: 'Foundation',
            badge: 'Section 1 · Steps 1–10 · B1 Foundation',
            title: 'Core Speaking, Everyday Roleplay & First Tests',
            subtitle: 'Lock in everyday fluency, gender का/की/के, past ने, oblique postpositions, and your first STAMP exam.',
            range: [1, 10] as const,
            accent: 'bg-sky-50 text-sky-900 border-sky-200',
            bar: 'bg-sky-500',
            chipActive: 'bg-sky-600 text-white border-sky-600',
          },
          {
            id: 'path-sec-2',
            num: 2,
            short: 'Core B1',
            badge: 'Section 2 · Steps 11–20 · Core B1 Fluency',
            title: 'Narration, Subjunctives, Daily Problems & Exams',
            subtitle: 'Connect past trips, future goals, wishes, relative clauses (जो...वह), and photo-description exams.',
            range: [11, 20] as const,
            accent: 'bg-emerald-50 text-emerald-900 border-emerald-200',
            bar: 'bg-emerald-500',
            chipActive: 'bg-emerald-600 text-white border-emerald-600',
          },
          {
            id: 'path-sec-3',
            num: 3,
            short: 'B1+ Bridge',
            badge: 'Section 3 · Steps 21–30 · B1+ Bridge & Quiz',
            title: 'Conditionals, Real-World Errands & Checkpoint Quiz',
            subtitle: 'Build speed with अगर...तो, सकना/पाना, banking & hotel roleplays, debates, and a 6-question checkpoint quiz.',
            range: [21, 30] as const,
            accent: 'bg-amber-50 text-amber-900 border-amber-200',
            bar: 'bg-amber-500',
            chipActive: 'bg-amber-600 text-white border-amber-600',
          },
          {
            id: 'path-sec-4',
            num: 4,
            short: 'Int-High',
            badge: 'Section 4 · Steps 31–40 · Intermediate High (B1+ → B2)',
            title: 'Formal Hindi, Causatives, Compound Verbs & Debates',
            subtitle: 'Step above B1 with आप register, करना/करवाना, लेना/देना/जाना, interviews, opinion tests, and a mastery quiz.',
            range: [31, 40] as const,
            accent: 'bg-indigo-50 text-indigo-900 border-indigo-200',
            bar: 'bg-indigo-500',
            chipActive: 'bg-indigo-600 text-white border-indigo-600',
          },
          {
            id: 'path-sec-5',
            num: 5,
            short: 'B2 Mastery',
            badge: 'Section 5 · Steps 41–50 · B2 Mastery & Final Exams',
            title: 'Nuance, High-Stakes Roleplays, Quizzes & Final Exam',
            subtitle: 'Master participles, हालाँकि/इसके बावजूद connectors, crisis handling, live podcast interview, rapid-fire quiz, and the B2 Final Exam.',
            range: [41, 50] as const,
            accent: 'bg-rose-50 text-rose-900 border-rose-200',
            bar: 'bg-rose-500',
            chipActive: 'bg-rose-600 text-white border-rose-600',
          },
        ];

        const sectionCounts = PATH_SECTIONS.map((sec) => {
          const items = pathTopics.filter(
            (t) => (t.pathOrder ?? 0) >= sec.range[0] && (t.pathOrder ?? 0) <= sec.range[1]
          );
          const done = items.filter((t) => completedTopicIds.includes(t.id)).length;
          return { total: items.length || 10, done };
        });

        const totalDone = pathTopics.filter((t) => completedTopicIds.includes(t.id)).length;

        return (
        <div className="flex-1 px-4 pt-5 pb-36 flex flex-col items-center">
          {/* Compact 5-Section Progress & Quick-Jump Bar */}
          <div className="w-full max-w-[680px] mb-6 bg-white border border-neutral-200 rounded-2xl p-3 shadow-[0_2px_8px_rgba(0,0,0,0.02)]">
            <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
              <div className="text-xs font-bold text-neutral-800">
                50-Lesson B1 → B2 Roadmap
              </div>
              <div className="text-xs font-semibold text-neutral-500 tabular-nums">
                {totalDone} / {pathTopics.length} completed
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {PATH_SECTIONS.map((sec, sIdx) => {
                const counts = sectionCounts[sIdx];
                const pct = counts.total > 0 ? Math.round((counts.done / counts.total) * 100) : 0;
                const isDone = counts.done === counts.total && counts.total > 0;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(sec.id);
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`rounded-xl border px-2.5 py-2 text-left transition-colors hover:bg-neutral-50 ${
                      isDone ? 'border-emerald-200 bg-emerald-50/50' : 'border-neutral-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-neutral-800">
                      <span>S{sec.num}</span>
                      <span className="tabular-nums text-[10px] font-semibold text-neutral-500">
                        {counts.done}/{counts.total}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-600 truncate">{sec.short}</div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${isDone ? 'bg-emerald-500' : sec.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative w-full max-w-[620px]">
            {pathTopics.map((topic, index) => {
              const isCompleted = completedTopicIds.includes(topic.id);
              const isFocused = activeTopic?.id === topic.id;
              const isRight = index % 2 === 0;
              const catColor = CATEGORY_COLORS[topic.category];
              const sectionStart = PATH_SECTIONS.find((sec) => sec.range[0] === topic.pathOrder);
              const sectionStartIdx = sectionStart ? PATH_SECTIONS.indexOf(sectionStart) : -1;
              const nextTopic = pathTopics[index + 1];
              const crossesSection =
                nextTopic && PATH_SECTIONS.some((sec) => sec.range[0] === nextTopic.pathOrder);

              return (
                <div key={topic.id} className="relative">
                  {sectionStart && (
                    <div
                      id={sectionStart.id}
                      className={`relative z-10 scroll-mt-6 ${index === 0 ? 'mt-0 mb-8' : 'mt-10 mb-8'} rounded-2xl border px-5 py-3.5 text-center ${sectionStart.accent}`}
                    >
                      <div className="flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-wider opacity-85">
                        <span>{sectionStart.badge}</span>
                      </div>
                      <div className="text-[16px] font-bold mt-0.5 text-neutral-900">
                        {sectionStart.title}
                      </div>
                      <p className="text-xs text-neutral-600 mt-0.5 max-w-[480px] mx-auto">
                        {sectionStart.subtitle}
                      </p>
                      <div className="mt-2.5 max-w-[240px] mx-auto">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-600 mb-1 tabular-nums">
                          <span>Section progress</span>
                          <span>
                            {sectionCounts[sectionStartIdx].done} / {sectionCounts[sectionStartIdx].total}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${sectionStart.bar}`}
                            style={{
                              width: `${
                                sectionCounts[sectionStartIdx].total > 0
                                  ? Math.round(
                                      (sectionCounts[sectionStartIdx].done /
                                        sectionCounts[sectionStartIdx].total) *
                                        100
                                    )
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Winding Dashed Connector Line to next node */}
                  {index < pathTopics.length - 1 && !crossesSection && (
                    <svg
                      viewBox="0 0 400 100"
                      preserveAspectRatio="none"
                      className="hidden sm:block absolute top-[72px] left-1/2 -translate-x-1/2 w-[300px] h-[155px] pointer-events-none z-0"
                      aria-hidden="true"
                    >
                      {isRight ? (
                        <path
                          d="M 295 10 C 260 65, 140 55, 105 95"
                          fill="none"
                          stroke="#CBD5E1"
                          strokeWidth="2.5"
                          strokeDasharray="7 7"
                          strokeLinecap="round"
                        />
                      ) : (
                        <path
                          d="M 105 10 C 140 65, 260 55, 295 95"
                          fill="none"
                          stroke="#CBD5E1"
                          strokeWidth="2.5"
                          strokeDasharray="7 7"
                          strokeLinecap="round"
                        />
                      )}
                    </svg>
                  )}

                  <div
                    className={`relative z-10 flex flex-col items-center sm:w-[240px] mb-10 sm:mb-8 ${
                      isRight ? 'sm:ml-auto sm:mr-6' : 'sm:mr-auto sm:ml-6'
                    }`}
                  >
                    <button
                      onClick={() => setFocusedTopicId(topic.id)}
                      onDoubleClick={() => onStartTopic(topic, 'teaching')}
                      className="group relative flex flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84D3D] rounded-[28px]"
                    >
                      {/* Outer colored frame */}
                      <div
                        className={`relative w-[132px] h-[132px] rounded-[28px] p-2.5 transition-transform duration-200 ${
                          isFocused ? 'scale-105 shadow-lg' : 'group-hover:scale-[1.03]'
                        }`}
                        style={{
                          backgroundColor: isFocused
                            ? '#FDE68A'
                            : topic.ringBg || '#F3F4F6',
                          boxShadow: isFocused
                            ? '0 10px 28px rgba(217, 119, 6, 0.18)'
                            : '0 2px 8px rgba(0, 0, 0, 0.04)',
                        }}
                      >
                        {/* Step Number Badge */}
                        <span
                          className="absolute -top-2 -left-2 min-w-[26px] h-[26px] px-1.5 rounded-full bg-neutral-900 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-[#FAFAFA] shadow-sm tabular-nums"
                          aria-label={`Lesson ${topic.pathOrder}`}
                        >
                          {topic.pathOrder}
                        </span>

                        <div className="w-full h-full rounded-[20px] overflow-hidden bg-white flex items-center justify-center">
                          {topic.imageUrl ? (
                            <img
                              src={topic.imageUrl}
                              alt={topic.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div
                              className="w-full h-full flex flex-col items-center justify-center gap-1.5"
                              style={{ color: topic.accentHex || '#4B5563' }}
                            >
                              <TopicIcon name={topic.iconName} className="w-10 h-10" />
                              <span className="text-[11px] font-semibold opacity-80">
                                {topic.estimatedMinutes}m
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Completed green check badge */}
                        {isCompleted && (
                          <span
                            className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-4 ring-[#FAFAFA] shadow-sm"
                            aria-label="Completed"
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </span>
                        )}
                      </div>

                      <div className="mt-3 text-center max-w-[218px]">
                        <div className="text-[15px] font-semibold text-neutral-900 leading-snug">
                          {topic.title}
                        </div>
                        <div className="mt-1.5 flex items-center justify-center gap-1.5 flex-wrap">
                          <span
                            className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold tracking-wide"
                            style={{ backgroundColor: catColor.bg, color: catColor.text }}
                          >
                            {topic.category}
                          </span>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide ${
                              topic.level === 'B2'
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-neutral-100 text-neutral-600'
                            }`}
                          >
                            {topic.level}
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Jump to Explore CTA at bottom of path */}
            <div className="flex justify-center pt-4">
              <button
                onClick={() => setTab('explore')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-neutral-200 hover:border-neutral-300 text-sm font-semibold text-neutral-800 shadow-sm transition-colors"
              >
                Explore all {topics.length} B1 → B2 topics
                <ArrowRight className="w-4 h-4 text-[#E84D3D]" />
              </button>
            </div>
          </div>

          {/* Floating Dark Action Launcher Dock (matching screenshot bottom bar) */}
          {activeTopic && (
            <div className="fixed bottom-5 left-1/2 lg:left-[calc(50%+120px)] -translate-x-1/2 z-30 w-[calc(100%-32px)] max-w-[540px]">
              <div className="flex items-center gap-3 p-2.5 pr-3 bg-[#2B333D] text-white rounded-full shadow-[0_14px_38px_rgba(0,0,0,0.22)] border border-white/10">
                <button
                  onClick={() => onStartTopic(activeTopic, 'teaching')}
                  className="w-12 h-12 rounded-full bg-[#FBBF24] hover:bg-[#F59E0B] text-neutral-950 flex items-center justify-center shrink-0 transition-transform active:scale-95"
                  aria-label={`Start ${activeTopic.title}`}
                >
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-neutral-300 leading-tight truncate">
                    {typeof activeTopic.pathOrder === 'number' ? `Lesson ${activeTopic.pathOrder} · ` : ''}
                    {activeTopic.category} · {activeTopic.level}
                  </div>
                  <div className="text-[14px] font-semibold text-white truncate">
                    {activeTopic.title}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onToggleTopicCompleted(activeTopic.id)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                      completedTopicIds.includes(activeTopic.id)
                        ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                        : 'bg-white/12 text-neutral-200 hover:bg-white/20'
                    }`}
                    title={
                      completedTopicIds.includes(activeTopic.id)
                        ? 'Marked as done (click to undo)'
                        : 'Mark lesson as done'
                    }
                    aria-label={
                      completedTopicIds.includes(activeTopic.id)
                        ? 'Undo mark as done'
                        : 'Mark lesson as done'
                    }
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onStartTopic(activeTopic, 'call')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/12 hover:bg-white/20 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                    title="Voice Call Mode"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Call</span>
                  </button>
                  <button
                    onClick={() => onStartTopic(activeTopic, 'teaching')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#E84D3D] hover:bg-[#D43E2F] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                    title="Teaching Mode with Hindi coaching tips"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Teach</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        );
      })()}

      {/* TAB 2: EXPLORE (All 24+ Hindi B1 Topics + Custom Topic Creator) */}
      {tab === 'explore' && (
        <div className="flex-1 px-4 sm:px-8 pt-6 pb-16 max-w-6xl w-full mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-neutral-900">Explore Hindi B1 → B2 Topics</h1>
              <p className="text-sm text-neutral-500 mt-0.5">
                {topics.length} real-life roleplays, structured exams, grammar drills, and debates from B1 to Intermediate High (B2)
              </p>
            </div>
            <button
              onClick={() => setCustomModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E84D3D] hover:bg-[#D43E2F] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Create Custom Topic
            </button>
          </div>

          {/* Search + Category Filter Tabs */}
          <div className="flex flex-col gap-3">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search topics in English or Hindi…"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    categoryFilter === cat
                      ? 'bg-neutral-900 text-white'
                      : 'bg-white border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Topic Grid */}
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredTopics.map((topic) => {
              const completed = completedTopicIds.includes(topic.id);
              const catColor = CATEGORY_COLORS[topic.category];
              return (
                <div
                  key={topic.id}
                  className="bg-white rounded-2xl border border-neutral-200 p-4 flex flex-col justify-between hover:border-neutral-300 transition-colors"
                >
                  <div>
                    <div className="flex items-start gap-3.5">
                      <div
                        className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center"
                        style={{
                          backgroundColor: topic.ringBg || catColor.bg,
                          color: topic.accentHex || catColor.text,
                        }}
                      >
                        {topic.imageUrl ? (
                          <img
                            src={topic.imageUrl}
                            alt={topic.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <TopicIcon name={topic.iconName} className="w-7 h-7" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-500">
                          <span style={{ color: catColor.text }}>{topic.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{topic.level}</span>
                          {completed && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-600 font-semibold">Done</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-[15px] font-bold text-neutral-900 leading-snug mt-0.5">
                          {topic.title}
                        </h3>
                        <div className="text-xs font-hindi text-neutral-500 mt-0.5">
                          {topic.titleHindi}
                        </div>
                      </div>
                    </div>
                    <p className="text-[13px] text-neutral-600 mt-3 leading-relaxed">
                      {topic.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-neutral-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs text-neutral-500 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {topic.estimatedMinutes} min
                      </span>
                      <button
                        onClick={() => onToggleTopicCompleted(topic.id)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          completed
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800'
                        }`}
                        title={completed ? 'Click to undo done' : 'Mark this lesson as done'}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {completed ? 'Done' : 'Mark done'}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onStartTopic(topic, 'call')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-neutral-700 transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Call
                      </button>
                      <button
                        onClick={() => onStartTopic(topic, 'chat')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-neutral-700 transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Chat
                      </button>
                      <button
                        onClick={() => onStartTopic(topic, 'teaching')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E84D3D] hover:bg-[#D43E2F] text-xs font-semibold text-white transition-colors"
                      >
                        Teach
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {filteredTopics.length === 0 && (
            <div className="text-center py-12 bg-white rounded-2xl border border-neutral-200">
              <p className="text-sm text-neutral-600">No topics matched your search.</p>
              <button
                onClick={() => {
                  setCategoryFilter('All');
                  setSearchQuery('');
                }}
                className="mt-3 text-sm font-semibold text-[#E84D3D] hover:underline"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REVIEW (Saved Corrections + Recent Reports) */}
      {tab === 'review' && (
        <div className="flex-1 px-4 sm:px-8 pt-6 pb-16 max-w-5xl w-full mx-auto space-y-8">
          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-neutral-900">Your Feedback &amp; Corrections</h2>
              <p className="text-sm text-neutral-500 mt-0.5">
                Mistakes caught during Teaching Mode and post-chat reviews so you don’t repeat them on exams
              </p>
            </div>

            {reviewCorrections.length === 0 ? (
              <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center">
                <RotateCcw className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-neutral-800">No corrections logged yet</p>
                <p className="text-xs text-neutral-500 mt-1">
                  Start any conversation in Teaching Mode and your grammar &amp; gender notes will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {reviewCorrections.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-neutral-200 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-neutral-500">
                      <span>{item.grammarTag} · {item.topicTitle}</span>
                    </div>
                    <div className="text-sm text-neutral-500 line-through font-hindi">
                      {item.original}
                    </div>
                    <div className="text-base font-semibold text-emerald-700 font-hindi">
                      {item.corrected}
                    </div>
                    <p className="text-xs text-neutral-600">{item.explanation}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-bold text-neutral-900">Recent Session Reports</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {sessions.slice(0, 6).map((s) => (
                <button
                  key={s.id}
                  onClick={() => onOpenSession(s)}
                  className="bg-white rounded-2xl border border-neutral-200 hover:border-neutral-300 p-4 text-left transition-colors"
                >
                  <div className="text-xs text-neutral-500">
                    {s.topicCategory} · {s.mode} · {Math.max(1, Math.round(s.durationSeconds / 60))} min
                  </div>
                  <div className="text-[15px] font-bold text-neutral-900 mt-1">{s.topicTitle}</div>
                  {s.report ? (
                    <p className="text-xs text-neutral-600 mt-2 line-clamp-2">
                      {s.report.b1LevelCheck}: {s.report.overallSummary}
                    </p>
                  ) : (
                    <p className="text-xs text-neutral-500 mt-2">
                      {s.messages.length} messages · Resume or generate feedback report
                    </p>
                  )}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Custom Topic Modal */}
      {customModalOpen && (
        <CustomTopicModal
          onClose={() => setCustomModalOpen(false)}
          onCreate={(topic) => {
            onCreateCustomTopic(topic);
            setCustomModalOpen(false);
            setTab('explore');
          }}
        />
      )}
    </div>
  );
}

function CustomTopicModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (topic: Omit<TopicItem, 'id'>) => void;
}) {
  const [title, setTitle] = useState('');
  const [titleHindi, setTitleHindi] = useState('');
  const [category, setCategory] = useState<TopicCategory>('Roleplay');
  const [description, setDescription] = useState('');
  const [openingHindi, setOpeningHindi] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate({
      title: title.trim(),
      titleHindi: titleHindi.trim() || title.trim(),
      category,
      description: description.trim() || 'Custom Hindi B1 → B2 conversation scenario.',
      scenarioPrompt: `${description.trim() || title.trim()}. Speak naturally starting at B1 and stretching toward Intermediate High (B2) Hindi.`,
      openingMessageHindi:
        openingHindi.trim() ||
        `नमस्ते! आज हम "${title.trim()}" के बारे में हिंदी में बात करेंगे। आप सबसे पहले क्या कहना चाहेंगे?`,
      openingMessageEnglish: `Hello! Today we will talk about "${title.trim()}" in Hindi. What would you like to say first?`,
      level: 'B1',
      estimatedMinutes: 15,
      iconName: 'Sparkles',
      isCustom: true,
      ringBg: '#FEF3C7',
      accentHex: '#D97706',
      keyVocab: [],
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100">
          <h3 className="text-lg font-bold text-neutral-900">Create Custom Hindi Topic</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Scenario Title (English)
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Talking to my Hindi exam teacher about homework"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Hindi Title (optional)
              </label>
              <input
                type="text"
                value={titleHindi}
                onChange={(e) => setTitleHindi(e.target.value)}
                placeholder="शिक्षक से होमवर्क की बात"
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 text-sm font-hindi focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TopicCategory)}
                className="w-full px-3 py-2 rounded-xl border border-neutral-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Roleplay Instructions for {`Gemma 2 9B`}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the setting, who the AI should play, and any grammar points to practice..."
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Opening Hindi line (optional)
            </label>
            <input
              type="text"
              value={openingHindi}
              onChange={(e) => setOpeningHindi(e.target.value)}
              placeholder="नमस्ते! आज आप किस बारे में बात करना चाहते हैं?"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 text-sm font-hindi focus:outline-none focus:ring-2 focus:ring-[#E84D3D]"
            />
          </div>
        </div>

        <div className="px-6 py-3.5 bg-neutral-50 border-t border-neutral-100 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-neutral-600 hover:bg-neutral-200/70"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#E84D3D] hover:bg-[#D43E2F] text-white text-sm font-semibold"
          >
            Add Topic
          </button>
        </div>
      </form>
    </div>
  );
}
