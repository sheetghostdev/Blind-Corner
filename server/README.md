# The online part of Blind Corner

Daily board of Four Doors, friends, invites. One Cloudflare Worker with a D1 database, on the free plan. The game plays the same without it.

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

## What it can and cannot do about cheating

Phones report their own score. The server refuses what cannot happen: more kills than the daily has let in by that second, digits that do not fit the time, a second score for the same day, days that are nowhere on Earth. Somebody who knows how can still send a made-up but possible score. That is what the lines above are for.

## Tests

`npm test` (Node 22, nothing to install). `node tools/names.mjs --check ../web/index.html` says whether the name filter is still the game's own; without `--check` it copies it over.
