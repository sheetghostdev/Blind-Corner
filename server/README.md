# The online part of Blind Corner

Daily board of Four Doors, friends, invites, error reports and messages from players. One Cloudflare Worker with a D1 database, on the free plan. The game plays the same without it.

No log-in: the phone makes a random secret key and sends it as `Authorization: Bearer`. The server stores only its SHA-256. Whoever clears the app's data loses the key, and with it friends and place.

## Set it up (once, works on a phone)

1. Make a free account at cloudflare.com. In the dashboard open **Workers & Pages** once and copy the **Account ID** (under Account details).
2. **Account API tokens** > **Create Token** > template **Edit Cloudflare Workers**. Add one permission to it: **Account, D1, Edit**. Only for this account. Copy the token.
3. On GitHub, in the game's repository: **Settings > Secrets and variables > Actions > New repository secret**, twice: `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Never send either in a chat.
4. **Actions > Online service > Run workflow**. When it is green, its summary shows the address of the service.

Later, for notifications: a Firebase project, its service account file (JSON) as a third secret `FCM_SERVICE_ACCOUNT`, then run the workflow again. Step by step in PUSH.md, at the top of the repository.

`server.yml` belongs in `.github/workflows/`, the rest in `server/`. It runs when something in `server/` changes on main.

## Look after the board

Cloudflare dashboard > Storage & databases > D1 > blind-corner-social > Console. Put the number of the player where it says PLAYER. Changes show within a minute.

The best of the last three days, with the player numbers:
```sql
SELECT s.b AS day, p.id, p.n AS name, s.k AS kills, s.t AS seconds, s.hid FROM scores s JOIN players p ON p.id=s.p WHERE s.b IN (SELECT DISTINCT b FROM scores WHERE b<1000000 ORDER BY b DESC LIMIT 3) AND s.hid=0 ORDER BY s.s DESC LIMIT 20;
```
Take a player off all boards, now and from now on:
```sql
UPDATE players SET hid=1, ld=0 WHERE id=PLAYER; UPDATE scores SET hid=1 WHERE p=PLAYER; DELETE FROM snap;
```
Runs of more than 20 minutes wait here until you have looked at them (nobody else sees them):
```sql
SELECT s.b AS day, p.id, p.n AS name, s.k AS kills, s.t AS seconds FROM scores s JOIN players p ON p.id=s.p WHERE s.hid=2 ORDER BY s.b DESC;
```
Let a waiting run through:
```sql
UPDATE scores SET hid=0 WHERE p=PLAYER AND hid=2; INSERT INTO scores(b,p,s,k,t,hid,at) SELECT 1000000+(b+3)/7,p,SUM(k)*1000000+SUM(t),SUM(k),SUM(t),0,0 FROM scores WHERE p=PLAYER AND b<1000000 AND hid=0 GROUP BY 1,p ON CONFLICT(b,p) DO UPDATE SET s=excluded.s,k=excluded.k,t=excluded.t; DELETE FROM snap;
```
Hide a bad name (three reports from different players do it by themselves):
```sql
UPDATE players SET nx=1 WHERE id=PLAYER; DELETE FROM snap;
```

Delete a player who asks for it without having the game any more (the privacy page says within 30 days). Put his friend code where it says CODE, and check first that the name fits: `SELECT n FROM players WHERE code='CODE'`
```sql
DELETE FROM scores WHERE p=(SELECT id FROM players WHERE code='CODE'); DELETE FROM rel WHERE a=(SELECT id FROM players WHERE code='CODE') OR b=(SELECT id FROM players WHERE code='CODE'); DELETE FROM invites WHERE t=(SELECT id FROM players WHERE code='CODE') OR f=(SELECT id FROM players WHERE code='CODE'); DELETE FROM tokens WHERE p=(SELECT id FROM players WHERE code='CODE'); DELETE FROM reports WHERE t=(SELECT id FROM players WHERE code='CODE') OR f=(SELECT id FROM players WHERE code='CODE'); DELETE FROM players WHERE code='CODE'; DELETE FROM snap;
```

## Error reports and messages from players

The game sends a short report when something breaks, and players can write under Controls, Help, **Report a problem**. Nothing in them says who sent them. After 90 days they are gone.

**Read them in the game:** put your friend code (game > Friends > Your code) where the service finds it. On GitHub: **Settings > Secrets and variables > Actions > Variables > New repository variable**, name `OWNER_CODES`, value for example `BCDF23`. Two phones: both codes, with a comma. Then **Actions > Online service > Run workflow**. After that Controls > Help on that phone shows **Reports**, with a dot when something is new. **Done** hides an error until it turns up in a newer version. The code is not a secret: what counts is the key on your phone. If you delete your online data or lose the phone you get a new code: change the variable. `OWNER_CODES` in wrangler.toml does the same, but the file is public.

Without it everything is still collected, and only this shows it (Cloudflare dashboard > Storage & databases > D1 > blind-corner-social > Console):
```sql
SELECT id, v AS version, c AS times, pm AS phones, m AS message, st AS stack, datetime(la,'unixepoch') AS last FROM errs WHERE dn=0 ORDER BY vn DESC, c DESC LIMIT 50;
```
```sql
SELECT id, datetime(at,'unixepoch') AS at, CASE k WHEN 1 THEN 'broke' WHEN 2 THEN 'too hard' WHEN 3 THEN 'idea' ELSE 'other' END AS kind, tx AS text, v AS version, cx AS phone FROM msgs WHERE dn=0 ORDER BY at DESC LIMIT 50;
```
All of it away: `DELETE FROM errs; DELETE FROM msgs;`

## What it can and cannot do about cheating

Phones report their own score. The server refuses what cannot happen: more kills than the daily has let in by that second, digits that do not fit the time, a second score for the same day, days that are nowhere on Earth. Somebody who knows how can still send a made-up but possible score. That is what the lines above are for.

## Playing with strangers: the list of open games, and the relay

While somebody plays online his phone tells the service every 45 seconds that his game is open: its public address, how many people are in it, how many places are free. No names, nothing about a person, gone two minutes after the last sign of life. The game also works without the list (it then tries the addresses itself, a few seconds slower).

**Do the phones reach each other?** Phones talk directly to each other. Between two mobile networks that often fails. The game counts how the calls went, by day (D1 Console):
```sql
SELECT date(d*86400,'unixepoch') AS day, SUM(CASE k WHEN 'direct' THEN n ELSE 0 END) AS direct, SUM(CASE k WHEN 'relay' THEN n ELSE 0 END) AS relay, SUM(CASE k WHEN 'failed' THEN n ELSE 0 END) AS failed, SUM(CASE k WHEN 'alone' THEN n ELSE 0 END) AS alone FROM net GROUP BY d ORDER BY d DESC LIMIT 30;
```
`alone` = searches that ended in a game of his own. If `failed` is more than about a tenth of `direct`, set up the relay.

**The relay (Cloudflare Realtime TURN).** It passes the traffic on for phones that cannot reach each other, in private rooms too. The first 1,000 GB a month are free, then 5 cents a GB; Cloudflare may want a payment method first. Once, about five minutes:

1. dash.cloudflare.com, the same account as before: **Realtime > TURN Server > Create**, name `blind-corner`. It shows a **Turn Token ID** and an **API Token**. The API token is shown only once: leave the page open.
2. On GitHub, in the game's repository: **Settings > Secrets and variables > Actions > New repository secret**, twice: `TURN_KEY_ID` (the ID) and `TURN_KEY_API_TOKEN` (the API token). Never send either in a chat.
3. **Actions > Online service > Run workflow**. Its summary then says `"turn":1`.
4. Recommended: a notification under **Notifications > Billing**, so that a surprise shows early.

To turn it off: delete the TURN key at Cloudflare. The game notices nothing except that some phones do not find each other. Limits against abuse: 60 passwords a day for one address, 8,000 for everybody, each good for four hours (`RULES` in src/rules.js).

## Tests

`npm test` (Node 22, nothing to install). `node tools/names.mjs --check ../web/index.html` says whether the name filter is still the game's own; without `--check` it copies it over.
