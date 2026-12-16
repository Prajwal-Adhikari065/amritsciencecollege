import {
  Camera,
  Code2,
  Dumbbell,
  GraduationCap,
  Handshake,
  Heart,
  Lightbulb,
  MessageCircle,
  Music2,
  Palette,
  Sparkles,
  Trophy,
  UsersRound,
} from 'lucide-react'

const artworkBySlug = {
  general: { Icon: UsersRound, Accent: Sparkles, colors: 'from-amber-100 via-orange-100 to-rose-100', ink: 'text-orange-700' },
  discussion: { Icon: MessageCircle, Accent: Lightbulb, colors: 'from-indigo-100 via-violet-100 to-sky-100', ink: 'text-indigo-700' },
  confession: { Icon: Heart, Accent: Sparkles, colors: 'from-violet-100 via-fuchsia-100 to-rose-100', ink: 'text-violet-700' },
  'coding-tech': { Icon: Code2, Accent: Lightbulb, colors: 'from-cyan-100 via-sky-100 to-indigo-100', ink: 'text-cyan-800' },
  'art-design': { Icon: Palette, Accent: Sparkles, colors: 'from-pink-100 via-rose-100 to-amber-100', ink: 'text-pink-800' },
  'writing-poetry': { Icon: MessageCircle, Accent: Heart, colors: 'from-rose-100 via-pink-100 to-violet-100', ink: 'text-rose-800' },
  'teaching-learning': { Icon: GraduationCap, Accent: Lightbulb, colors: 'from-emerald-100 via-teal-100 to-cyan-100', ink: 'text-emerald-800' },
  'music-performance': { Icon: Music2, Accent: Heart, colors: 'from-orange-100 via-amber-100 to-pink-100', ink: 'text-orange-800' },
  'photography-video': { Icon: Camera, Accent: Sparkles, colors: 'from-sky-100 via-blue-100 to-violet-100', ink: 'text-sky-800' },
  'sports-fitness': { Icon: Dumbbell, Accent: Trophy, colors: 'from-lime-100 via-emerald-100 to-teal-100', ink: 'text-emerald-800' },
  opportunities: { Icon: Trophy, Accent: Handshake, colors: 'from-fuchsia-100 via-purple-100 to-indigo-100', ink: 'text-purple-800' },
}

const CommunityArtwork = ({ group, className = '' }) => {
  const { Icon, Accent, colors, ink } = artworkBySlug[group.slug] || artworkBySlug.general

  return (
    <div
      role="img"
      aria-label={`${group.name} community artwork`}
      className={`relative isolate overflow-hidden rounded-xl bg-gradient-to-br ${colors} ${className}`}
    >
      <span aria-hidden="true" className="absolute -right-7 -top-10 h-28 w-28 rounded-full bg-white/45" />
      <span aria-hidden="true" className="absolute -bottom-12 left-1/3 h-28 w-28 rounded-full bg-white/35" />
      <span aria-hidden="true" className="absolute left-[18%] top-1/4 h-3 w-3 rounded-full bg-white/75" />
      <span aria-hidden="true" className="absolute right-1/4 bottom-1/4 h-2 w-2 rounded-full bg-white/80" />
      <span className={`absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 rotate-[-8deg] items-center justify-center rounded-[1.35rem] border border-white/80 bg-white/75 shadow-lg backdrop-blur-sm ${ink}`}>
        <Icon aria-hidden="true" className="h-8 w-8" strokeWidth={1.8} />
      </span>
      <span className={`absolute left-[calc(50%+1.5rem)] top-[calc(50%-2rem)] flex h-8 w-8 items-center justify-center rounded-xl border border-white/80 bg-white/85 shadow-md ${ink}`}>
        <Accent aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
      </span>
    </div>
  )
}

export default CommunityArtwork
