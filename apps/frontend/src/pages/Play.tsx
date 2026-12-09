import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bot, User, Plus, Trash2, Play as PlayIcon, Sparkles } from 'lucide-react';
import { Button, Input } from '@monopoly/ui-components';
import { AIDifficulty, DEFAULT_RULES_CONFIG } from '@monopoly/shared';
import {
  DEFAULT_PLAYER_COLORS,
  useGameStore,
  type LocalPlayerConfig,
} from '../store/gameStore';

export function Play() {
  const navigate = useNavigate();
  const startLocalGame = useGameStore((s) => s.startLocalGame);

  const [players, setPlayers] = useState<LocalPlayerConfig[]>([
    { name: 'Player 1', isAI: false, color: DEFAULT_PLAYER_COLORS[0] },
    {
      name: 'AI Bot 1',
      isAI: true,
      aiDifficulty: AIDifficulty.MEDIUM,
      color: DEFAULT_PLAYER_COLORS[1],
    },
  ]);

  const [startingMoney, setStartingMoney] = useState(DEFAULT_RULES_CONFIG.startingMoney);
  const [freeParkingJackpot, setFreeParkingJackpot] = useState(
    DEFAULT_RULES_CONFIG.freeParkingJackpot
  );
  const [auctionOnDecline, setAuctionOnDecline] = useState(
    DEFAULT_RULES_CONFIG.auctionOnDecline
  );
  const [freeParkingCollectsTaxes, setFreeParkingCollectsTaxes] = useState(
    DEFAULT_RULES_CONFIG.freeParkingCollectsTaxes
  );

  const addPlayer = () => {
    if (players.length >= 6) return;
    const idx = players.length;
    setPlayers([
      ...players,
      {
        name: `AI Bot ${idx}`,
        isAI: true,
        aiDifficulty: AIDifficulty.MEDIUM,
        color: DEFAULT_PLAYER_COLORS[idx % DEFAULT_PLAYER_COLORS.length],
      },
    ]);
  };

  const removePlayer = (index: number) => {
    if (players.length <= 2) return;
    setPlayers(players.filter((_, i) => i !== index));
  };

  const updatePlayer = (index: number, patch: Partial<LocalPlayerConfig>) => {
    setPlayers(players.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };

  const handleStart = async () => {
    const gameId = await startLocalGame(players, {
      startingMoney,
      freeParkingJackpot,
      auctionOnDecline,
      freeParkingCollectsTaxes,
    });
    navigate(`/game/${gameId}`);
  };

  return (
    <div className="py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="font-serif text-4xl font-black text-white tracking-wide mb-2">
            Game Setup
          </h1>
          <p className="text-emerald-100/75">
            Configure 2–6 players (Pass-and-Play or AI Bots) and choose your house rules.
          </p>
        </motion.div>

        {/* Players */}
        <section className="bg-[#0b2117]/90 border border-emerald-800/50 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-white">
              Players ({players.length}/6)
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={addPlayer}
              disabled={players.length >= 6}
            >
              <Plus className="w-4 h-4 mr-1" />
              Add Player
            </Button>
          </div>

          <div className="space-y-3">
            {players.map((player, index) => (
              <div
                key={index}
                className="flex flex-wrap items-center gap-3 p-3.5 bg-black/25 border border-emerald-800/40 rounded-xl"
              >
                <span
                  className="w-5 h-5 rounded-full border-2 border-white/80 shadow flex-shrink-0"
                  style={{
                    backgroundColor:
                      player.color || DEFAULT_PLAYER_COLORS[index % DEFAULT_PLAYER_COLORS.length],
                  }}
                />
                <div className="flex-1 min-w-[160px]">
                  <Input
                    value={player.name}
                    onChange={(e) => updatePlayer(index, { name: e.target.value })}
                    placeholder={`Player ${index + 1}`}
                  />
                </div>

                <Button
                  variant={player.isAI ? 'outline' : 'primary'}
                  size="sm"
                  onClick={() => updatePlayer(index, { isAI: false })}
                >
                  <User className="w-4 h-4 mr-1" />
                  Human
                </Button>
                <Button
                  variant={player.isAI ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() =>
                    updatePlayer(index, {
                      isAI: true,
                      aiDifficulty: player.aiDifficulty || AIDifficulty.MEDIUM,
                    })
                  }
                >
                  <Bot className="w-4 h-4 mr-1" />
                  AI
                </Button>

                {player.isAI && (
                  <select
                    value={player.aiDifficulty || AIDifficulty.MEDIUM}
                    onChange={(e) =>
                      updatePlayer(index, {
                        aiDifficulty: e.target.value as AIDifficulty,
                      })
                    }
                    className="bg-[#071510] border border-emerald-700/60 text-white text-sm rounded-lg px-2.5 py-1.5"
                  >
                    <option value={AIDifficulty.EASY}>Easy</option>
                    <option value={AIDifficulty.MEDIUM}>Medium</option>
                    <option value={AIDifficulty.HARD}>Hard</option>
                  </select>
                )}

                {players.length > 2 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removePlayer(index)}
                    aria-label="Remove player"
                  >
                    <Trash2 className="w-4 h-4 text-red-400" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* House Rules */}
        <section className="bg-[#0b2117]/90 border border-emerald-800/50 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-300" />
            <h2 className="text-xl font-bold text-white">House Rules</h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="bg-black/25 border border-emerald-800/40 rounded-xl p-4">
              <label className="block text-sm font-medium text-emerald-100 mb-2">
                Starting Money ($)
              </label>
              <Input
                type="number"
                value={startingMoney}
                min={500}
                max={5000}
                step={100}
                onChange={(e) => setStartingMoney(Number(e.target.value) || 1500)}
              />
            </div>

            <label className="flex items-center justify-between bg-black/25 border border-emerald-800/40 rounded-xl p-4 cursor-pointer">
              <div>
                <p className="font-medium text-white">Free Parking Jackpot</p>
                <p className="text-xs text-emerald-200/70">Collect taxes &amp; fines on Free Parking</p>
              </div>
              <input
                type="checkbox"
                checked={freeParkingJackpot}
                onChange={(e) => setFreeParkingJackpot(e.target.checked)}
                className="w-5 h-5 accent-red-600"
              />
            </label>

            <label className="flex items-center justify-between bg-black/25 border border-emerald-800/40 rounded-xl p-4 cursor-pointer">
              <div>
                <p className="font-medium text-white">Auction on Decline</p>
                <p className="text-xs text-emerald-200/70">Auction unbought properties</p>
              </div>
              <input
                type="checkbox"
                checked={auctionOnDecline}
                onChange={(e) => setAuctionOnDecline(e.target.checked)}
                className="w-5 h-5 accent-red-600"
              />
            </label>

            <label className="flex items-center justify-between bg-black/25 border border-emerald-800/40 rounded-xl p-4 cursor-pointer">
              <div>
                <p className="font-medium text-white">Free Parking Taxes</p>
                <p className="text-xs text-emerald-200/70">Add paid taxes into Free Parking pool</p>
              </div>
              <input
                type="checkbox"
                checked={freeParkingCollectsTaxes}
                onChange={(e) => setFreeParkingCollectsTaxes(e.target.checked)}
                className="w-5 h-5 accent-red-600"
              />
            </label>
          </div>
        </section>

        <div className="flex justify-end">
          <Button size="xl" onClick={handleStart}>
            <PlayIcon className="w-5 h-5 mr-2 fill-current" />
            Start Monopoly Game
          </Button>
        </div>
      </div>
    </div>
  );
}
