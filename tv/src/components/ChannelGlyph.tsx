import {
  Briefcase,
  Clapperboard,
  Film,
  Flame,
  Globe,
  GraduationCap,
  HeartHandshake,
  Music,
  Newspaper,
  Sparkles,
  Trophy,
  Tv,
} from 'lucide-react';

export function ChannelGlyph({ glyph, className = 'w-4 h-4' }: { glyph: string; className?: string }) {
  switch (glyph) {
    case 'news':
      return <Newspaper className={className} />;
    case 'film':
      return <Film className={className} />;
    case 'series':
      return <Clapperboard className={className} />;
    case 'sports':
      return <Trophy className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'kids':
      return <Sparkles className={className} />;
    case 'biz':
      return <Briefcase className={className} />;
    case 'edu':
    case 'docs':
      return <GraduationCap className={className} />;
    case 'life':
      return <Flame className={className} />;
    case 'faith':
      return <HeartHandshake className={className} />;
    case 'world':
      return <Globe className={className} />;
    default:
      return <Tv className={className} />;
  }
}

export function formatGlyphLabel(glyph: string): string {
  switch (glyph) {
    case 'news':
      return 'News';
    case 'film':
      return 'Movies';
    case 'series':
      return 'Series';
    case 'sports':
      return 'Sports';
    case 'music':
      return 'Music';
    case 'kids':
      return 'Kids';
    case 'biz':
      return 'Business';
    case 'edu':
      return 'Education';
    case 'docs':
      return 'Documentary';
    case 'life':
      return 'Lifestyle';
    case 'faith':
      return 'Faith';
    default:
      return 'Live TV';
  }
}
