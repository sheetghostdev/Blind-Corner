-- times are seconds since 1970; days are whole days since 1970 (the game's own fdDn)
CREATE TABLE players (
  id   INTEGER PRIMARY KEY,           -- random; the handle other phones use
  kh   TEXT NOT NULL UNIQUE,          -- SHA-256 of the secret key; the key itself is never stored
  code TEXT NOT NULL UNIQUE,          -- friend code
  n    TEXT NOT NULL,                 -- name, cleaned
  cp   TEXT NOT NULL DEFAULT '',      -- player card text, as the game writes it; never read here
  nx   INTEGER NOT NULL DEFAULT 0,    -- 1 = name hidden after reports, until it is changed
  hid  INTEGER NOT NULL DEFAULT 0,    -- 1 = none of this player's scores show for others
  st   INTEGER NOT NULL DEFAULT 0,    -- 0 away, 1 menu, 2 match, 3 room
  room TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT '',
  seen INTEGER NOT NULL DEFAULT 0,
  made INTEGER NOT NULL,              -- day
  used INTEGER NOT NULL,              -- day
  ld   INTEGER NOT NULL DEFAULT 0,    -- newest scored day, with its kills and seconds: what friends see
  lk   INTEGER NOT NULL DEFAULT 0,
  lt   INTEGER NOT NULL DEFAULT 0,
  ou   INTEGER NOT NULL DEFAULT 0     -- own invites are running until then
);

-- always two rows, one for each side. f: 0 nothing, 1 friends, 2 a asked b, 3 b asked a. x: bit 1 a blocked b, bit 2 b blocked a
CREATE TABLE rel (
  a INTEGER NOT NULL, b INTEGER NOT NULL,
  f INTEGER NOT NULL DEFAULT 0, x INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL,
  PRIMARY KEY (a, b)
) WITHOUT ROWID;

-- b = the day, or 1000000 + the week. s = kills * 1000000 + seconds, so kills count first, then time
CREATE TABLE scores (
  b INTEGER NOT NULL, p INTEGER NOT NULL,
  s INTEGER NOT NULL, k INTEGER NOT NULL, t INTEGER NOT NULL,
  hid INTEGER NOT NULL DEFAULT 0,     -- 1 taken off the board, 2 held until somebody has looked at it
  at INTEGER NOT NULL,
  PRIMARY KEY (b, p)
) WITHOUT ROWID;
CREATE INDEX scores_top ON scores (b, hid, s DESC);

-- the finished board of a day or week, made again when it is too old
CREATE TABLE snap (b INTEGER PRIMARY KEY, at INTEGER NOT NULL, n INTEGER NOT NULL, js TEXT NOT NULL);

CREATE TABLE invites (
  t INTEGER NOT NULL, f INTEGER NOT NULL,          -- to, from
  room TEXT NOT NULL, mode TEXT NOT NULL,
  at INTEGER NOT NULL, e INTEGER NOT NULL,         -- sent, ends
  got INTEGER NOT NULL DEFAULT 0,                  -- the game has it
  ps INTEGER NOT NULL DEFAULT 0,                   -- a push went out
  no INTEGER NOT NULL DEFAULT 0,                   -- waved away
  PRIMARY KEY (t, f)
) WITHOUT ROWID;
CREATE INDEX invites_from ON invites (f);

-- phones that want notifications: tok = Firebase installation id
CREATE TABLE tokens (tok TEXT PRIMARY KEY, p INTEGER NOT NULL, os TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX tokens_p ON tokens (p);

CREATE TABLE reports (t INTEGER NOT NULL, f INTEGER NOT NULL, n TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (t, f)) WITHOUT ROWID;

-- counters for the slow limits, and small values (salt of the day, place of the clean-up)
CREATE TABLE rl (k TEXT PRIMARY KEY, e INTEGER NOT NULL, n INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
INSERT INTO meta (k, v, at) VALUES ('schema', '1', 0);
