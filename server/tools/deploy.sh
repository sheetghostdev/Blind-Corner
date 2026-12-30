#!/usr/bin/env bash
# Called by server.yml, in server/. Finds the D1 database by name (makes it the first time), applies the migrations, deploys, and gives the address to the next steps.
set -euo pipefail
W() { npx --yes "$WRANGLER" "$@"; }
find_id() { W d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const L=JSON.parse(s.slice(s.indexOf("[")));const d=L.find(x=>x.name===process.argv[1]);console.log(d?d.uuid:"")})' "$NAME"; }
ID=$(find_id)
if [ -z "$ID" ]; then
  echo "Making the database $NAME"
  (cd "$(mktemp -d)" && W d1 create "$NAME")     # away from wrangler.toml, so that nothing offers to change it
  ID=$(find_id)
fi
[[ "$ID" =~ ^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$ ]] || { echo "::error::No database id. Does the API token have the permission Account > D1 > Edit?"; exit 1; }
sed -i "s/FILLED_IN_BY_THE_WORKFLOW/$ID/" wrangler.toml
if [ -n "${OWNER_CODES:-}" ]; then     # the repository variable goes before the line in wrangler.toml
  [[ "$OWNER_CODES" =~ ^[A-Za-z0-9\ ,-]+$ ]] || { echo "::error::The repository variable OWNER_CODES may only hold friend codes with commas between them, for example BCDF23 or BCDF23,GHJK45."; exit 1; }
  sed -i "s/^OWNER_CODES = .*/OWNER_CODES = \"$OWNER_CODES\"/" wrangler.toml
fi
grep -q '^OWNER_CODES = ""' wrangler.toml && echo "::notice title=Reports::OWNER_CODES is empty: reports are collected, but nobody can read them in the game. See server/README.md."
W d1 migrations apply "$NAME" --remote
W deploy | tee /tmp/deploy.log
URL=$(grep -oE "https://$NAME\.[a-z0-9-]+\.workers\.dev" /tmp/deploy.log | head -1 || true)
[ -n "$URL" ] || { echo "::error::Deployed, but no workers.dev address. Open Workers & Pages once in the Cloudflare dashboard so that the account gets one, then run this again."; exit 1; }
echo "url=$URL" >> "$GITHUB_OUTPUT"
