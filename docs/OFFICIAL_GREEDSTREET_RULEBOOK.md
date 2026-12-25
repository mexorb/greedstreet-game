# Official GREEDSTREET Rulebook

This is the official GREEDSTREET rules reference for behavior implemented by the game engine. Match settings can modify the rules when enabled for a match.

## Starting and taking turns

- Players begin with the configured starting cash and take turns rolling two dice.
- A forward move that crosses or lands on GO pays the configured salary. Moves that send a player to Jail do not pay it.
- Rolling doubles can grant another roll when that option is enabled. The consecutive-doubles limit sends the player to Jail.
- Chance and Community Chest cards resolve as part of the move; landing on Chance or Community Chest does not grant a bonus roll (only rolling doubles grants another roll when enabled).

## Property and rent

- Players may buy an unowned deed when they land on it. If auctions are enabled, declining or being unable to buy can start an auction.
- Rent depends on the asset type, the owner's holdings, and any buildings. Mortgaged deeds do not collect rent.
- A complete color set is required for standard building. Building and selling rules enforce even development when that option is active.
- A deed can be mortgaged only when the engine's ownership, building, and turn rules allow it. Lifting a mortgage may include interest.
- Player-to-player trade offers can exchange cash and deeds. The recipient can accept, reject, or submit a counteroffer; deeds with mortgages may incur a transfer fee.

## Taxes, jail, and debt

- Income tax and luxury tax use the amounts and calculation mode configured for the match. Taxes go to the Bank unless the Free Parking collection option is enabled.
- A player sent to Jail does not receive GO salary for that movement. Bail, card use, and dice-based release follow the match's jail settings.
- When a payment cannot be made, the debt-resolution flow allows eligible assets to be sold, mortgaged, or traded. Bankruptcy transfers or returns assets according to the creditor and the game state.
- The game ends when its configured victory condition is reached; the standard mode ends when only one solvent player remains.

For exact validation and edge cases, see the tests alongside `packages/game-engine/src/state-machine.ts`.
