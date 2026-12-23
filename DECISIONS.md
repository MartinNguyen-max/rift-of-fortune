# Decisions Log

Decisions made while building the MVP autonomously, with the reasoning.

## Step 1 – Scaffold

- **ESLint instead of oxlint.** The current Vite template ships oxlint, but CLAUDE.md and the task ask for ESLint. Used ESLint 10 flat config with `typescript-eslint` (strict preset), `react-hooks` and `react-refresh`.
- **TypeScript 6.0 instead of 7.0.** The Vite template uses TS 7, but `typescript-eslint` only supports TS < 6.1 for now. Upgrade once it supports TS 7.
- **Strict TS plus `noUncheckedIndexedAccess`.** Safer access into champion/item maps and arrays.
- **Vitest `pool: 'vmThreads'`.** The default `forks`/`threads` pools crash on this Windows machine (`Cannot read properties of undefined (reading 'config')`) in both Vitest 4 and 5, likely because of the lowercase drive letter in the path. `vmThreads` works. Try removing it on another machine or in CI.
- **Tailwind v4 via `@tailwindcss/vite`.** No `tailwind.config.js` needed. Theme colours live in `src/index.css`.
- **`npm run data` runs `node scripts/fetch-data.ts` directly.** Node 22.18+ strips TypeScript types natively, so no `tsx`/`ts-node` dependency.
- **`@dnd-kit/core` only.** Sortable/utilities aren't needed for dropping cards into slots.
- **npm audit warning (minimatch, moderate)** comes from ESLint's dev-only tooling. It does not ship to the browser. The only "fix" downgrades ESLint, so it was left as is.

## Step 2 – Data

- **One output file, `src/data/game-data.json`** (`{ patch, champions, items }`), typed by `src/data/types.ts` and loaded through `src/data/index.ts`.
- **Pure transform logic lives in `scripts/transform.ts`** (tested), the network/file code in `scripts/fetch-data.ts`.
- **"Full item" filter:** on Summoner's Rift (map 11), purchasable, built from components and builds into nothing, total cost ≥ 2000 gold, not boots/consumable, no champion- or Ornn-only items, id < 10000. The id rule drops copies of items for other modes (Arena/Swiftplay ids like `323003`). The gold rule drops support-quest upgrades (400g), Mejai's (1500g) and Gunmetal Greaves. Duplicates by name keep the lowest id. Result: ~105 items.
- **Item stats are parsed from the description's `<stats>` block**, not Data Dragon's `stats` object, because the latter misses Ability Haste, Lethality, Omnivamp and more.
- **Damage type and melee/ranged come from Meraki** (`adaptiveType`, `attackType`).
- **New champions missing from Meraki** (currently Locke and Zaahen) get positions guessed from their main Data Dragon class, and a damage type from `info.attack` vs `info.magic`. The script prints a warning listing them.
- **Images are loaded from Riot's Data Dragon CDN at runtime**, not committed. This keeps the repo small, and it's how Riot intends the CDN to be used. Only the JSON data is committed.

## Step 3 – Map

- **Map background is Data Dragon's `map11.png` minimap.** Slots sit on top of it at fixed percentages, so the map scales with the screen.
- **The team is drawn on the blue side** (bottom-left base), so Jungle sits in the blue jungle and ADC/Support share the bottom-right lane corner.
- **Role labels:** Top, Jungle, Mid, ADC, Support. Internally they map to Meraki's `TOP/JUNGLE/MIDDLE/BOTTOM/SUPPORT`.

## Step 4 – Roll and placement

- **Game state is a pure reducer** (`src/game/gameState.ts`). Randomness happens outside it (`rollChampion` gets a random function), so the reducer and tests stay deterministic.
- **Roll animation:** about 24 random champion icons flash by while the delay grows (slot-machine style), then it lands on the pre-chosen champion. Framer Motion adds the slide-in per frame and a spring "pop" on the reveal. Icons are preloaded right before the spin.
- **Placement:** drag the champion with dnd-kit, or click a glowing empty slot. Click is the accessible fallback. Keyboard dragging also works via dnd-kit's `KeyboardSensor`. A placed slot can't be changed (locked).
- **The player presses "Roll" for each pick** (no auto-roll), so every roll is a moment of anticipation.
- **The champion card shows "Usually plays: …"** so the player can make an informed (or brave) placement.

## Step 5 – Items

- **The item phase starts with a "Draw 10 items" button** after the 5th pick, rather than automatically, so the player sees the finished team first.
- **10 distinct items** are drawn from the full-item pool with no balancing (per the spec: fully random).
- **Assignment state is `itemId -> role`.** A role holds at most 2 items, and "Rate my team" unlocks only when all 10 are assigned (so exactly 2 each).
- **Interaction:** drag an item onto a champion, or click an item and then a glowing champion. Equipped items can be dragged to another champion, dragged back to the list, or clicked to return them. Hovering an item shows its stats in a tooltip, and the list shows them inline.
- **Item stats are shown in short form** (AD, AP, MR, Haste, ...) to fit the side panel.

## Step 6 – Scoring

All numbers live in `src/game/scoring/config.ts`. Every score is 0–100.

- **Role fit:** on-role 100, off-role but the class suits the role 50 (e.g. a tank in top), fully off-role 15. Meraki lists positions alphabetically, not by popularity, so there is no "main vs secondary role" bonus.
- **Item fit (stat fallback):** each item gets tags from its stats (AD, AP, CRIT, ATTACK_SPEED, LETHALITY, TANK, ENCHANTER). A champion's affinity per tag comes from its best class. AD/AP depend on whether the item matches the champion's damage type, weighted by how much that class wants damage. Item fit is the average over the item's tags, so Infinity Edge has to be good for both "AD" and "CRIT" (great on Jinx, 20 on Leona).
  - Defensive stats only count as TANK when the item has no offensive stats, so Zhonya's and Liandry's count as mage items, not tank items.
  - Heal & shield power or base mana regen marks an enchanter (support) item.
- **Item fit from real builds (owner feedback, 2026-11-12: "all items match all champions", too easy to reach Diamond+):** no official or free data source lists what champions actually build (Data Dragon's and CommunityDragon's recommended items are empty, Meraki has none, and scraping op.gg/u.gg is against their terms). So `src/game/scoring/builds.ts` holds a hand-written table: 13 build profiles (crit marksman, on-hit, AD caster, lethality, bruiser, duelist, tank, engage support, burst mage, AP assassin, battlemage, AP on-hit, enchanter), 1–2 profiles per champion, and the profiles that buy each of the 105 items. An item the main profile buys fits 100, the second profile 85, anything else is capped at 35 (and the wrong damage type stays ~10). (Softened after the owner's playtest: off-build cap 45, worst item 50%, lower Silver–Emerald thresholds.) Items or champions missing from the table (a new patch) fall back to the stat-based fit below, and a test lists any missing item. A champion's item score leans 60% toward their worst item, so one troll item hurts. Bad-item feedback explains the mistake ("that's a bruiser item. Jinx builds like a crit marksman").
- **Harder ranks (then softened a bit):** a near-perfect player (the `sensible` bot) has a median of Platinum, Gold–Emerald in most games, Diamond+ in ~14% and Challenger in ~1%. Random play sits in Bronze/Iron. Guarded by `simulate.test.ts`. A future option for real build statistics: sample ranked matches with the owner's own Riot API key.
- **Champion roles from the League of Legends Wiki** (owner asked for real data on flex picks): `npm run data` also reads the wiki's champion data module (CC BY-SA, credited in the footer and README), which lists the roles Riot's client recommends and the roles stats sites show. It added 58 real roles that Meraki's play rates missed (Brand jungle/mid, Galio and Veigar support, Malphite mid/support, Twisted Fate top/bot…). They count as normal secondary roles. A class that suits a role now scores 50 ("can work") instead of 35, and mages count as fitting support. `offMeta.ts` keeps a short hand-written list (score 60) only for picks the wiki doesn't list yet, like Briar bot. Ranks after this: a near-perfect player has a Platinum median and Diamond+ in ~18% of games.
- **Champion score** = 50% role fit + 50% item fit (leaning 50% toward the worst item, the rest the best).
- **Team balance** starts at 100 and loses points for: one damage type only (−30), no frontline (−35), no carry (−25), fewer than 3 damage items (−25). A frontliner is a Tank, or a Fighter holding a tank item. A carry is a Marksman, Mage or Assassin.
- **Team score** = 75% average champion score + 25% balance, mapped to grades S/A/B/C/D/F. The split started at 70/30, but a sanity run with real data rated an obviously chaotic team a B, so champions now weigh more.
- **Feedback is deterministic** (rule-based, no randomness), so it is testable. Each champion gets a role line plus a line for every clearly good (≥75) or clearly bad (≤30) item. Average items stay quiet to keep it short.

## Step 7 – Play again, footer, README

- **Play Again** sits right under the grade, so it's visible without scrolling, and resets everything (reducer `reset` + clears the selected item).
- **The footer** shows Riot's full "Legal Jibber Jabber" disclaimer plus the data sources and patch number.
- **README** now covers how to play, scoring, commands, data sources and the disclaimer.
- **Playtested in headless Chrome** (Playwright driver kept outside the repo). It dragged champions into slots, click-assigned items, rated the team and played again, with no console errors. That run surfaced two layout fixes: score badges now sit on the portrait, and the ADC/Support slots moved apart so their items don't overlap.

## Polish pass (after the MVP)

- **Mobile:** smaller portraits, the role prefix hidden on placed slots, and the Jungle/ADC/Support slots moved apart so nothing overlaps on a 390px phone. In the item phase, small screens show a 5×2 icon grid plus the selected item's stats, instead of a long list that pushed the map off-screen.
- **Look:** Cinzel heading font from Google Fonts (a stylesheet link, not an npm dependency), a subtle hextech/gold background glow, a tagline, a Draft → Items → Rating stepper, splash art behind the revealed champion, a custom roulette-wheel favicon (replacing the Vite logo), and item borders in the results coloured by fit (green/gold/red).
- **Feedback variety:** each situation has 2–3 lines. The line is picked by hashing champion + role/item, so the same team always gets the same text and tests stay deterministic, but the lines no longer repeat word for word.
- **Performance:** item icons are preloaded when items are drawn, and the champion splash during the roll.
- **Accessibility:** animations follow the OS "reduce motion" setting (`MotionConfig reducedMotion="user"`), and the roll skips the spin when the OS asks for reduced motion.

## Item roll and bot lane (after playtest feedback)

- **Items roll one at a time**, using the same slot-machine spin as the champion roll. The player chose this over spinning all 10 at once. The spin lives in a shared `useSpin` hook, so the two rolls stay consistent. Item spins use fewer, faster frames and a short pause between items, about 6.5s for all 10.
- **The 10 items are still drawn up front.** The roll is only for show, so the game logic is unchanged. Items can't be assigned until the roll finishes. With "reduce motion" turned on, the roll skips the spins.
- **ADC and Support sit closer together** (ADC 73/87, Support 87/72), so they read as one bot lane. Checked at 1400px and 390px wide with no overlap.

## Item rounds and ranked tiers (after playtest feedback)

- **Items come in 2 rounds of 5.** Roll 5 (one at a time), hand them out, press "Roll next 5 items", hand those out, then rate. The player chose: round 1 items can go to anyone (max 2 per champion) and **lock when round 2 starts**, so early choices matter like locked champion picks. All 10 are still drawn up front; the reducer tracks `itemRound` and `itemsRevealed` (the roll animation), and only current-round items can move.
- **Ranked tiers replace S–F grades.** Iron to Challenger, with divisions IV–I for Iron–Diamond (the player chose divisions). Master, Grandmaster and Challenger have none. Cut-offs: Challenger 95, Grandmaster 90, Master 85, Diamond 78, Emerald 70, Platinum 62, Gold 54, Silver 45, Bronze 35, Iron 0. Each tier's range is split evenly into four divisions. All in `config.ts` (`RANK_THRESHOLDS`).
- **Rank emblems come from CommunityDragon** (Data Dragon has none). `npm run data` saves them to `public/ranks/` (~1.5 MB, committed), so the game doesn't depend on a fan site at runtime. The tier list lives in `src/data/types.ts` so the script can import it under Node's stricter module rules. CommunityDragon is credited in the footer and README.

## Scoring rework (after playtest feedback)

A team of four off-role junglers plus Lee Sin ADC got Platinum. Causes: off-role picks whose class "fit" the role still got 50, Vi and Lee Sin counted as carries (secondary Assassin class), team balance was easy to max out, and balance *added* 25% of the score.

- **Stricter role fit:** class fits 35 (was 50), fully off-role 0 (was 15).
- **Balance only takes points away:** team score = average champion score − balance penalties, capped at 45. New checks: lopsided 4–1 damage (−5), one damage type (−20), no frontline (−20), 4+ frontliners (−10), no carry by *main* class (−15), no marksman in the ADC slot (−10), all melee (−10), fewer than 3 damage items (−15).
- **Ranks calibrated by simulation** (`simulate.ts`, seeded): a bot that always picks the best-fitting role and item has a median of 65 (Gold/Platinum) and reaches Challenger in under 1% of games; a random bot has a median of 29 (Iron). New cut-offs: Challenger 96, Grandmaster 92, Master 88, Diamond 82, Emerald 75, Platinum 66, Gold 56, Silver 45, Bronze 30. `simulate.test.ts` guards this, so tuning numbers can't silently make ranks too easy.
- **The playtest team is a regression test:** it must rank Iron even with good items.
- **More feedback:** a Coach's notes block (MVP, liability, comp jokes like "4 junglers on one team. Who is taking Smite?"), a short verdict per champion ("Hard carrying." … "Inting."), 2 variants per balance line, and the penalty shown next to each failed check.
- **Champion roll is faster:** 20 frames from 35ms (about 2.2s, was about 3.5s).

## Homepage, Daily Rift and role data (after playtest feedback)

- **Homepage with two modes.** Classic stays the main mode, unchanged apart from a "Now try this team in a real game. We dare you." line under the result. The Daily Rift is the new second mode. The shared game screen moved from `App.tsx` into `components/Game.tsx`, and the modes live in `src/pages/`. The map, panels and styling are unchanged.
- **Navigation uses hash links** (`#/classic`, `#/daily`). There is no router dependency, and the links can be shared and work on any static host. The player chose this.
- **The Daily is the same for everyone on a local calendar day** (like Wordle). The date is turned into a seed for the seeded random generator, which picks 5 champions in roll order and 10 items. Daily #1 is 2026-11-11.
- **One try per day** (the player chose this). Progress is saved to localStorage after every move, so a refresh resumes the game instead of giving a second try. Clearing storage would allow another try, which is fine for a fan game.
- **Spoiler-free sharing:** the rank, the score and one coloured square per role, with no champion names, so it doesn't spoil the day for friends.
- **Real global stats via Supabase** (the player chose this over a no-server comparison). This is the project's first backend piece, so it is optional and the Daily works without it. It uses Supabase's REST API with plain `fetch` (no new npm dependency) and the publishable key. Row level security accepts only scores for around today's Daily and keeps individual rows private; players only get totals through the `daily_stats` function. The trade-off: scores are computed in the browser, so they can be faked. Setup lives in `supabase/daily-scores.sql` and the README.
- **Role data:** Meraki's positions list every role a champion has ever been played in (e.g. Taric mid). They are now intersected with Meraki's role play rates (`championrates.json`). Total positions went from 244 to 193. A few champions lose a real second role (Pantheon, Seraphine and Swain are now Support only). Accepted, since the player said it doesn't need to be perfect. The rank calibration tests still pass.
- **New folders:** `src/pages/` (one component per mode), `src/services/` (localStorage and Supabase; the only code with side effects outside React), `supabase/` (SQL). CLAUDE.md's project structure list doesn't mention these yet.

## Lane-swap role fit (after playtest feedback)

- **Problem:** role fit only knew on-role (100), class fits (35) and off-role (0), so Ahri top and Janna jungle both scored 0.
- **Main vs secondary role:** `npm run data` now sorts each champion's roles by Meraki play rate, so the first role is their main one. Main role 100, secondary 85.
- **Lane-swap table** (`LANE_SWAP_SCORE` in `config.ts`): how well a champion from one role does in another. Jungle is the hardest role to fake (support → jungle 5, ADC → jungle 10). Mid ↔ top and ADC → mid are reasonable (50–55). The best swap from any of the champion's roles counts. The class fit (35) stays as a minimum, so a tank in top or support is never a disaster.
- **Five role-fit levels** drive the feedback: main role, secondary role, close fit (45+), stretch (20–44) and off-role (below 20). Each level has its own lines, and common swaps get lane-specific jokes ("Mid laners in top are a classic lane-bully move"). Disasters get the class joke first ("A tank as ADC...").
- **Results** show where an off-role champion usually plays ("Top (usually Mid)").
- **Calibration rechecked** with 20,000 simulated games. The sensible bot's median went from 65 to 67, with Challenger still 0.4%. The random bot's median went from 29 to 36 (Bronze), since reasonable swaps now get partial credit. The rank cut-offs are unchanged.
- **Daily note:** Classic and the Daily share this scoring. Once players are comparing Daily scores, scoring changes should go live at midnight, so one day's scores stay comparable.

## Easier top ranks (after playtest feedback)

- **Challenger was too hard** (0.4% of the sensible bot's games, and real players score lower than that bot). The cut-offs now come from the bot's score distribution: Challenger 88 (about 5% of its games), Grandmaster 85, Master 82, Diamond 77, Emerald 70, Platinum 62, Gold 54, Silver 45, Bronze 30. For real players that should mean roughly 2–4% Challenger: reachable, still worth bragging about.
- 7.5% was considered, but it would make Grandmaster and Master feel cheap.
- `simulate.test.ts` now checks that Challenger stays between 3% and 8% of the sensible bot's games.

## Name: Rift of Fortune

- "LoL Rift Roulette" was renamed to **Rift of Fortune** (a nod to *Wheel of Fortune* and Miss Fortune), because many things on Google already use "Rift Roulette". It also keeps "LoL" out of the name: Riot's fan rules ask projects not to look official.
- Renamed everywhere: page title, header, footer disclaimer, share text, README, SPEC, CLAUDE.md and the package name. The page description still says "League of Legends roulette game" so Google can find it.
- The localStorage prefix and the Daily seed also changed (`rift-of-fortune:`). This was safe only because nothing was live yet. **From launch on, never change them:** players would lose saved Dailies, and the day's rolls would change mid-day.

## Match vs Bots

Built from [docs/match-simulation.md](docs/match-simulation.md). Decided with the owner: watch only (no in-match choices), one speed plus Skip, no win streak yet.

- **Flow:** `#/match` drafts a team with the Classic rules. The rating screen then offers three bot levels instead of Play again. Then: versus screen → live match → end screen (Rematch / Fight the next level after a win / Share / Draft a new team).
- **Match vs Bots rerolls (`src/game/rules.ts`, owner's design):** once all five champions are placed, the panel offers 3 champion rerolls (one tap on a champion rerolls it, no confirm, with a ~0.2 s spin). Items stay two rolls of 5 like Classic (a 3-shop-roll version was tried and dropped as too complicated). Once all ten items are equipped they lock (like the first five do when the next five are rolled) and the reroll step starts: items show bigger, and 3 item rerolls let one tap spin an item into a random one not already in the game. Classic and the Daily have no rerolls; saved Dailies without a `rules` field play Classic.
- **Engine (`src/game/match/`)** is pure and seeded. It returns the whole timeline up front, and the UI only plays it back. Commentary uses its own random stream, so editing lines never changes a match's result.
- **Strength:** team score for fights, Baron and Elder. Lane events mix 60% lane (champion score) with 40% team score. Objectives mix 40% of the relevant roles (e.g. jungle + bot lane for dragons) with 60% team score.
- **Luck:** every contest is `30% × coin flip + 70% × strength chance`, so the underdog always has at least a 15% chance. Gold lead adds a snowball edge. Lucky wins while behind build a streak (comebacks), and kills on a leading team pay bounties.
- **Steals** (dragon 5%, Baron 9%, Elder 8%) ignore strength, so a weak jungler can still steal Baron.
- **Structures:** 3 lane towers before an inhibitor (from 20:00). The Nexus only falls after an ace, Baron or Elder push, once an inhibitor is down. From 42:00 every won fight can end the game, so matches always finish.
- **Calibration** (guarded by `simulateMatch.test.ts`): equal teams ~50%, 10 points better ~65–70%, 30 points better ~91%. Average match ~32 game minutes, ~32 kills, ~33 events.
- **Bots** reuse the rank-calibration strategies: level 1 random (Iron/Bronze), level 2 sensible (Gold/Platinum), level 3 best of four sensible drafts (Emerald+). Bots never pick the player's champions.
- **Casters:** Roary (hype) and Mortimer (dry analyst) only speak on big moments (first blood, big fights, steals, soul, Baron, Elder, the end), one short sentence each (max 64 characters, tested). Small events show as plain kill-feed rows. The analyst roasts at most 2 draft mistakes (off-role pick or terrible item) per match, on small kill events.
- **Playback (owner's playtest feedback, 2026-11-12, round 2):** the full match is simulated, but the player watches a highlight reel (`highlights.ts`): 8 moments for a stomp, up to 12 for a long game, plus one per lead change (max 2), so close games are busier. Watch time follows the game length: 10 s for a quick stomp, 15 s for a long close game, ~12–13 s on average (round 4; first 14 s fixed): first blood, the 2 events that swung the win chance the most (the key moments), the ending, and the next biggest swings. Scores and K/D/A still include everything in between. Key moments get 1.5× the watch time of small events (about 1.3 s), and the game clock pauses for 40% of them (shortened after playtesting). If the tab goes to the background the match pauses instead of jumping ahead so the caster line can be read. The versus screen shows each champion's items (bad items in red), and the end screen roasts whoever died the most, so their fight scene can play: the champions involved, kills landing one by one with skulls, then a stamp (ACE!, BARON STOLEN!, VICTORY!). There is one speed. Skip is allowed against bots; **Multiplayer must not have Skip**, so both players see the whole match.
- **Win chance** (`winChance.ts`): a logistic formula over the team rating difference, the gold lead as a share of team gold, and the tower, inhibitor and Baron differences. Its weights were fitted on 6,000 simulated matches. A test checks it stays honest: teams shown at 60–80% win 62–78% of the time. It replaced the gold graph.
- **Decided games stay decided (owner feedback: lost at 91%):** luck, comeback streaks and shutdown bounties fade as one team becomes a clear favourite (`LOCK_IN` in config.ts: full below 65%, gone at 95%, judged by the simulation's own fixed formula so refitting the bar never changes matches). Gold leads also snowball harder (GOLD_SCALE 9000 → 6500). A team shown at 90%+ before the match now loses ~2% (was ~4%); a team that reached 90% at any point ~5% (was ~6%). The bar stays honest, so a team shown at exactly 85% still loses about 1 in 7: that is what 85% means. Bar weights were refit on the new simulation.
- **Champion scores:** each event records its kills (killer, victim, assists), so the K/D/A board updates live and the final stats are summed from the same records. At the end the MVP (winning team) gets 👑 and whoever died the most gets 💀.
- **Carries and feeders (owner feedback, round 3):** teamfight kills go to better picks (a 12-point better champion is ~2.7× as likely) and snowball: each kill or death so far adds 60%/120% to the odds, so matches show 15/2 carries and 0/8 feeders like low-elo games. This only decides who gets a kill, never which team wins, so balancing is unchanged. The live scoreboard marks the current carry 👑 and feeder 💀 and labels the K/D/A columns. The end screen tells the story: who had the better team on paper, the turning point (the event that moved the win chance most toward the winner), and who carried and who fed.
- **Real League icons:** towers, inhibitors, the Nexus, Baron, Rift Herald, Void Grubs, each elemental drake and Elder use the game's minimap icons from CommunityDragon, saved to `public/icons/` by `npm run data` (like the rank emblems). Kills, fights and surrenders keep emojis, since the game has no matching minimap icon.
- **Sound (owner's choices):** League client sounds from CommunityDragon, saved to `public/sounds/` by `npm run data` (allowed for free fan projects under Riot's Legal Jibber Jabber): each champion's champion select voice line when rolled or rerolled (starting 0.25 s before the roll lands, all 173 saved, ~7 MB), the "Lock in" click when a champion is placed, the draft pick intro on "Start the match", the ARAM reroll click, each tier's end-of-game burst on the rating screen, a flare on big match moments, and the ranked promotion win/loss stingers for Victory/Defeat. Effects are on by default at a low volume; the champion select draft music is off until the player turns it on and plays very quietly (it's 4 MB and only loads then). Two small buttons in the top right corner toggle effects and music, remembered in localStorage (`rift-of-fortune:sound`). The in-game announcer and fight sounds live in Wwise sound banks, so they were left out. The end screen also shows League's Victory/Defeat crests.
- **No new dependencies.** The win-chance line is a plain SVG, and animations use Framer Motion.
- The player's team is called "Your team". Lines are written so the name works at the start of a sentence, and `lowercaseYourMidSentence` handles the rest.

## Multiplayer (1v1, real time)

Designed with the owner on 2026-11-12. Replaces the earlier "async first" plan: the live mini-games need both players online.

- **Joining:** Create game makes a lobby with a 5-character code (no 0/O or 1/I) at `#/play/CODE`. The friend opens the link, or presses Join game and pastes the code (a whole link works too). No random matchmaking. Each player gets a random team name. A third person sees "Lobby is full".
- **Flow:** both press Ready → 90 s draft with the vs-bots rules (3 + 3 rerolls). Ready locks the team in; when time runs out, the rest is filled in at random (`completeTeam.ts`). Both champions can be on both teams. → 15 s versus screen with both maps, ranks and ratings (side by side, stacked on phones). There is no Start button. → the match → Rematch (new draft, same lobby, series score).
- **Four live events in every match, in game order** (`liveEvents.ts`): gank at 7:00, teamfight at 16:00, Baron at 23:00, Elder at 31:00. *(Replaced on 2026-11-13: the live events are now mini-games chosen in the lobby; see "Feedback round 2" below.)* The simulation pauses before each one (`simulateLiveMatch`) and replays the same match once its winner is known: nothing random happens before a pause, so both players always see the same events.
  - **Gank:** one player (random from the seed) hides their jungler in the top, mid or bot bush (12 s). The other guesses (12 s). A right guess wins the fight for the guesser, otherwise the gank lands.
  - **Teamfight ult:** a marker sweeps back and forth over a bar, a little faster each second. It starts slightly in from the edge. Graded zones (perfect, great, good): 100 in the perfect band, then smoothly down to 10. Any press scores at least 10, so 0–0 is rare. 9 s limit.
  - **Smite Baron / Elder:** health drops in random hits that are the same for both players. Smiting in range scores 50–100 (lower health = more), too early or too late scores 0. Elder is faster with a smaller window. Each player scores on their own screen, so internet lag doesn't matter.
  - A tie is a coin flip from the seed.
  - **More time to read (owner playtest, 2026-11-12):** every event opens with a 5 s "Get ready" screen: one big title and one short line on what to do (e.g. "ENEMY IS GANKING! Guess which bush they hide in."). Then a 3-2-1 (1 s per number), the game, and the result for 5 s. Texts inside the games are kept to a few words. Smite hits are slower, with more time in smite range. The reel plays a little slower (1.4 s per moment, 2.4 s for big ones). On phones the end screen scrolls into view by itself.
- **How much the events matter** (`LIVE_EVENT_GOLD`, guarded by `liveMatch.test.ts`): between equal teams, 4–0 in events wins ~96%, 3–1 ~77%, 2–2 ~50%. A team rated 15+ points better wins ~93% of 2–2 splits and still ~50% when it loses all four. Live Baron and Elder can't be stolen and only push a little. The game can't end before the Elder event.
- **Backend:** Supabase Realtime (owner's choice: already set up, free). Broadcast carries the messages and Presence shows who is connected. Nothing is stored. The first player in the lobby is the **host**: their browser starts rounds, waits for both answers and settles each event (`session.ts`, `hostMessages`). If the host leaves, the other player takes over. A player can cheat by editing their browser; that's accepted for a game between friends.
- **Disconnects:** a player who leaves never holds the game up. Their draft is filled in at random and they score 0 in events (the host waits up to the time limit + 15 s for a slow player who is still connected). The other player sees "left the game" and the match plays on. **Surrender** (two taps) ends it right away.
- **Each player sees their own team on blue**, bottom left: the red player's view is mirrored (`mirrorMatch`). Baron and Dragon stay where they are on the map.
- **Emotes** (GG, EZ, WP, ?, FF, 💀, 😂, 🔥) fly across both screens. Spam is allowed (one per 0.18 s). The owner dropped chat.
- **Highlight reel:** 3 moments between live events plus first blood, every live event and the ending, at a fixed pace, so the reel never shifts when it grows after an event. No Skip.
- **New dependency:** `@supabase/supabase-js` (for Realtime; the Daily still uses plain `fetch`). The multiplayer page is lazy-loaded, so other modes don't download it.

## Mini-games (vs bot)

Built on 2026-11-12 from the owner's six ideas. The owner asked for all of them, to keep the favorites later, and said "develop as it pleases you". The full design is in [docs/minigames.md](docs/minigames.md).

- **New mode** at `#/minigames`, with a fifth (wide) card on the homepage. Each game has a funny name, a champion icon and a one-line description. Played against a bot for now; built for Multiplayer later (pure, seeded rules in `src/game/minigames/`).
- **Own choices:** Teemo uses the path version (plant, then walk); Mundo has three lanes instead of two; Udyr for the combo game; Thresh as the hook rival.
- **Data:** item recipes (`Item.from`) and the component list (`GameData.components`) are now part of `npm run data`.
- **No new dependencies.** The page is lazy-loaded.

## Feedback round 2 (2026-11-13)

From the owner's feedback notes. The owner said: "Don't ask me anything now. Just do as you like."

- **One model for every mini-game, solo and Multiplayer** (`src/game/minigames/versus.ts`): two lists of whole-number moves; each game's pure rules settle the winner, list the missing moves, fill in poor moves for a player who is gone or out of time, and play the bot. The same screen runs against the bot and over the network. Details in [docs/minigames.md](docs/minigames.md).
- **Mini-games:** visual three-picture tutorials (also in Multiplayer), personal records in localStorage (`minigame-bests`), big animated results. Per game: Duel shows a huge WON/LOST; Hook shows only the gold, the cooldown is a ring on Blitzcrank, and an early end says ACE!; Udyr gets a get-ready moment and a longer first key; Teemo walks a left-to-right path by tapping highlighted spots, with "Block Master Yi!" while planting; Ornn is easier (2, 2, 3 parts, smaller trays) with a FORGED! moment; Mundo has 3 round spots per side, moves one spot, a THROW/DODGE banner, a big timer and a spinning cleaver.
- **Three new games from the old live events:** I Was Hiding (Shaco vs Rengar, bushes), Unstoppable Force (Malphite vs Amumu, the ult bar) and Baron Steal (Lee Sin vs Nunu). **Smite was reworked:** the health drains smoothly with slow and fast stretches (always at least one of each in smite range) and reaches smite range around the middle of the duel, so the best moment differs every time.
- **Multiplayer lobby settings**, set by the host (who created the game) and shared through Presence, so both see them: pace (normal, or fast: 5 champions at once, then all 10 items at once, no rolling, 60 s draft), rerolls on/off, live events (3 random, 5 random, or a custom list), and "both play both roles". Each game is marked "1 chance" (both do the same) or "2 chances" (a role game). A role game with both roles is still ONE event, so the number of events never grows. Defaults: normal pace, rerolls on, 3 random, one role.
- **Mini-games are the live events.** Gank first, smite last (Baron, or Elder half the time when it's late), the rest in between, spread from 7:00 to 31:00. Effect in the match: the gank game → a gank, smite → Baron/Elder, every other game → a teamfight won by the event winner. Protocol: a generic `move` message, and `eventReady`: the tutorial shows until both press Ready, or 10 s. The host settles with the rules, breaks a tie with a coin flip, and fills in moves for a player who is gone (3 s) or for everyone once the game's time limit plus 6 s has passed.
- **Fair points:** 15,000 event gold is split evenly over the chosen events, so 3 or 5 events weigh the same in total. Measured (`liveMatch.test.ts`): between equal teams, 3–0 in events wins ~97%, 2–1 ~83%; a team rated 15+ points better that loses every event still wins about half the time (the same targets as the old four fixed events). The old 9,000 made events count too little once Baron/Elder were no longer guaranteed.
- **Matches end early when decided.** The match can end once the events left can't change who won the most of them (2–0 with one to go). From 20:00, a team the game itself rates at 93%+ (the simulation's LOCK_IN formula, where the draft counts little) stops trading and pushes to end, with short gaps; the losing side may surrender instead (15% per event). Average match 30 → 28 game minutes; all balance tests unchanged. Judging it by the bar's own formula (which weighs the draft a lot) was tried and dropped: a much better draft then closed games at 20:00 even when they were even, and comebacks vanished.
- **Win chance bar, wilder:** the fill exaggerates leads (a 60–40 game looks like 69–31), overshoots on every swing, its edge wobbles like a coin in the air (most in a close game), swings of 5+ points pop up ("+12%"), and the leader's side burns at 85%+ ("Closing in", "GG incoming"). The numbers stay honest, so the favourite is always clear.
- **Less on screen in Multiplayer:** the scoreboard shows only names, kills and the clock; champion scores and the full commentary are folded away; the casters' lines are stacked (newest on top, older ones peeking out below). The end card shows only Victory/Defeat, the live events, the series score, Rematch and the emotes; "How it went", the MVP and the roast moved further down.
- **Surrender** is also on the versus screen and ends the game at once. **A player gone for 30 s surrenders** (the host checks Presence). Emotes are on every live event result.
- **No new dependencies.**

---

# Summary

## Feedback rounds 3–5 (2026-11-13 to 2026-11-14)

- **Multiplayer stability:** Supabase closes a client's channel after more than 5 Presence updates in 30 seconds, and every Ready press and settings click was one. Presence is now tracked once per connection; status (name, ready, settings) goes over Broadcast. A lost connection reconnects by itself, and a reload keeps the player id (sessionStorage per lobby) and gets the running round sent again by the other player (`sync`), landing at the same live event.
- **Modes instead of paces:** the fast pace ("Settle it in fights") is gone. The lobby offers **Draft battle** (draft, then the live match) and **Five lanes, no champ select** (random teams with real positions, five lanes, five random mini-games, five lives; `lanes.ts`, `LanesView`).
- **Ties:** in five lanes a tied lane is a draw and level lives at the end go to a coin flip shown on screen. In the match a live event must have a winner, so a tie shows a coin flip before WON/LOST.
- **Every mini-game:** a face-off opening (both champions' loading art and VS) and the winner's finisher animation (clips in `public/finishers/`, list in `docs/finisher_clips.md`; lobby checkbox, on by default). In live events the host plays the game's first champion, the guest the second.
- **Champions with finisher clips** replace those without (Riven, Ezreal, Gwen, Katarina, Akali, Warwick, Lillia, Garen, Vayne). Five new games: Unstoppable Onslaught (Sion), Wind Wall (Yasuo), Devour (Tahm Kench), Destiny (Twisted Fate), Paranoia (Nocturne, played as Lux); see round 6 for what changed after.
- **Round 6:** champions without a clip are fine after all. Ornn, Dr. Mundo, Shaco vs Rengar and Darius vs Draven are back in their own games (Darius still without decoys). Sion runs by himself and a tap stops him (no hold). Tahm Kench's Devour is removed. Destiny and Paranoia became one game, **Global Gank** (Twisted Fate vs Nocturne): one player ganks all game and the other guesses (switching turns was too confusing); 5 ganks, +1 a gank, +2 a right guess. Sion's run was too easy to max out, so 100 now needs a stop within 0.4 m (about 10 ms) and each meter off costs 10. Shadow Shuffle has no clock and no speed (only right picks count) and starts one level harder, with a near-impossible last round. Smite fights speed up a little near the line. The landing page's mini-games card is a short plain line.
- **Round 7 (2026-11-15):** **Match vs Bots is removed** (page, bots and their end screen); Classic gets its rerolls (3 champion + 3 item), the Daily still has none. Multiplayer's result shows **match points** (`src/game/match/points.ts`): each team starts at its team rating and each live event adds an even share of 30 points to its winner (3 events: +10). A team **15+ points ahead always wins**: once the live events have decided the game, it wins every fight and only it can end the game. Closer games stay a simulation, and an upset says the underdog got lucky. Emotes under the finisher in Multiplayer. Solo finishers are off by default (a checkbox, remembered in the browser) with a preview button per champion with a clip. Headshot at High Noon has one big Baron in the middle every round.
- **Round 8 (2026-11-15):** Multiplayer finishers are **off by default**, with a hint bubble at the checkbox (like the music hint). Shroom Hopscotch shows no finisher at all (both players plant and walk, so none fits). Unstoppable Onslaught is **one run** (bests reset). Thresh's hook shows Death Sentence, not Rocket Grab. Shorter waits: the versus screen 5 s (was 10), a live event's WON/LOST result 3.5 s (was 6.5). In the match, Champion scores start open and phones show one caster line (the rest under "All commentary"). The points summary uses your color (teal) and theirs (red).
- **Round 9 (2026-11-15):** "Five lanes" is called **Minigames** in the lobby: 5 random mini-games or exactly 5 picked by the host (Ready waits for 5). **I Was Hiding** now plays like Global Gank on the Rift map (top, mid, bot): one hides all game, the other guesses, 3 rounds, +1 not guessed, +2 right guess (one shared screen, `DestinyGame.tsx`, themed per game). **Global Gank** is 3 ganks (was 5); with 3 rounds a 2–2 tie is possible (a coin flip in the match). Darius's enemies are up about 7% shorter (650 → 350 ms) and Yasuo's shots fly about 7% faster with more doubles; both bots got a little quicker so they stay a fair fight. The waits between screens are about 15% shorter (live intro 8 s, face-off 2 s, versus 4 s, result 3 s).
- **Personal bests** are cleared when a game's scoring changes (`SCORING_VERSION` in `records.ts`).
- The mini-game rules and tuning are in [docs/minigames.md](docs/minigames.md).

## What was built

The full MVP loop from SPEC.md:

1. **Map:** Summoner's Rift minimap with Top / Jungle / Mid / ADC / Support slots.
2. **Roll:** a slot-machine style champion roll (Framer Motion) that lands on a random champion not already on the team.
3. **Place:** drag the champion onto an empty slot (dnd-kit), or click a glowing slot. Placed champions are locked.
4. **Items:** 10 random full items (from ~105 legendaries) in two rounds of 5, exactly 2 per champion in the end. Drag/drop or click-to-assign. Items can be moved or taken back until the next round locks them.
5. **Rating:** a ranked tier (Iron IV to Challenger) with its emblem, a score, a team-balance checklist, and a score per champion with short funny feedback lines. Badges also appear on the map.
6. **Play Again**, the Riot disclaimer footer, an updated README, and `npm run data` to refresh the data for a new patch.

Game logic is pure and lives in `src/game/` (93 unit tests, covering every scoring rule). All scoring numbers are in `src/game/scoring/config.ts`.

## What to test

- `npm install && npm run dev`, then play a few rounds.
- **Does the score feel fair?** The main thing to tune. Try deliberate on-role + good-item teams (should be A/S) and chaos teams (should be D/F).
- **Feedback lines:** are they funny, and do they repeat too much?
- **Drag and drop on a touch device** (phone/tablet), and keyboard play (Tab + Space/Enter).
- **Mobile layout:** the map and panel stack vertically, so check that slot labels and items stay readable on a small screen.
- **Locke and Zaahen** have guessed positions (not in Meraki yet). Check they look sensible, and re-run `npm run data` later.

## Suggested next steps

1. **Tune scoring after playtesting.** Most likely candidates: the off-role penalty (15 may be too harsh), hybrid items, and enchanter items on mages.
2. **More feedback variety:** several lines per situation, picked with an injected random function so tests stay deterministic.
3. **Show *why* an item fits** (e.g. "AP item, AP champion ✓") in the results tooltip.
4. **Use better position data** if a source with role popularity is found, to bring back main vs secondary role.
5. **Share result** as an image or link (no backend needed).
6. **Upgrade to TypeScript 7** once `typescript-eslint` supports it, and remove the Vitest `vmThreads` workaround if it works on another machine or in CI.
7. Then look at the Future Ideas in SPEC.md (match vs bots first, since it reuses the team score).

## Search engines (SEO), batch 11

Set up for Google Search Console. Not committed yet.

- **Address:** `https://rift-of-fortune.mmaxlab.com/` (set up in Vercel like Stramin).
- **Title and description** say what the game is: "Rift of Fortune: League of Legends champion roulette".
- **Social preview:** Open Graph and Twitter tags in `index.html`. No image yet; a dedicated share image is a follow-up.
- **`public/robots.txt` and `public/sitemap.xml`** are static files. There is one page, so no generator is needed.
- **Readable text (2026-12-23):** `index.html` holds a short intro inside `#root` that React replaces, plus structured data (`VideoGame`). The home page explains the game in `AboutGame.tsx`.

## Result screen after multiplayer (owner feedback 2026-11-26)

- **Victory or Defeat covers the middle of the screen** for about 3 seconds after a multiplayer match (`src/components/multiplayer/ResultBurst.tsx`). The emblem drops in with a spin, the title punches in, and Defeat shakes. A tap closes it early.
- Rendered in a portal, so the scaled result panel cannot clip it.
- Shown in all three multiplayer result screens: Lanes (after the coin flip, if lives were level), Live match, and Team fight.
