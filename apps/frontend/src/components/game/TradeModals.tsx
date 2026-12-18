import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Inbox, LayoutGrid, Rows3, Send } from 'lucide-react';
import { Button, Input, Modal } from '@greedstreet/ui-components';
import { ProfileAvatar } from '../ProfileAvatar';
import {
  formatMoney,
  PropertyGroup,
  type GameState,
  type Player,
  type TradeOffer,
  type UUID,
} from '@greedstreet/shared';

interface TradeCenterModalProps {
  open: boolean;
  initialTab?: 'propose' | 'active';
  gameState: GameState;
  localPlayer: Player;
  activeTrade: TradeOffer | null;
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
  onSubmitPropose: () => Promise<void>;
  onAccept: (tradeId: UUID, responderId?: UUID) => void;
  onReject: (tradeId: UUID, responderId?: UUID) => void;
  onCounter: (trade: TradeOffer) => void;
  onSelectTrade?: (trade: TradeOffer) => void;
  isSpectator?: boolean;
}

/**
 * Unified Trade Center Modal with "Propose Trade" and "Active Trades" tabs.
 * Prevents self-trading by always filtering against `localPlayer.id`.
 */
export const TradeCenterModal: React.FC<TradeCenterModalProps> = React.memo(({
  open,
  initialTab = 'propose',
  gameState,
  localPlayer,
  activeTrade,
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
  onSubmitPropose,
  onAccept,
  onReject,
  onCounter,
  onSelectTrade,
  isSpectator = false,
}) => {
  const [tab, setTab] = useState<'propose' | 'active'>(initialTab);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(activeTrade?.id ?? null);
  const [propViewMode, setPropViewMode] = useState<'cards' | 'bars'>(() => {
    try {
      return localStorage.getItem('greedstreet_prop_view_mode') === 'bars' ? 'bars' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const handleSetPropViewMode = (mode: 'cards' | 'bars') => {
    setPropViewMode(mode);
    try {
      localStorage.setItem('greedstreet_prop_view_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  const pendingTrades =
    gameState.pendingTrades && gameState.pendingTrades.length > 0
      ? gameState.pendingTrades
      : activeTrade && activeTrade.status === 'pending'
        ? [activeTrade]
        : [];
  const tradeHistory = gameState.tradeHistory ?? [];
  const activeTradeId = activeTrade?.id;

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (open && activeTradeId) setSelectedTradeId(activeTradeId);
  }, [open, activeTradeId]);

  if (!open) return null;

  const focusedTrade =
    pendingTrades.find((t) => t.id === (selectedTradeId ?? activeTrade?.id)) ??
    pendingTrades[0] ??
    (activeTrade && activeTrade.status === 'pending' ? activeTrade : null);

  const opponents = gameState.players.filter((p) => p.id !== localPlayer.id && !p.isBankrupt);
  const target = opponents.find((p) => p.id === tradeTargetId) || opponents[0];
  const myProps = gameState.board.filter((p) => p.ownerId === localPlayer.id);
  const theirProps = target ? gameState.board.filter((p) => p.ownerId === target.id) : [];

  const fromPlayer = focusedTrade
    ? gameState.players.find((p) => p.id === focusedTrade.fromPlayerId)
    : undefined;
  const toPlayer = focusedTrade
    ? gameState.players.find((p) => p.id === focusedTrade.toPlayerId)
    : undefined;
  const isOutgoing = Boolean(focusedTrade && focusedTrade.fromPlayerId === localPlayer.id);
  const isParticipant = Boolean(
    focusedTrade &&
      (focusedTrade.fromPlayerId === localPlayer.id || focusedTrade.toPlayerId === localPlayer.id)
  );
  const isWaitingForAI = Boolean(focusedTrade && toPlayer?.isAI);
  const offeredPropObjs = focusedTrade
    ? gameState.board.filter((p) => focusedTrade.offeredProperties.includes(p.id))
    : [];
  const requestedPropObjs = focusedTrade
    ? gameState.board.filter((p) => focusedTrade.requestedProperties.includes(p.id))
    : [];

  const myDebt =
    gameState.activeDebt &&
    gameState.activeDebt.debtorId === localPlayer.id &&
    gameState.activeDebt.status === 'active' &&
    gameState.activeDebt.remainingAmount > 0
      ? gameState.activeDebt
      : undefined;
  const debtCreditor = myDebt?.creditorId
    ? gameState.players.find((p) => p.id === myDebt.creditorId)
    : undefined;
  const pendingRentReserved = (gameState.rentEvents ?? [])
    .filter((r) => r.visitorId === localPlayer.id && !r.collected && !r.expired)
    .reduce((sum, r) => sum + (r.pendingCredit ?? r.amount ?? 0), 0);
  const spendableCash = Math.max(0, localPlayer.money - pendingRentReserved);
  const parsedOfferCash = Math.min(spendableCash, Math.max(0, Math.floor(Number(offerCash) || 0)));
  const maxTargetCash = Math.max(0, target?.money ?? 0);
  const parsedRequestCash = Math.min(maxTargetCash, Math.max(0, Math.floor(Number(requestCash) || 0)));
  const hasEmptyOffer =
    parsedOfferCash === 0 &&
    parsedRequestCash === 0 &&
    offerProps.length === 0 &&
    requestProps.length === 0;

  return (
      <Modal isOpen={true} onClose={onClose} size="lg" title="Trade Center">
        <div className="space-y-4">
          {myDebt && (
            <div className="rounded-2xl bg-rose-950/60 border border-rose-400/60 px-3.5 py-2.5 text-xs text-rose-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-black uppercase tracking-wider text-rose-300">
                  Debt Resolution Trade:
                </span>{' '}
                Owe {formatMoney(myDebt.remainingAmount)} to {debtCreditor?.name ?? 'Bank'}.
              </div>
              <span className="text-[11px] font-bold text-amber-200">
                Offer properties for cash ($0 cash allowed) to pay off your debt!
              </span>
            </div>
          )}
          {/* Universal Tabs: Propose Trade vs Active Trades */}
          <div className="flex items-center gap-2 p-1 rounded-full bg-black/30 border border-white/15 w-fit">
            <button
              type="button"
              onClick={() => setTab('propose')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                tab === 'propose'
                  ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              Propose Trade
            </button>
            <button
              type="button"
              onClick={() => setTab('active')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                tab === 'active'
                  ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              Active Trades
              {pendingTrades.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black animate-pulse">
                  {pendingTrades.length}
                </span>
              )}
            </button>
          </div>

          {isSpectator && (
            <div className="rounded-xl bg-sky-500/15 border border-sky-400/40 px-3 py-2 text-xs font-bold text-sky-200">
              Spectator View: Trade proposals and responses are disabled for spectators.
            </div>
          )}

          {tab === 'active' ? (
            <div className="space-y-4">
              {pendingTrades.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {pendingTrades.map((pt, idx) => {
                    const fp = gameState.players.find((p) => p.id === pt.fromPlayerId);
                    const tp = gameState.players.find((p) => p.id === pt.toPlayerId);
                    const isFocused = focusedTrade?.id === pt.id;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => {
                          setSelectedTradeId(pt.id);
                          onSelectTrade?.(pt);
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-extrabold border transition-all ${
                          isFocused
                            ? 'bg-emerald-400 text-slate-950 border-white shadow'
                            : 'bg-white/10 text-slate-200 border-white/20 hover:bg-white/20'
                        }`}
                      >
                        #{idx + 1}: {fp?.name ?? 'Player'} → {tp?.name ?? 'Player'}
                      </button>
                    );
                  })}
                </div>
              )}

              {!focusedTrade ? (
                <div className="text-center py-8 px-4 rounded-2xl bg-white/5 border border-white/15 space-y-3">
                  <p className="text-sm font-bold text-slate-200">No active trade requests right now.</p>
                  <p className="text-xs text-slate-400">
                    Select Propose Trade to send an offer to another player.
                  </p>
                  {!isSpectator && (
                    <button
                      type="button"
                      onClick={() => setTab('propose')}
                      className="px-4 py-2 rounded-full bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 text-xs font-extrabold shadow"
                    >
                      Propose New Trade
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-white/10 border border-white/15">
                    <span className="text-sm font-bold text-white flex items-center gap-2">
                      {fromPlayer && <ProfileAvatar url={fromPlayer.avatarUrl} size={20} isAI={fromPlayer.isAI} />}
                      {fromPlayer?.name} →{' '}
                      {toPlayer && <ProfileAvatar url={toPlayer.avatarUrl} size={20} isAI={toPlayer.isAI} />}
                      {toPlayer?.name}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-400/20 border border-amber-300/40 text-amber-200">
                      {isWaitingForAI
                        ? `${toPlayer?.name} is thinking...`
                        : isOutgoing
                          ? `Waiting for ${toPlayer?.name}`
                          : 'Incoming Request'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-emerald-950/45 border-2 border-emerald-400/60 p-4 rounded-2xl space-y-2 shadow-lg">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-xs uppercase tracking-wider text-emerald-300">
                          {fromPlayer?.name} Bargains
                        </h4>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-black uppercase">
                          OFFERING
                        </span>
                      </div>
                      <p className="text-lg font-black text-emerald-300">
                        {formatMoney(focusedTrade.offeredMoney)}
                      </p>
                      {offeredPropObjs.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {offeredPropObjs.map((pr) => {
                            const barColor = pr.group ? groupColors[pr.group] : '#475569';
                            const isLight =
                              pr.group === PropertyGroup.YELLOW ||
                              pr.group === PropertyGroup.LIGHT_BLUE;
                            return (
                              <span
                                key={pr.id}
                                style={{ backgroundColor: barColor }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border-2 border-emerald-300 ring-2 ring-emerald-400/50 shadow ${
                                  isLight ? 'text-slate-950' : 'text-white'
                                }`}
                              >
                                <span>{pr.name}{pr.isMortgaged ? ' (Mortgaged)' : ''}</span>
                                <span className="text-[10px] opacity-85">{formatMoney(pr.price)}</span>
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">No properties offered</p>
                      )}
                    </div>

                    <div className="bg-amber-950/40 border-2 border-amber-400/70 p-4 rounded-2xl space-y-2 shadow-lg">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-xs uppercase tracking-wider text-amber-300">
                          {fromPlayer?.name} Wants
                        </h4>
                        <span className="px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[9px] font-black uppercase animate-pulse">
                          WANTED DEEDS
                        </span>
                      </div>
                      <p className="text-lg font-black text-amber-300">
                        {formatMoney(focusedTrade.requestedMoney)}
                      </p>
                      {requestedPropObjs.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {requestedPropObjs.map((pr) => {
                            const barColor = pr.group ? groupColors[pr.group] : '#475569';
                            const isLight =
                              pr.group === PropertyGroup.YELLOW ||
                              pr.group === PropertyGroup.LIGHT_BLUE;
                            return (
                              <span
                                key={pr.id}
                                style={{ backgroundColor: barColor }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border-2 border-amber-200 ring-2 ring-amber-400/70 shadow ${
                                  isLight ? 'text-slate-950' : 'text-white'
                                }`}
                              >
                                <span>{pr.name}{pr.isMortgaged ? ' (Mortgaged)' : ''}</span>
                                <span className="text-[10px] opacity-85">{formatMoney(pr.price)}</span>
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">No properties requested</p>
                      )}
                    </div>
                  </div>

                  {[...offeredPropObjs, ...requestedPropObjs].some((property) => property.isMortgaged) && (
                    <p className="rounded-xl border border-amber-400/40 bg-amber-950/30 p-2 text-xs text-amber-100">
                      Mortgaged deeds stay mortgaged. The new owner pays transfer interest to the bank.
                    </p>
                  )}
                  {isSpectator || !isParticipant ? (
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" onClick={onClose}>
                        Close
                      </Button>
                    </div>
                  ) : isWaitingForAI || isOutgoing ? (
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" onClick={onClose}>
                        Minimize
                      </Button>
                      <Button variant="danger" onClick={() => onReject(focusedTrade.id, localPlayer.id)}>
                        Cancel Offer
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2.5">
                      <Button
                        variant="danger"
                        className="flex-1"
                        onClick={() => onReject(focusedTrade.id, toPlayer?.id)}
                      >
                        Reject
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => {
                          onCounter(focusedTrade);
                          setTab('propose');
                        }}
                      >
                        Counter
                      </Button>
                      <Button
                        variant="success"
                        className="flex-1"
                        onClick={() => onAccept(focusedTrade.id, toPlayer?.id)}
                      >
                        Accept Deal
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {tradeHistory.length > 0 && (
                <div className="rounded-2xl bg-black/25 border border-white/15 p-3 space-y-2">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                    Recent Trade History
                  </p>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {tradeHistory.slice(-6).reverse().map((ht) => {
                      const fp = gameState.players.find((p) => p.id === ht.fromPlayerId);
                      const tp = gameState.players.find((p) => p.id === ht.toPlayerId);
                      return (
                        <div
                          key={ht.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] rounded-xl bg-white/5 px-2.5 py-1.5 border border-white/10"
                        >
                          <span className="font-bold text-slate-200">
                            {fp?.name ?? 'Player'} → {tp?.name ?? 'Player'}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                ht.status === 'accepted'
                                  ? 'bg-emerald-400/20 text-emerald-300'
                                  : ht.status === 'invalid'
                                    ? 'bg-amber-400/20 text-amber-200'
                                    : 'bg-rose-400/20 text-rose-300'
                              }`}
                            >
                              {ht.status}
                            </span>
                            {ht.invalidReason && (
                              <span className="text-[10px] text-amber-200/90">
                                {ht.invalidReason}
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {isSpectator ? (
                <p className="text-xs font-bold text-sky-200 bg-sky-500/15 border border-sky-400/40 rounded-2xl py-4 px-3 text-center">
                  Spectator Mode is active — cannot propose trades.
                </p>
              ) : localPlayer.isBankrupt ? (
                <p className="text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-400/40 rounded-2xl py-4 px-3 text-center">
                  {localPlayer.name} is bankrupt and out of the match, so trades are closed for you.
                </p>
              ) : opponents.length === 0 ? (
                <p className="text-xs text-slate-300 py-4 text-center">
                  No active opponents available to trade with.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                        Trade With:
                      </span>
                      {opponents.map((op) => (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => onChangeTargetId(op.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 ${
                            target?.id === op.id
                              ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 border-white shadow'
                              : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
                          }`}
                        >
                          <ProfileAvatar url={op.avatarUrl} size={16} isAI={op.isAI} />
                          {op.name} ({formatMoney(op.money)})
                        </button>
                      ))}
                    </div>
                    <div
                      className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-black/35 border border-white/15"
                      role="group"
                      aria-label="Property layout"
                    >
                      <button
                        type="button"
                        onClick={() => handleSetPropViewMode('cards')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
                          propViewMode === 'cards'
                            ? 'bg-emerald-400 text-slate-950 shadow'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <LayoutGrid className="w-3 h-3" />
                        Cards
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetPropViewMode('bars')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
                          propViewMode === 'bars'
                            ? 'bg-emerald-400 text-slate-950 shadow'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Rows3 className="w-3 h-3" />
                        Bars
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-gradient-to-r from-emerald-500/15 via-white/10 to-amber-500/15 border border-white/25 p-3 space-y-2 text-xs font-bold">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-emerald-300">
                        Bargaining: {formatMoney(Number(offerCash) || 0)} + {offerProps.length} deed(s)
                      </span>
                      <ArrowLeftRight className="w-4 h-4 text-white/70 shrink-0" />
                      <span className="text-amber-300 text-right">
                        Wanted: {formatMoney(Number(requestCash) || 0)} + {requestProps.length} deed(s)
                      </span>
                    </div>
                    {(offerProps.length > 0 || requestProps.length > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/15">
                        {offerProps.map((id) => {
                          const p = myProps.find((x) => x.id === id);
                          if (!p) return null;
                          return (
                            <span
                              key={id}
                              className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black shadow"
                            >
                              GIVE: {p.name}
                            </span>
                          );
                        })}
                        {requestProps.map((id) => {
                          const p = theirProps.find((x) => x.id === id);
                          if (!p) return null;
                          return (
                            <span
                              key={id}
                              className="px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[10px] font-black shadow"
                            >
                              WANT: {p.name}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-white/10 border border-white/20 p-3.5 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="font-['Lilita_One',sans-serif] tracking-wide text-base text-emerald-300">
                          You Offer ({localPlayer.name})
                        </h4>
                        <span className="text-[11px] text-slate-300">
                          Max {formatMoney(spendableCash)}
                        </span>
                      </div>
                      <Input
                        type="number"
                        min={0}
                        max={spendableCash}
                        disabled={spendableCash === 0}
                        value={spendableCash === 0 ? '0' : offerCash}
                        onChange={(e) => {
                          const raw = Math.max(0, Math.floor(Number(e.target.value) || 0));
                          onChangeOfferCash(String(Math.min(spendableCash, raw)));
                        }}
                        placeholder="Cash ($)"
                      />
                      <div
                        className={
                          propViewMode === 'cards'
                            ? 'max-h-44 overflow-y-auto grid grid-cols-2 gap-1.5 p-0.5'
                            : 'max-h-44 overflow-y-auto flex flex-col gap-1.5 p-0.5'
                        }
                      >
                        {myProps.length === 0 ? (
                          <p className="col-span-2 text-xs text-slate-400">No properties owned</p>
                        ) : (
                          myProps.map((prop) => {
                            const selected = offerProps.includes(prop.id);
                            const barColor = prop.group ? groupColors[prop.group] : '#475569';
                            const isLight =
                              prop.group === PropertyGroup.YELLOW ||
                              prop.group === PropertyGroup.LIGHT_BLUE;
                            if (propViewMode === 'bars') {
                              return (
                                <button
                                  key={prop.id}
                                  type="button"
                                  onClick={() => onToggleOfferProp(prop.id)}
                                  style={{ backgroundColor: barColor }}
                                  className={`relative overflow-hidden px-3 py-1.5 rounded-xl font-['Fredoka',sans-serif] text-xs font-bold border flex items-center justify-between gap-1.5 transition-all shadow-sm ${
                                    isLight ? 'text-slate-950' : 'text-white'
                                  } ${
                                    selected
                                      ? 'ring-2 ring-emerald-300 border-white shadow-lg opacity-100'
                                      : 'border-white/30 opacity-75 hover:opacity-100'
                                  }`}
                                >
                                  <span className="truncate">{prop.name}</span>
                                  <span className="flex items-center gap-1 shrink-0">
                                    <span className="text-[10px] opacity-85">{formatMoney(prop.price)}</span>
                                    {selected && (
                                      <span className="px-1.5 rounded bg-emerald-300 text-slate-950 text-[9px] font-black">
                                        GIVE
                                      </span>
                                    )}
                                  </span>
                                </button>
                              );
                            }
                            return (
                              <button
                                key={prop.id}
                                type="button"
                                onClick={() => onToggleOfferProp(prop.id)}
                                style={{ backgroundColor: barColor }}
                                className={`relative overflow-hidden px-2.5 py-1.5 rounded-xl font-['Fredoka',sans-serif] text-xs font-bold border text-left transition-all flex items-center justify-between gap-1 shadow-sm ${
                                  isLight ? 'text-slate-950' : 'text-white'
                                } ${
                                  selected
                                    ? 'ring-2 ring-emerald-300 border-white shadow-lg opacity-100'
                                    : 'border-white/35 opacity-80 hover:opacity-100'
                                }`}
                              >
                                <span className="truncate">{prop.name}</span>
                                <span className="flex items-center gap-1 shrink-0">
                                  <span className="text-[10px] font-extrabold opacity-90">
                                    {formatMoney(prop.price)}
                                  </span>
                                  {selected && (
                                    <span className="px-1 py-0.2 rounded bg-emerald-300 text-slate-950 text-[8px] font-black">
                                      GIVE
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <div className="bg-white/10 border border-white/20 p-3.5 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="font-['Lilita_One',sans-serif] tracking-wide text-base text-amber-300">
                          You Request ({target?.name ?? 'Opponent'})
                        </h4>
                        <span className="text-[11px] text-slate-300">
                          Max {formatMoney(maxTargetCash)}
                        </span>
                      </div>
                      <Input
                        type="number"
                        min={0}
                        max={maxTargetCash}
                        value={requestCash}
                        onChange={(e) => {
                          const raw = Math.max(0, Math.floor(Number(e.target.value) || 0));
                          onChangeRequestCash(String(Math.min(maxTargetCash, raw)));
                        }}
                        placeholder="Cash ($)"
                      />
                      <div
                        className={
                          propViewMode === 'cards'
                            ? 'max-h-44 overflow-y-auto grid grid-cols-2 gap-1.5 p-0.5'
                            : 'max-h-44 overflow-y-auto flex flex-col gap-1.5 p-0.5'
                        }
                      >
                        {theirProps.length === 0 ? (
                          <p className="col-span-2 text-xs text-slate-400">No properties owned</p>
                        ) : (
                          theirProps.map((prop) => {
                            const selected = requestProps.includes(prop.id);
                            const barColor = prop.group ? groupColors[prop.group] : '#475569';
                            const isLight =
                              prop.group === PropertyGroup.YELLOW ||
                              prop.group === PropertyGroup.LIGHT_BLUE;
                            if (propViewMode === 'bars') {
                              return (
                                <button
                                  key={prop.id}
                                  type="button"
                                  onClick={() => onToggleRequestProp(prop.id)}
                                  style={{ backgroundColor: barColor }}
                                  className={`relative overflow-hidden px-3 py-1.5 rounded-xl font-['Fredoka',sans-serif] text-xs font-bold border flex items-center justify-between gap-1.5 transition-all shadow-sm ${
                                    isLight ? 'text-slate-950' : 'text-white'
                                  } ${
                                    selected
                                      ? 'ring-2 ring-amber-300 border-white shadow-lg opacity-100'
                                      : 'border-white/30 opacity-75 hover:opacity-100'
                                  }`}
                                >
                                  <span className="truncate">{prop.name}</span>
                                  <span className="flex items-center gap-1 shrink-0">
                                    <span className="text-[10px] opacity-85">{formatMoney(prop.price)}</span>
                                    {selected && (
                                      <span className="px-1.5 rounded bg-amber-300 text-slate-950 text-[9px] font-black">
                                        WANT
                                      </span>
                                    )}
                                  </span>
                                </button>
                              );
                            }
                            return (
                              <button
                                key={prop.id}
                                type="button"
                                onClick={() => onToggleRequestProp(prop.id)}
                                style={{ backgroundColor: barColor }}
                                className={`relative overflow-hidden px-2.5 py-1.5 rounded-xl font-['Fredoka',sans-serif] text-xs font-bold border text-left transition-all flex items-center justify-between gap-1 shadow-sm ${
                                  isLight ? 'text-slate-950' : 'text-white'
                                } ${
                                  selected
                                    ? 'ring-2 ring-amber-300 border-white shadow-lg opacity-100'
                                    : 'border-white/35 opacity-80 hover:opacity-100'
                                }`}
                              >
                                <span className="truncate">{prop.name}</span>
                                <span className="flex items-center gap-1 shrink-0">
                                  <span className="text-[10px] font-extrabold opacity-90">
                                    {formatMoney(prop.price)}
                                  </span>
                                  {selected && (
                                    <span className="px-1 py-0.2 rounded bg-amber-300 text-slate-950 text-[8px] font-black">
                                      WANT
                                    </span>
                                  )}
                                </span>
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
                      disabled={!target || hasEmptyOffer}
                      onClick={onSubmitPropose}
                      className="px-5 py-2 rounded-full bg-gradient-to-b from-orange-400 to-orange-600 border border-white/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] text-white text-xs font-extrabold disabled:opacity-45"
                    >
                      Send Trade Offer
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </Modal>
  );
});
