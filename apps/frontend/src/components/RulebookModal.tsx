import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, X, Dice5, Landmark, Home, ArrowLeftRight, ShieldAlert } from 'lucide-react';

interface RulebookModalProps {
  open: boolean;
  onClose: () => void;
}

const RULE_SECTIONS = [
  {
    icon: Dice5,
    color: 'from-amber-400 to-orange-500',
    title: '1. Roll, Move & Collect $200 GO',
    points: [
      'Each player starts with $1,500 and watches their token hop space-by-space after rolling.',
      'Pass or land on GO to collect +$200 from the Bank. Rolling doubles grants an extra turn—3 doubles in a row sends you straight to Jail!',
    ],
  },
  {
    icon: Landmark,
    color: 'from-sky-400 to-blue-600',
    title: '2. Buy, Auction & Collect Rent',
    points: [
      'Land on an unowned property to buy at face value (or pass to open bidding).',
      'Owning all deeds in a color group doubles unimproved rent (even if another deed in that set is mortgaged). Railroads pay $25/$50/$100/$200; Utilities pay 4× or 10× roll.',
    ],
  },
  {
    icon: Home,
    color: 'from-emerald-400 to-green-600',
    title: '3. Build Evenly & Mortgage',
    points: [
      'You must own all properties in a color group—with NONE mortgaged—before building evenly (Bank pool: 32 Houses, 12 Hotels).',
      'Sell all buildings in a color group back at 50% cost before mortgaging; unmortgage later for 50% + 10% interest.',
    ],
  },
  {
    icon: ArrowLeftRight,
    color: 'from-violet-400 to-purple-600',
    title: '4. Taxes (Paid to Bank) & Cards',
    points: [
      'Income Tax ($200 official flat fee, or classic 10% of total net worth) & Luxury Tax ($100) are paid directly to the BANK—even if you own 0 properties (or to Free Parking if toggled ON).',
      'Chance & Community Chest flip in-place automatically—even movement cards like Go Back 3 Spaces or 2× Railroad / 10× Utility resolve full destination rules.',
    ],
  },
  {
    icon: ShieldAlert,
    color: 'from-rose-400 to-red-600',
    title: '5. Go To Jail, Jail Exit & Winning',
    points: [
      'Go To Jail space, Go To Jail cards, or 3 consecutive doubles send you straight to Jail with NO $200 GO salary and end your turn.',
      'Exit Jail by paying $50 bail or using a Jail Free card before rolling, or rolling doubles (no extra turn on doubles out of Jail). After 3 failed rolls, $50 bail is paid and you move forward.',
    ],
  },
];

export const RulebookModal: React.FC<RulebookModalProps> = ({ open, onClose }) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="w-full max-w-2xl max-h-[86vh] overflow-y-auto bg-[#1b213a] border-2 border-amber-300/60 rounded-[28px] p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.6)] text-white"
            initial={{ scale: 0.9, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.92, y: 12, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/15">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center border-2 border-slate-950 shadow">
                  <BookOpen className="w-5 h-5 text-slate-950" />
                </div>
                <div>
                  <h2 className="font-['Lilita_One',sans-serif] text-2xl tracking-wide text-amber-300">
                    OG GREEDSTREET RULEBOOK
                  </h2>
                  <p className="text-xs text-slate-300 font-semibold">
                    How to play &amp; classic GreedStreet rules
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

            <div className="space-y-3">
              {RULE_SECTIONS.map((sec) => {
                const Icon = sec.icon;
                return (
                  <div
                    key={sec.title}
                    className="rounded-2xl bg-white/5 border border-white/15 p-3.5 flex gap-3"
                  >
                    <div
                      className={`w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br ${sec.color} flex items-center justify-center border border-slate-950 shadow`}
                    >
                      <Icon className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h3 className="font-['Fredoka',sans-serif] text-sm font-bold text-amber-200 mb-1">
                        {sec.title}
                      </h3>
                      <ul className="space-y-1 text-xs text-slate-200 leading-relaxed list-disc pl-4">
                        {sec.points.map((pt) => (
                          <li key={pt}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-['Fredoka',sans-serif] font-bold text-sm border-b-4 border-orange-700 hover:brightness-105 active:translate-y-0.5 transition-all"
              >
                Got It — Let&apos;s Play!
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
