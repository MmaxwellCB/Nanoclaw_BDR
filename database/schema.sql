-- BDR Automation Database Schema

-- Table: accounts
-- Stores account information including ICP scoring and engagement metrics
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    salesforce_account_id TEXT UNIQUE,
    name TEXT NOT NULL,
    domain TEXT UNIQUE,
    website TEXT,
    industry TEXT,
    employee_count INTEGER,
    engineer_count INTEGER,
    annual_revenue REAL,

    -- ICP fields
    is_target_industry BOOLEAN DEFAULT 0,
    is_target_size BOOLEAN DEFAULT 0,
    is_target_geography BOOLEAN DEFAULT 0,
    icp_score INTEGER DEFAULT 0,

    -- Scoring fields
    intent_score INTEGER DEFAULT 0,
    engagement_score INTEGER DEFAULT 0,
    fit_score INTEGER DEFAULT 0,
    current_score INTEGER DEFAULT 0,

    -- Play detection
    primary_play TEXT,
    play_confidence REAL,

    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_signal_at TIMESTAMP
);

-- Table: contacts
-- Stores contact information linked to accounts
CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    salesforce_contact_id TEXT UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    title TEXT,
    department TEXT,
    seniority_level TEXT,

    -- Persona classification
    persona TEXT, -- e.g., 'engineering_leader', 'devops_manager', 'platform_engineer'
    persona_confidence REAL,

    -- Engagement tracking
    engagement_score INTEGER DEFAULT 0,
    last_engagement_at TIMESTAMP,

    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- Table: signals
-- Stores detected signals (hiring, tech stack, funding, etc.)
CREATE TABLE IF NOT EXISTS signals (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,

    -- Signal classification
    source TEXT NOT NULL, -- e.g., 'email', 'greenhouse', 'clearbit', 'news'
    signal_type TEXT NOT NULL, -- e.g., 'hiring', 'tech_stack', 'funding', 'intent'

    -- Detection details
    confidence REAL, -- 0.0 to 1.0
    detected_play TEXT, -- suggested play based on this signal

    -- Signal content
    title TEXT,
    description TEXT,
    evidence TEXT, -- JSON blob with supporting data
    url TEXT,

    -- Metadata
    detected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    is_active BOOLEAN DEFAULT 1,

    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- Table: outreach_drafts
-- Stores AI-generated outreach content
CREATE TABLE IF NOT EXISTS outreach_drafts (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    contact_id TEXT,

    -- Outreach details
    channel TEXT NOT NULL, -- e.g., 'email', 'linkedin', 'call'
    play TEXT, -- which play this outreach is for

    -- Email content
    subject_line TEXT,
    body TEXT,

    -- Call content
    call_opener TEXT,
    discovery_questions TEXT, -- JSON array

    -- Metadata
    status TEXT DEFAULT 'draft', -- 'draft', 'approved', 'sent', 'rejected'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    sent_at TIMESTAMP,

    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL
);

-- Table: queue_entries
-- Stores daily BDR queue with ranked accounts
CREATE TABLE IF NOT EXISTS queue_entries (
    id TEXT PRIMARY KEY,
    queue_date DATE NOT NULL,
    account_id TEXT NOT NULL,

    -- Ranking
    rank INTEGER NOT NULL,
    score INTEGER NOT NULL,

    -- Queue details
    play TEXT NOT NULL,
    why_now TEXT, -- reason for being in queue today
    priority TEXT, -- 'high', 'medium', 'low'

    -- Status tracking
    status TEXT DEFAULT 'pending', -- 'pending', 'contacted', 'meeting_set', 'disqualified', 'deferred'
    notes TEXT,

    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,

    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
    UNIQUE(queue_date, account_id)
);

-- Indexes for performance

-- Accounts indexes
CREATE INDEX IF NOT EXISTS idx_accounts_domain ON accounts(domain);
CREATE INDEX IF NOT EXISTS idx_accounts_salesforce ON accounts(salesforce_account_id);
CREATE INDEX IF NOT EXISTS idx_accounts_score ON accounts(current_score DESC);
CREATE INDEX IF NOT EXISTS idx_accounts_last_signal ON accounts(last_signal_at DESC);
CREATE INDEX IF NOT EXISTS idx_accounts_primary_play ON accounts(primary_play);

-- Contacts indexes
CREATE INDEX IF NOT EXISTS idx_contacts_account ON contacts(account_id);
CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email);
CREATE INDEX IF NOT EXISTS idx_contacts_salesforce ON contacts(salesforce_contact_id);
CREATE INDEX IF NOT EXISTS idx_contacts_persona ON contacts(persona);
CREATE INDEX IF NOT EXISTS idx_contacts_engagement ON contacts(engagement_score DESC);

-- Signals indexes
CREATE INDEX IF NOT EXISTS idx_signals_account ON signals(account_id);
CREATE INDEX IF NOT EXISTS idx_signals_detected_at ON signals(detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_signals_type ON signals(signal_type);
CREATE INDEX IF NOT EXISTS idx_signals_source ON signals(source);
CREATE INDEX IF NOT EXISTS idx_signals_active ON signals(is_active);
CREATE INDEX IF NOT EXISTS idx_signals_account_active ON signals(account_id, is_active, detected_at DESC);

-- Outreach drafts indexes
CREATE INDEX IF NOT EXISTS idx_outreach_account ON outreach_drafts(account_id);
CREATE INDEX IF NOT EXISTS idx_outreach_contact ON outreach_drafts(contact_id);
CREATE INDEX IF NOT EXISTS idx_outreach_status ON outreach_drafts(status);
CREATE INDEX IF NOT EXISTS idx_outreach_created ON outreach_drafts(created_at DESC);

-- Queue entries indexes
CREATE INDEX IF NOT EXISTS idx_queue_date ON queue_entries(queue_date DESC);
CREATE INDEX IF NOT EXISTS idx_queue_account ON queue_entries(account_id);
CREATE INDEX IF NOT EXISTS idx_queue_status ON queue_entries(status);
CREATE INDEX IF NOT EXISTS idx_queue_date_rank ON queue_entries(queue_date DESC, rank ASC);
CREATE INDEX IF NOT EXISTS idx_queue_date_status ON queue_entries(queue_date, status);
