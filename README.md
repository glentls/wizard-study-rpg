# Wizard Study (MVP)

A study timer dressed up as a cozy wizard game. You study for real. Your wizard brews a potion while the sand runs out. Afterwards you collect XP and gold and spend them on spells in the library.

This MVP follows the design meeting of 5 Nov 2026: **the study loop plus the library**. It is single player, saves locally in the browser, and has no accounts and no server.

## Run it

Needs Node 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # game-rule tests (timer, rewards, investing, saves)
npm run build      # static build in client/dist, which you can host anywhere
```

**Demo tip:** open ⚙️ Settings and turn on **Demo speed**. One minute then passes every second, so a full 10-minute session, its rewards and the break can be shown in under 30 seconds.

## What's in the MVP

| Meeting decision | How it works in the game |
|---|---|
| Start screen shows the island zoomed out with the title. Tap anywhere to zoom in | `IslandScene`. Tapping anywhere zooms the camera into the island |
| First launch: "You're a wizard, ___" name pop-up | `NamePrompt`. The name can be changed later in Profile |
| Island has the **Laboratory** (study) and the **Library** (spells). The portal is disabled, "under construction" | The portal is greyed out with a sign. Tapping it shows a toast |
| Level and gold at the top of every page **except the study screen** (focus mode) | `Hud` shows level + XP bar, gold, XP to invest, a break timer and the profile button. It is hidden while studying |
| Lab: circular table with a giant hourglass, a potion station and an enchantment station. The character idles and looks around | `LabScene` |
| "Start session" opens a pop-up with a **study-time slider** (max raised to **2 hours** in round 2) | `SessionSetup`: 5–120 min in 5-minute steps. It remembers your last choice |
| **No decisions before studying.** Study first, choose upgrades afterwards | The pop-up has only the slider and Start. Rewards are allocated later in the Library |
| On start, the **hourglass flips** and the sand falls for the whole session while the wizard works at a station | Countdown on top, nothing else on screen. A start chime plays. "Hold to end session" is tucked at the bottom and must be held for 1.5 s, so a stray tap can't end it |
| When it ends: celebrate, a **potion pops out**, then a summary with time studied, **XP and gold** | The potion type depends on session length. The rewards card shows any level up |
| **10-minute break that you can skip**, like a workout app | The wizard sips tea. Skip it, start the next session, or go spend XP while the break timer runs in the HUD |
| Library: tree in the middle, shelves around it: **Spell Scrolls**, **Mana Scrolls**, and one **unavailable** | Two shelves open. A third, chained shelf is "Sealed" |
| Scroll unrolls into a menu. **Two elements to start**, the rest faded | Fire and Water are playable. Earth, Air, Lightning and Shadow are shown faded and sealed |
| Tap a spell: it zooms in with **name, level and XP bar** | `SpellCard`. The scroll unfurls further (wider and taller) as you go deeper, and shows the spell's role, description and planned battle effect |
| **"Invest 1"** and **"Invest max"** (all your points, or just enough to reach the next level). After a level up the bar resets to empty so you can keep pressing | Exactly that. Each level costs 1.5× more than the last, up to level 10 |
| Back folds the scroll up. Back again returns to the island | Each Back reverses one step. Esc works too |
| Profile with stats ("how many hours"), change nickname, settings | Hours studied, sessions, streak, longest session, last 7 days, potion collection, recent sessions, sound / notifications / demo speed |
| **Save locally for now.** No database or auth until multiplayer | Saved in `localStorage`. **Download save / Load save** in Settings is a manual backup, so clearing the browser doesn't have to wipe progress |

**Round 3: the weekly dungeon** (inspired by idle games like Tap Titans) is in. See [The dungeon](#the-dungeon) below.

**Not in the MVP** (the meeting moved these to later): PvP combat, multiplayer and shared tables, accounts and cloud saves, skins and trading, and a use for gold. Gold is collected now so it can buy cosmetics later.

**Round 2 additions** (multiplayer studying, wizard factions, public leaderboards) need a backend. The plan for building them is in [docs/round-2-backend-plan.md](docs/round-2-backend-plan.md).

## Game rules

All numbers live in [client/src/game/config.ts](client/src/game/config.ts) and [client/src/game/content.ts](client/src/game/content.ts).

- **XP:** 1 per minute studied, plus a **20% focus bonus** for finishing the session you planned.
- **Gold:** 1 per 2 minutes, plus 5 for finishing.
- **Ending early:** you keep **half** the XP and gold for every full minute (rounded down), with no bonus and no potion.
- **Wizard level** comes from lifetime XP. Spending XP in the library never lowers it. Going from level L to L+1 needs 50 + 25×(L−1) XP.
- **Spells:** within each element, a spell unlocks once the previous one is learned (level 1).
- **Potions:** under 25 min → Minor Focus Draught, 25+ → Focus Elixir, 60+ → Elixir of Clarity, 90+ → Grand Elixir of Wisdom.
- **Timer:** based on timestamps, not ticks. Refreshing or closing the tab never loses time. A session that ended while the app was closed is credited at its scheduled end, and the rewards are waiting when you come back.
- **Clock guard:** changing the device clock doesn't speed up a session. While the app is open, the wall clock is checked against the browser's monotonic clock every tick and any jump is removed. Each session is also anchored to the host server's clock (the `Date` header of a tiny HEAD request), which has the final say before rewards are paid. That catches a clock changed while the app was closed, and gives back real time a sleeping laptop might otherwise lose. Offline, only the on-device check applies.
- **Names:** 2–24 characters (letters, numbers, spaces, `' . _ -`), checked against an offensive-word list that also catches l33t spellings, accents and spacing tricks ([client/src/game/names.ts](client/src/game/names.ts)).
- **Demo speed** sessions still pay rewards (for pitching) but are left out of every stat on the profile page.
- **Save repair:** loading a save cross-checks it against its own session history: spell levels are capped and must be affordable, XP, gold and potions can't exceed what the sessions earned, sessions can't exceed 2 hours or overlap, and a "real-time" session that finished faster than real time is marked as demo.

| Session | XP | Gold | Potion |
|---|---|---|---|
| 25 min | 30 | 17 | Focus Elixir |
| 60 min | 72 | 35 | Elixir of Clarity |
| 90 min | 108 | 50 | Grand Elixir of Wisdom |
| 120 min | 144 | 65 | Grand Elixir of Wisdom |
| 45 min, ended at 20 | 10 | 5 | none |

## The dungeon

| Design note | How it works in the game |
|---|---|
| Learn an **immunity spell** before exploring | **Ward of Immunity** (top of the Mana Scrolls shelf, 30 XP, about one 25-minute session). Learning it opens the portal on the island |
| Wizard **can't die** | The ward is a golden shell around the wizard. Enemies can only block the path, never defeat you |
| Travel through dungeons **every week**, as deep as possible. **Refreshes weekly** | A week runs Monday 00:00 to Monday 00:00, local time. Each week gets a new seeded theme (Mossy Catacombs, Crystal Caverns, Ember Depths, Sunken Crypt, Amethyst Halls) with its own enemies and boss. Last week's depth goes into your history and the run restarts at floor 1 |
| **Randomly generated enemies** rush at the wizard | Each floor has 4 enemies (every 10th floor is a single boss), picked by a seeded RNG, so a floor looks the same on every refresh. They run in from the right and press against the ward |
| Deeper means **higher enemy levels**, which **slow the wizard down**, **exponentially** at high levels | Enemy level = floor. HP grows 9% per floor. Time per floor = 6 s walk + fight time, so floors take seconds at first and hours near the end of a week. The panel shows a **pace** meter (log scale) and the time left on the floor |
| Defeating monsters generates **coins** | Clearing a floor pays 1 + floor/20 coins (boss floors pay 5x). They go into the same gold as studying |
| **3 spells** at a time, swappable with any researched spell | A 3-slot loadout bar. Tap a slot to swap. Any learned spell fits, each spell once |
| **Each spell has its own animation** | Ember Spark: fireball. Flame Lash: fire whip plus burning target. Phoenix Flare: a phoenix sweeps through every enemy. Bubble Shot: wobbling bubble that pops. Mist Veil: mist dome that pushes enemies back. Tidal Surge: a wave crashes across the floor |

**How it runs.** The dungeon is idle: the wizard keeps walking while the app is closed. Like the study timer, progress is computed from timestamps (`game/dungeon.ts`), so refreshing never loses or double-counts a floor. The first run starts when you first step through the portal; every later week starts at Monday 00:00 by itself. Watching the fight doesn't change the outcome, so the dungeon never competes with study time.

**Why studying matters.** Spell levels set damage. Levelling a spell mid-week settles the run up to that moment, then speeds up every floor after it. So studying early in the week pays off more. Mana Scrolls matter too: three spells need mana per second, and if they need more than the wizard regenerates, they all cast slower (the loadout bar shows "Not enough mana"). Mist Veil and the water spells let the wizard keep walking through part of each fight.

| Spell | Every | Mana | Hits | Notes |
|---|---|---|---|---|
| Ember Spark | 1 s | 2 | one | cheap, never runs dry |
| Flame Lash | 3 s | 6 | one | burn: double damage over time |
| Phoenix Flare | 7 s | 18 | all | great on crowds, weak on bosses |
| Bubble Shot | 1.2 s | 2 | one | slows: +8% walking through fights |
| Mist Veil | 8 s | 10 | — | no damage; walking through fights grows with level |
| Tidal Surge | 7 s | 16 | all | knockback: +10% walking through fights |

Mana per second = 4 + half of Mana Flow's stat + Mana Pool / 60. Arcane Focus lowers every spell's cost. All numbers are in [client/src/game/config.ts](client/src/game/config.ts).

**Rough depths after a full week:** one level-1 Ember Spark reaches about floor 105. Fire spells at 5/5/3 reach about 122, or 128 with Mana Flow 3. Everything maxed reaches about 134.

**Demo speed** also speeds up dungeon time 60x. A run that was ever in demo mode is marked "demo" and doesn't count towards your best.

**Save repair** checks the dungeon too. Coins can't exceed what the recorded floors pay, gold can't exceed study gold plus dungeon coins, the loadout only holds learned spells, and there's no run without the Ward. How deep a run got can't be fully proven offline; a weekly leaderboard will need the server to check it.

## Code map

```
client/src/
  game/            pure game logic (no React): config, content, progression, state reducer, storage, sounds,
                   dungeon (weeks, waves, wizard power, timestamp-based progress, coins)
  scenes/          IslandScene (title + hub), LabScene (study loop), LibraryScene (scrolls), DungeonScene, ProfileScene
  components/      Hud, Hourglass, WizardSprite, SessionSetup, ResultCard, SpellCard, NamePrompt, ui,
                   EnemySprite (dungeon monsters), SpellFx (one animation per spell)
  App.tsx          scene director with the zoom-in/zoom-out camera transitions
client/test/       vitest tests for the game rules
```

**For the art pass:** every scene is inline SVG made of simple, grouped shapes, and every animation is a CSS class in [client/src/styles.css](client/src/styles.css) (for example `.wizard--idle`, `.wizard--work`, `.hourglass--flip`, `.potion-pop`, `.scroll`, and in the dungeon `.wizard--walk`, `.wizard--cast`, `.wizard__ward`, `.enemy--rushing`, `.fx-fly`, `.fx-sweep`, `.fx-dome`). Swap a group for a drawn sprite or image and the behaviour stays the same. Pixel art or hand-drawn PNGs can drop in with `<image href=...>` at the same coordinates.

## The `server/` folder

`server/` holds an earlier prototype: an Express + SQLite backend with accounts, server-side timers and combat. The meeting decided the MVP doesn't need a backend yet, so nothing uses it now and the root scripts only run the client. It is kept as reference for when multiplayer, cloud saves and battles come in (`npm run legacy:server:test` still runs its tests).

## Publishing on itch.io (Game Off 2026)

The game is published on itch.io as **Focus pocus**: <https://zackyyyz.itch.io/focuspocus>. The page is still a **Draft**, so it's hidden from the public. To share it before launch, use the secret link in the project's itch.io dashboard. That link is not stored in this repo on purpose.

**Deadline: Wed 2 Dec 2026, 5:37 am Singapore time.**

### How the current build was made

1. **Build.** From `main` (the "MPV2" commit from 12 Nov), run `npm run build`. Vite writes plain static files to `client/dist`: one `index.html`, one JS file and one CSS file. The build already uses relative paths, so it works inside itch.io's embedded page.
2. **Zip.** Zip the *contents* of `client/dist` into `WizardStudy-web.zip` (about 96 KB), with `index.html` at the top level of the zip. That is what itch.io needs.
   - Do **not** upload the GitHub source zip (about 186 KB). itch.io can't run it. The file size is the quickest way to tell the two apart.
3. **itch.io project settings:**

   | Setting | Value |
   |---|---|
   | Title / URL | Focus pocus / `/focuspocus` |
   | Kind of project | HTML (played in the browser) |
   | Release status | In development |
   | Pricing | No payments |
   | Embed size | 400 × 720, mobile friendly, fullscreen button on |
   | Description | What the game is, a tip for testers to turn on **Demo speed**, and credits to Zack, Glen and Chong |
   | AI disclosure | Yes → Code |
   | Visibility | Draft (for now) |

4. **Upload.** Upload `WizardStudy-web.zip` and tick **"This file will be played in the browser"**.
5. **Test.** Click *Save & view page* and check the embed: the title screen loads, tapping zooms into the island, and the name prompt appears.

### Updating the build

When new changes are pushed: rebuild (`npm run build`), zip `client/dist` again as above, **delete the old zip** on itch.io, upload the new one, then tick **"played in the browser"** again (itch.io doesn't keep that tick for a new file).

### Still to do before the deadline

- [ ] Upload a **cover image (630 × 500)**. itch.io needs one before the page can go public.
- [ ] Add **3–5 screenshots**.
- [ ] Fix the **name mismatch**: the itch.io page says *Focus pocus*, but the in-game title screen says *Wizard Study*.
- [ ] If Glen pushes changes, rebuild and re-upload (see *Updating the build*).
- [ ] Switch visibility to **Public**.
- [ ] Submit the page on the **Game Off 2026** jam page.
