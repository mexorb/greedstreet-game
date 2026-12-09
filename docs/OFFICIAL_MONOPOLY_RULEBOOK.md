# Official Classic & Modern Monopoly Rulebook Reference (Parker Brothers / Hasbro)

Reference compiled from Parker Brothers / Hasbro official rulebooks and applied across `@monopoly/shared`, `@monopoly/game-engine`, and `@monopoly/frontend` (**GREEDSTREET**).

## 1. Setup & Passing GO
- **Starting Money**: Each player begins on **GO** (`0`) with **$1,500**.
- **Salary (GO)**: Every time a player lands on or passes **GO** moving forward, the Bank pays **$200**.
- **Bank Supply**: **32 Houses** and **12 Hotels** total. When exhausted, players must wait until buildings are sold back to the Bank.

## 2. Rolling Dice & Doubles
- Roll two 6-sided dice on your turn and move clockwise (`(pos + total) % 40`).
- **Doubles**: Rolling doubles normally grants **one extra roll/turn**.
- **Speeding Rule (3 Doubles)**: Rolling doubles **3 consecutive times** in one turn sends your token **immediately to Jail** (`10`) without moving from the 3rd roll, without passing GO, and **ends your turn immediately**.

## 3. Properties, Buying & Mandatory Auctions
- Landing on an **unowned** Street, Railroad, or Utility:
  - You may buy it from the Bank at its printed price.
  - **Declining to Buy**: If you decline (or cannot afford it), the Banker **immediately auctions** the property to the highest bidder starting at **$1** (any non-bankrupt player, including the declining player, may bid).
- **Collecting Rent**:
  - **Street (unimproved)**: Printed base rent; **double rent** if the owner holds **all Title Deeds in that color group** (applies to unmortgaged properties even if another property in that set is mortgaged).
  - **Street (with Houses/Hotel)**: Rent tier matching `1..4` houses or Hotel (`5`). No rent is collected on mortgaged properties.
  - **Railroads**: 1 owned = **$25**, 2 = **$50**, 3 = **$100**, 4 = **$200** (or **2×** when arriving via Chance card *"Advance to nearest Railroad"*).
  - **Utilities**: 1 owned = **4× dice roll**, 2 owned = **10× dice roll** (always **10× dice roll** when arriving via Chance card *"Advance to nearest Utility"*).

## 4. Taxes & Free Parking
- **Who Receives Taxes?** Taxes are paid **to the Bank** (everyone pays tax upon landing, even with 0 properties). *If the optional House Rule "Taxes to Free Parking" is enabled, paid taxes & card fines accumulate in the Free Parking Jackpot instead.*
- **Income Tax (Space 4)**:
  - **Official Modern Hasbro Rule**: Pay a flat **$200** to the Bank.
  - **Classic Parker Brothers Rule**: Pay either flat **$200** OR **10% of Total Net Worth** (`cash + printed price of unmortgaged properties + mortgage value of mortgaged properties + cost of all houses/hotels`).
- **Luxury Tax (Space 38)**: Pay flat **$100** (or **$75** classic US edition) directly to the Bank.
- **Free Parking (Space 20)**:
  - **Official Rule**: A free resting space—no money collected or paid.
  - **Optional House Rule**: Collect the accumulated Free Parking Jackpot pot.

## 5. Jail Rules (Complete & Exact)
- **Just Visiting**: Landing on space `10` normally incurs **no penalty**.
- **Sent to Jail** occurs when:
  1. Landing on **Go To Jail** (`30`).
  2. Drawing a **"Go to Jail"** Chance or Community Chest card.
  3. Rolling **3 consecutive doubles** in one turn.
  - Token moves directly to Jail (`10`). **Do NOT pass GO**, **do NOT collect $200**, and **your turn ends immediately**.
- **Getting Out of Jail** (on your next up to 3 turns):
  1. **Pay $50 bail** to the Bank *before rolling dice*, then roll & move normally.
  2. **Use a "Get Out of Jail Free" card** *before rolling dice*, then roll & move normally.
  3. **Attempt to Roll Doubles**:
     - If you roll doubles on turn 1, 2, or 3 in Jail: you get out and move forward by that roll — **even though you rolled doubles, you do NOT get an extra turn**.
     - If you fail on your 1st or 2nd attempt: stay in Jail and end turn.
     - If you fail on your **3rd turn**: you **must pay $50 bail** (or use a Get Out of Jail Free card), leave Jail, and **immediately move forward by that 3rd dice roll**.
- **Allowed While in Jail**: Players in Jail **still** collect rent, bid in auctions, buy/sell houses & hotels, mortgage/unmortgage properties, and trade (if trading is enabled).

## 6. Building, Selling & Mortgaging
- **Monopoly & Unmortgaged Group**: Must own **every** property in a color group, and **none** of the properties in that color group may be mortgaged before building any houses.
- **Even Building / Even Selling**: Must distribute houses evenly across the color group (`max - min <= 1`). Same when selling houses back to the Bank at **50% of building cost**.
- **No Mortgage With Buildings**: Must sell **all** buildings on the entire color group back to the Bank before mortgaging any property in that group.
- **Mortgage / Unmortgage**: Receive **50%** of printed price when mortgaging; pay `mortgageValue + 10% interest` (`ceil(mortgageValue * 1.1)`) to lift the mortgage.

## 7. Chance & Community Chest Cards (Edge Cases)
- **Go Back 3 Spaces**: Moves backward 3 spaces and **triggers the effect of the space landed on** (e.g., Income Tax at 4, Community Chest at 33, or paying/buying street at 19).
- **Advance to GO**: Moves to `0` and collects **$200**.
- **Advance to Nearest Railroad / Utility**: If passing `GO`, collect **$200**; if owned, Railroad charges **2× normal rent** and Utility charges **10× dice roll**.
- **Repairs**: Pay **$25/house, $100/hotel** (Chance) or **$40/house, $115/hotel** (Community Chest) to the Bank.

## 8. Bankruptcy & Winning
- **Bankrupt to a Player**: Creditor receives all remaining cash, properties, and Get Out of Jail Free cards (buildings are sold to Bank at half value into cash first; mortgaged properties still carry their mortgage with 10% Bank transfer option).
- **Bankrupt to the Bank**: All buildings return to the Bank and owned properties become unowned (returned to Bank / available for auction).
- **Winner**: Last non-bankrupt player remaining wins!
