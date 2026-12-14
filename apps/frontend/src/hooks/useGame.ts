// Game Hook (Local Browser Mode)
import { useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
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
  } = useGameStore(
    useShallow((s) => ({
      isConnected: s.isConnected,
      connectionError: s.connectionError,
      currentGameId: s.currentGameId,
      gameState: s.gameState,
      currentPlayerId: s.currentPlayerId,
      isMyTurn: s.isMyTurn,
      possibleActions: s.possibleActions,
      selectedPropertyId: s.selectedPropertyId,
      showPropertyDetail: s.showPropertyDetail,
      showTradeModal: s.showTradeModal,
      activeTrade: s.activeTrade,
      showAuctionModal: s.showAuctionModal,
      activeAuction: s.activeAuction,
      auctionOpenBidding: s.auctionOpenBidding,
      auctionPassedPlayerIds: s.auctionPassedPlayerIds,
      aiTradeStatusMsg: s.aiTradeStatusMsg,
      isSpectator: s.isSpectator,
      viewerRole: s.viewerRole,
      roomTransportStatus: s.roomTransportStatus,
      setRoomTransportStatus: s.setRoomTransportStatus,
      setFocusedTradeId: s.setFocusedTradeId,
      updatePlayerProfile: s.updatePlayerProfile,
      diceRolling: s.diceRolling,
      isMovePending: s.isMovePending,
      lastDiceRoll: s.lastDiceRoll,
      startLocalGame: s.startLocalGame,
      joinGame: s.joinGame,
      leaveGame: s.leaveGame,
      makeMove: s.makeMove,
      rollDice: s.rollDice,
      buyProperty: s.buyProperty,
      startOpenAuction: s.startOpenAuction,
      passAuction: s.passAuction,
      auctionBid: s.auctionBid,
      payJailBail: s.payJailBail,
      useGetOutOfJailFree: s.useGetOutOfJailFree,
      buildHouse: s.buildHouse,
      sellHouse: s.sellHouse,
      mortgageProperty: s.mortgageProperty,
      unmortgageProperty: s.unmortgageProperty,
      proposeTrade: s.proposeTrade,
      acceptTrade: s.acceptTrade,
      rejectTrade: s.rejectTrade,
      clearTradeStatus: s.clearTradeStatus,
      endTurn: s.endTurn,
      collectRent: s.collectRent,
      expireRent: s.expireRent,
      declareBankruptcy: s.declareBankruptcy,
      selectProperty: s.selectProperty,
      setShowPropertyDetail: s.setShowPropertyDetail,
      setShowTradeModal: s.setShowTradeModal,
      setShowAuctionModal: s.setShowAuctionModal,
      setDiceRolling: s.setDiceRolling,
      setLastDiceRoll: s.setLastDiceRoll,
      clearError: s.clearError,
    }))
  );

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
    // eslint-disable-next-line react-hooks/rules-of-hooks -- store action method, not a React Hook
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
