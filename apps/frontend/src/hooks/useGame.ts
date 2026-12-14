// Game Hook (Local Browser Mode)
import { useCallback } from 'react';
import { useGameStore } from '../store/gameStore';

export function useGame() {
  const {
    isConnected,
    connectionError,
    currentGameId,
    gameState,
    currentPlayerId,
    isMyTurn,
    possibleActions,
    selectedPropertyId,
    showPropertyDetail,
    showTradeModal,
    activeTrade,
    showAuctionModal,
    activeAuction,
    auctionOpenBidding,
    auctionPassedPlayerIds,
    aiTradeStatusMsg,
    isSpectator,
    viewerRole,
    roomTransportStatus,
    setRoomTransportStatus,
    setFocusedTradeId,
    updatePlayerProfile,
    diceRolling,
    isMovePending,
    lastDiceRoll,
    startLocalGame,
    joinGame,
    leaveGame,
    makeMove,
    rollDice,
    buyProperty,
    startOpenAuction,
    passAuction,
    auctionBid,
    payJailBail,
    useGetOutOfJailFree,
    buildHouse,
    sellHouse,
    mortgageProperty,
    unmortgageProperty,
    proposeTrade,
    acceptTrade,
    rejectTrade,
    clearTradeStatus,
    endTurn,
    collectRent,
    expireRent,
    declareBankruptcy,
    selectProperty,
    setShowPropertyDetail,
    setShowTradeModal,
    setShowAuctionModal,
    setDiceRolling,
    setLastDiceRoll,
    clearError,
  } = useGameStore();

  const handleRollDice = useCallback(
    (useBonusRoll = false) => rollDice(useBonusRoll),
    [rollDice]
  );

  const handleBuyProperty = useCallback(
    (propertyId: string) => buyProperty(propertyId),
    [buyProperty]
  );

  const handlePassAuction = useCallback(
    (forceFinalize?: boolean, passerId?: string) => passAuction(forceFinalize, passerId),
    [passAuction]
  );

  const handleAuctionBid = useCallback(
    (auctionId: string, amount: number, bidderId?: string) => auctionBid(auctionId, amount, bidderId),
    [auctionBid]
  );

  const handlePayJailBail = useCallback(() => payJailBail(), [payJailBail]);

  const handleUseGetOutOfJailFree = useCallback(
    () => useGetOutOfJailFree(),
    [useGetOutOfJailFree]
  );

  const handleBuildHouse = useCallback(
    (propertyId: string) => buildHouse(propertyId),
    [buildHouse]
  );

  const handleSellHouse = useCallback(
    (propertyId: string) => sellHouse(propertyId),
    [sellHouse]
  );

  const handleMortgageProperty = useCallback(
    (propertyId: string) => mortgageProperty(propertyId),
    [mortgageProperty]
  );

  const handleUnmortgageProperty = useCallback(
    (propertyId: string) => unmortgageProperty(propertyId),
    [unmortgageProperty]
  );

  const handleProposeTrade = useCallback(
    (trade: any, proposerId?: string) => proposeTrade(trade, proposerId),
    [proposeTrade]
  );

  const handleAcceptTrade = useCallback(
    (tradeId: string, responderId?: string) => acceptTrade(tradeId, responderId),
    [acceptTrade]
  );

  const handleRejectTrade = useCallback(
    (tradeId: string, responderId?: string) => rejectTrade(tradeId, responderId),
    [rejectTrade]
  );

  const handleEndTurn = useCallback(() => endTurn(), [endTurn]);

  const handleCollectRent = useCallback(
    (rentId?: string) => collectRent(rentId),
    [collectRent]
  );

  const handleExpireRent = useCallback(
    (rentId?: string) => expireRent(rentId),
    [expireRent]
  );

  const handleDeclareBankruptcy = useCallback(
    (targetPlayerId?: string, allowRemoteAFKKick?: boolean) =>
      declareBankruptcy(targetPlayerId, allowRemoteAFKKick),
    [declareBankruptcy]
  );

  const currentPlayer = gameState?.players.find((p) => p.id === currentPlayerId);

  return {
    isConnected,
    connectionError,
    currentGameId,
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
    auctionOpenBidding,
    auctionPassedPlayerIds,
    aiTradeStatusMsg,
    isSpectator,
    viewerRole,
    roomTransportStatus,
    setRoomTransportStatus,
    setFocusedTradeId,
    updatePlayerProfile,
    diceRolling,
    isMovePending,
    lastDiceRoll,
    startLocalGame,
    joinGame,
    leaveGame,
    makeMove,
    rollDice: handleRollDice,
    buyProperty: handleBuyProperty,
    startOpenAuction,
    passAuction: handlePassAuction,
    auctionBid: handleAuctionBid,
    payJailBail: handlePayJailBail,
    useGetOutOfJailFree: handleUseGetOutOfJailFree,
    buildHouse: handleBuildHouse,
    sellHouse: handleSellHouse,
    mortgageProperty: handleMortgageProperty,
    unmortgageProperty: handleUnmortgageProperty,
    proposeTrade: handleProposeTrade,
    acceptTrade: handleAcceptTrade,
    rejectTrade: handleRejectTrade,
    clearTradeStatus,
    endTurn: handleEndTurn,
    collectRent: handleCollectRent,
    expireRent: handleExpireRent,
    declareBankruptcy: handleDeclareBankruptcy,
    selectProperty,
    setShowPropertyDetail,
    setShowTradeModal,
    setShowAuctionModal,
    setDiceRolling,
    setLastDiceRoll,
    clearError,
  };
}
