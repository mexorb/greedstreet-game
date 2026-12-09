import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { ArrowLeftRight } from 'lucide-react';
import { Button, Input, Modal } from '@monopoly/ui-components';
import {
  formatMoney,
  PropertyGroup,
  type GameState,
  type Player,
  type TradeOffer,
  type UUID,
} from '@monopoly/shared';

interface ProposeTradeModalProps {
  open: boolean;
  gameState: GameState;
  currentPlayer: Player;
  tradeTargetId: string;
  offerCash: string;
  requestCash: string;
  offerProps: string[];
  requestProps: string[];
  groupColors: Record<PropertyGroup, string>;
  glassButtonClass: string;
  onChangeTargetId: (id: string) => void;
  onChangeOfferCash: (v: string) => void;
  onChangeRequestCash: (v: string) => void;
  onToggleOfferProp: (id: string) => void;
  onToggleRequestProp: (id: string) => void;
  onClose: () => void;
  onSubmit: () => Promise<void>;
}

/**
 * Modular Propose Trade Modal (select partner, cash, and properties).
 */
export const ProposeTradeModal: React.FC<ProposeTradeModalProps> = ({
  open,
  gameState,
  currentPlayer,
  tradeTargetId,
  offerCash,
  requestCash,
  offerProps,
  requestProps,
  groupColors,
  glassButtonClass,
  onChangeTargetId,
  onChangeOfferCash,
  onChangeRequestCash,
  onToggleOfferProp,
  onToggleRequestProp,
  onClose,
  onSubmit,
}) => {
  if (!open) return null;

  const opponents = gameState.players.filter((p) => p.id !== currentPlayer.id && !p.isBankrupt);
  const target = opponents.find((p) => p.id === tradeTargetId) || opponents[0];
  const myProps = gameState.board.filter((p) => p.ownerId === currentPlayer.id);
  const theirProps = target ? gameState.board.filter((p) => p.ownerId === target.id) : [];

  return (
    <AnimatePresence>
      <Modal isOpen={true} onClose={onClose} size="lg" title="Propose Trade">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Trade With:
            </span>
            {opponents.map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => onChangeTargetId(op.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  target?.id === op.id
                    ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 border-white shadow'
                    : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
                }`}
              >
                {op.name} ({formatMoney(op.money)})
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between px-3.5 py-2 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-white/10 to-amber-500/15 border border-white/20 text-xs font-bold">
            <span className="text-emerald-300">
              You Give: {formatMoney(Number(offerCash) || 0)} + {offerProps.length} deed(s)
            </span>
            <ArrowLeftRight className="w-4 h-4 text-white/70" />
            <span className="text-amber-300">
              You Get: {formatMoney(Number(requestCash) || 0)} + {requestProps.length} deed(s)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white/10 backdrop-blur-xl border border-white/20 p-3.5 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-['Lilita_One',sans-serif] tracking-wide text-base text-emerald-300">
                  You Offer
                </h4>
                <span className="text-[11px] text-slate-300">Max {formatMoney(currentPlayer.money)}</span>
              </div>
              <Input
                type="number"
                min={0}
                max={currentPlayer.money}
                value={offerCash}
                onChange={(e) => onChangeOfferCash(e.target.value)}
                placeholder="Cash ($)"
              />
              <div className="max-h-32 overflow-y-auto flex flex-wrap gap-1.5">
                {myProps.length === 0 ? (
                  <p className="text-xs text-slate-400">No properties owned</p>
                ) : (
                  myProps.map((prop) => {
                    const selected = offerProps.includes(prop.id);
                    const barColor = prop.group ? groupColors[prop.group] : '#475569';
                    const isLight = prop.group === PropertyGroup.YELLOW || prop.group === PropertyGroup.LIGHT_BLUE;
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => onToggleOfferProp(prop.id)}
                        style={{ backgroundColor: barColor }}
                        className={`relative overflow-hidden px-3 py-1 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border flex items-center gap-1.5 transition-all shadow-sm ${
                          isLight ? 'text-slate-950' : 'text-white'
                        } ${
                          selected
                            ? 'ring-2 ring-emerald-300 border-white scale-105 shadow-md'
                            : 'border-white/40 opacity-85 hover:opacity-100'
                        }`}
                      >
                        <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                        <span className="relative z-10">{prop.name}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-xl border border-white/20 p-3.5 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-['Lilita_One',sans-serif] tracking-wide text-base text-amber-300">
                  You Request
                </h4>
                <span className="text-[11px] text-slate-300">Max {formatMoney(target?.money ?? 0)}</span>
              </div>
              <Input
                type="number"
                min={0}
                max={target?.money ?? 0}
                value={requestCash}
                onChange={(e) => onChangeRequestCash(e.target.value)}
                placeholder="Cash ($)"
              />
              <div className="max-h-32 overflow-y-auto flex flex-wrap gap-1.5">
                {theirProps.length === 0 ? (
                  <p className="text-xs text-slate-400">No properties owned</p>
                ) : (
                  theirProps.map((prop) => {
                    const selected = requestProps.includes(prop.id);
                    const barColor = prop.group ? groupColors[prop.group] : '#475569';
                    const isLight = prop.group === PropertyGroup.YELLOW || prop.group === PropertyGroup.LIGHT_BLUE;
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => onToggleRequestProp(prop.id)}
                        style={{ backgroundColor: barColor }}
                        className={`relative overflow-hidden px-3 py-1 rounded-full font-['Fredoka',sans-serif] text-xs font-bold border flex items-center gap-1.5 transition-all shadow-sm ${
                          isLight ? 'text-slate-950' : 'text-white'
                        } ${
                          selected
                            ? 'ring-2 ring-amber-300 border-white scale-105 shadow-md'
                            : 'border-white/40 opacity-85 hover:opacity-100'
                        }`}
                      >
                        <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                        <span className="relative z-10">{prop.name}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-full text-xs font-bold text-white ${glassButtonClass}`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!target}
              onClick={onSubmit}
              className="px-5 py-2 rounded-full bg-gradient-to-b from-orange-400 to-orange-600 border border-white/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] text-white text-xs font-extrabold disabled:opacity-45"
            >
              Send Trade Offer
            </button>
          </div>
        </div>
      </Modal>
    </AnimatePresence>
  );
};

interface ActiveTradeModalProps {
  open: boolean;
  gameState: GameState;
  activeTrade: TradeOffer | null;
  onCloseWaiting: () => void;
  onAccept: (tradeId: UUID, responderId?: UUID) => void;
  onReject: (tradeId: UUID, responderId?: UUID) => void;
  onCounter: (trade: TradeOffer) => void;
}

/**
 * Modular Active Trade & AI Counter-Offer Modal.
 */
export const ActiveTradeModal: React.FC<ActiveTradeModalProps> = ({
  open,
  gameState,
  activeTrade,
  onCloseWaiting,
  onAccept,
  onReject,
  onCounter,
}) => {
  if (!open || !activeTrade) return null;

  const fromPlayer = gameState.players.find((p) => p.id === activeTrade.fromPlayerId);
  const toPlayer = gameState.players.find((p) => p.id === activeTrade.toPlayerId);
  const isWaitingForAI = Boolean(toPlayer?.isAI);
  const offeredPropObjs = gameState.board.filter((p) =>
    activeTrade.offeredProperties.includes(p.id)
  );
  const requestedPropObjs = gameState.board.filter((p) =>
    activeTrade.requestedProperties.includes(p.id)
  );

  return (
    <AnimatePresence>
      <Modal
        isOpen={true}
        onClose={() => {
          if (!isWaitingForAI) onReject(activeTrade.id, toPlayer?.id);
          else onCloseWaiting();
        }}
        size="lg"
        title={fromPlayer?.isAI ? `Counter / Trade Offer from ${fromPlayer.name}` : 'Trade Offer'}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white/10 border border-white/15">
            <span className="text-sm font-bold text-white flex items-center gap-2">
              {fromPlayer && (
                <span
                  className="w-3 h-3 rounded-full border border-white"
                  style={{ backgroundColor: fromPlayer.color }}
                />
              )}
              {fromPlayer?.name} →{' '}
              {toPlayer && (
                <span
                  className="w-3 h-3 rounded-full border border-white"
                  style={{ backgroundColor: toPlayer.color }}
                />
              )}
              {toPlayer?.name}
            </span>
            {isWaitingForAI && (
              <span className="text-xs font-extrabold text-amber-300 animate-pulse">
                {toPlayer?.name} is thinking...
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-emerald-950/35 border border-emerald-400/30 p-4 rounded-2xl space-y-1.5">
              <h4 className="font-bold text-xs uppercase tracking-wider text-emerald-300">
                {fromPlayer?.name} Offers
              </h4>
              <p className="text-lg font-black text-emerald-400">{formatMoney(activeTrade.offeredMoney)}</p>
              {offeredPropObjs.length > 0 ? (
                <div className="flex flex-wrap gap-1 pt-1">
                  {offeredPropObjs.map((pr) => (
                    <span key={pr.id} className="px-2 py-0.5 rounded-full bg-white/15 text-white text-[11px] font-bold">
                      {pr.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No properties</p>
              )}
            </div>

            <div className="bg-rose-950/35 border border-rose-400/30 p-4 rounded-2xl space-y-1.5">
              <h4 className="font-bold text-xs uppercase tracking-wider text-amber-300">
                {fromPlayer?.name} Requests
              </h4>
              <p className="text-lg font-black text-rose-400">{formatMoney(activeTrade.requestedMoney)}</p>
              {requestedPropObjs.length > 0 ? (
                <div className="flex flex-wrap gap-1 pt-1">
                  {requestedPropObjs.map((pr) => (
                    <span key={pr.id} className="px-2 py-0.5 rounded-full bg-white/15 text-white text-[11px] font-bold">
                      {pr.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No properties</p>
              )}
            </div>
          </div>

          {isWaitingForAI ? (
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => onReject(activeTrade.id, toPlayer?.id)}>
                Cancel Offer
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              <Button variant="danger" className="flex-1" onClick={() => onReject(activeTrade.id, toPlayer?.id)}>
                Reject
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => onCounter(activeTrade)}>
                Counter
              </Button>
              <Button variant="success" className="flex-1" onClick={() => onAccept(activeTrade.id, toPlayer?.id)}>
                Accept Deal
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </AnimatePresence>
  );
};
