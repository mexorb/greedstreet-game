// GREEDSTREET Landing Page – SEO-Optimized Public Entry & Quick-Start Experience
import { Link, useNavigate } from 'react-router-dom';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Sparkles,
  ArrowRight,
  Play,
  BookOpen,
  Globe2,
  SlidersHorizontal,
  Gavel,
  Building2,
  MessageSquare,
  ChevronDown,
  ShieldCheck,
  ExternalLink,
  Check,
  Info,
} from 'lucide-react';
import {
  AIDifficulty,
  WORLD_EDITIONS,
  getBoardForEdition,
  type BoardEdition,
} from '@greedstreet/shared';
import { useGameStore } from '../store/gameStore';
import { useAuth } from '../hooks/useAuth';
import { getStoredAvatar } from '../services/avatar';
import { pickFunnyPlayerName, pickRandomAINames } from '../services/localAI';
import { GreedStreetBackdrop } from '../components/GreedStreetBackdrop';
import { RulebookModal } from '../components/RulebookModal';

const CORE_FEATURES = [
  {
    icon: Globe2,
    title: 'Online Worldwide & Friend Rooms',
    description:
      'Enter the worldwide Quick Match queue or create Public lobbies and password-protected Private rooms with shareable invite links.',
    accent: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  },
  {
    icon: Bot,
    title: 'Dynamic Easy, Medium & Hard AI',
    description:
      'Play solo or fill open seats with AI rivals that evaluate sets, bid in live auctions, counter-offer trades, build houses, and mortgage deeds.',
    accent: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  },
  {
    icon: Gavel,
    title: 'Live Auctions & Property Trading',
    description:
      'Declined deeds launch live $10+ auctions where all solvent players can bid, while trades let you exchange cash, properties, and Jail Free cards.',
    accent: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
  },
  {
    icon: Building2,
    title: 'Property Sets, Buildings & Hotels',
    description:
      'Own full color groups to double unimproved street rent and build evenly up to 4 Houses and a Hotel within Bank supply rules.',
    accent: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
  },
  {
    icon: SlidersHorizontal,
    title: '12 World Editions & House Rules',
    description:
      'Choose from six country boards, five city boards, or Classic, and toggle Free Parking Jackpot, Jail Bail, or Tax modes.',
    accent: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  },
  {
    icon: MessageSquare,
    title: 'Table Chat, Emotes & Built-In Rules',
    description:
      'Chat with players and bots, trigger pawn emotes, set an avatar with an HTTPS image URL, switch Dark/Light/AMOLED modes, and check the Rule Book anytime.',
    accent: 'bg-teal-500/15 text-teal-300 border-teal-500/25',
  },
];

const HOW_TO_PLAY_STEPS = [
  {
    step: '01',
    title: 'Choose Play Online or Play vs AI',
    body: 'Choose Play Online to access Worldwide Quick Match, Create Room, and Join Room (public or private) — or choose Play vs AI and click Start Game to jump onto the board against three AI opponents.',
  },
  {
    step: '02',
    title: 'Pick a World Edition & Players',
    body: 'Choose any of the 12 World Editions under Customize (Play vs AI) or in Match Setup (Play Online), customize player names, pawn colors, or profile photos, and toggle optional House Rules such as Free Parking Jackpot or $100 / $50 Jail Bail.',
  },
  {
    step: '03',
    title: 'Roll Dice & Collect $200 Past GO',
    body: 'Roll two dice to move clockwise across 40 spaces. Passing or landing forward on GO awards $200. Rolling doubles grants a bonus roll, while three consecutive doubles send you to Jail.',
  },
  {
    step: '04',
    title: 'Buy Properties, Bid & Collect Rent',
    body: 'Purchase unowned streets, railroads, and utilities or put them to a Live Auction. When visitors stop on your property, click COLLECT RENT within the 16-second window to claim your earnings.',
  },
  {
    step: '05',
    title: 'Build Monopolies & Negotiate Trades',
    body: 'Collect complete color groups with unmortgaged deeds to build houses and hotels evenly, or propose multi-property trades to complete sets faster.',
  },
  {
    step: '06',
    title: 'Manage Debt & Outlast Rivals',
    body: 'Raise cash anytime by selling buildings at 50% cost or mortgaging unimproved deeds. Avoid bankruptcy and be the last solvent mogul standing to win GREEDSTREET.',
  },
];

const EDITION_DESCRIPTIONS: Record<BoardEdition, string> = {
  indian:
    'Default Country Edition spanning Srinagar Dal Lake, Amritsar, Jaipur, Lucknow, Agra, New Delhi, and Mumbai Gateway of India.',
  usa:
    'Travel coast-to-coast across Boston, Chicago, Los Angeles, Washington D.C., San Francisco, and New York City.',
  uk:
    'Tour Britain from Belfast, Cardiff, Liverpool, Manchester, Oxford, Bath, and Edinburgh Castle to London Big Ben.',
  japan:
    'Journey across Nara, Kamakura, Hiroshima, Mount Fuji, Osaka Castle, Kyoto Kinkaku-ji, and Tokyo Tower.',
  uae:
    'Explore all seven Emirates including Fujairah, Ras Al Khaimah, Al Ain, Sharjah, Yas Island, Palm Jumeirah, and Burj Khalifa.',
  france:
    'Discover Lille, Strasbourg, Bordeaux, Mont Saint-Michel, Lyon, Nice, Versailles, and Paris Eiffel Tower.',
  classic:
    'The original GREEDSTREET metropolis featuring iconic downtown boulevards, city railroads, and flagship Diamond Row & GreedStreet.',
  london:
    'Roam London streets from Whitechapel and Fleet Street to Leicester Square, Bond Street, and Mayfair.',
  tokyo:
    'Explore neon Tokyo districts across Asakusa, Akihabara, Shinjuku, Shibuya, Roppongi Hills, and Ginza.',
  newyork:
    'Trade Manhattan icons including Harlem, Wall Street, Broadway, Times Square, Fifth Avenue, and Central Park.',
  dubai:
    'Build across Dubai landmarks from Al Fahidi and Dubai Marina to Downtown, Palm Jumeirah, and Burj Khalifa.',
  paris:
    'Collect Parisian boulevards from Belleville and Montmartre to Louvre, Champs-Élysées, and Tour Eiffel.',
};

const FAQ_ITEMS = [
  {
    question: 'What is GREEDSTREET?',
    answer:
      'GREEDSTREET is a free browser-based online property trading and strategy board game. Players roll dice across a 40-space board, buy and auction properties, collect rent, negotiate trades, build houses and hotels, and compete against friends or AI opponents.',
  },
  {
    question: 'Is GREEDSTREET free to play?',
    answer:
      'Yes. GREEDSTREET is completely free to play in your web browser with no paywalls, paid subscriptions, or required purchases.',
  },
  {
    question: 'Can I play GREEDSTREET with friends?',
    answer:
      'Yes. In Play With Friends on the Match Setup screen, you can host an open Public room or a password-protected Private room, copy your room invite link, and invite friends from desktop or mobile browsers.',
  },
  {
    question: 'Can I play against AI?',
    answer:
      'Yes. Choose Play vs AI on the home page and click Start Game for an instant 4-player local match against AI bots, or customize board edition and Easy, Medium, and Hard difficulty levels.',
  },
  {
    question: 'How do I create a multiplayer game?',
    answer:
      'Choose Play Online on the home page, then select Online Quick Match (Worldwide) or click Create Room under Play With Friends to launch a Public or Private room and share the link.',
  },
  {
    question: "How do I join a friend's game?",
    answer:
      'Open the invite link shared by the room host or click Play Online, enter the room code in Join Room, enter your player name (plus room password for Private rooms), and click Ready Up.',
  },
  {
    question: 'What board editions are available?',
    answer:
      'GREEDSTREET includes 12 playable board editions across Country Editions (India [default], USA, United Kingdom, Japan, UAE, France), City Editions (London, Tokyo, New York, Dubai, Paris), and Classic.',
  },
  {
    question: 'Is GREEDSTREET available on mobile?',
    answer:
      'Yes. GREEDSTREET adapts its board layout, touch controls, modals, owned cards, and live feed for smartphones, tablets, and desktop browsers.',
  },
  {
    question: 'Do I need to download anything?',
    answer:
      'No downloads or installations are needed. GREEDSTREET runs directly inside modern desktop and mobile web browsers.',
  },
  {
    question: 'How do I learn the game rules?',
    answer:
      'Read the How to Play guide on this page or click the Rule Book / How to Play button anywhere in the menu or during a match to open the complete searchable GREEDSTREET Rule Book.',
  },
];

type EditionCategory = 'country' | 'city' | 'classic';

const EDITIONS_BY_CATEGORY: Record<EditionCategory, typeof WORLD_EDITIONS> = {
  country: WORLD_EDITIONS.filter((ed) => ed.category === 'country'),
  city: WORLD_EDITIONS.filter((ed) => ed.category === 'city'),
  classic: WORLD_EDITIONS.filter((ed) => ed.category === 'classic'),
};

const EditionFlag = memo(function EditionFlag({ id, className = 'w-5 h-3.5' }: { id: BoardEdition; className?: string }) {
  const country =
    id === 'london' ? 'uk'
      : id === 'tokyo' ? 'japan'
        : id === 'newyork' ? 'usa'
          : id === 'dubai' ? 'uae'
            : id === 'paris' ? 'france'
              : id;

  switch (country) {
    case 'indian':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] shrink-0 border border-white/20`} aria-hidden="true">
          <rect width="24" height="5.34" fill="#FF9933" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.66" width="24" height="5.34" fill="#138808" />
          <circle cx="12" cy="8" r="2" fill="none" stroke="#000080" strokeWidth="1" />
        </svg>
      );
    case 'usa':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] shrink-0 border border-white/20`} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="0" width="24" height="2.3" fill="#B22234" />
          <rect y="4.6" width="24" height="2.3" fill="#B22234" />
          <rect y="9.2" width="24" height="2.3" fill="#B22234" />
          <rect y="13.7" width="24" height="2.3" fill="#B22234" />
          <rect width="11" height="9" fill="#3C3B6E" />
          <circle cx="3.2" cy="3" r="0.8" fill="#FFFFFF" />
          <circle cx="7.4" cy="3" r="0.8" fill="#FFFFFF" />
          <circle cx="5.3" cy="5.8" r="0.8" fill="#FFFFFF" />
        </svg>
      );
    case 'uk':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] shrink-0 border border-white/20`} aria-hidden="true">
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0l24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0 0l24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.6" />
          <path d="M12 0v16M0 8h24" stroke="#FFFFFF" strokeWidth="4.6" />
          <path d="M12 0v16M0 8h24" stroke="#C8102E" strokeWidth="2.6" />
        </svg>
      );
    case 'japan':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] shrink-0 border border-white/20`} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="4.5" fill="#BC002D" />
        </svg>
      );
    case 'uae':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] shrink-0 border border-white/20`} aria-hidden="true">
          <rect x="6" y="0" width="18" height="5.34" fill="#00732F" />
          <rect x="6" y="5.33" width="18" height="5.34" fill="#FFFFFF" />
          <rect x="6" y="10.66" width="18" height="5.34" fill="#000000" />
          <rect width="6.5" height="16" fill="#FF0000" />
        </svg>
      );
    case 'france':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] shrink-0 border border-white/20`} aria-hidden="true">
          <rect x="0" width="8" height="16" fill="#002395" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#ED2939" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px] shrink-0 border border-white/20`} aria-hidden="true">
          <rect width="24" height="16" fill="#0F172A" />
          <circle cx="12" cy="8" r="5.5" fill="#0284C7" />
          <path d="M8.5 6.5c1.5-.8 2.5.4 3.5-.3s1.2-1.2 2.5-.6c.5.8 0 2-.9 2.5-.9.5-1.5 1.9-2.7 1.7-1.2-.2-2.6-1.5-2.4-3.3Z" fill="#22C55E" />
        </svg>
      );
  }
});

/** Inline "More Editions →" disclosure: extra chips appear in place instead of a dropdown panel. */
function MoreEditionsToggle({
  open,
  controls,
  onToggle,
  className = '',
}: {
  open: boolean;
  controls: string;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={`inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 px-3.5 py-1 rounded-full border border-amber-300/40 bg-amber-400/10 text-xs font-bold text-amber-200 hover:bg-amber-400/20 transition-colors ${className}`}
    >
      More Editions
      <ArrowRight
        aria-hidden="true"
        className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
      />
    </button>
  );
}

const HOME_ACTION_CLASS = "inline-flex h-12 w-[min(100%,8.5rem)] sm:w-44 items-center justify-center gap-1.5 rounded-full border px-2 py-1 text-center font-['Plus_Jakarta_Sans',sans-serif] text-sm font-bold leading-tight active:scale-[0.98] transition";

/** Preview artwork that exists per edition; editions without an asset use the fallback panel. */
const EDITION_PREVIEW_IMAGES: Partial<Record<BoardEdition, string>> = {
  indian: 'screenshots/india-edition.jpg',
  classic: 'screenshots/classic-board.jpg',
};

function EditionPreview({
  src,
  edition,
  label,
  title,
}: {
  src?: string;
  edition: BoardEdition;
  label: string;
  title: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      data-testid="edition-preview"
      data-edition={edition}
      className="rounded-2xl overflow-hidden border border-white/15 bg-black/30 aspect-[16/9]"
    >
      {src && !failed ? (
        <img
          src={src}
          alt={`${label} edition board preview`}
          width={1280}
          height={800}
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label={`${label} edition board (preview image not available)`}
          className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-950 via-[#141926] to-slate-950 text-center px-4"
        >
          <EditionFlag id={edition} className="w-10 h-7" />
          <span className="font-['Lilita_One',sans-serif] text-xl text-amber-200 tracking-wide">{title}</span>
          <span className="text-[11px] text-slate-300">40-space board · preview coming soon</span>
        </div>
      )}
    </div>
  );
}

const EditionChip = memo(function EditionChip({
  id,
  label,
  selected,
  onSelect,
}: {
  id: BoardEdition;
  label: string;
  selected: boolean;
  onSelect: (id: BoardEdition) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(id)}
      className={`inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold border transition-colors ${selected
        ? 'bg-emerald-400 text-slate-950 border-emerald-300 shadow-sm'
        : 'bg-white/5 border-white/25 text-slate-200 hover:bg-white/10'
        }`}
    >
      <EditionFlag id={id} className="w-4 h-3" />
      <span>{label}</span>
      {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
    </button>
  );
});

const EditionCard = memo(function EditionCard({
  id,
  label,
  subtitle,
  description,
  highlight,
  selected,
  onSelect,
}: {
  id: BoardEdition;
  label: string;
  subtitle: string;
  description: string;
  highlight: string;
  selected: boolean;
  onSelect: (id: BoardEdition) => void;
}) {
  return (
    <div
      className={`gs-surface rounded-[22px] p-4 border flex flex-col justify-between gap-3 transition-colors ${selected
        ? 'bg-emerald-950/50 border-emerald-400/70'
        : 'bg-[#141926]/90 border-white/15'
        }`}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-['Fredoka',sans-serif] text-base font-bold text-white">
            <EditionFlag id={id} className="w-5 h-3.5" />
            <span>{label}</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-amber-200">
            {id === 'indian' ? 'Default' : subtitle}
          </span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{description}</p>
        <p className="text-[11px] font-semibold text-emerald-300/95">Spaces: {highlight}</p>
      </div>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(id)}
        className={`min-h-11 w-full py-1.5 rounded-full text-xs font-bold border transition-colors ${selected
          ? 'bg-emerald-400 text-slate-950 border-emerald-300'
          : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
          }`}
      >
        {selected ? 'Selected Edition ✓' : `Select ${label}`}
      </button>
    </div>
  );
});

export function Landing() {
  const navigate = useNavigate();
  const { user, guestLogin } = useAuth();
  const startLocalGame = useGameStore((s) => s.startLocalGame);
  const [edition, setEdition] = useState<BoardEdition>(
    () =>
      (typeof localStorage !== 'undefined' &&
        (localStorage.getItem('greedstreet_edition') as BoardEdition)) ||
      'indian'
  );
  const [quickDifficulty, setQuickDifficulty] = useState<AIDifficulty>(AIDifficulty.MEDIUM);
  const [pickerMoreOpen, setPickerMoreOpen] = useState(
    () => WORLD_EDITIONS.find((e) => e.id === edition)?.category !== 'country'
  );
  const [catalogMoreOpen, setCatalogMoreOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [onlineInfoOpen, setOnlineInfoOpen] = useState(false);
  const [aiInfoOpen, setAiInfoOpen] = useState(false);
  const [showRulebook, setShowRulebook] = useState(false);
  const [playerNameInput, setPlayerNameInput] = useState<string>(() =>
    user?.username ||
    (typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_player_name') || '' : '')
  );

  useEffect(() => {
    if (user?.username) {
      setPlayerNameInput(user.username);
    }
  }, [user?.username]);

  const assetBase = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';

  const selectedEditionMeta =
    WORLD_EDITIONS.find((e) => e.id === edition) ?? WORLD_EDITIONS[0];
  // Board lookups are expensive, so compute every edition's highlight line only once.
  const editionHighlights = useMemo(
    () =>
      Object.fromEntries(
        WORLD_EDITIONS.map((ed) => {
          const board = getBoardForEdition(ed.id);
          return [ed.id, [board[1], board[24], board[39]].filter(Boolean).map((s) => s.name).join(' • ')];
        })
      ) as Record<BoardEdition, string>,
    []
  );

  const GAMEPLAY_SCREENSHOTS = [
    {
      src: `${assetBase}screenshots/classic-board.jpg`,
      title: 'Classic 2.5D Board & Live HUD',
      alt: 'GREEDSTREET Classic edition 2.5D board gameplay showing player pawns, property tiles, center dice, and live player cards',
    },
    {
      src: `${assetBase}screenshots/india-edition.jpg`,
      title: 'Vyapar India World Edition',
      alt: 'GREEDSTREET Vyapar India board edition featuring Indian cities and landmarks across 40 playable tiles',
    },
    {
      src: `${assetBase}screenshots/match-setup.jpg`,
      title: 'Online, Friend Rooms & Match Setup',
      alt: 'GREEDSTREET match setup screen with Worldwide Online Multiplayer, Public and Private Friend Rooms, Board Editions, and House Rules',
    },
    {
      src: `${assetBase}screenshots/rulebook-modal.jpg`,
      title: 'Built-In Searchable Rule Book',
      alt: 'Built-in searchable GREEDSTREET Rule Book modal displaying setup constants, rent schedules, and Jail mechanics',
    },
  ];

  const handleSelectEdition = useCallback((nextEdition: BoardEdition) => {
    setEdition(nextEdition);
    try {
      localStorage.setItem('greedstreet_edition', nextEdition);
    } catch {
      // ignore
    }
  }, []);

  const handleQuickMatch = async () => {
    const humanName =
      playerNameInput.trim() || user?.username?.trim() || pickFunnyPlayerName();
    try {
      localStorage.setItem('greedstreet_player_name', humanName);
    } catch {
      // ignore
    }
    if (!user && humanName) {
      void guestLogin(humanName).catch(() => { });
    }
    const [ai1, ai2, ai3] = pickRandomAINames(3, [humanName]);
    const gameId = await startLocalGame(
      [
        { name: humanName, isAI: false, color: '#10B981', avatarUrl: getStoredAvatar() || undefined },
        { name: ai1, isAI: true, aiDifficulty: quickDifficulty, color: '#F59E0B' },
        { name: ai2, isAI: true, aiDifficulty: quickDifficulty, color: '#2563EB' },
        { name: ai3, isAI: true, aiDifficulty: quickDifficulty, color: '#EF4444' },
      ],
      { boardEdition: edition }
    );
    navigate(`/game/${gameId}`);
  };

  return (
    <div className="relative overflow-hidden min-h-[calc(100vh-64px)]">
      <GreedStreetBackdrop />
      <RulebookModal open={showRulebook} onClose={() => setShowRulebook(false)} />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 lg:pt-10 lg:pb-16 space-y-12 sm:space-y-16">
        {/* A. Hero Section */}
        <section aria-labelledby="hero-heading" className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-white/15 text-emerald-300 text-xs font-semibold tracking-wide">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Free Online Multiplayer Property Trading Board Game
            </div>

            <div className="space-y-3">
              <div
                role="img"
                aria-label="GREEDSTREET logo"
                className="inline-block -rotate-1 rounded-2xl border-4 border-amber-300 bg-gradient-to-b from-red-600 to-red-800 px-5 py-2 shadow-2xl outline outline-2 outline-slate-950"
              >
                <span
                  aria-hidden="true"
                  className="block font-['Lilita_One',sans-serif] text-3xl leading-none tracking-[0.08em] text-amber-200 drop-shadow-[0_3px_0_#451a03] sm:text-5xl"
                >
                  GREEDSTREET
                </span>
              </div>

              <h1
                id="hero-heading"
                className="font-['Lilita_One',sans-serif] text-4xl sm:text-5xl tracking-wide text-white leading-[1.08]"
              >
                Build Your Empire.{' '}
                <span className="text-amber-300">Rule the Streets.</span>
              </h1>

              <p className="font-['Plus_Jakarta_Sans',sans-serif] text-base sm:text-lg text-slate-200 max-w-xl leading-relaxed">
                Buy streets, negotiate trades and outsmart your rivals to become the wealthiest player — play online with others or locally against AI.
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowRulebook(true)}
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-amber-200 underline underline-offset-4 hover:text-amber-100"
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                New here? How to Play
              </button>
            </div>
          </div>

          {/* Right: Two Primary Game Modes (Play Online & Play vs AI) */}
          <div className="lg:col-span-5 space-y-4">
            {/* 1. Play Online */}
            <section
              aria-labelledby="mode-online-heading"
              className="gs-surface bg-[#141926]/95 border border-emerald-400/30 rounded-[28px] p-5 shadow-xl space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
                    <Globe2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="mode-online-heading" className="text-base font-bold text-white leading-tight">
                      Play Online
                    </h2>
                    <p className="text-xs text-slate-300">Play against other people.</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-expanded={onlineInfoOpen}
                  aria-controls="play-online-info"
                  aria-label="More info about Play Online"
                  title="Includes Online Quick Match, Create Room, and Join Room (public or private rooms)."
                  onClick={() => setOnlineInfoOpen((open) => !open)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 shrink-0 transition-colors"
                >
                  <Info className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {onlineInfoOpen && (
                <p
                  id="play-online-info"
                  className="gs-fade-in rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs text-slate-300 leading-relaxed"
                >
                  Opens Online Quick Match, Create Room, and Join Room for public tables or password-protected private games with friends.
                </p>
              )}

              <div className="flex justify-center pt-0.5">
                <Link
                  to="/play"
                  className={`${HOME_ACTION_CLASS} border-transparent bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-lg`}
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  Play Online
                </Link>
              </div>
            </section>

            {/* 2. Play vs AI */}
            <section
              aria-labelledby="mode-ai-heading"
              className="gs-surface bg-[#141926]/95 border border-amber-300/30 rounded-[28px] p-5 shadow-xl space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-amber-500/15 border border-amber-300/30 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="mode-ai-heading" className="text-base font-bold text-white leading-tight">
                      Play vs AI
                    </h2>
                    <p className="text-xs text-slate-300">Play against AI.</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-expanded={aiInfoOpen}
                  aria-controls="play-ai-info"
                  aria-label="More info about Play vs AI"
                  title="Starts a local match on this device against 3 AI opponents (not online matchmaking)."
                  onClick={() => setAiInfoOpen((open) => !open)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 shrink-0 transition-colors"
                >
                  <Info className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {aiInfoOpen && (
                <p
                  id="play-ai-info"
                  className="gs-fade-in rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs text-slate-300 leading-relaxed"
                >
                  Starts an offline local game on this device against 3 AI opponents. Use Customize to pick a board edition, AI difficulty, or your name.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/25 border border-white/10 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <EditionFlag id={selectedEditionMeta.id} className="w-4 h-3" />
                  <span>{selectedEditionMeta.label}</span>
                </span>
                <span className="font-semibold text-amber-300 capitalize">
                  {quickDifficulty} AI
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-0.5">
                <button
                  type="button"
                  onClick={handleQuickMatch}
                  className={`${HOME_ACTION_CLASS} border-transparent bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg`}
                >
                  Start Game
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-expanded={customizeOpen}
                  aria-controls="ai-customize"
                  onClick={() => setCustomizeOpen((open) => !open)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/25 bg-white/5 px-3.5 text-xs font-semibold text-slate-100 hover:bg-white/10 transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  Customize
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${customizeOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>

              {customizeOpen && (
                <div id="ai-customize" className="gs-fade-in space-y-3 border-t border-white/10 pt-3">
                  <section aria-labelledby="edition-picker-heading" className="space-y-2">
                    <h3 id="edition-picker-heading" className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                      Select Board Edition
                    </h3>
                    <div role="group" aria-label="Country editions" className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 w-16 shrink-0">
                        Countries
                      </span>
                      {EDITIONS_BY_CATEGORY.country.map((ed) => (
                        <EditionChip
                          key={ed.id}
                          id={ed.id}
                          label={ed.label}
                          selected={edition === ed.id}
                          onSelect={handleSelectEdition}
                        />
                      ))}
                      <MoreEditionsToggle open={pickerMoreOpen} controls="more-editions" onToggle={() => setPickerMoreOpen((open) => !open)} />
                    </div>
                    <div id="more-editions" hidden={!pickerMoreOpen} className="space-y-1.5 gs-fade-in">
                      {(
                        [
                          { key: 'city', label: 'Cities' },
                          { key: 'classic', label: 'Classic' },
                        ] as const
                      ).map((group) => (
                        <div key={group.key} role="group" aria-label={`${group.label} editions`} className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 w-16 shrink-0">
                            {group.label}
                          </span>
                          {EDITIONS_BY_CATEGORY[group.key].map((ed) => (
                            <EditionChip
                              key={ed.id}
                              id={ed.id}
                              label={ed.label}
                              selected={edition === ed.id}
                              onSelect={handleSelectEdition}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  </section>

                  <EditionPreview
                    key={selectedEditionMeta.id}
                    src={EDITION_PREVIEW_IMAGES[selectedEditionMeta.id] ? `${assetBase}${EDITION_PREVIEW_IMAGES[selectedEditionMeta.id]}` : undefined}
                    edition={selectedEditionMeta.id}
                    label={selectedEditionMeta.label}
                    title={selectedEditionMeta.centerTitle}
                  />

                  <div>
                    <label
                      htmlFor="landing-display-name"
                      className="block text-[11px] font-semibold text-slate-200 mb-1"
                    >
                      Guest Display Name
                    </label>
                    <input
                      id="landing-display-name"
                      type="text"
                      value={playerNameInput}
                      onChange={(e) => setPlayerNameInput(e.target.value)}
                      aria-describedby="landing-display-name-hint"
                      placeholder="Your Name (blank = funny random name)"
                      className="w-full min-h-11 px-4 py-2 rounded-full bg-black/30 border border-white/25 text-white text-sm focus:outline-none focus:border-emerald-400"
                    />
                    <p id="landing-display-name-hint" className="sr-only">
                      Leave blank to get a random name.
                    </p>
                  </div>

                  <div role="group" aria-labelledby="ai-difficulty-label" className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span id="ai-difficulty-label" className="font-semibold text-slate-200 flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        AI Difficulty
                      </span>
                      <span className="font-semibold text-amber-300 uppercase" aria-live="polite">
                        {quickDifficulty}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-black/30 border border-white/10">
                      {[AIDifficulty.EASY, AIDifficulty.MEDIUM, AIDifficulty.HARD].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          aria-pressed={quickDifficulty === lvl}
                          onClick={() => setQuickDifficulty(lvl)}
                          className={`inline-flex min-h-10 items-center justify-center gap-1 rounded-full text-xs font-semibold capitalize transition-colors ${quickDifficulty === lvl
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'text-slate-200 hover:text-white hover:bg-white/10'
                            }`}
                        >
                          {quickDifficulty === lvl && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        </section>

        {/* B. World Editions */}
        <section id="editions" aria-labelledby="editions-heading" className="scroll-mt-24 space-y-6">
          <div className="space-y-1.5">
            <h2
              id="editions-heading"
              className="font-['Lilita_One',sans-serif] text-2xl sm:text-3xl text-white tracking-wide"
            >
              12 Playable World Board Editions
            </h2>
            <p className="text-sm text-slate-200 max-w-2xl">
              Explore multi-city Country Editions (India selected by default), iconic City Editions, or Classic GREEDSTREET. Selecting an edition below updates your quick-start board.
            </p>
          </div>

          {(
            [
              { category: 'country', title: 'Country Editions' },
              { category: 'city', title: 'City Editions' },
              { category: 'classic', title: 'Classic Edition' },
            ] as const
          ).map((group) => {
            return (
              <div
                key={group.category}
                id={group.category === 'country' ? undefined : `more-editions-catalog-${group.category}`}
                hidden={group.category !== 'country' && !catalogMoreOpen}
                className={`space-y-2.5 ${group.category === 'country' ? '' : 'gs-fade-in'}`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="font-['Fredoka',sans-serif] text-sm font-bold uppercase tracking-wider text-amber-300">
                    {group.title}
                  </h3>
                  {group.category === 'country' && (
                    <MoreEditionsToggle
                      open={catalogMoreOpen}
                      controls="more-editions-catalog-city more-editions-catalog-classic"
                      onToggle={() => setCatalogMoreOpen((open) => !open)}
                    />
                  )}
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {EDITIONS_BY_CATEGORY[group.category].map((ed) => (
                    <EditionCard
                      key={ed.id}
                      id={ed.id}
                      label={ed.label}
                      subtitle={ed.subtitle}
                      description={EDITION_DESCRIPTIONS[ed.id]}
                      highlight={editionHighlights[ed.id]}
                      selected={edition === ed.id}
                      onSelect={handleSelectEdition}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {/* C. How to Play */}
        <section id="how-to-play" aria-labelledby="howto-heading" className="scroll-mt-24 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <h2
                id="howto-heading"
                className="font-['Lilita_One',sans-serif] text-2xl sm:text-3xl text-white tracking-wide"
              >
                How to Play GREEDSTREET
              </h2>
              <p className="text-sm text-slate-200 max-w-2xl">
                New to property trading board games? Follow these six straightforward steps to start your first match.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRulebook(true)}
              className="inline-flex min-h-11 items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-amber-200 text-xs font-bold border border-white/20 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Open Full Searchable Rule Book
            </button>
          </div>

          <ol className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 list-none p-0 m-0">
            {HOW_TO_PLAY_STEPS.map((item) => (
              <li
                key={item.step}
                className="gs-surface bg-[#141926]/90 border border-white/15 rounded-[24px] p-5 space-y-2.5"
              >
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 font-['Fredoka',sans-serif] text-xs font-bold">
                  Step {item.step}
                </span>
                <h3 className="text-base font-bold text-white">{item.title}</h3>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{item.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* D. About GREEDSTREET */}
        <section id="about" aria-labelledby="about-heading" className="scroll-mt-24">
          <div className="gs-surface bg-[#141926]/90 border border-white/15 rounded-[28px] p-6 sm:p-8 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-bold uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              About GREEDSTREET
            </div>
            <h2
              id="about-heading"
              className="font-['Lilita_One',sans-serif] text-2xl sm:text-3xl text-white tracking-wide"
            >
              A Classic Property Trading Strategy Game Built for Instant Browser Play
            </h2>
            <div className="grid md:grid-cols-2 gap-5 text-sm text-slate-300 leading-relaxed">
              <p>
                <strong>GREEDSTREET</strong> brings tabletop property trading and deal-making directly to your browser. Every match starts on GO with equal starting cash and 40 playable board spaces spanning colored street groups, railroads, utilities, taxes, Chance, Community Chest, and Jail.
              </p>
              <p>
                Victory rewards sharp timing and negotiation: decide when to buy at face value, when to spark a live auction, how to structure fair trades with friends or AI, when to mortgage deeds for cash, and when to develop monopolies with houses and hotels.
              </p>
            </div>
          </div>
        </section>

        {/* C. Game Features */}
        <section id="features" aria-labelledby="features-heading" className="scroll-mt-24 space-y-6">
          <div className="space-y-1.5">
            <h2
              id="features-heading"
              className="font-['Lilita_One',sans-serif] text-2xl sm:text-3xl text-white tracking-wide"
            >
              GREEDSTREET Game Features
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Play online with friends worldwide or challenge intelligent AI opponents — all free inside your browser.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CORE_FEATURES.map((mode) => (
              <article
                key={mode.title}
                className="gs-surface bg-[#141926]/90 border border-white/15 rounded-[24px] p-5 space-y-3"
              >
                <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center ${mode.accent}`}>
                  <mode.icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white">{mode.title}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{mode.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* F. Genuine Gameplay Screenshots */}
        <section id="screenshots" aria-labelledby="screenshots-heading" className="scroll-mt-24 space-y-6">
          <div className="space-y-1.5">
            <h2
              id="screenshots-heading"
              className="font-['Lilita_One',sans-serif] text-2xl sm:text-3xl text-white tracking-wide"
            >
              Gameplay Screenshots
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Take a closer look at GREEDSTREET’s 2.5D board view, Vyapar India map, multiplayer match lobby, and built-in Rule Book.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {GAMEPLAY_SCREENSHOTS.map((shot) => (
              <figure
                key={shot.title}
                className="gs-surface bg-[#141926]/90 border border-white/15 rounded-[24px] overflow-hidden shadow-lg"
              >
                <div className="aspect-[16/10] bg-black/30 overflow-hidden">
                  <img
                    src={shot.src}
                    alt={shot.alt}
                    width={1280}
                    height={800}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </div>
                <figcaption className="px-4 py-3 text-xs sm:text-sm font-bold text-white flex items-center justify-between gap-2">
                  <span>{shot.title}</span>
                  <span className="text-[11px] font-medium text-slate-400">In-Game View</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* G. Frequently Asked Questions */}
        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-24 space-y-6">
          <div className="space-y-1.5">
            <h2
              id="faq-heading"
              className="font-['Lilita_One',sans-serif] text-2xl sm:text-3xl text-white tracking-wide"
            >
              Frequently Asked Questions
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Quick answers about playing GREEDSTREET online, inviting friends, game editions, and supported devices.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-3.5">
            {FAQ_ITEMS.map((item) => (
              <details
                key={item.question}
                className="gs-surface group bg-[#141926]/90 border border-white/15 rounded-2xl p-4"
              >
                <summary className="cursor-pointer list-none flex min-h-11 items-center justify-between gap-3 font-bold text-sm text-white rounded-lg">
                  <span>{item.question}</span>
                  <ChevronDown aria-hidden="true" className="w-4 h-4 text-amber-300 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* H. Final Call to Action */}
        <section aria-labelledby="cta-heading">
          <div className="gs-surface bg-gradient-to-br from-emerald-950/90 via-[#141926]/95 to-slate-950 border-2 border-emerald-400/40 rounded-[28px] p-7 sm:p-10 text-center space-y-4 shadow-2xl">
            <Sparkles className="w-8 h-8 text-amber-300 mx-auto" />
            <h2
              id="cta-heading"
              className="font-['Lilita_One',sans-serif] text-3xl sm:text-4xl text-white tracking-wide"
            >
              Ready to Build Your Empire?
            </h2>
            <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto">
              Gather your friends, make your moves and become the ultimate GREEDSTREET champion.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <a
                href="#hero-heading"
                className="inline-flex min-h-12 items-center gap-2 px-8 py-3.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-['Lilita_One',sans-serif] text-lg tracking-wide shadow-xl active:scale-[0.98] transition-all"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                Choose Mode &amp; Play
              </a>
            </div>
          </div>
        </section>

        {/* I. Semantic Footer */}
        <footer className="gs-surface bg-[#0b1310]/90 border border-white/15 rounded-[24px] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="space-y-2 max-w-sm">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-red-500 to-red-700 border border-amber-300 flex items-center justify-center">
                  <span className="font-['Lilita_One',sans-serif] text-amber-200 text-base">G</span>
                </div>
                <span className="font-['Lilita_One',sans-serif] text-lg tracking-wider text-white">
                  GREEDSTREET
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Free online multiplayer property trading and strategy board game playable across desktop and mobile browsers.
              </p>
            </div>

            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-300">
              <a href="#hero-heading" className="hover:text-white transition-colors">
                Home
              </a>
              <a href="#about" className="hover:text-white transition-colors">
                About
              </a>
              <a href="#features" className="hover:text-white transition-colors">
                Features
              </a>
              <a href="#how-to-play" className="hover:text-white transition-colors">
                How to Play
              </a>
              <a href="#editions" className="hover:text-white transition-colors">
                Editions
              </a>
              <a href="#screenshots" className="hover:text-white transition-colors">
                Screenshots
              </a>
              <button
                type="button"
                onClick={() => setShowRulebook(true)}
                className="hover:text-white transition-colors text-left"
              >
                Game Rules
              </button>
              <a href="#faq" className="hover:text-white transition-colors">
                FAQ
              </a>
              <Link to="/play" className="text-emerald-300 hover:text-emerald-200 transition-colors">
                Play Online
              </Link>
              <Link to="/settings" className="hover:text-white transition-colors">
                Settings
              </Link>
              <a
                href="https://github.com/mexorb/greedstreet-game"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-white transition-colors"
              >
                GitHub
                <ExternalLink className="w-3 h-3" />
              </a>
            </nav>
          </div>

          <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <p>© {new Date().getFullYear()} GREEDSTREET. All rights reserved.</p>
            <p>12 World Board Editions • AI &amp; Multiplayer • Hosted on GitHub Pages</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
