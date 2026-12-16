# GREEDSTREET — COMPLETE GAME RULES & IN-GAME RULEBOOK IMPLEMENTATION

## OBJECTIVE

Update my existing GREEDSTREET game to follow the complete official GREEDSTREET ruleset defined in this document. Treat these project rules, not an external board-game edition, as the implementation target.

Do not redesign or rebuild the existing game.

Your task is to implement, correct, and enforce ALL the rules below in the existing game logic.

Additionally, create a complete, accessible Rule Book inside the game containing every rule, calculation, card effect, restriction, and exception described below.

The game engine and Rule Book must always agree.

Where a GREEDSTREET rule is not defined here, flag it as unresolved rather than importing an external edition's rule or inventing one.

---

# 1. GAME SETUP

- Every player starts with $1,500.
- All players start on GO.
- All properties begin unowned.
- All houses and hotels begin in the Bank.
- Chance and Community Chest are separate shuffled decks.
- Each deck contains 16 cards.
- The player with the highest initial dice roll starts.
- Ties are resolved by rerolling among tied players.
- Play proceeds clockwise.
- Starting banknote denominations must follow the GREEDSTREET setup specification. Do not assume a denomination distribution merely because it totals $1,500.

# 2. TURN AND DICE RULES

- Each player rolls two six-sided dice.
- Move clockwise by the total rolled.
- Resolve the destination immediately.
- Rolling doubles grants another roll after resolving the destination.
- Three consecutive doubles during one turn send the player directly to Jail.
- The third double does not result in movement.
- A player sent to Jail cannot continue rolling.
- A player leaving Jail by rolling doubles moves the rolled amount but does not receive another roll.
- A bankrupt or eliminated player cannot take further turns.
- Turn order always advances to the next surviving player.

# 3. GO AND MOVEMENT

- Collect $200 when passing GO.
- Collect $200 when landing on GO.
- Award the salary only once for each qualifying forward crossing.
- Do not award $200 for backward movement across GO.
- Do not award $200 when sent directly to Jail.
- Card instructions that move a player forward across GO trigger the applicable salary.
- Moving directly to Jail never awards GO salary.
- Every movement instruction must resolve the destination space.
- Do not accidentally award salary twice during one movement.

# 4. BOARD SPACES

Implement the behavior of all 40 board spaces.

- GO: Award applicable salary.
- Property: Purchase, auction, or rent.
- Railroad: Purchase, auction, or railroad rent.
- Utility: Purchase, auction, or utility rent.
- Chance: Draw and execute a Chance card.
- Community Chest: Draw and execute a Community Chest card.
- Income Tax: Pay the amount configured for the GREEDSTREET match.
- Luxury Tax: Pay the amount configured for the GREEDSTREET match.
- Free Parking: No reward or penalty under standard rules.
- Just Visiting: No action.
- Go to Jail: Move directly to Jail without collecting GO salary.

# 5. PROPERTY PURCHASE AND AUCTIONS

When landing on an unowned property:

1. The player may purchase it at its printed price.
2. Payment goes to the Bank.
3. Ownership is transferred to the buyer.
4. If the player declines, the Bank immediately auctions it.
5. The player who declined may participate in the auction.
6. All other active players may participate.
7. The highest bidder wins.
8. The winner pays the Bank.
9. If nobody bids, the property remains unowned.

The auction must not be skipped.

Also implement GREEDSTREET's auction procedure when the Bank has insufficient houses or hotels.

# 6. PROPERTY RENT

Rent must be calculated using the relevant Title Deed.

## Streets

- No complete color group: Normal base rent.
- Complete color group without buildings: Double base rent.
- With houses: Use the printed rent for the number of houses.
- With hotel: Use the printed hotel rent.

## Railroads

Official GREEDSTREET railroad rent schedule:

| Railroads owned | Rent |
|---|---:|
| 1 | $25 |
| 2 | $50 |
| 3 | $100 |
| 4 | $200 |

## Utilities

- One utility owned: 4 times the dice total.
- Both utilities owned: 10 times the dice total.

For Chance instructions to advance to the nearest railroad or utility, apply the special card-based rent calculation.

## Rent restrictions

- No rent on mortgaged properties.
- Rent is paid to the property's owner.
- Rent must be claimed within GREEDSTREET's configured claim window.
- Players in Jail may collect rent.
- Ownership of a complete color group doubles unimproved street rent only when all relevant conditions are satisfied.

# 7. BUILDING HOUSES AND HOTELS

- A player must own every property in a color group before building.
- Building must be even across the group.
- A property cannot have a second house until all other properties in that group have at least one.
- Follow the same even-building principle for subsequent houses.
- A hotel requires four houses on that property.
- Return the four houses to the Bank when upgrading to a hotel.
- Pay the hotel construction cost.
- Follow the printed Title Deed for building costs.

## Physical supply

- Maximum 32 houses.
- Maximum 12 hotels.

If no houses are available, additional construction must wait until houses return to the Bank.

Hotel selling and conversion into houses must respect the available physical house supply and GREEDSTREET's rules.

Do not allow:
- Uneven building.
- Building without a complete color set.
- Building on a prohibited mortgaged color group.
- Exceeding physical building limits.

# 8. SELLING BUILDINGS

- Houses and hotels may be sold back to the Bank.
- Receive 50% of the printed building cost.
- Buildings must be sold evenly across the color group.
- Hotels may be broken down into houses only under the applicable building-supply rules.
- Buildings cannot be transferred directly to another player.

# 9. MORTGAGES

- All buildings in a color group must be sold before any property in that group can be mortgaged.
- Mortgage value is the amount printed on the Title Deed.
- The Bank pays the mortgage amount to the player.
- Mortgaged properties do not generate rent.
- A player cannot build while a property in the relevant color group remains mortgaged.
- Mortgaged properties may be traded subject to mortgage-transfer rules.
- Unmortgaging requires payment of the mortgage principal plus applicable interest.
- Apply the mortgage-transfer procedure defined by the GREEDSTREET ruleset.

# 10. PROPERTY TRADING

Players may trade:

- Properties.
- Cash.
- Get Out of Jail Free cards.

Rules:

- Both parties must agree.
- Properties with buildings in their color group cannot be traded until all buildings in that group are sold.
- Mortgaged properties can be traded subject to mortgage restrictions.
- Buildings cannot be traded directly.
- Trades may occur between turns.
- No loans, IOUs, or promises of future payment.

The game must validate every proposed trade before accepting it.

# 11. JAIL MECHANICS

A player enters Jail when:

- Landing on Go to Jail.
- Drawing a card instructing them to go to Jail.
- Rolling doubles three consecutive times.

## Leaving Jail

A player has three options:

1. Pay the configured $50 release fee.
2. Use a Get Out of Jail Free card.
3. Attempt to roll doubles.

A player gets up to three attempts to roll doubles.

If unsuccessful on the third attempt:
- Pay the $50 release fee.
- Move according to the third dice roll.

If doubles are rolled:
- Leave Jail.
- Move by the dice total.
- Do not receive an additional roll.

## Actions while in Jail

Players may:
- Collect rent.
- Trade properties.
- Buy or sell eligible assets.
- Mortgage properties.
- Build if otherwise eligible.
- Participate in auctions.
- Use Get Out of Jail Free cards.

Distinguish between being sent to Jail and simply visiting the Jail space.

# 12. CHANCE CARDS

Implement all 16 Chance cards defined by GREEDSTREET.

Each card must have its exact instruction and effect.

Support these action types:

- Advance to GO.
- Advance to specific streets.
- Advance to railroads.
- Advance to utilities.
- Advance to nearest railroad.
- Advance to nearest utility.
- Move backward.
- Go directly to Jail.
- Collect money.
- Pay the Bank.
- Pay other players.
- Pay building repair charges.
- Receive Get Out of Jail Free.

For each card, implement:
- Exact amount.
- Movement behavior.
- GO salary behavior.
- Rent calculation.
- Payment recipient.
- Building repair calculation.
- Whether the card is retained.
- Whether it returns to the bottom of the deck.

# 13. COMMUNITY CHEST CARDS

Implement all 16 Community Chest cards defined by GREEDSTREET.

Support:

- Bank payments to players.
- Player payments to the Bank.
- Collecting money from every other player.
- Paying every other player.
- Medical expenses.
- School fees.
- Building repairs.
- Jail instructions.
- Get Out of Jail Free.
- Other effects defined by GREEDSTREET's card set.

Every card must be individually represented and implemented.

Do not use randomly invented card descriptions or amounts.

# 14. TAXES AND PAYMENTS

For the configured GREEDSTREET US ruleset:

- Income Tax: $200.
- Luxury Tax: $100.
- GO salary: $200.
- Jail release fee: $50.

Taxes and card fines go directly to the Bank.

Free Parking does not collect taxes or fines.

If a player cannot pay:
- Enter debt-resolution mode.
- Allow permitted asset liquidation.
- Resolve the payment.
- Declare bankruptcy only when payment is impossible.

# 15. RAISING MONEY

When a player cannot pay rent, taxes, card payments, or other debts:

1. Use available cash.
2. Sell houses and hotels.
3. Mortgage eligible properties.
4. Negotiate eligible property trades.
5. Recalculate available cash.
6. Complete the debt payment if possible.

Do not immediately declare bankruptcy.

Do not allow loans or future-payment promises.

# 16. BANKRUPTCY

Support both types of bankruptcy.

## Owed to another player

Transfer assets according to GREEDSTREET's rules:

- Remaining cash.
- Properties.
- Mortgaged properties.
- Get Out of Jail Free cards.

Apply the correct mortgage-interest obligations.

Eliminate the bankrupt player.

## Owed to the Bank

- Return buildings to the Bank.
- Transfer properties and cash to the Bank.
- Return Get Out of Jail Free cards to their decks.
- Auction surrendered properties to remaining players according to GREEDSTREET's rules.
- Eliminate the bankrupt player.

The bankruptcy process must be atomic and must not duplicate assets or payments.

# 17. BANK MANAGEMENT

Maintain the following Bank resources:

- Cash.
- Property deeds.
- 32 houses.
- 12 hotels.
- Chance deck.
- Community Chest deck.

The Bank must correctly handle:

- Property purchases.
- Property auctions.
- Rent-related transactions where applicable.
- Taxes.
- Fines.
- Building sales.
- Building purchases.
- Mortgages.
- Unmortgages.
- Bankruptcies.

The Bank must never create or duplicate physical houses or hotels beyond the defined supply.

# 18. CARD DECK MANAGEMENT

Each deck must:

- Be shuffled at game initialization.
- Draw from the top.
- Return resolved cards to the bottom unless retained.
- Keep Get Out of Jail Free cards with the player until used, sold, or traded.
- Return used Get Out of Jail Free cards to the bottom of the appropriate deck.
- Maintain correct deck order throughout the game.

# 19. PLAYER ELIMINATION AND WINNING

- Bankrupt players are eliminated.
- Eliminated players cannot perform actions.
- Their assets are distributed according to bankruptcy rules.
- Continue play with remaining active players.
- The last surviving player wins.

# 20. OFFICIAL GREEDSTREET RULES AND HOUSE RULES

All official GREEDSTREET rules must be enabled by default.

Optional house rules must be disabled by default:

- Free Parking jackpot.
- $400 for landing on GO.
- Skipping property auctions.
- Player-to-player loans.
- Rent immunity or grace periods.

Never mix house rules into the official GREEDSTREET ruleset without explicit configuration.

# 21. IN-GAME RULE BOOK — MANDATORY

Create a complete Rule Book inside the existing GreedStreet game.

Add a visible button named:

**RULE BOOK / HOW TO PLAY**

The Rule Book must include every section above.

Required features:

- Table of contents.
- Searchable rules.
- Expandable sections.
- Financial calculation tables.
- Property rent tables.
- Railroad and utility examples.
- Jail explanations.
- Card reference pages.
- Mortgage explanations.
- Trading and bankruptcy examples.
- Official GREEDSTREET rules versus house rules.
- Mobile and desktop support.

Players must be able to access the Rule Book during an active game without interrupting or resetting the game.

# 22. RULE VALIDATION AND CONSISTENCY

The game engine is the authoritative source of truth.

The Rule Book must not describe a rule that the game engine does not enforce.

The game engine must not enforce a rule that is absent from the Rule Book.

All financial values, card effects, rent calculations, restrictions, and payment rules must be consistent.

If any GREEDSTREET rule is not defined in this document, clearly identify it as unresolved and do not silently invent an implementation.

# 23. FINAL REQUIREMENT

Implement every rule above in the existing game.

Update incorrect or incomplete mechanics.

Add the complete Rule Book directly to the game.

Ensure that every Chance and Community Chest card has its actual effect implemented.

Ensure that every financial transaction follows the selected ruleset.

Do not leave placeholder rules, invented card values, missing card effects, or incomplete bankruptcy handling.

The finished game must be consistent, playable, and rule-accurate.