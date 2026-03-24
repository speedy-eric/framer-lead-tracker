DROP TABLE IF EXISTS leads;
CREATE TABLE leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    company TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT DEFAULT '',
    plan TEXT DEFAULT '',
    message TEXT DEFAULT '',
    utm_source TEXT DEFAULT '',
    utm_medium TEXT DEFAULT '',
    utm_campaign TEXT DEFAULT '',
    utm_term TEXT DEFAULT '',
    utm_content TEXT DEFAULT '',
    referrer TEXT DEFAULT '',
    landing_page TEXT DEFAULT '',
    form_page TEXT DEFAULT '',
    visit_timestamp TEXT DEFAULT ''
);

CREATE INDEX idx_leads_created_at ON leads(created_at);
CREATE INDEX idx_leads_utm_source ON leads(utm_source);
CREATE INDEX idx_leads_utm_campaign ON leads(utm_campaign);
