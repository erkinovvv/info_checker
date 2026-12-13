CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY,
    code_hash BLOB NOT NULL UNIQUE,
    place_id TEXT NOT NULL,
    service TEXT NOT NULL,
    source_id TEXT NOT NULL,
    time_zone TEXT NOT NULL,
    issued_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL CHECK (expires_at > issued_at),
    redeemed_at INTEGER CHECK (redeemed_at >= issued_at AND redeemed_at < expires_at),
    UNIQUE (place_id, service, source_id)
);

-- The report's UTC timestamp is visits.redeemed_at. One row per visit and service.
CREATE TABLE IF NOT EXISTS reports (
    visit_id INTEGER PRIMARY KEY REFERENCES visits(id),
    status TEXT NOT NULL CHECK (status IN ('open', 'closed'))
);
