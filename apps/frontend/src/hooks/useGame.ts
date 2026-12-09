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
    diceRolling,
    lastDiceRoll,
    startLocalGame,
    joinGame,
    leaveGame,
    makeMove,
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
    proposeTrade,
    acceptTrade,
    rejectTrade,
    endTurn,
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

  const handlePassAuction = useCallback(async () => {
    await passAuction();
  }, [passAuction]);

  const handleAuctionBid = useCallback(
    async (auctionId: string, amount: number) => {
      await auctionBid(auctionId, amount);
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
    async (trade: any) => {
      await proposeTrade(trade);
    },
    [proposeTrade]
  );

  const handleAcceptTrade = useCallback(
    async (tradeId: string) => {
      await acceptTrade(tradeId);
    },
    [acceptTrade]
  );

  const handleRejectTrade = useCallback(
    async (tradeId: string) => {
      await rejectTrade(tradeId);
    },
    [rejectTrade]
  );

  const handleEndTurn = useCallback(async () => {
    await endTurn();
  }, [endTurn]);

  const handleDeclareBankruptcy = useCallback(async () => {
    await declareBankruptcy();
  }, [declareBankruptcy]);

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
    diceRolling,
    lastDiceRoll,
    startLocalGame,
    joinGame,
    leaveGame,
    makeMove,
    rollDice: handleRollDice,
    buyProperty: handleBuyProperty,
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
    endTurn: handleEndTurn,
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
