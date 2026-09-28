-- Living crew profiles, v2: fully automatic (no approval step)
-- Run once:  npx wrangler d1 execute puntoraw-episodes --remote --file=migrations/0004_crew_episodes.sql

-- Episodes Markus has read (titles feed each person's timeline; re-reading an episode replaces its notes)
CREATE TABLE IF NOT EXISTS crew_episodes (
  season INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  title TEXT,
  processed_at TEXT NOT NULL DEFAULT (datetime('now')),
  provider TEXT,
  PRIMARY KEY (season, episode)
);

-- Observations now publish immediately
UPDATE crew_observations SET status = 'approved' WHERE status = 'pending';

-- Homepage hero copy, rewritten by Markus after each episode (latest row wins; older rows are the history)
CREATE TABLE IF NOT EXISTS site_hero (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  data TEXT NOT NULL,                      -- JSON {kicker, lines[], bajada}
  season INTEGER,
  episode INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
