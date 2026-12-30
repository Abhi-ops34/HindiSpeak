import {
  Heart,
  Coffee,
  GraduationCap,
  BookOpenCheck,
  Store,
  History,
  TrainFront,
  Scale,
  Stethoscope,
  Flame,
  Briefcase,
  Cpu,
  Film,
  Brain,
  Home,
  Building2,
  CloudRain,
  Utensils,
  BookOpen,
  PackageCheck,
  Users,
  Compass,
  Trees,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import type { TutorPersona } from '../types';

export function IndiaFlag({ className = 'w-6 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 16"
      className={`${className} rounded-[3px] shrink-0 shadow-[0_0_0_1px_rgba(0,0,0,0.08)]`}
      aria-label="India flag"
    >
      <rect width="24" height="5.33" fill="#FF9933" />
      <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
      <rect y="10.67" width="24" height="5.33" fill="#138808" />
      <circle cx="12" cy="8" r="1.8" fill="none" stroke="#000080" strokeWidth="0.6" />
      <circle cx="12" cy="8" r="0.35" fill="#000080" />
    </svg>
  );
}

export function TopicIcon({ name, className = 'w-6 h-6' }: { name: string; className?: string }) {
  switch (name) {
    case 'Heart':
      return <Heart className={className} />;
    case 'Coffee':
      return <Coffee className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'BookOpenCheck':
      return <BookOpenCheck className={className} />;
    case 'Store':
      return <Store className={className} />;
    case 'History':
      return <History className={className} />;
    case 'TrainFront':
      return <TrainFront className={className} />;
    case 'Scale':
      return <Scale className={className} />;
    case 'Stethoscope':
      return <Stethoscope className={className} />;
    case 'Flame':
      return <Flame className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'Cpu':
      return <Cpu className={className} />;
    case 'Film':
      return <Film className={className} />;
    case 'Brain':
      return <Brain className={className} />;
    case 'Home':
      return <Home className={className} />;
    case 'Building2':
      return <Building2 className={className} />;
    case 'CloudRain':
      return <CloudRain className={className} />;
    case 'Utensils':
      return <Utensils className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'PackageCheck':
      return <PackageCheck className={className} />;
    case 'Users':
      return <Users className={className} />;
    case 'Compass':
      return <Compass className={className} />;
    case 'Trees':
      return <Trees className={className} />;
    case 'MessageCircle':
      return <MessageCircle className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function TutorAvatar({
  tutor,
  size = 'md',
}: {
  tutor: TutorPersona;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) {
  const sizes = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-28 h-28 text-3xl',
  };

  if (tutor.avatarUrl) {
    return (
      <div
        className={`${sizes[size]} rounded-full overflow-hidden shrink-0 bg-neutral-200 ring-2 ring-white shadow-sm`}
      >
        <img
          src={tutor.avatarUrl}
          alt={tutor.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizes[size]} rounded-full shrink-0 flex items-center justify-center font-semibold text-white ring-2 ring-white shadow-sm`}
      style={{ backgroundColor: tutor.accentColor }}
      aria-label={tutor.name}
    >
      {tutor.initials}
    </div>
  );
}
