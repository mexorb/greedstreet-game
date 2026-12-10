// Monopoly Game Title Screen
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Bot, Sparkles, ArrowRight, Play, Dice5, Crown, BookOpen, Globe2, Gavel } from 'lucide-react';
import { AIDifficulty, WORLD_EDITIONS, getBoardForEdition, formatMoney, type BoardEdition } from '@monopoly/shared';
import { useGameStore } from '../store/gameStore';
import { useAuth } from '../hooks/useAuth';
import { getStoredAvatar } from '../services/avatar';
import { pickFunnyPlayerName, pickRandomAINames } from '../services/localAI';
import { GreedStreetBackdrop } from '../components/GreedStreetBackdrop';
import { RulebookModal } from '../components/RulebookModal';

const GAME_MODES = [
  {
    icon: Users,
    title: 'Online & Friends',
    description: 'Queue worldwide with zero admin or host private password rooms with share links.',
    accent: 'from-emerald-500/20 to-emerald-900/10 border-emerald-500/30',
  },
  {
    icon: Bot,
    title: 'Smart AI Bots',
    description: 'Challenge Easy, Medium, or Hard GreedStreet AI opponents that buy, build, and trade.',
    accent: 'from-amber-500/20 to-amber-900/10 border-amber-500/30',
  },
  {
    icon: Sparkles,
    title: 'Official & Custom Rules',
    description: 'Plays official GreedStreet rules by default, with optional Free Parking & tax house rules.',
    accent: 'from-rose-500/20 to-rose-900/10 border-rose-500/30',
  },
];

export function Landing() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const startLocalGame = useGameStore((s) => s.startLocalGame);
  const [edition, setEdition] = useState<BoardEdition>('classic');
  const [quickDifficulty, setQuickDifficulty] = useState<AIDifficulty>(AIDifficulty.MEDIUM);
  const [showRulebook, setShowRulebook] = useState(false);
  const [playerNameInput, setPlayerNameInput] = useState<string>(() =>
    typeof localStorage !== 'undefined' ? localStorage.getItem('greedstreet_player_name') || '' : ''
  );

  const selectedEditionMeta =
    WORLD_EDITIONS.find((e) => e.id === edition) ?? WORLD_EDITIONS[0];
  const editionBoard = getBoardForEdition(edition);
  const spotlightSpaces = [editionBoard[39], editionBoard[37], editionBoard[24]].filter(
    Boolean
  );

  const handleQuickMatch = async () => {
    const humanName =
      playerNameInput.trim() || user?.username?.trim() || pickFunnyPlayerName();
    try {
      localStorage.setItem('greedstreet_player_name', humanName);
    } catch {
      // ignore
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

      {/* Hero Section */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          {/* Left Copy & CTAs */}
          <motion.div
            className="lg:col-span-7 space-y-6"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-semibold uppercase tracking-widest">
              <Crown className="w-3.5 h-3.5" />
              Classic Board Game • Browser Edition
            </div>

            <div className="space-y-3">
              <div className="inline-block bg-gradient-to-b from-red-600 to-red-800 border-4 border-amber-300 outline outline-2 outline-slate-950 px-6 py-2.5 rounded-2xl shadow-2xl transform -rotate-1">
                <h1 className="font-['Lilita_One',sans-serif] text-4xl sm:text-6xl tracking-[0.08em] text-amber-200 drop-shadow-[0_3px_0_#451a03]">
                  GREEDSTREET
                </h1>
              </div>
              <p className="font-['Fredoka',sans-serif] text-lg sm:text-xl text-slate-100 font-medium pt-2 max-w-xl leading-relaxed">
                Roll the dice, claim SUNSET AVE to GREEDSTREET, build 3D houses &amp; hotels, and rule the city under classic original GreedStreet rules.
              </p>
            </div>

            {/* Quick Edition Picker */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 mr-1">
                World Edition:
              </span>
              {WORLD_EDITIONS.map((ed) => (
                <button
                  key={ed.id}
                  type="button"
                  onClick={() => setEdition(ed.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                    edition === ed.id
                      ? 'bg-sky-500 border-white text-white shadow'
                      : 'bg-white/10 border-white/20 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {ed.flag} {ed.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleQuickMatch}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-emerald-400 to-green-500 hover:brightness-105 text-slate-950 font-['Lilita_One',sans-serif] text-lg tracking-wide border-2 border-slate-950 border-b-4 shadow-xl active:translate-y-0.5 transition-all"
              >
                <Play className="w-5 h-5 fill-current" />
                QUICK MATCH VS AI
              </button>
              <Link
                to="/play"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-gradient-to-r from-amber-300 to-orange-400 hover:brightness-105 text-slate-950 font-['Fredoka',sans-serif] text-sm font-bold border-2 border-slate-950 border-b-4 shadow-xl active:translate-y-0.5 transition-all"
              >
                Play Online / Friends
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setShowRulebook(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/15 hover:bg-white/25 text-white font-['Fredoka',sans-serif] text-sm font-bold border-2 border-white/30 border-b-4 shadow-lg active:translate-y-0.5 transition-all"
              >
                <BookOpen className="w-4 h-4 text-amber-300" />
                Rule Book / How to Play
              </button>
            </div>
          </motion.div>

          {/* Right: Live Edition Spotlight & Quick-Start Hub */}
          <motion.div
            className="lg:col-span-5"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.08 }}
          >
            <div className="relative bg-[#1b223d]/85 backdrop-blur-2xl border-2 border-amber-300/45 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-sky-300" />
                  <span className="font-['Fredoka',sans-serif] text-sm font-bold text-white">
                    {selectedEditionMeta.flag} {selectedEditionMeta.centerTitle}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold">
                  <Dice5 className="w-3.5 h-3.5" />
                  Instant Play
                </span>
              </div>

              {/* Iconic Properties in Selected Edition */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Top Iconic Landmarks in This Edition
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {spotlightSpaces.map((sp) => (
                    <div
                      key={sp.name}
                      className="rounded-2xl bg-black/30 border border-white/15 p-2.5 text-center hover:border-amber-300/60 transition-colors"
                    >
                      <p className="font-['Fredoka',sans-serif] text-xs font-bold text-amber-200 truncate">
                        {sp.name}
                      </p>
                      <p className="text-sm font-black text-white mt-0.5">
                        {formatMoney(sp.price)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Player Name & AI Difficulty Selector */}
              <div className="rounded-2xl bg-black/25 border border-white/15 p-3 space-y-2.5">
                <input
                  type="text"
                  value={playerNameInput}
                  onChange={(e) => setPlayerNameInput(e.target.value)}
                  placeholder="Your Name (blank = funny sarcastic name)"
                  className="w-full px-3.5 py-1.5 rounded-full bg-black/30 border border-white/20 text-white font-['Fredoka',sans-serif] text-xs focus:outline-none focus:border-amber-300"
                />
                <div className="flex items-center justify-between text-xs">
                  <span className="font-['Fredoka',sans-serif] font-bold text-slate-200 flex items-center gap-1.5">
                    <Gavel className="w-3.5 h-3.5 text-amber-300" />
                    Quick Match Bot Difficulty
                  </span>
                  <span className="text-[11px] font-bold text-amber-300 uppercase">
                    {quickDifficulty}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[AIDifficulty.EASY, AIDifficulty.MEDIUM, AIDifficulty.HARD].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setQuickDifficulty(lvl)}
                      className={`py-1.5 rounded-full font-['Fredoka',sans-serif] text-xs font-bold capitalize border transition-all ${
                        quickDifficulty === lvl
                          ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                          : 'bg-white/10 text-slate-300 border-white/15 hover:bg-white/20'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-white/15 flex items-center justify-between text-xs text-slate-200">
                <span>AI Bidding • Counter-Offers</span>
                <span className="text-amber-300 font-bold">No Login Required</span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Game Modes */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="grid md:grid-cols-3 gap-6">
          {GAME_MODES.map((mode) => (
            <div
              key={mode.title}
              className={`p-6 rounded-2xl bg-gradient-to-br ${mode.accent} border backdrop-blur-sm`}
            >
              <div className="w-11 h-11 rounded-xl bg-black/30 flex items-center justify-center mb-4">
                <mode.icon className="w-6 h-6 text-amber-300" />
              </div>
              <h3 className="text-lg font-bold text-white mb-1.5">{mode.title}</h3>
              <p className="text-sm text-emerald-100/75 leading-relaxed">{mode.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
