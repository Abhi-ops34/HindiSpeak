import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Menu } from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import type {
  ChatSession,
  LearnerProfile,
  NavSection,
  SavedStory,
  TopicItem,
  TunnelConfig,
  TunnelStatus,
  VocabItem,
} from './types';
import { TUTORS } from './data/curriculum';
import { getStructuredQuestionsForTopic } from './data/structuredQuestions';
import { auth, googleProvider } from './firebase';
import {
  deleteSessionFromCloud,
  deleteVocabWordFromCloud,
  loadCloudData,
  migrateLocalDataToCloud,
  resetCloudSyncCache,
  saveCustomTopicToCloud,
  saveSessionToCloud,
  saveStoryToCloud,
  saveUserState,
  saveVocabWordToCloud,
} from './utils/cloudSync';
import { DEFAULT_PROFILE, DEFAULT_TUNNEL, storage } from './utils/storage';
import { unlockSpeechSynthesis } from './utils/speech';
import { Sidebar, type CloudSyncStatus } from './components/Sidebar';
import { SpeakHub } from './components/SpeakHub';
import { ActiveConversation } from './components/ActiveConversation';
import { VocabularySection } from './components/VocabularySection';
import { ListenWatchSection } from './components/ListenWatchSection';
import { HistorySection, ProgressSection } from './components/ProgressHistorySection';
import { HelpSection, SettingsSection } from './components/SettingsAndHelp';
import { ChatSettingsModal } from './components/ChatSettingsModal';
import { WordLookupModal } from './components/WordLookupModal';

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('speak');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);

  const [profile, setProfile] = useState<LearnerProfile>(() => storage.loadProfile());
  const [tunnel, setTunnel] = useState<TunnelConfig>(() => storage.loadTunnel());
  const [tunnelStatus, setTunnelStatus] = useState<TunnelStatus>({ state: 'idle' });
  const [vocab, setVocab] = useState<VocabItem[]>(() => storage.loadVocab());
  const [sessions, setSessions] = useState<ChatSession[]>(() => storage.loadSessions());
  const [customTopics, setCustomTopics] = useState<TopicItem[]>(() => storage.loadCustomTopics());
  const [completedTopicIds, setCompletedTopicIds] = useState<string[]>(() =>
    storage.loadCompletedTopicIds()
  );
  const [stories, setStories] = useState<SavedStory[]>(() => storage.loadStories());
  const [selectedTutorId, setSelectedTutorId] = useState<string>(() => storage.loadTutorId());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  // Firebase Auth & Cloud Sync state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('signed-out');
  const [syncError, setSyncError] = useState<string | null>(null);
  const cloudHydratedRef = useRef(false);
  const skipNextStateSaveRef = useRef(false);
  const dirtySessionIdsRef = useRef<Map<string, ChatSession>>(new Map());
  const sessionSaveTimerRef = useRef<number | null>(null);
  const stateSaveTimerRef = useRef<number | null>(null);
  const latestLocalRef = useRef({
    profile,
    tunnel,
    selectedTutorId,
    completedTopicIds,
    sessions,
    vocab,
    customTopics,
    stories,
  });

  latestLocalRef.current = {
    profile,
    tunnel,
    selectedTutorId,
    completedTopicIds,
    sessions,
    vocab,
    customTopics,
    stories,
  };

  // Word lookup modal state
  const [lookupState, setLookupState] = useState<{
    word: string | null;
    contextSentence: string;
    sourceLabel: string;
  }>({ word: null, contextSentence: '', sourceLabel: '' });

  // Persist updates to localStorage (instant warm cache)
  useEffect(() => storage.saveProfile(profile), [profile]);
  useEffect(() => storage.saveTunnel(tunnel), [tunnel]);
  useEffect(() => storage.saveVocab(vocab), [vocab]);
  useEffect(() => storage.saveSessions(sessions), [sessions]);
  useEffect(() => storage.saveCustomTopics(customTopics), [customTopics]);
  useEffect(() => storage.saveCompletedTopicIds(completedTopicIds), [completedTopicIds]);
  useEffect(() => storage.saveStories(stories), [stories]);
  useEffect(() => storage.saveTutorId(selectedTutorId), [selectedTutorId]);

  const runCloudWrite = useCallback(async (task: () => Promise<void>) => {
    setSyncStatus('saving');
    setSyncError(null);
    try {
      await task();
      setSyncStatus('saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save to cloud.';
      setSyncError(msg);
      setSyncStatus('error');
    }
  }, []);

  const flushDirtySessions = useCallback(
    (uid: string) => {
      if (sessionSaveTimerRef.current) {
        window.clearTimeout(sessionSaveTimerRef.current);
        sessionSaveTimerRef.current = null;
      }
      const pending = Array.from(dirtySessionIdsRef.current.values());
      if (pending.length === 0) return;
      dirtySessionIdsRef.current.clear();
      void runCloudWrite(async () => {
        for (const sess of pending) {
          await saveSessionToCloud(uid, sess);
        }
      });
    },
    [runCloudWrite]
  );

  const scheduleSessionSave = useCallback(
    (session: ChatSession) => {
      if (!authUser || !cloudHydratedRef.current) return;
      dirtySessionIdsRef.current.set(session.id, session);
      if (sessionSaveTimerRef.current) {
        window.clearTimeout(sessionSaveTimerRef.current);
      }
      const uid = authUser.uid;
      sessionSaveTimerRef.current = window.setTimeout(() => {
        flushDirtySessions(uid);
      }, 1000);
    },
    [authUser, flushDirtySessions]
  );

  // Subscribe to Firebase Auth state and hydrate or migrate cloud data
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        cloudHydratedRef.current = false;
        dirtySessionIdsRef.current.clear();
        if (stateSaveTimerRef.current) {
          window.clearTimeout(stateSaveTimerRef.current);
          stateSaveTimerRef.current = null;
        }
        if (sessionSaveTimerRef.current) {
          window.clearTimeout(sessionSaveTimerRef.current);
          sessionSaveTimerRef.current = null;
        }
        resetCloudSyncCache();
        setSyncStatus('signed-out');
        setSyncError(null);
        return;
      }

      cloudHydratedRef.current = false;
      setSyncStatus('loading');
      setSyncError(null);
      try {
        const cloud = await loadCloudData(user.uid);
        if (!active) return;
        if (cloud.exists && cloud.state) {
          skipNextStateSaveRef.current = true;
          const mergedProfile: LearnerProfile = {
            ...DEFAULT_PROFILE,
            ...cloud.state.profile,
          };
          const mergedTunnel: TunnelConfig = {
            ...DEFAULT_TUNNEL,
            ...cloud.state.tunnel,
          };
          setProfile(mergedProfile);
          setTunnel(mergedTunnel);
          setSelectedTutorId(cloud.state.selectedTutorId || 'shreya');
          setCompletedTopicIds(cloud.state.completedTopicIds);
          setSessions(cloud.sessions);
          setVocab(cloud.vocab);
          setCustomTopics(cloud.customTopics);
          setStories(cloud.stories);
        } else {
          // First sign-in: upload existing browser progress so nothing is lost
          await migrateLocalDataToCloud(user.uid, latestLocalRef.current);
        }
        if (!active) return;
        cloudHydratedRef.current = true;
        setSyncStatus('saved');
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to load cloud progress.';
        setSyncError(msg);
        setSyncStatus('error');
      }
    });

    return () => {
      active = false;
      unsubscribe();
      if (stateSaveTimerRef.current) window.clearTimeout(stateSaveTimerRef.current);
      if (sessionSaveTimerRef.current) window.clearTimeout(sessionSaveTimerRef.current);
    };
  }, []);

  // Debounced sync of learner state (profile, tunnel, selectedTutorId, completedTopicIds)
  useEffect(() => {
    if (!authReady || !authUser || !cloudHydratedRef.current) return;
    if (skipNextStateSaveRef.current) {
      skipNextStateSaveRef.current = false;
      return;
    }
    if (stateSaveTimerRef.current) {
      window.clearTimeout(stateSaveTimerRef.current);
    }
    const uid = authUser.uid;
    stateSaveTimerRef.current = window.setTimeout(() => {
      stateSaveTimerRef.current = null;
      void runCloudWrite(() =>
        saveUserState(uid, profile, tunnel, selectedTutorId, completedTopicIds)
      );
    }, 1000);
    return () => {
      if (stateSaveTimerRef.current) {
        window.clearTimeout(stateSaveTimerRef.current);
        stateSaveTimerRef.current = null;
      }
    };
  }, [authReady, authUser, profile, tunnel, selectedTutorId, completedTopicIds, runCloudWrite]);

  const handleSignIn = useCallback(async () => {
    try {
      setSyncError(null);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or blocked.';
      setSyncError(msg);
      if (authUser) setSyncStatus('error');
    }
  }, [authUser]);

  const handleSignOut = useCallback(async () => {
    if (authUser) {
      flushDirtySessions(authUser.uid);
    }
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign-out failed:', err);
    }
  }, [authUser, flushDirtySessions]);

  const allTopics = useMemo(() => storage.getAllTopics(customTopics), [customTopics]);
  const selectedTutor = useMemo(
    () => TUTORS.find((t) => t.id === selectedTutorId) || TUTORS[0],
    [selectedTutorId]
  );

  const dueVocabCount = useMemo(
    () => vocab.filter((v) => new Date(v.nextReview).getTime() <= Date.now()).length,
    [vocab]
  );

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || null,
    [sessions, activeSessionId]
  );

  const testTunnelConnection = useCallback(
    async (override?: TunnelConfig) => {
      const target = override || tunnel;
      setTunnelStatus({ state: 'checking' });
      try {
        const res = await fetch('/api/kaggle/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tunnelUrl: target.url }),
        });
        const data = await res.json();
        if (res.ok && data.connected) {
          setTunnelStatus({
            state: 'connected',
            backendLabel: data.backendLabel,
            models: data.models || [],
            latencyMs: data.latencyMs,
            lastCheckedAt: new Date().toISOString(),
          });
          if (data.selectedModel && target.model !== data.selectedModel && target.apiFormat === 'auto') {
            setTunnel((prev) => ({
              ...prev,
              model: data.selectedModel,
            }));
          }
        } else {
          setTunnelStatus({
            state: 'offline',
            error:
              data.error ||
              'Could not reach your Kaggle tunnel. Paste your latest trycloudflare.com URL.',
            lastCheckedAt: new Date().toISOString(),
          });
        }
      } catch {
        setTunnelStatus({
          state: 'offline',
          error: 'Server check failed. Verify your tunnel URL and try again.',
          lastCheckedAt: new Date().toISOString(),
        });
      }
    },
    [tunnel]
  );

  // Quietly probe tunnel connection on initial mount
  useEffect(() => {
    void testTunnelConnection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartTopic = (topic: TopicItem, mode: 'chat' | 'call' | 'teaching') => {
    unlockSpeechSynthesis();
    const structured = getStructuredQuestionsForTopic(topic.id);
    const firstQuestion = structured?.[0];
    const now = Date.now();
    const newSession: ChatSession = {
      id: `sess_${now}`,
      topicId: topic.id,
      topicTitle: topic.title,
      topicCategory: topic.category,
      tutorId: selectedTutor.id,
      mode,
      startedAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      durationSeconds: 0,
      wordsPracticed: 0,
      messages: [
        {
          id: firstQuestion ? `sq_0_${now}` : `init_${now}`,
          role: 'assistant',
          content: firstQuestion ? firstQuestion.hindi : topic.openingMessageHindi,
          translation: firstQuestion ? firstQuestion.english : topic.openingMessageEnglish,
          timestamp: new Date(now).toISOString(),
        },
      ],
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
    setActiveNav('speak');
    if (authUser && cloudHydratedRef.current) {
      void runCloudWrite(() => saveSessionToCloud(authUser.uid, newSession));
    }
  };

  const handleUpdateSession = (updated: ChatSession) => {
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    scheduleSessionSave(updated);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) setActiveSessionId(null);
    dirtySessionIdsRef.current.delete(id);
    if (authUser && cloudHydratedRef.current) {
      void runCloudWrite(() => deleteSessionFromCloud(authUser.uid, id));
    }
  };

  const handleMarkTopicCompleted = (topicId: string) => {
    setCompletedTopicIds((prev) => (prev.includes(topicId) ? prev : [...prev, topicId]));
  };

  const handleToggleTopicCompleted = (topicId: string) => {
    setCompletedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId]
    );
  };

  const handleCreateCustomTopic = (topicData: Omit<TopicItem, 'id'>) => {
    const created: TopicItem = {
      ...topicData,
      id: `custom_${Date.now()}`,
    };
    setCustomTopics((prev) => [created, ...prev]);
    if (authUser && cloudHydratedRef.current) {
      void runCloudWrite(() => saveCustomTopicToCloud(authUser.uid, created));
    }
  };

  const handleSaveWord = (
    item: Omit<VocabItem, 'id' | 'addedAt' | 'ease' | 'interval' | 'reps' | 'nextReview'>
  ) => {
    if (vocab.some((v) => v.hindi.trim() === item.hindi.trim())) return;
    const newWord: VocabItem = {
      ...item,
      id: `w_${Date.now()}`,
      addedAt: new Date().toISOString(),
      ease: 2.5,
      interval: 1,
      reps: 0,
      nextReview: new Date().toISOString(),
    };
    setVocab((prev) =>
      prev.some((v) => v.hindi.trim() === item.hindi.trim()) ? prev : [newWord, ...prev]
    );
    if (authUser && cloudHydratedRef.current) {
      void runCloudWrite(() => saveVocabWordToCloud(authUser.uid, newWord));
    }
  };

  const handleDeleteWord = (id: string) => {
    setVocab((prev) => prev.filter((v) => v.id !== id));
    if (authUser && cloudHydratedRef.current) {
      void runCloudWrite(() => deleteVocabWordFromCloud(authUser.uid, id));
    }
  };

  const handleReviewCard = (id: string, quality: 'again' | 'hard' | 'good' | 'easy') => {
    const current = vocab.find((v) => v.id === id);
    if (!current) return;
    const updated = storage.reviewVocabCard(current, quality);
    setVocab((prev) => prev.map((item) => (item.id === id ? updated : item)));
    if (authUser && cloudHydratedRef.current) {
      void runCloudWrite(() => saveVocabWordToCloud(authUser.uid, updated));
    }
  };

  const handleLookupWord = (word: string, contextSentence: string, sourceLabel: string) => {
    setLookupState({ word, contextSentence, sourceLabel });
  };

  const activeTopic = activeSession
    ? allTopics.find((t) => t.id === activeSession.topicId) || allTopics[0]
    : null;
  const activeTutor = activeSession
    ? TUTORS.find((t) => t.id === activeSession.tutorId) || selectedTutor
    : selectedTutor;

  return (
    <div className="min-h-screen flex bg-[#FAFAFA] text-[#1F2937]">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={(nav) => {
          setActiveNav(nav);
          if (nav !== 'speak') setActiveSessionId(null);
        }}
        profile={profile}
        tunnelStatus={tunnelStatus}
        activeModelName={tunnel.model}
        onOpenTunnelModal={() => setChatSettingsOpen(true)}
        dueVocabCount={dueVocabCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        authUser={authUser}
        syncStatus={syncStatus}
        syncError={syncError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Compact mobile top bar */}
        {!activeSession && (
          <div className="lg:hidden sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-white border-b border-neutral-200">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-neutral-700 hover:bg-neutral-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xl font-extrabold tracking-tight text-[#E84D3D]">HindiSpeak</span>
            <button
              onClick={() => setChatSettingsOpen(true)}
              className="text-xs font-semibold text-neutral-600 px-2.5 py-1.5 rounded-lg bg-neutral-100"
            >
              Tunnel
            </button>
          </div>
        )}

        {/* Active Conversation or Selected Workspace Section */}
        {activeSession && activeTopic ? (
          <ActiveConversation
            session={activeSession}
            topic={activeTopic}
            tutor={activeTutor}
            profile={profile}
            tunnel={tunnel}
            vocab={vocab}
            isTopicCompleted={completedTopicIds.includes(activeTopic.id)}
            onUpdateProfile={setProfile}
            onUpdateSession={handleUpdateSession}
            onMarkTopicCompleted={handleMarkTopicCompleted}
            onToggleTopicCompleted={handleToggleTopicCompleted}
            onBack={() => setActiveSessionId(null)}
            onOpenSettings={() => setChatSettingsOpen(true)}
            onLookupWord={handleLookupWord}
          />
        ) : activeNav === 'speak' ? (
          <SpeakHub
            tutors={TUTORS}
            selectedTutor={selectedTutor}
            onSelectTutor={setSelectedTutorId}
            topics={allTopics}
            completedTopicIds={completedTopicIds}
            sessions={sessions}
            onStartTopic={handleStartTopic}
            onToggleTopicCompleted={handleToggleTopicCompleted}
            onCreateCustomTopic={handleCreateCustomTopic}
            onOpenChatSettings={() => setChatSettingsOpen(true)}
            onOpenSession={(s) => {
              unlockSpeechSynthesis();
              setActiveSessionId(s.id);
              setActiveNav('speak');
            }}
          />
        ) : activeNav.startsWith('vocab-') ? (
          <VocabularySection
            mode={
              activeNav === 'vocab-flashcards'
                ? 'flashcards'
                : activeNav === 'vocab-stories'
                  ? 'stories'
                  : 'words'
            }
            onChangeMode={(m) => setActiveNav(`vocab-${m}`)}
            vocab={vocab}
            onAddWord={handleSaveWord}
            onDeleteWord={handleDeleteWord}
            onReviewCard={handleReviewCard}
            stories={stories}
            onAddStory={(st) => {
              setStories((prev) => [st, ...prev]);
              if (authUser && cloudHydratedRef.current) {
                void runCloudWrite(() => saveStoryToCloud(authUser.uid, st));
              }
            }}
            profile={profile}
            tunnel={tunnel}
            onLookupWord={handleLookupWord}
          />
        ) : activeNav.startsWith('listen-') ? (
          <ListenWatchSection
            mode={activeNav === 'listen-transcripts' ? 'transcripts' : 'audio'}
            onChangeMode={(m) => setActiveNav(`listen-${m}`)}
            profile={profile}
            tunnel={tunnel}
            vocab={vocab}
            topics={allTopics}
            onStartTopic={handleStartTopic}
            onLookupWord={handleLookupWord}
          />
        ) : activeNav === 'history' ? (
          <HistorySection
            sessions={sessions}
            tutors={TUTORS}
            onOpenSession={(s) => {
              setActiveSessionId(s.id);
              setActiveNav('speak');
            }}
            onDeleteSession={handleDeleteSession}
          />
        ) : activeNav === 'progress' ? (
          <ProgressSection
            sessions={sessions}
            vocab={vocab}
            topics={allTopics}
            completedTopicIds={completedTopicIds}
            profile={profile}
            onOpenSession={(s) => {
              unlockSpeechSynthesis();
              setActiveSessionId(s.id);
              setActiveNav('speak');
            }}
          />
        ) : activeNav === 'help' ? (
          <HelpSection speechRate={profile.speechRate} />
        ) : (
          <SettingsSection
            profile={profile}
            onUpdateProfile={setProfile}
            tunnel={tunnel}
            onUpdateTunnel={setTunnel}
            tunnelStatus={tunnelStatus}
            onTestConnection={testTunnelConnection}
          />
        )}
      </main>

      {/* Modals */}
      <ChatSettingsModal
        open={chatSettingsOpen}
        onClose={() => setChatSettingsOpen(false)}
        tunnel={tunnel}
        onUpdateTunnel={setTunnel}
        tunnelStatus={tunnelStatus}
        onTestConnection={testTunnelConnection}
        profile={profile}
        onUpdateProfile={setProfile}
      />

      <WordLookupModal
        word={lookupState.word}
        contextSentence={lookupState.contextSentence}
        sourceLabel={lookupState.sourceLabel}
        tunnel={tunnel}
        speechRate={profile.speechRate}
        existingVocab={vocab}
        onSaveWord={handleSaveWord}
        onClose={() => setLookupState({ word: null, contextSentence: '', sourceLabel: '' })}
      />
    </div>
  );
}
