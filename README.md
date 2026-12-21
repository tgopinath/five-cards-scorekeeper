# 5 Cards Scorekeeper

A ruled-paper scorebook for people playing the **5 Cards** card game with real cards. Write each round's
scores, the totals add up automatically, and everyone in the group sees the same sheet live on their
phone, tablet or laptop.

- **Web / PWA**: installable on Android and iPhone ("Add to Home Screen"), works offline.
- **Backend**: Firebase (Firestore with offline persistence and security rules, Firebase Auth).
- **Hosting**: Vercel, deployed from GitHub.
- **Local mode**: with no Firebase keys the whole app runs on the device and syncs live across
  browser tabs, which makes demos and multi-user testing easy.

## Extras

- **Game templates**: New game → *Start from a game* fills in who wins and when it ends for 12 games (5 Cards, Pool Rummy 101/201, Uno, Hearts, Spades, 29, Golf, Phase 10, Yahtzee, Carrom, Scrabble). Everything stays editable.
- **Score chart**: menu → Score chart draws each player's running total after every round.
- **End of game**: when starting (or editing) a game, pick a target score or a number of rounds. When a complete round reaches it, a banner offers to finish; nothing ends by itself. Stored as an optional `end_rule` field on the game; the current Firestore rules already allow it, so no rules change is needed.
- **Read scores aloud**: Settings → Read scores aloud. After each complete round the device says who leads and every total (device speech, works offline).
- **Looks (Settings → Looks)**: 8 themes — Paper notebook, Dark notebook, Green felt table, Kolam, Festival lights, Wooden table, Chalkboard and High contrast — plus *Match device* (paper, dark, or high contrast when the phone asks for more contrast). 4 fonts: Classic (Inter + Caveat), Handwritten (Patrick Hand), Rounded (Nunito) and Easy to read (Atkinson Hyperlegible, no script anywhere). 5 backgrounds: ruled, grid, dots, plain or the theme's own texture (felt, kolam pattern, wood grain, sparkle, chalk). Saved per device in local storage; everyone at the table keeps their own. The score sheet, score chart (theme pen colours) and the shared image/PDF all use the chosen look. Every theme is unit-tested for contrast: body text ≥ 7:1, secondary text, links, wins and errors ≥ 4.5:1, chart pens ≥ 3:1. Pickers are a keyboard-navigable radio group; reduced-motion is still respected. Colours live in `src/lib/themes.ts`.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # scoring engine + permission rules
npm run build      # production build in dist/
```

With no `.env`, the app starts in **local mode**. To try live sharing, open a second tab, sign out
there, continue as a different guest, and join with the Group ID. Scores update in both tabs with no
refresh.

## Connect Firebase

1. Create a Firebase project and add a **Web app** (Project settings → Your apps).
2. **Firestore Database** → create a database (production mode).
3. Deploy rules and indexes:
   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore --project <project-id>
   ```
4. **Authentication → Sign-in method**: turn on **Anonymous** (guest access), **Email/Password**
   with **Email link (passwordless)**, and **Google**. Apple needs an Apple Developer account; once
   it's set up, set `VITE_ENABLE_APPLE=1`.
5. **Authentication → Settings → Authorized domains**: add your Vercel domain.
6. Copy `.env.example` to `.env.local` and fill in the web app config:

| Variable | Where to find it |
|---|---|
| `VITE_FIREBASE_API_KEY` | Web app config `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` (`<project>.firebaseapp.com`) |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_APP_ID` | `appId` |
| `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID` | optional |
| `VITE_PUBLIC_URL` | optional, used in invite links and QR codes |

The web config is public by design. The security rules in `firestore.rules` are what protect the data.

## Deploy (GitHub → Vercel)

The Vercel project is linked to the GitHub repo, so every push to `main` deploys. Add the `VITE_*`
variables under Vercel → Project → Settings → Environment Variables. `vercel.json` handles SPA
routing (so `/join/5C-AB1234` invite links work) and caching.

## Google Play and App Store

The app is a PWA, so friends can install it from the browser today. For store listings, wrap the
same build with Capacitor (`capacitor.config.json` is included):

```bash
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npm run build
npx cap add android && npx cap add ios
npx cap sync
npx cap open android   # build a signed AAB in Android Studio → Play Console
npx cap open ios       # archive in Xcode → App Store Connect (needs a Mac + Apple Developer account)
```

Before submitting: set `appId` to a domain you own, add the app's bundle IDs to Firebase,
export store icons from `public/icon-512.png`, and write a privacy
policy (the app stores display names, emails for signed-in users, and scores).

## How it works

```
src/
  lib/
    types.ts          data model + role helpers
    scoring.ts        totals, ranking (lowest / highest / none, ties share a rank), stats
    repo.ts           backend interface used by every screen
    firebaseRepo.ts   Firestore + Auth backend
    localRepo.ts      on-device backend with the same permission rules (also used by tests)
    export.ts         draws the score sheet to canvas in the chosen look → PNG / PDF / share text
    themes.ts         themes, fonts, backgrounds + WCAG contrast helpers
    settings.ts       per-device settings; applies the look as CSS variables
  state/useGame.ts    live game state: optimistic writes with rollback, undo, remote-change alerts
  components/         ScoreSheet (the notebook), Entry (keypad + quick entry), UI kit
  screens/            all screens
firestore.rules       who can read and write what
firestore.indexes.json
```

### Data model (Firestore)

```
users/{uid}                        profile
codes/{5C-AB1234}                  Group ID → group (name + join policy only)
groups/{gid}                       group
groups/{gid}/members/{uid}         role: owner | admin | scorekeeper | viewer | pending
groups/{gid}/events/{id}           activity feed → in-app notifications
games/{id}                         game, players embedded, final results when finished
games/{id}/rounds/{rid}
games/{id}/scores/{rid}_{pid}      one document per cell, so a cell can't be duplicated
games/{id}/audit/{id}              who changed which score, from what, to what, when
```

### Security (firestore.rules)

- Only approved members can read a group, its games and scores. A Group ID only resolves the
  group's name and join policy. Groups that need approval give new joiners the `pending` role,
  which can read nothing.
- People can join only as themselves, and only with the role the group's policy gives.
- Scorekeepers, admins and owners can write scores, only while the game is active, and only as
  themselves (`entered_by` must be the signed-in user). Scores must be whole numbers.
- Finished games are locked. Only owners and admins reopen them, delete games or rounds, and manage
  members. Only the owner hands out admin or deletes the group.
- **No duplicate rounds:** round N is accepted only in the same write that moves the game's round
  counter from N-1 to N, so two phones adding a round at the same moment can't both succeed.

### Real-time, offline and conflicts

- Open games listen to the game, rounds and scores with Firestore snapshots. Changes from other
  devices arrive within about a second.
- Firestore's offline cache keeps open games readable offline and queues writes on the device. The
  queued writes sync automatically when the connection returns. If the server later refuses a
  queued write, the app says so.
- Score writes are optimistic and roll back with a message if refused.
- Concurrent edits: if someone else changes a cell while you are editing it, the keypad offers
  "Keep theirs / Use mine". Otherwise the last write wins, and the audit log keeps every version.

## Test checklist

Automated (`npm test`): theme contrast (every theme, AA/AAA), font/background choices, saved-value repair, share-image backgrounds, spec scoring example, lowest/highest/none rules, ties, empty cells,
negatives, input validation, stats, group code format, a 100-player game with 12 rounds and
1,200 scores, idempotent game and round creation, audit log, private-group approval, viewer
write-blocking, locking finished games, and admin-only reopen.

Manual: join the same group from iPhone, Android and web; change a score and watch the other
devices update; turn on airplane mode, enter scores, reconnect; export an image and a PDF.
