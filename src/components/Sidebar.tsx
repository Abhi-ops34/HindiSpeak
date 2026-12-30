import { useState } from 'react';
import {
  MessageSquare,
  History,
  BarChart3,
  BookOpen,
  Headphones,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  Settings,
  ChevronsLeft,
  ChevronsRight,
  Wifi,
  WifiOff,
  Loader2,
  X,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { LearnerProfile, NavSection, TunnelStatus } from '../types';
import { IndiaFlag } from './Icons';

export type CloudSyncStatus = 'signed-out' | 'loading' | 'saving' | 'saved' | 'error';

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  profile: LearnerProfile;
  tunnelStatus: TunnelStatus;
  activeModelName: string;
  onOpenTunnelModal: () => void;
  dueVocabCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  authUser: User | null;
  syncStatus: CloudSyncStatus;
  syncError?: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

const LEVEL_NAMES: Record<LearnerProfile['level'], string> = {
  A1: 'Beginner (A1)',
  A2: 'Basic (A2)',
  B1: 'Intermediate (B1 → B2)',
  B2: 'Intermediate High (B2)',
};

export function Sidebar({
  activeNav,
  onSelectNav,
  profile,
  tunnelStatus,
  activeModelName,
  onOpenTunnelModal,
  dueVocabCount,
  mobileOpen,
  onCloseMobile,
  authUser,
  syncStatus,
  syncError,
  onSignIn,
  onSignOut,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [vocabOpen, setVocabOpen] = useState(
    activeNav.startsWith('vocab-')
  );
  const [listenOpen, setListenOpen] = useState(
    activeNav.startsWith('listen-')
  );

  const handleNav = (nav: NavSection) => {
    onSelectNav(nav);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-neutral-200 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-3">
        {!collapsed ? (
          <button
            onClick={() => handleNav('speak')}
            className="flex items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E84D3D] rounded-lg px-1"
          >
            <span className="text-[24px] font-extrabold tracking-tight text-[#E84D3D] leading-none">
              HindiSpeak
            </span>
          </button>
        ) : (
          <button
            onClick={() => handleNav('speak')}
            className="mx-auto text-xl font-extrabold text-[#E84D3D] leading-none"
            aria-label="HindiSpeak home"
          >
            H
          </button>
        )}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
        </button>
        <button
          onClick={onCloseMobile}
          className="lg:hidden flex items-center justify-center w-8 h-8 rounded-lg text-neutral-500 hover:bg-neutral-100"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Language selector pill */}
      <div className="px-3 pb-4">
        <button
          onClick={() => handleNav('settings')}
          className={`w-full flex items-center ${
            collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
          } py-2 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 transition-colors text-left`}
          title="Change Hindi level or learning settings"
        >
          <IndiaFlag className="w-6 h-4" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-neutral-900 leading-tight truncate">
                Hindi
              </div>
              <div className="text-[11px] text-neutral-500 leading-tight truncate">
                {LEVEL_NAMES[profile.level]}
              </div>
            </div>
          )}
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 space-y-1">
        <NavButton
          active={activeNav === 'speak'}
          collapsed={collapsed}
          icon={<MessageSquare className="w-[18px] h-[18px]" />}
          label="Speak"
          onClick={() => handleNav('speak')}
        />
        <NavButton
          active={activeNav === 'history'}
          collapsed={collapsed}
          icon={<History className="w-[18px] h-[18px]" />}
          label="History"
          onClick={() => handleNav('history')}
        />
        <NavButton
          active={activeNav === 'progress'}
          collapsed={collapsed}
          icon={<BarChart3 className="w-[18px] h-[18px]" />}
          label="Progress"
          onClick={() => handleNav('progress')}
        />

        {/* Vocabulary expandable */}
        <div>
          <button
            onClick={() => {
              if (collapsed) {
                handleNav('vocab-words');
              } else {
                setVocabOpen((o) => !o);
              }
            }}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-2' : 'justify-between px-3'
            } py-2.5 rounded-xl text-[14px] font-medium transition-colors whitespace-nowrap ${
              activeNav.startsWith('vocab-')
                ? 'bg-[#EEF5FC] text-[#1E3A5F]'
                : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <span className="flex items-center gap-3">
              <BookOpen className="w-[18px] h-[18px] shrink-0 text-neutral-500" />
              {!collapsed && <span>Vocabulary</span>}
            </span>
            {!collapsed &&
              (vocabOpen ? (
                <ChevronDown className="w-4 h-4 text-neutral-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              ))}
          </button>
          {!collapsed && vocabOpen && (
            <div className="mt-1 ml-7 pl-3 border-l border-neutral-200 space-y-0.5">
              <SubNavButton
                active={activeNav === 'vocab-words'}
                label="Saved Words"
                onClick={() => handleNav('vocab-words')}
              />
              <SubNavButton
                active={activeNav === 'vocab-flashcards'}
                label={dueVocabCount > 0 ? `Flashcards (${dueVocabCount})` : 'Flashcards'}
                onClick={() => handleNav('vocab-flashcards')}
              />
              <SubNavButton
                active={activeNav === 'vocab-stories'}
                label="AI Stories"
                onClick={() => handleNav('vocab-stories')}
              />
            </div>
          )}
        </div>

        {/* Listen & watch expandable */}
        <div>
          <button
            onClick={() => {
              if (collapsed) {
                handleNav('listen-audio');
              } else {
                setListenOpen((o) => !o);
              }
            }}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-2' : 'justify-between px-3'
            } py-2.5 rounded-xl text-[14px] font-medium transition-colors whitespace-nowrap ${
              activeNav.startsWith('listen-')
                ? 'bg-[#EEF5FC] text-[#1E3A5F]'
                : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <span className="flex items-center gap-3">
              <Headphones className="w-[18px] h-[18px] shrink-0 text-neutral-500" />
              {!collapsed && <span>Listen &amp; watch</span>}
            </span>
            {!collapsed &&
              (listenOpen ? (
                <ChevronDown className="w-4 h-4 text-neutral-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-neutral-400" />
              ))}
          </button>
          {!collapsed && listenOpen && (
            <div className="mt-1 ml-7 pl-3 border-l border-neutral-200 space-y-0.5">
              <SubNavButton
                active={activeNav === 'listen-audio'}
                label="Audio Dialogues"
                onClick={() => handleNav('listen-audio')}
              />
              <SubNavButton
                active={activeNav === 'listen-transcripts'}
                label="Reading Practice"
                onClick={() => handleNav('listen-transcripts')}
              />
            </div>
          )}
        </div>
      </nav>

      {/* Bottom section */}
      <div className="px-3 pb-4 pt-3 border-t border-neutral-100 space-y-1">
        {/* Editable Tunnel Quick Trigger */}
        <button
          onClick={() => {
            onOpenTunnelModal();
            onCloseMobile();
          }}
          className={`w-full flex items-center ${
            collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
          } py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
            tunnelStatus.state === 'connected'
              ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : tunnelStatus.state === 'offline'
                ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'bg-[#FFF1F0] text-[#C5392A] hover:bg-[#FFE3E1]'
          }`}
          title="Configure your Kaggle Cloudflare tunnel link"
        >
          {tunnelStatus.state === 'checking' ? (
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
          ) : tunnelStatus.state === 'connected' ? (
            <Wifi className="w-4 h-4 shrink-0" />
          ) : (
            <WifiOff className="w-4 h-4 shrink-0" />
          )}
          {!collapsed && (
            <span className="truncate">
              {tunnelStatus.state === 'connected'
                ? `${activeModelName || 'gemma2:9b'} Linked`
                : tunnelStatus.state === 'checking'
                  ? 'Checking Tunnel…'
                  : tunnelStatus.state === 'offline'
                    ? 'Tunnel Offline — Edit'
                    : 'Kaggle Tunnel URL'}
            </span>
          )}
        </button>

        <NavButton
          active={activeNav === 'help'}
          collapsed={collapsed}
          icon={<HelpCircle className="w-[18px] h-[18px]" />}
          label="Help & tips"
          onClick={() => handleNav('help')}
        />
        <NavButton
          active={activeNav === 'settings'}
          collapsed={collapsed}
          icon={<Settings className="w-[18px] h-[18px]" />}
          label="Account & AI"
          onClick={() => handleNav('settings')}
        />

        {/* Cloud Sync / Google Sign-In Row */}
        {authUser ? (
          <div className="pt-2 mt-1 border-t border-neutral-100 space-y-1.5">
            <div
              className={`flex items-center ${
                collapsed ? 'justify-center px-1' : 'gap-2 px-2.5'
              } py-1.5 rounded-lg text-[11px] font-medium ${
                syncStatus === 'error'
                  ? 'bg-red-50 text-red-700'
                  : syncStatus === 'saving' || syncStatus === 'loading'
                    ? 'bg-blue-50 text-blue-700'
                    : 'bg-emerald-50 text-emerald-700'
              }`}
              title={
                syncStatus === 'error'
                  ? syncError || 'Cloud sync failed'
                  : syncStatus === 'saving'
                    ? 'Saving progress to cloud…'
                    : syncStatus === 'loading'
                      ? 'Loading saved progress…'
                      : 'All progress saved to cloud'
              }
            >
              {syncStatus === 'saving' || syncStatus === 'loading' ? (
                <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
              ) : syncStatus === 'error' ? (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              )}
              {!collapsed && (
                <span className="truncate">
                  {syncStatus === 'saving'
                    ? 'Saving to cloud…'
                    : syncStatus === 'loading'
                      ? 'Syncing progress…'
                      : syncStatus === 'error'
                        ? 'Sync error'
                        : 'Saved to cloud'}
                </span>
              )}
            </div>

            <div
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-1' : 'gap-2.5 px-2.5'
              } py-1`}
            >
              <button
                onClick={() => handleNav('settings')}
                className="flex items-center gap-2.5 min-w-0 flex-1 hover:opacity-80 transition-opacity text-left"
                title={authUser.email || profile.name}
              >
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName || profile.name}
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-neutral-200"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-neutral-200 text-neutral-700 text-[11px] font-semibold flex items-center justify-center shrink-0">
                    {profile.initials || 'AB'}
                  </div>
                )}
                {!collapsed && (
                  <span className="text-[12px] font-medium text-neutral-800 truncate flex-1">
                    {authUser.displayName || profile.name}
                  </span>
                )}
              </button>
              {!collapsed && (
                <button
                  onClick={onSignOut}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors shrink-0"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="pt-2 mt-1 border-t border-neutral-100 space-y-1.5">
            <button
              onClick={onSignIn}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2' : 'justify-center gap-2 px-3'
              } py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-[12px] font-semibold transition-colors`}
              title="Sign in with Google to save all progress permanently"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              {!collapsed && <span>Sign in to save progress</span>}
            </button>
            <button
              onClick={() => handleNav('settings')}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-1' : 'gap-2.5 px-2.5'
              } py-1 hover:opacity-80 transition-opacity text-left`}
            >
              <div className="w-7 h-7 rounded-full bg-neutral-200 text-neutral-700 text-[11px] font-semibold flex items-center justify-center shrink-0">
                {profile.initials || 'AB'}
              </div>
              {!collapsed && (
                <span className="text-[12px] font-medium text-neutral-700 truncate flex-1">
                  {profile.name}
                </span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[240px]'
        }`}
      >
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}

function NavButton({
  active,
  collapsed,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  collapsed: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center ${
        collapsed ? 'justify-center px-2' : 'gap-3 px-3'
      } py-2.5 rounded-xl text-[14px] font-medium transition-colors whitespace-nowrap ${
        active
          ? 'bg-[#EEF5FC] text-[#1D4ED8]'
          : 'text-neutral-700 hover:bg-neutral-100'
      }`}
      title={collapsed ? label : undefined}
    >
      <span className={active ? 'text-[#1D4ED8]' : 'text-neutral-500'}>{icon}</span>
      {!collapsed && <span>{label}</span>}
    </button>
  );
}

function SubNavButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-3 py-1.5 rounded-lg text-[13px] transition-colors whitespace-nowrap ${
        active
          ? 'text-[#1D4ED8] font-semibold bg-[#EEF5FC]/70'
          : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
      }`}
    >
      {label}
    </button>
  );
}
