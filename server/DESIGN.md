# Design: what the server does, and stages 2 and 3

## Calls

All `POST`, JSON, `Authorization: Bearer <key>`; `GET /health` needs no key. An error is `{e:"..."}`; with `nx`, wait that many seconds. `d` is the game's own day (`dayStr()`, for a score the day the run belongs to).

| Call | Sends | Gets |
|---|---|---|
| /register | n, cp | i (own number), c (friend code), n (cleaned) |
| /sync | st: menu, room, match, away; d; room + mode in a room or match; n, cp when changed; h: marks of the last answers {f,q,i,o,b} | nx (seconds until the next one) and only what changed, each {h, l}: f friends, q requests, i invites, o own invites (sent, seen, push, no), b [players on today's board, as of] |
| /score | d, k, t, by, tw, sq (all as in `P.fd`) | new 1 or 0, the counted k and t, p place, n of how many, held |
| /board | d; w:1 week; f:1 friends | n, l: [place, number, name, cp, kills, seconds], me {p,k,t,held}, a: the ones around you when you are not in the first 100 |
| /friend | do: add (c), yes, no, drop, block, unblock (i), blocked | s: sent or friends, i, n |
| /invite | do: send (i or "all", room, mode), end, no (i) | r: {number: game, push, later or wait} |
| /push | do: on (fid, os a or i), off (fid) | ok |
| /report | i | ok |
| /delete | sure: true | ok |

A friend in f: i, n, cp, s (0 away, 1 menu, 2 match, 3 room), l (hours since seen, roughly), k and t (today's daily), w:1 = has not answered yet. Errors worth words of their own: code (not a code), none (no such code), self, full, many, theirs, slow, blocked, day, score, key (unknown key: register again).

Names may hold `<` and `&`: the phone escapes them (`esc`), as it does for names from other phones. `cp` goes through `cdParse`. The key never goes into a room, a link, a saved-game text or an error report.

## Load on the free plan (100,000 requests, 5 million rows read, 100,000 written a day)

Requests run out first. A player with friends who spends 20 minutes a day in menus and rooms: 80 /sync, about 16 at the edges of matches, 9 others = about 105 requests, about 50 rows written. **About 950 such players a day**, 1,800 or so with `SYNC_PACE = "200"`. Players without friends are asked to come every 90 s: about 40 requests, 2,500 a day. Rows read stay under 5 million up to about 20 friends each on average.
A board is made again after 15 s with few players, after 6 to 7 minutes with 2,000 (at most about 500,000 rows a day per board). Your own score is put in at once.
Over the limit every call fails until 00:00 UTC and the game goes on without the service. One person with a program can use up the free day on purpose; on a workers.dev address nothing stops that for certain.

Durable Objects with sleeping WebSockets are on the free plan too and would cost one request a session instead of 80, and invites would arrive at once. They are a second system to keep right (one object that holds everybody, reconnects, two places for "who is there"), and cannot be tested without a real deployment. Not now; worth it from about 1,000 players a day. The phone would keep the same answers, only delivered another way.

## Stage 2: in the game

One new file part `s9.js`, built in after s8 and before s7 like the others, plus markup and styles in head.html. Off (nothing drawn, nothing sent) when there is no address `SOC_URL`, inside claude.ai (`window.claude`), or without internet.

- **Key**: `bc-soc` in storage: {k: 32 hex characters from crypto.getRandomValues, i, c}. No getRandomValues = no online part. Made when you first open Leaderboard or Friends and say yes to one line: "Your name, card and daily score are shown to other players." Move save does not take the key along (somebody else could be sent the text).
- **Net**: `soc(path, data)`: 6 s limit, one call at a time per path, never awaited by the game, errors swallowed; after an error wait 30, 60, 120 ... 600 s. `/sync` by `nx` and only while the page is visible and not in a match; once at the start and end of a match; `st:"away"` with `keepalive` when the page is hidden.
- **Score**: after `fdSettle` the result goes into a small queue in storage (`bc-socq`), sent when there is internet, dropped after two days or on an answer of any kind except busy and slow. Practice never enters it (`G.fp`).
- **Leaderboard**: from Home beside the daily and from its result. Everyone / Friends; Today, Yesterday, Week and the days before; the list scrolls inside, your row stays at the bottom. Tap a row: card, Report name, Block.
- **Friends**: own code large with Share, field for a code, requests on top, friends with state, Invite when you are in a room, Join when he has invited you. "Played with lately" from rooms: a new optional field `fc` (own code) in the player's row, only in rooms with a code, never in Quick match. Menu: Delete my online data, Blocked.
- **Invites**: strip at the top in menus with Join and Not now; in a match a small icon with the name at the edge for 4 s, nothing to tap by accident. Join = the same way as `?r=`. Badge on Home: requests + invites. Room screen: Invite opens the friends list with "Send a link" as its first row, so the old way stays.
- **Tests**: three sizes, inner lists scroll by touch, 40 px targets, server off, slow, answering rubbish, 429 and 503; two pages with the real server code behind them (test/world.mjs); six modes unchanged without `SOC_URL`.

## Stage 3: notifications

Firebase addresses a phone by its installation id (FID); registration tokens are being retired. The server sends to `fid`.

- **Android**: `firebase-messaging` 25.1.2 or later (25.1.0 is the least that knows FIDs), without the google-services plugin: four values from the build environment (FCM_PROJECT_ID, FCM_APP_ID, FCM_API_KEY, FCM_SENDER_ID) into BuildConfig and `FirebaseOptions`; empty = Firebase is never started and the build works as today. New `PushService extends FirebaseMessagingService` (`onRegistered` gives the FID, `onMessageReceived` = game is open: hand it to the page instead of showing it). Channel "invites". Automatic start off in the manifest. `launchMode="singleTask"` and `onNewIntent`, so that a tap reaches a running game. Bridge: `BCNative.pushAsk()`, `window.bcPush({fid,os})`, `window.bcInvite({r,m})`. The room code from a tap is checked by the page like one from a link.
- **iPhone**: Firebase SDK 12.19 through Swift Package Manager in project.yml, FirebaseMessaging only. (Google's way without its SDK is closed to new projects and ends on 29 September 2027.) Push capability and `aps-environment` entitlement, `UNUserNotificationCenter`, FID by `messaging(_:didReceiveRegistration:)`, the same bridge. Config values from Codemagic's environment; without them Firebase is not started. The entitlement needs a new provisioning profile: turning push on breaks signing until that is made, so it goes into its own build first.
- **Asking**: only after the first friend has been added, first a line in the game, then the system's question. Web and itch.io: no push, invites only while the game is open.

The owner sets up: a Firebase project (no Analytics) with the Android and the iPhone app; Project settings > Service accounts > new private key = GitHub secret `FCM_SERVICE_ACCOUNT`; the four Android values as GitHub secrets for build.yml and play.yml; for iPhone an APNs key (.p8) from Apple, uploaded in Firebase, the Push capability on the app id, a new profile in Codemagic. None of these ever goes into the repository or a chat.

## Privacy page and stores: together with the release of stage 2, not later

**docs/privacy.html** says "Nothing" under What we collect, "runs no server" and "nothing to delete". New text:
> **Leaderboard and friends.** If you turn these on, our service (at Cloudflare) keeps: your game name and player card, a friend code, your daily scores (about 9 days, weekly sums about 3 weeks, and your newest one), your friends, requests and blocks, whether you are in the menu, a room or a match, when you were last there, and invites (up to a few hours). Everyone on the leaderboard can see your name, card and scores. Friends also see whether you are playing and roughly when you last were. Your secret key stays on your phone; we store only a scrambled form of it. Your internet address is used only as a scrambled code that changes daily, to stop abuse, and is deleted within about three days. If you allow notifications, Google's Firebase gets an id for your phone and the text of the invite. Friends > Delete my online data removes all of it at once; Cloudflare's safety copies are gone after 7 days. What is unused for a year is deleted by itself.

Children: "does not knowingly collect any information from anyone" becomes "is for 13 and up". It also needs a paragraph on how to delete the data, at an address of its own (`privacy.html#delete`): Play asks for a web link when an app lets people make an account. Whether a key without a log-in counts as one is not said there; assume yes.

**Play, Data safety**: collected, not shared, encrypted on the way, can be deleted, optional: Name (nickname), User IDs, Contacts (Google counts friend lists as social graph), Other user-generated content or App activity for scores, Device or other IDs (from stage 3). Purpose: App functionality; for the address limit also Fraud prevention. Answer the questions on account creation and give the web link. The content rating questionnaire changes too (players see each other's names).

**App Store, App Privacy**: linked to the user, not for tracking, App Functionality: User ID, Contacts (social graph), Gameplay Content, and Device ID from stage 3. **PrivacyInfo.xcprivacy**: the same as NSPrivacyCollectedDataTypes (UserID, Contacts, GameplayContent, later DeviceID), each Linked true, Tracking false. Check the exact key names in Apple's list when writing it. The Firebase SDK brings its own.
