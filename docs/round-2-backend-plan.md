# Round 2: backend plan for multiplayer, factions and leaderboards

The second iteration round asked for three features that a browser-only game can't provide:

- **Multiplayer studying**: study at the same table as friends, live.
- **Social factions**: join wizard factions such as NUS, TH, B block or a friend group.
- **Public leaderboards**: global, local and per-faction rankings.

All three need accounts, shared state and a clock the player can't touch. This document proposes how to build them. The rest of round 2 (hold-to-end, the 2-hour max, the early-end penalty, name rules, spell descriptions, the deeper scroll, sounds, the tab alert and the stress-test fixes) has shipped in the client already.

## Why this needs a server, and where to start

The current MVP saves to `localStorage`. That is fine for one player, but a leaderboard built on it would show whatever numbers players typed into their save files. The stress-test fixes in round 2 make cheating harder (clock guard, save repair), but a determined player can still forge a consistent local history. **Once a number is public, the server has to produce it.**

`server/` already holds an Express + SQLite prototype from before the MVP with most of the foundations:

| Need | Already in `server/` |
|---|---|
| Accounts, login, refresh tokens, email verification | `modules/identity`, tables `accounts`, `auth_sessions`, `auth_tokens` |
| Public wizard profile, kept apart from personal data | table `wizards` (unique name) |
| Server-timed study sessions with heartbeats | `modules/focus`, tables `focus_sessions`, `focus_heartbeats` |
| Tamper-proof reward history | `modules/ledger`, tables `reward_ledger`, `balances` |
| Admin tools to void a bad session | `modules/admin` (`/focus-sessions/:id/invalidate`) |

The plan is to revive it rather than start over. The main work is to bring its reward rules in line with the client (`client/src/game/config.ts` is the source of truth) and to add the three new features.

## Phases

Each phase can ship by itself.

### Phase 1: accounts and cloud saves

- The player signs up from the profile page. On first login, the local save is uploaded **once** as a starting point, run through the same checks as `sanitizeState`, and stored as an imported balance.
- From then on, sessions are started and finished through the API. The server holds `started_at` and decides when a session is done, so the device clock no longer matters at all.
- Offline play keeps working: the client queues the session and submits it on reconnect. Sessions the server didn't see start are accepted for **personal** XP but flagged `unverified` and **never count towards leaderboards**.
- Demo-speed sessions are never sent to the server.

### Phase 2: factions

- A wizard can join **up to 3 factions** (a design choice to confirm).
- Faction types:
  - **Open**: anyone can join (e.g. "Night Owls").
  - **Invite**: join with a code (friend groups).
  - **Verified**: join only with a matching email domain, e.g. `@u.nus.edu` for NUS. This stops anyone from padding a school's board.
- Admins create the verified factions. Players can create invite factions.
- Faction names go through the same name filter as wizard names, plus a server-side moderation list.

### Phase 3: leaderboards

- **Rank by verified study minutes, not XP.** XP can be spent and its rules will change; study minutes are what the game is about and are hard to fake once the server times them.
- Three scopes: **global**, **local** (by country or city, chosen by the player, never inferred from IP) and **per faction**.
- Three periods: this week (resets Monday 00:00 local to the board), this month, and all time.
- Shown on the board: wizard name, level, minutes and faction badge. Nothing else, and nothing personal.
- Players can opt out of public boards and still appear on their own factions' boards.

### Phase 4: multiplayer study tables

- A **study table** is a room for 2 to 8 wizards. One player creates it and shares a code; the others join.
- The host picks the duration and everyone's hourglass flips together. Each player still ends on their own: ending early only halves **your** rewards.
- Live presence ("Luna is brewing", "Kai ended early") over WebSockets. Nothing else is shared, so there is no chat to moderate in v1.
- **Table bonus**: if everyone finishes, each player gets +10% XP (to tune). It rewards finishing together without punishing anyone.
- The portal on the island, currently "under construction", becomes the door to study tables.

## Data model additions

```sql
CREATE TABLE factions (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  kind         TEXT NOT NULL CHECK (kind IN ('open', 'invite', 'verified')),
  email_domain TEXT,                 -- for 'verified'
  invite_code  TEXT UNIQUE,          -- for 'invite'
  created_by   TEXT REFERENCES wizards(id),
  created_at   TEXT NOT NULL
);

CREATE TABLE faction_members (
  faction_id TEXT NOT NULL REFERENCES factions(id),
  wizard_id  TEXT NOT NULL REFERENCES wizards(id),
  role       TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'owner')),
  joined_at  TEXT NOT NULL,
  PRIMARY KEY (faction_id, wizard_id)
);

CREATE TABLE study_tables (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  host_id     TEXT NOT NULL REFERENCES wizards(id),
  minutes     INTEGER NOT NULL CHECK (minutes BETWEEN 5 AND 120),
  starts_at   TEXT,
  status      TEXT NOT NULL CHECK (status IN ('open', 'running', 'done')),
  created_at  TEXT NOT NULL
);

-- focus_sessions gains: study_table_id, verified (0/1), speed (always 1 server-side)
```

Leaderboards are **computed views** over `focus_sessions WHERE verified = 1 AND state IN ('COMPLETED', 'INTERRUPTED')` (counting the minutes studied), cached for about a minute. There is no separate score table that could drift out of sync.

## API sketch

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | Already exist |
| POST | `/me/import-local-save` | One-off upload of the browser save |
| POST | `/focus-sessions` | Start (server stamps the time) |
| POST | `/focus-sessions/:id/end` | Finish or end early; the server works out the rewards |
| GET | `/factions?query=` | Search factions |
| POST | `/factions` | Create an invite faction |
| POST | `/factions/:id/join` | Join (checks code or email domain) |
| DELETE | `/factions/:id/members/me` | Leave |
| GET | `/leaderboards/:scope?period=week&faction=` | Top 100 plus your own rank |
| POST | `/tables` | Create a study table |
| POST | `/tables/:code/join` | Join a study table |
| WS | `/tables/:code/live` | Presence and synced start |

## Anti-cheat

| Attack | Defence |
|---|---|
| Change the device clock | The server times sessions. The round-2 client clock guard stays for offline play. |
| Edit the save or the requests | The server computes rewards from its own timestamps and never trusts amounts sent by the client. |
| Leave a tab open to farm minutes | Leaderboards count only sessions up to 120 min, at most 12 hours a day. Heartbeats (already in the prototype) flag sessions where the tab went silent for long stretches. |
| Multiple accounts | Email verification. Verified factions need a school email. |
| Offensive names | Client filter (round 2), server filter with a maintained list, and a report button on leaderboard rows. |
| Demo speed | Never sent to the server. |

## Decisions needed from the team

1. **Leaderboard metric**: verified study minutes (recommended) or XP?
2. **Faction limit**: how many factions per wizard (3 proposed)?
3. **Verified factions**: which schools and halls at launch, and who on the team can approve new ones?
4. **Age and privacy**: if under-18 students are expected, PDPA rules for minors' data apply. Do we need parental consent, or should public boards be off by default for them?
5. **Hosting**: the prototype is SQLite on one server. Fine for a pilot of a few hundred players; the schema is kept close to PostgreSQL for when it outgrows that.
6. **Table bonus size**, and whether a table should end for everyone when the host leaves.
