-- games strangers can join (src/lobby.js). An entry lives as long as the host's phone keeps saying so, a minute or two
CREATE TABLE games (
  k  TEXT PRIMARY KEY,                -- secret of this game, made for it on the host's phone and never given out: only he can change the entry
  a  TEXT NOT NULL,                   -- public address at the PeerJS broker: mode-number (mode-0 = nobody can join now)
  n  INTEGER NOT NULL,                -- people in it
  f  INTEGER NOT NULL,                -- free places, 0 = nobody new now
  v  INTEGER NOT NULL,                -- protocol of the game
  at INTEGER NOT NULL,                -- since when
  e  INTEGER NOT NULL                 -- gone after this
) WITHOUT ROWID;
-- how the calls from phone to phone went, added up by day: direct, relay, failed, alone
CREATE TABLE net (
  d INTEGER NOT NULL,
  k TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (d, k)
) WITHOUT ROWID;
