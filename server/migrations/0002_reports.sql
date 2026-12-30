-- error reports and messages from players. Nothing here says who sent it: no player number, no key, no address
CREATE TABLE errs (                   -- one row for each different error in each version
  id   INTEGER PRIMARY KEY,
  sig  TEXT NOT NULL UNIQUE,          -- version + message + top line
  bas  TEXT NOT NULL,                 -- the same without version and line number: "Done" holds for older versions too
  vn   INTEGER NOT NULL,              -- version as a number: 1.0.90 is 100000090
  v    TEXT NOT NULL,
  k    TEXT NOT NULL,                 -- err, rej, loop, end (ended suddenly), slow
  m    TEXT NOT NULL,                 -- message
  st   TEXT NOT NULL DEFAULT '',      -- first lines of the stack
  c    INTEGER NOT NULL DEFAULT 1,    -- reports
  fi   INTEGER NOT NULL, la INTEGER NOT NULL,                       -- first, last
  pd   INTEGER NOT NULL, pc INTEGER NOT NULL, pm INTEGER NOT NULL,  -- phones on day pd, and the most there ever were on one day
  cx   TEXT NOT NULL,                 -- a few samples: JSON list, the first one and the newest
  bk   INTEGER NOT NULL DEFAULT 0,    -- 1 = was done in an older version and is back
  dn   INTEGER NOT NULL DEFAULT 0     -- 1 = done
);
CREATE INDEX errs_list ON errs (dn, vn DESC);
CREATE INDEX errs_bas ON errs (bas, vn);

-- which phones sent an error today, only to count them. h = hash with the salt of the day, gone after two days
CREATE TABLE errph (d INTEGER NOT NULL, sig TEXT NOT NULL, h TEXT NOT NULL, PRIMARY KEY (d, sig, h)) WITHOUT ROWID;

CREATE TABLE msgs (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  k  INTEGER NOT NULL,                -- 0 other, 1 something broke, 2 too hard or unfair, 3 idea
  tx TEXT NOT NULL,
  v  TEXT NOT NULL,
  cx TEXT NOT NULL,                   -- phone and mode, JSON
  dn INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX msgs_list ON msgs (dn, at DESC);
