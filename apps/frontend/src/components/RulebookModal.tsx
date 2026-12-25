import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  X,
  Search,
  ChevronDown,
  ChevronUp,
  Dice5,
  Landmark,
  Home,
  ArrowLeftRight,
  ShieldAlert,
  Sparkles,
  Scale,
  Coins,
} from 'lucide-react';
import {
  DEFAULT_RULES_CONFIG,
  STANDARD_CHANCE_CARDS,
  STANDARD_COMMUNITY_CHEST_CARDS,
  formatMoney,
  type RulesConfig,
} from '@greedstreet/shared';

interface RulebookModalProps {
  open: boolean;
  onClose: () => void;
  rulesConfig?: Partial<RulesConfig>;
}

interface RuleSection {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  title: string;
  keywords: string;
  points: string[];
  table?: { headers: string[]; rows: string[][] };
}

function buildRuleSections(cfg: RulesConfig): RuleSection[] {
  const interestPct = Math.round(cfg.mortgageInterestRate * 100);
  const sellPct = cfg.sellHousesAtHalfPrice ? '50%' : '100%';
  return [
    {
      id: 'setup',
      icon: Coins,
      color: 'from-amber-400 to-orange-500',
      title: '1. Game Setup & Financial Constants',
      keywords: 'setup start cash 1500 go 200 bank 32 houses 12 hotels decks 16 ledger',
      points: [
        `Every player starts on GO with ${formatMoney(cfg.startingMoney)}; all properties begin unowned.`,
        `The Bank holds ${cfg.maxHouses} Houses and ${cfg.maxHotels} Hotels, plus shuffled 16-card Chance and Community Chest decks.`,
        'All cash transfers (rent, purchases, taxes, cards, building, mortgages, trades) execute atomically through a validated ledger; player cash never drops below $0.',
      ],
      table: {
        headers: ['Rule Item', 'Active Match Setting'],
        rows: [
          ['Starting Cash', `${formatMoney(cfg.startingMoney)} per player`],
          ['GO Salary (Forward Pass / Land)', `+${formatMoney(cfg.goSalary)} (never for Jail or backward move)`],
          ['Income Tax', cfg.incomeTaxMode === 'classic10Percent' ? `Up to ${formatMoney(cfg.incomeTaxAmount)} (10% net worth)` : `${formatMoney(cfg.incomeTaxAmount)} flat`],
          ['Luxury Tax', `${formatMoney(cfg.luxuryTaxAmount)}`],
          ['Tax Destination', cfg.freeParkingCollectsTaxes ? 'Free Parking Jackpot Pot' : 'Bank'],
          ['Jail Release Bail', `${formatMoney(cfg.bailAmount)}`],
          ['Building Supply Pool', `${cfg.maxHouses} Houses / ${cfg.maxHotels} Hotels max`],
          ['Sell Buildings Refund', `${sellPct} of printed building cost`],
          ['Unmortgage / Mortgage Trade Fee', `Principal + ${interestPct}% interest`],
        ],
      },
    },
    {
      id: 'dice',
      icon: Dice5,
      color: 'from-sky-400 to-blue-600',
      title: '2. Turn, Dice, Bonus Rolls & GO Movement',
      keywords: 'dice roll chance community chest bonus roll twice go 200 forward backward jail',
      points: [
        'Each turn gives 1 dice roll by default: roll two 6-sided dice, move clockwise, and resolve the destination immediately.',
        cfg.doublesRollAgain
          ? 'Doubles Bonus Roll: Rolling doubles (same number on both dice) awards another roll after resolving your landing space, including Chance or Community Chest. Three consecutive doubles in one turn send you directly to Jail with no movement or GO salary.'
          : 'Doubles do not grant bonus rolls in this match.',
        cfg.chanceChestBonusRoll === true
          ? 'Chance / Community Chest Bonus Roll House Rule Active: Landing on Chance or Community Chest also grants 1 bonus roll (max 2 rolls in that turn).'
          : 'Landing on Chance or Community Chest does not grant a bonus roll on its own — you only roll again if you rolled doubles to land there.',
        'Leaving Jail by rolling doubles moves you by the rolled total and does not grant another roll.',
        `GO Salary (+${formatMoney(cfg.goSalary)}) triggers once per forward crossing, never when sent to Jail or moving backward.`,
      ],
    },
    {
      id: 'rent',
      icon: Landmark,
      color: 'from-emerald-400 to-green-600',
      title: '3. Buying, Auctions & Rent Collection',
      keywords: 'buy auction rent collect human ai street railroad 25 50 100 200 utility 4x 10x mortgaged',
      points: [
        cfg.auctionOnDecline
          ? 'When landing on an unowned property, buy at printed price or decline to open a Live Auction where all active players may bid.'
          : 'Auction on Decline is disabled in this match; declined properties remain unowned.',
        'Rent Collection Popup (Human & AI): Whenever a player lands on another player’s unmortgaged property, owed rent cash is immediately reserved (locked against unrelated spending) while a 16-second COLLECT RENT popup appears beside that space. Collecting within 16s executes an atomic ledger transfer from visitor to owner; closing or missing the window expires the claim cleanly.',
        'Streets: Base rent normally; 2× base rent with a complete unbuilt color set; printed house/hotel rent once improved.',
        'Railroads: $25 (1), $50 (2), $100 (3), $200 (4). Utilities: 4× dice total (1) or 10× dice total (both). Chance cards use 2× Railroad and 10× Utility multipliers.',
        'Mortgaged properties collect $0 rent. Owners in Jail still collect rent normally.',
      ],
      table: {
        headers: ['Asset Type', 'Condition', 'Rent / Example'],
        rows: [
          ['Street', 'Unimproved (Partial Set)', 'Printed base rent (e.g. $50)'],
          ['Street', 'Unimproved (Full Color Set)', '2× base rent (e.g. $100)'],
          ['Street', '1–4 Houses / Hotel', 'Printed tier (e.g. $200–$2,000)'],
          ['Railroad', '1 / 2 / 3 / 4 Owned', '$25 / $50 / $100 / $200'],
          ['Utility', '1 Owned / Both Owned', '4× dice / 10× dice'],
        ],
      },
    },
    {
      id: 'building',
      icon: Home,
      color: 'from-teal-400 to-emerald-600',
      title: '4. Building, Selling & Mortgages',
      keywords: 'build even evenly hotel 4 houses sell 50% mortgage unmortgage 10% interest',
      points: [
        'Complete unmortgaged color-group ownership is required before building houses or hotels.',
        cfg.mustBuildEvenly
          ? 'Even Building Enforced: houses must be added and sold evenly across all properties in the color group.'
          : 'Uneven Building Enabled: houses may be built on individual properties in a color set.',
        `Hotels convert ${cfg.housesPerHotel} houses back to the Bank pool (max ${cfg.maxHouses} Houses / ${cfg.maxHotels} Hotels).`,
        'All buildings in a color group must be sold before mortgaging or trading any property in that group.',
        `Unmortgaging or acquiring a mortgaged deed in trade/bankruptcy charges ${interestPct}% interest (rounded up).`,
      ],
    },
    {
      id: 'jail',
      icon: ShieldAlert,
      color: 'from-rose-400 to-red-600',
      title: '5. Jail Mechanics',
      keywords: 'jail visiting bail doubles 3 attempts get out of jail free',
      points: [
        'Enter Jail via Space 30 (Go To Jail), a Go To Jail card, or 3 consecutive doubles. "Just Visiting" carries zero penalty.',
        `Leave Jail by: (1) Paying ${formatMoney(cfg.bailAmount)} bail, (2) Using a Get Out of Jail Free card, or (3) ${cfg.doubleRollGetsOutOfJail ? `Rolling doubles (up to ${cfg.maxJailTurns} turns)` : `Waiting out / paying bail (${cfg.maxJailTurns} turns max)`}.`,
        `After ${cfg.maxJailTurns} failed turns in Jail, you must pay ${formatMoney(cfg.bailAmount)} (raising funds if short) or use a card and move by that roll.`,
        'While in Jail, you may collect rent, trade, build/sell buildings, mortgage, and participate in auctions.',
      ],
    },
    {
      id: 'trading-bankruptcy',
      icon: ArrowLeftRight,
      color: 'from-violet-400 to-purple-600',
      title: '6. Debt Resolution, Trading & Bankruptcy',
      keywords: 'trade cash properties debt resolution raising money bankruptcy creditor bank ai',
      points: [
        'Explicit Debt Resolution: If you cannot pay full rent, tax, or card penalties in cash, your cash becomes $0 and an active Debt Obligation tracks what you owe.',
        'While in debt, you cannot roll, end turn, buy deeds, or spend cash—but you CAN sell buildings, mortgage unbuilt deeds, and trade assets for cash with Human or AI players to clear the debt.',
        'Any cash raised while in debt automatically pays down your Debt Obligation until cleared.',
        'Trading allows cash, unbuilt properties, and Get Out of Jail Free cards (no IOUs; mortgaged deeds trigger a 10% Bank transfer fee). All pending offers remain persisted in the Active Trades Inbox across modal closes, turn changes, and reloads until accepted, declined, cancelled, or invalidated if a deed changes ownership or receives buildings.',
        'Bankruptcy & Spectators: If debt cannot be settled, declaring bankruptcy transfers remaining cash, liquidated building refunds, deeds, and cards to the creditor (or returns unmortgaged deeds to the Bank). Last solvent player wins! Spectators in multiplayer rooms have read-only board, auction, and trade access.',
      ],
    },
    {
      id: 'official-vs-house',
      icon: Scale,
      color: 'from-indigo-400 to-cyan-600',
      title: '7. Standard Defaults vs Optional House Rules',
      keywords: 'official house rules free parking jackpot auction decline income tax flat 10%',
      points: [
        'Standard Defaults: $1,500 starting cash, $200 GO salary, $100 Jail bail, $200 flat Income Tax, $100 Luxury Tax, Free Parking $0 (disabled), Live Auction on Decline enabled, Even Building enabled.',
        'House Rules (customizable per match): Free Parking Jackpot pot, Taxes routed to Free Parking, Classic 10% Net Worth Income Tax, No Auctions, and Bail/Turn variations.',
      ],
    },
  ];
}

export const RulebookModal: React.FC<RulebookModalProps> = React.memo(({ open, onClose, rulesConfig }) => {
  const effectiveConfig = useMemo<RulesConfig>(
    () => ({ ...DEFAULT_RULES_CONFIG, ...rulesConfig }),
    [rulesConfig]
  );
  const ruleSections = useMemo(() => buildRuleSections(effectiveConfig), [effectiveConfig]);
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    setup: true,
    dice: true,
    rent: false,
    building: false,
    jail: false,
    'trading-bankruptcy': true,
    'official-vs-house': false,
    cards: false,
  });

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const q = search.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    if (!q) return ruleSections;
    return ruleSections.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.keywords.toLowerCase().includes(q) ||
        s.points.some((p) => p.toLowerCase().includes(q))
    );
  }, [q, ruleSections]);

  const filteredChance = useMemo(
    () =>
      q
        ? STANDARD_CHANCE_CARDS.filter((c) => c.text.toLowerCase().includes(q))
        : STANDARD_CHANCE_CARDS,
    [q]
  );

  const filteredChest = useMemo(
    () =>
      q
        ? STANDARD_COMMUNITY_CHEST_CARDS.filter((c) => c.text.toLowerCase().includes(q))
        : STANDARD_COMMUNITY_CHEST_CARDS,
    [q]
  );

  const toggleSection = (id: string) =>
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const jumpToSection = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: true }));
    const el = document.getElementById(`rule-sec-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-3 sm:p-4 gs-modal-overlay-in"
      onClick={onClose}
    >
      <div
        className="gs-surface w-full max-w-3xl max-h-[88vh] overflow-y-auto bg-[#14192e] border-2 border-amber-300/60 rounded-[28px] p-4 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] text-white space-y-4 gs-modal-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-white/15">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center border-2 border-slate-950 shadow">
                  <BookOpen className="w-5 h-5 text-slate-950" />
                </div>
                <div>
                  <h2 className="font-['Lilita_One',sans-serif] text-xl sm:text-2xl tracking-wide text-amber-300">
                    RULE BOOK / HOW TO PLAY
                  </h2>
                  <p className="text-[11px] text-slate-300 font-semibold">
                    Official GreedStreet Classic Rules &amp; Card Reference (16 Chance + 16 Chest)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center transition-colors"
                aria-label="Close rulebook"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rules, rents, Jail, auctions, or card text..."
                className="w-full pl-9 pr-4 py-2 rounded-full bg-black/35 border border-white/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-300"
              />
            </div>

            {/* Table of Contents */}
            <div className="flex flex-wrap gap-1.5">
              {ruleSections.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => jumpToSection(s.id)}
                  className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-amber-400/20 border border-white/15 text-[10px] font-bold text-amber-200 transition-colors"
                >
                  {s.title}
                </button>
              ))}
              <button
                type="button"
                onClick={() => jumpToSection('cards')}
                className="px-2.5 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-[10px] font-bold text-amber-200 transition-colors"
              >
                8. Chance &amp; Chest Cards (32)
              </button>
            </div>

            {/* Expandable Rule Sections */}
            <div className="space-y-2.5">
              {filteredSections.map((sec) => {
                const Icon = sec.icon;
                const isOpen = Boolean(q) || Boolean(expandedIds[sec.id]);
                return (
                  <div
                    key={sec.id}
                    id={`rule-sec-${sec.id}`}
                    className="rounded-2xl bg-white/5 border border-white/15 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(sec.id)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br ${sec.color} flex items-center justify-center border border-slate-950 shadow`}
                        >
                          <Icon className="w-4 h-4 text-white" />
                        </div>
                        <h3 className="font-['Fredoka',sans-serif] text-sm font-bold text-amber-200">
                          {sec.title}
                        </h3>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-300 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-300 shrink-0" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-3.5 pt-1 space-y-2.5 border-t border-white/10">
                        <ul className="space-y-1 text-xs text-slate-200 leading-relaxed list-disc pl-4">
                          {sec.points.map((pt) => (
                            <li key={pt}>{pt}</li>
                          ))}
                        </ul>
                        {sec.table && (
                          <div className="overflow-x-auto rounded-xl border border-white/15 bg-black/30">
                            <table className="w-full text-left text-[11px]">
                              <thead className="bg-white/10 text-amber-200 font-bold">
                                <tr>
                                  {sec.table.headers.map((h) => (
                                    <th key={h} className="px-3 py-1.5">
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/10 text-slate-200">
                                {sec.table.rows.map((r, idx) => (
                                  <tr key={idx}>
                                    {r.map((cell, ci) => (
                                      <td key={ci} className="px-3 py-1.5">
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* 8. Official Card Reference (16 Chance + 16 Community Chest) */}
              {(filteredChance.length > 0 || filteredChest.length > 0) && (
                <div
                  id="rule-sec-cards"
                  className="rounded-2xl bg-white/5 border border-white/15 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection('cards')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 shrink-0 rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 flex items-center justify-center border border-slate-950 shadow">
                        <Sparkles className="w-4 h-4 text-white" />
                      </div>
                      <h3 className="font-['Fredoka',sans-serif] text-sm font-bold text-amber-200">
                        8. Chance ({filteredChance.length}/16) &amp; Community Chest ({filteredChest.length}/16) Cards
                      </h3>
                    </div>
                    {q || expandedIds.cards ? (
                      <ChevronUp className="w-4 h-4 text-slate-300 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                  </button>

                  {(q || expandedIds.cards) && (
                    <div className="px-4 pb-3.5 pt-2 grid sm:grid-cols-2 gap-3 border-t border-white/10">
                      <div className="space-y-1.5">
                        <p className="text-xs font-extrabold text-amber-300 uppercase tracking-wider">
                          Chance Deck (16 Cards)
                        </p>
                        <ol className="space-y-1 text-[11px] text-slate-200 list-decimal pl-4">
                          {filteredChance.map((c) => (
                            <li key={c.id}>{c.text}</li>
                          ))}
                        </ol>
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-xs font-extrabold text-sky-300 uppercase tracking-wider">
                          Community Chest Deck (16 Cards)
                        </p>
                        <ol className="space-y-1 text-[11px] text-slate-200 list-decimal pl-4">
                          {filteredChest.map((c) => (
                            <li key={c.id}>{c.text}</li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
  );
});
