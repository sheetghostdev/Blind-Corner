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

- **Key**: `bc-soc` in storage: {k: 32 hex characters from crypto.getRandomValues, i, c}. No getRandomValues = no online part. Made by itself with the first scored daily, room with a code, or visit to Leaderboard or Friends; deleting the data turns it off ({off:1})." Move save does not take the key along (somebody else could be sent the text).
- **Net**: `soc(path, data)`: 6 s limit, one call at a time per path, never awaited by the game, errors swallowed; after an error wait 30, 60, 120 ... 600 s. `/sync` by `nx` and only while the page is visible and not in a match; once at the start and end of a match; `st:"away"` with `keepalive` when the page is hidden.
- **Score**: after `fdSettle` the result goes into a small queue in storage (`bc-socq`), sent when there is internet, dropped after two days or on an answer of any kind except busy and slow. Practice never enters it (`G.fp`).
- **Leaderboard**: from Home beside the daily and from its result. Everyone / Friends; Today, Yesterday, Week and the days before; the list scrolls inside, your row stays at the bottom. Tap a row: card, Report name, Block.
- **Friends**: own code large with Share, field for a code, requests on top, friends with state, Invite when you are in a room, Join when he has invited you. "Played with lately" from rooms: a new optional field `fc` (own code) in the player's row, only in rooms with a code, never in Quick match. Menu: Delete my online data, Blocked.
- **Invites**: strip at the top in menus with Join and Not now; in a match a small icon with the name at the edge for 4 s, nothing to tap by accident. Join = the same way as `?r=`. Badge on Home: requests + invites. Room screen: Invite opens the friends list with "Send a link" as its first row, so the old way stays.
- **Tests**: three sizes, inner lists scroll by touch, 40 px targets, server off, slow, answering rubbish, 429 and 503; two pages with the real server code behind them (test/world.mjs); six modes unchanged without `SOC_URL`.

## Stage 3: notifications

Built. The owner's steps, the switches and the versions are in PUSH.md at the top of the game's repository. The server sends to `fid` (Firebase installation id) and drops an id that Firebase calls dead. The data in a message (`k`, `r`, `m`, `e`) only makes the game ask `/sync`; it joins no room that `/sync` does not confirm.

## Privacy page and stores

Written with stage 2, in the game's source folder: privacy.html, PrivacyInfo.xcprivacy, store-forms.md. They go live together with the first version of the game that knows the address of the service, not later. Whether a key without a log-in counts as an account is not said in Google's rules; the texts assume yes.
