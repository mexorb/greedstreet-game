// Game Page - Tabletop Monopoly HUD
import { useParams, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Settings,
  Building,
  Crown,
  Coins,
  Lock,
  Key,
  Volume2,
  VolumeX,
  Bot,
  User,
  Sparkles,
} from 'lucide-react';
import { useGame } from '../hooks/useGame';
import {
  Board,
  DicePair,
  PropertyDetail,
  Piece,
  Button,
  Modal,
  Badge,
  Input,
} from '@monopoly/ui-components';
import { formatMoney } from '@monopoly/shared';

export function Game() {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const {
    gameState,
    currentPlayer,
    currentPlayerId,
    isMyTurn,
    possibleActions,
    selectedPropertyId,
    showPropertyDetail,
    showTradeModal,
    activeTrade,
    showAuctionModal,
    activeAuction,
    diceRolling,
    joinGame,
    leaveGame,
    rollDice,
    buyProperty,
    passAuction,
    auctionBid,
    payJailBail,
    useGetOutOfJailFree,
    buildHouse,
    sellHouse,
    mortgageProperty,
    unmortgageProperty,
    acceptTrade,
    rejectTrade,
    endTurn,
    declareBankruptcy,
    selectProperty,
    setShowPropertyDetail,
    setShowTradeModal,
  } = useGame();

  const [showSettings, setShowSettings] = useState(false);
  const [muted, setMuted] = useState(false);
  const [bidAmount, setBidAmount] = useState<string>('');

  useEffect(() => {
    if (gameId) {
      joinGame(gameId);
    }
    return () => {
      leaveGame();
    };
  }, [gameId, joinGame, leaveGame]);

  if (!gameState || !currentPlayer) {
    return (
      <div className="min-h-screen bg-[#071510] flex items-center justify-center">
        <motion.div
          className="text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="w-16 h-16 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-emerald-200/80 font-medium">Setting up the board...</p>
        </motion.div>
      </div>
    );
  }

  const handleActionClick = (action: string, data?: any) => {
    switch (action) {
      case 'rollDice':
        rollDice();
        break;
      case 'buyProperty':
        buyProperty(data.propertyId);
        break;
      case 'bid':
        auctionBid(activeAuction!.id, data.amount);
        break;
      case 'pass':
        passAuction();
        break;
      case 'payBail':
        payJailBail();
        break;
      case 'useGOOJF':
        useGetOutOfJailFree();
        break;
      case 'endTurn':
        endTurn();
        break;
      case 'buildHouse':
        buildHouse(data.propertyId);
        break;
      case 'sellHouse':
        sellHouse(data.propertyId);
        break;
      case 'mortgageProperty':
        mortgageProperty(data.propertyId);
        break;
      case 'unmortgageProperty':
        unmortgageProperty(data.propertyId);
        break;
      case 'acceptTrade':
        acceptTrade(activeTrade!.id);
        break;
      case 'rejectTrade':
        rejectTrade(activeTrade!.id);
        break;
    }
  };

  const handlePropertyClick = (property: any) => {
    selectProperty(property.id);
    setShowPropertyDetail(true);
  };

  const currentSpace = gameState.board.find(
    (p) => p.boardPosition === currentPlayer.position
  );

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#123524_0%,_#071510_65%,_#040c08_100%)] text-white">
      {/* Compact Game Top Bar */}
      <header className="bg-[#071510]/85 backdrop-blur-md border-b border-emerald-800/50 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                leaveGame();
                navigate('/play');
              }}
            >
              <ArrowLeft className="w-4 h-4 mr-1" />
              Exit
            </Button>

            <div className="flex items-center gap-2.5">
              <div className="px-2.5 py-0.5 rounded bg-gradient-to-r from-red-600 to-red-700 border border-white/80 font-serif font-black text-xs tracking-widest shadow">
                MONOPOLY
              </div>
              <Badge variant="info" size="sm">
                Turn {gameState.turn}
              </Badge>
              {gameState.rulesConfig.freeParkingJackpot && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-semibold">
                  <Sparkles className="w-3 h-3" />
                  Pot: {formatMoney(gameState.freeParkingJackpot)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMuted(!muted)}
              aria-label="Toggle sound"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSettings(true)}
              aria-label="Game settings"
            >
              <Settings className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Tabletop Area */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5">
        {gameState.phase === 'gameOver' && (
          <motion.div
            className="mb-5 p-5 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/20 border border-amber-400/50 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-xl"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex items-center gap-3">
              <Crown className="w-8 h-8 text-amber-300" />
              <div>
                <h2 className="text-2xl font-black text-white">
                  {gameState.players.find((p) => p.id === gameState.winnerId)?.name ||
                    currentPlayer.name}{' '}
                  Wins!
                </h2>
                <p className="text-sm text-amber-200/80">
                  Game completed in {gameState.turn} turns.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                leaveGame();
                navigate('/play');
              }}
            >
              Play Again
            </Button>
          </motion.div>
        )}

        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
          {/* Board */}
          <div className="min-w-0">
            <Board
              gameState={gameState}
              currentPlayer={currentPlayer}
              onPropertyClick={handlePropertyClick}
              onActionClick={handleActionClick}
              highlightedProperties={selectedPropertyId ? [selectedPropertyId] : []}
              showAnimations={true}
            />
          </div>

          {/* Right Game Control Deck */}
          <aside className="space-y-4">
            {/* Active Turn Spotlight */}
            <motion.div
              className="bg-[#0b2117]/90 border border-emerald-700/50 rounded-2xl p-4 shadow-xl"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <Piece player={currentPlayer} size={42} />
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-white text-base">{currentPlayer.name}</p>
                      {currentPlayer.isAI ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold uppercase">
                          <Bot className="w-3 h-3" /> AI Thinking
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold uppercase">
                          <User className="w-3 h-3" /> Your Turn
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-emerald-200/70">
                      On: <span className="text-white font-medium">{currentSpace?.name || 'GO'}</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-black/30 border border-emerald-800/40 rounded-xl p-2.5 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-emerald-300/60 font-semibold">
                    Cash
                  </p>
                  <p className="font-bold text-emerald-400 text-sm">
                    {formatMoney(currentPlayer.money)}
                  </p>
                </div>
                <div className="bg-black/30 border border-emerald-800/40 rounded-xl p-2.5 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-emerald-300/60 font-semibold">
                    Net Worth
                  </p>
                  <p className="font-bold text-amber-300 text-sm">
                    {formatMoney(currentPlayer.netWorth)}
                  </p>
                </div>
                <div className="bg-black/30 border border-emerald-800/40 rounded-xl p-2.5 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-emerald-300/60 font-semibold">
                    Deeds
                  </p>
                  <p className="font-bold text-sky-300 text-sm">
                    {currentPlayer.properties.length}
                  </p>
                </div>
              </div>

              {currentPlayer.inJail && (
                <div className="mt-3 p-2.5 bg-amber-950/60 border border-amber-500/40 rounded-xl text-xs text-amber-200 flex items-center gap-2">
                  <Lock className="w-4 h-4 flex-shrink-0" />
                  In Jail — Turn {currentPlayer.jailTurns}/{gameState.rulesConfig.maxJailTurns}
                </div>
              )}

              {currentPlayer.getOutOfJailFreeCards > 0 && (
                <div className="mt-2 p-2.5 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-xs text-emerald-200 flex items-center gap-2">
                  <Key className="w-4 h-4 flex-shrink-0" />
                  {currentPlayer.getOutOfJailFreeCards} Get Out of Jail Free Card
                </div>
              )}
            </motion.div>

            {/* Dice Tray & Turn Controls */}
            <div className="bg-[#0b2117]/90 border border-emerald-700/50 rounded-2xl p-4 shadow-xl space-y-3">
              <DicePair
                roll={gameState.diceRoll || undefined}
                rolling={diceRolling}
                onRoll={rollDice}
                disabled={
                  !isMyTurn ||
                  diceRolling ||
                  Boolean(gameState.diceRoll && !currentPlayer.inJail)
                }
                showTotal={true}
                size={60}
              />

              <div className="flex flex-wrap gap-2 pt-2 border-t border-emerald-800/40">
                {possibleActions.includes('rollDice') && (
                  <Button
                    variant="primary"
                    size="md"
                    className="flex-1"
                    disabled={!isMyTurn || diceRolling}
                    onClick={rollDice}
                  >
                    Roll Dice
                  </Button>
                )}
                {possibleActions.includes('payBail') && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={!isMyTurn}
                    onClick={payJailBail}
                  >
                    Pay Bail ({formatMoney(gameState.rulesConfig.bailAmount)})
                  </Button>
                )}
                {possibleActions.includes('useGOOJF') && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={!isMyTurn}
                    onClick={useGetOutOfJailFree}
                  >
                    Use Jail Card
                  </Button>
                )}
                {possibleActions.includes('endTurn') && (
                  <Button
                    variant="success"
                    size="md"
                    className="flex-1"
                    disabled={!isMyTurn}
                    onClick={endTurn}
                  >
                    End Turn
                  </Button>
                )}
              </div>
            </div>

            {/* Players Roster */}
            <div className="bg-[#0b2117]/90 border border-emerald-700/50 rounded-2xl p-4 shadow-xl">
              <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-300/75 mb-3">
                Players
              </h3>
              <div className="space-y-2">
                {gameState.players.map((player) => {
                  const isActive = player.id === currentPlayerId;
                  return (
                    <div
                      key={player.id}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-emerald-900/40 border-amber-400/60'
                          : 'bg-black/25 border-emerald-800/30'
                      } ${player.isBankrupt ? 'opacity-45' : ''}`}
                    >
                      <Piece player={player} size={30} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-sm text-white truncate">
                            {player.name}
                          </p>
                          {player.isAI && (
                            <Bot className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-emerald-200/70 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <Coins className="w-3 h-3" /> {formatMoney(player.money)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Building className="w-3 h-3" /> {player.properties.length}
                          </span>
                        </p>
                      </div>
                      {player.inJail && <Lock className="w-4 h-4 text-amber-400" />}
                      {player.isBankrupt && (
                        <Badge variant="danger" size="sm">
                          Out
                        </Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Game Activity Log */}
            <div className="bg-[#0b2117]/90 border border-emerald-700/50 rounded-2xl p-4 shadow-xl">
              <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-300/75 mb-2.5">
                Activity Log
              </h3>
              <div className="h-40 overflow-y-auto space-y-1.5 text-xs pr-1">
                {gameState.moveLog
                  .slice(-15)
                  .reverse()
                  .map((move) => (
                    <div
                      key={move.id}
                      className="px-2.5 py-1.5 rounded-lg bg-black/25 text-emerald-100/80 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        <strong className="text-white">
                          {gameState.players.find((p) => p.id === move.playerId)?.name ||
                            'Player'}
                        </strong>{' '}
                        {move.action.replace(/([A-Z])/g, ' $1').toLowerCase()}
                      </span>
                      <span className="text-[10px] text-emerald-400/70 flex-shrink-0">
                        T{move.turn}
                      </span>
                    </div>
                  ))}
                {gameState.moveLog.length === 0 && (
                  <p className="text-emerald-200/50 text-center py-8">
                    Roll the dice to begin!
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Property Title Deed Modal */}
      <AnimatePresence>
        {showPropertyDetail && selectedPropertyId && (
          <Modal
            isOpen={true}
            onClose={() => setShowPropertyDetail(false)}
            size="lg"
            title={gameState.board.find((p) => p.id === selectedPropertyId)?.name}
          >
            <PropertyDetail
              property={gameState.board.find((p) => p.id === selectedPropertyId)!}
              gameState={gameState}
              currentPlayer={currentPlayer}
              onClose={() => setShowPropertyDetail(false)}
              onAction={handleActionClick}
            />
          </Modal>
        )}
      </AnimatePresence>

      {/* Trade Modal */}
      <AnimatePresence>
        {showTradeModal && activeTrade && (
          <Modal
            isOpen={true}
            onClose={() => setShowTradeModal(false)}
            size="lg"
            title="Trade Offer"
          >
            <div className="space-y-4">
              <p className="text-gray-300">
                {gameState.players.find((p) => p.id === activeTrade.fromPlayerId)?.name} wants
                to trade with you.
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-800/50 p-4 rounded-lg">
                  <h4 className="font-medium text-white mb-2">They Offer</h4>
                  <p className="text-green-400">{formatMoney(activeTrade.offeredMoney)}</p>
                  <p className="text-gray-400">
                    {activeTrade.offeredProperties.length} properties
                  </p>
                  <p className="text-gray-400">
                    {activeTrade.offeredGetOutOfJailFree} GOOJF cards
                  </p>
                </div>
                <div className="bg-gray-800/50 p-4 rounded-lg">
                  <h4 className="font-medium text-white mb-2">They Want</h4>
                  <p className="text-red-400">{formatMoney(activeTrade.requestedMoney)}</p>
                  <p className="text-gray-400">
                    {activeTrade.requestedProperties.length} properties
                  </p>
                  <p className="text-gray-400">
                    {activeTrade.requestedGetOutOfJailFree} GOOJF cards
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <Button
                  variant="danger"
                  className="flex-1"
                  onClick={() => rejectTrade(activeTrade.id)}
                >
                  Reject
                </Button>
                <Button
                  variant="success"
                  className="flex-1"
                  onClick={() => acceptTrade(activeTrade.id)}
                >
                  Accept
                </Button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {/* Auction / Buy Property Modal */}
      <AnimatePresence>
        {showAuctionModal &&
          activeAuction &&
          (() => {
            const auctionProperty = gameState.board.find(
              (p) => p.id === activeAuction.propertyId
            );
            const canBuyOutright =
              auctionProperty &&
              currentPlayer.money >= auctionProperty.price &&
              activeAuction.currentBid === 0;
            return (
              <Modal
                isOpen={true}
                onClose={() => passAuction()}
                size="md"
                title={auctionProperty ? auctionProperty.name : 'Property Auction'}
              >
                <div className="space-y-4">
                  {auctionProperty && (
                    <div className="bg-gray-800/60 p-4 rounded-xl flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-400">List Price</p>
                        <p className="text-2xl font-bold text-white">
                          {formatMoney(auctionProperty.price)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-gray-400">Your Cash</p>
                        <p className="text-lg font-semibold text-emerald-400">
                          {formatMoney(currentPlayer.money)}
                        </p>
                      </div>
                    </div>
                  )}

                  {canBuyOutright && auctionProperty && (
                    <Button
                      variant="success"
                      className="w-full"
                      onClick={() => buyProperty(auctionProperty.id)}
                    >
                      Buy {auctionProperty.name} for {formatMoney(auctionProperty.price)}
                    </Button>
                  )}

                  <div className="bg-gray-800/60 p-4 rounded-xl">
                    <p className="text-gray-400 text-sm">Current Bid</p>
                    <p className="text-3xl font-bold text-amber-400">
                      {formatMoney(activeAuction.currentBid)}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {activeAuction.currentBidderId
                        ? `By ${gameState.players.find((p) => p.id === activeAuction.currentBidderId)?.name}`
                        : 'No bids yet'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      placeholder="Your bid"
                      value={bidAmount}
                      onChange={(e) => setBidAmount(e.target.value)}
                      min={activeAuction.currentBid + 1}
                    />
                    <Button
                      variant="primary"
                      onClick={() => {
                        const parsed = Number(bidAmount);
                        if (parsed > activeAuction.currentBid) {
                          auctionBid(activeAuction.id, parsed);
                          setBidAmount('');
                        }
                      }}
                    >
                      Bid
                    </Button>
                    <Button variant="outline" onClick={() => passAuction()}>
                      Pass
                    </Button>
                  </div>
                </div>
              </Modal>
            );
          })()}
      </AnimatePresence>

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <Modal
            isOpen={true}
            onClose={() => setShowSettings(false)}
            size="md"
            title="Game Settings"
          >
            <div className="space-y-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!muted}
                  onChange={(e) => setMuted(!e.target.checked)}
                  className="w-4 h-4 accent-red-600"
                />
                <span className="text-white">Sound Effects</span>
              </label>
              <hr className="border-gray-700" />
              <Button
                variant="danger"
                className="w-full"
                onClick={() => {
                  declareBankruptcy();
                  setShowSettings(false);
                }}
              >
                Declare Bankruptcy
              </Button>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  leaveGame();
                  navigate('/play');
                }}
              >
                Leave Game
              </Button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
