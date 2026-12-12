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

  const handleRollDice = useCallback(async () => {
    await rollDice();
  }, [rollDice]);

  const handleBuyProperty = useCallback(
    async (propertyId: string) => {
      await buyProperty(propertyId);
    },
    [buyProperty]
  );

  const handlePassAuction = useCallback(
    async (forceFinalize?: boolean, passerId?: string) => {
      await passAuction(forceFinalize, passerId);
    },
    [passAuction]
  );

  const handleAuctionBid = useCallback(
    async (auctionId: string, amount: number, bidderId?: string) => {
      await auctionBid(auctionId, amount, bidderId);
    },
    [auctionBid]
  );

  const handlePayJailBail = useCallback(async () => {
    await payJailBail();
  }, [payJailBail]);

  const handleUseGetOutOfJailFree = useCallback(async () => {
    await useGetOutOfJailFree();
  }, [useGetOutOfJailFree]);

  const handleBuildHouse = useCallback(
    async (propertyId: string) => {
      await buildHouse(propertyId);
    },
    [buildHouse]
  );

  const handleSellHouse = useCallback(
    async (propertyId: string) => {
      await sellHouse(propertyId);
    },
    [sellHouse]
  );

  const handleMortgageProperty = useCallback(
    async (propertyId: string) => {
      await mortgageProperty(propertyId);
    },
    [mortgageProperty]
  );

  const handleUnmortgageProperty = useCallback(
    async (propertyId: string) => {
      await unmortgageProperty(propertyId);
    },
    [unmortgageProperty]
  );

  const handleProposeTrade = useCallback(
    async (trade: any, proposerId?: string) => {
      await proposeTrade(trade, proposerId);
    },
    [proposeTrade]
  );

  const handleAcceptTrade = useCallback(
    async (tradeId: string, responderId?: string) => {
      await acceptTrade(tradeId, responderId);
    },
    [acceptTrade]
  );

  const handleRejectTrade = useCallback(
    async (tradeId: string, responderId?: string) => {
      await rejectTrade(tradeId, responderId);
    },
    [rejectTrade]
  );

  const handleEndTurn = useCallback(async () => {
    await endTurn();
  }, [endTurn]);

  const handleCollectRent = useCallback(
    async (rentId?: string) => {
      await collectRent(rentId);
    },
    [collectRent]
  );

  const handleExpireRent = useCallback(
    async (rentId?: string) => {
      await expireRent(rentId);
    },
    [expireRent]
  );

  const handleDeclareBankruptcy = useCallback(
    async (targetPlayerId?: string, allowRemoteAFKKick?: boolean) => {
      await declareBankruptcy(targetPlayerId, allowRemoteAFKKick);
    },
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
