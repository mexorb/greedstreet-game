// Monopoly Game Title Screen
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Users, Bot, Sparkles, ArrowRight, Play, Dice5, Crown } from 'lucide-react';
import { Button } from '@monopoly/ui-components';
import { AIDifficulty } from '@monopoly/shared';
import { useGameStore } from '../store/gameStore';

const MINI_DEEDS = [
  { name: 'BOARDWALK', price: '$400', color: '#1E3A8A', text: '#FFFFFF' },
  { name: 'PARK PLACE', price: '$350', color: '#1E3A8A', text: '#FFFFFF' },
  { name: 'MARVIN GARDENS', price: '$280', color: '#F2D024', text: '#0F172A' },
  { name: 'ILLINOIS AVE.', price: '$240', color: '#D92B2B', text: '#FFFFFF' },
];

const GAME_MODES = [
  {
    icon: Users,
    title: 'Pass & Play',
    description: 'Gather 2–6 friends around one screen for classic tabletop Monopoly.',
    accent: 'from-emerald-500/20 to-emerald-900/10 border-emerald-500/30',
  },
  {
    icon: Bot,
    title: 'Smart AI Bots',
    description: 'Challenge Easy, Medium, or Hard AI opponents that buy, build, and trade.',
    accent: 'from-amber-500/20 to-amber-900/10 border-amber-500/30',
  },
  {
    icon: Sparkles,
    title: 'House Rules',
    description: 'Customize starting cash, Free Parking jackpots, and auction rules.',
    accent: 'from-rose-500/20 to-rose-900/10 border-rose-500/30',
  },
];

export function Landing() {
  const navigate = useNavigate();
  const startLocalGame = useGameStore((s) => s.startLocalGame);

  const handleQuickMatch = async () => {
    const gameId = await startLocalGame([
      { name: 'Player 1', isAI: false },
      { name: 'Mr. Bot', isAI: true, aiDifficulty: AIDifficulty.MEDIUM },
    ]);
    navigate(`/game/${gameId}`);
  };

  return (
    <div className="relative overflow-hidden">
      {/* Subtle tabletop ambient glow */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 left-1/3 w-[520px] h-[520px] rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-[420px] h-[420px] rounded-full bg-amber-500/10 blur-3xl" />
      </div>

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
              <div className="inline-block bg-gradient-to-r from-red-600 via-red-600 to-red-700 border-4 border-white/95 outline outline-2 outline-black/60 px-6 py-2.5 rounded-lg shadow-2xl transform -rotate-1">
                <h1 className="font-serif text-4xl sm:text-6xl font-black tracking-[0.14em] text-white drop-shadow">
                  MONOPOLY
                </h1>
              </div>
              <p className="text-xl sm:text-2xl text-emerald-100/90 font-medium pt-2 max-w-xl leading-relaxed">
                Roll the dice, buy iconic properties, build houses &amp; hotels, and bankrupt your rivals—right in your browser.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Button size="xl" onClick={handleQuickMatch}>
                <span className="flex items-center gap-2">
                  <Play className="w-5 h-5 fill-current" />
                  Quick Match vs AI
                </span>
              </Button>
              <Button variant="outline" size="xl" asChild>
                <Link to="/play">
                  <span className="flex items-center gap-2">
                    Custom Game Setup
                    <ArrowRight className="w-5 h-5" />
                  </span>
                </Link>
              </Button>
            </div>
          </motion.div>

          {/* Right Tabletop Showcase */}
          <motion.div
            className="lg:col-span-5"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <div className="relative bg-gradient-to-br from-[#193527] to-[#0c1d15] border-2 border-emerald-700/50 rounded-3xl p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold uppercase tracking-widest text-emerald-300/80">
                  Classic Title Deeds
                </span>
                <div className="flex items-center gap-1.5 text-amber-300 text-xs font-bold">
                  <Dice5 className="w-4 h-4" />
                  Instant Play
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {MINI_DEEDS.map((deed) => (
                  <div
                    key={deed.name}
                    className="bg-[#f4f8f4] text-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-lg transform hover:-translate-y-1 transition-transform"
                  >
                    <div
                      className="px-3 py-2 text-center font-extrabold text-[11px] tracking-wider border-b-2 border-slate-900"
                      style={{ backgroundColor: deed.color, color: deed.text }}
                    >
                      {deed.name}
                    </div>
                    <div className="p-3 text-center">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                        List Price
                      </p>
                      <p className="text-lg font-black text-slate-900">{deed.price}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 pt-4 border-t border-emerald-800/60 flex items-center justify-between text-xs text-emerald-200/80">
                <span>40 Classic Board Spaces</span>
                <span className="text-amber-300 font-semibold">No Login Required</span>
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
