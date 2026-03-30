#!/bin/bash

# BDR Automation System - Installation Script
# This script sets up the BDR automation system for NanoClaw

set -e  # Exit on any error

echo "================================================"
echo "BDR Automation System - Installation"
echo "================================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Project paths
PROJECT_ROOT="/Users/mmaxwell/Claude/nanoclaw"
SKILL_DIR="$PROJECT_ROOT/.claude/skills/add-bdr-automation"
LAUNCHAGENTS_SRC="$SKILL_DIR/launchagents"
LAUNCHAGENTS_DEST="$HOME/Library/LaunchAgents"
DATABASE_DIR="$PROJECT_ROOT/data"
DATABASE_PATH="$DATABASE_DIR/bdr-automation.db"
LOGS_DIR="$PROJECT_ROOT/logs"

echo "Step 1: Checking prerequisites..."
echo "-----------------------------------"

# Check for Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}ERROR: Node.js is not installed${NC}"
    echo "Please install Node.js from https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node --version)
echo -e "${GREEN}✓${NC} Node.js found: $NODE_VERSION"

# Check for npm
if ! command -v npm &> /dev/null; then
    echo -e "${RED}ERROR: npm is not installed${NC}"
    echo "npm should come with Node.js"
    exit 1
fi

NPM_VERSION=$(npm --version)
echo -e "${GREEN}✓${NC} npm found: $NPM_VERSION"

# Check for sqlite3
if ! command -v sqlite3 &> /dev/null; then
    echo -e "${RED}ERROR: sqlite3 is not installed${NC}"
    echo "Install with: brew install sqlite3"
    exit 1
fi

SQLITE_VERSION=$(sqlite3 --version | awk '{print $1}')
echo -e "${GREEN}✓${NC} sqlite3 found: $SQLITE_VERSION"

echo ""
echo "Step 2: Checking Node.js dependencies..."
echo "-----------------------------------"

cd "$PROJECT_ROOT"

# Check if package.json exists
if [ ! -f "package.json" ]; then
    echo -e "${YELLOW}⚠${NC} No package.json found. Creating one..."
    npm init -y
fi

# Install required packages
REQUIRED_PACKAGES=("jsforce" "axios" "cheerio" "dotenv" "better-sqlite3" "@anthropic-ai/sdk")
MISSING_PACKAGES=()

for package in "${REQUIRED_PACKAGES[@]}"; do
    if npm list "$package" &> /dev/null; then
        echo -e "${GREEN}✓${NC} $package is installed"
    else
        echo -e "${YELLOW}⚠${NC} $package is missing"
        MISSING_PACKAGES+=("$package")
    fi
done

if [ ${#MISSING_PACKAGES[@]} -gt 0 ]; then
    echo ""
    echo "Installing missing packages: ${MISSING_PACKAGES[*]}"
    npm install "${MISSING_PACKAGES[@]}"
    echo -e "${GREEN}✓${NC} All dependencies installed"
fi

echo ""
echo "Step 3: Creating directories..."
echo "-----------------------------------"

# Create necessary directories
mkdir -p "$DATABASE_DIR"
echo -e "${GREEN}✓${NC} Created $DATABASE_DIR"

mkdir -p "$LOGS_DIR"
echo -e "${GREEN}✓${NC} Created $LOGS_DIR"

mkdir -p "$SKILL_DIR/output/drafts"
echo -e "${GREEN}✓${NC} Created $SKILL_DIR/output/drafts"

mkdir -p "$SKILL_DIR/output/sent"
echo -e "${GREEN}✓${NC} Created $SKILL_DIR/output/sent"

mkdir -p "$SKILL_DIR/output/reports"
echo -e "${GREEN}✓${NC} Created $SKILL_DIR/output/reports"

echo ""
echo "Step 4: Setting up database..."
echo "-----------------------------------"

if [ -f "$DATABASE_PATH" ]; then
    echo -e "${YELLOW}⚠${NC} Database already exists at $DATABASE_PATH"
    read -p "Do you want to recreate it? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "Backing up existing database..."
        mv "$DATABASE_PATH" "$DATABASE_PATH.backup.$(date +%Y%m%d-%H%M%S)"
        echo -e "${GREEN}✓${NC} Backup created"
    else
        echo "Keeping existing database"
        DATABASE_EXISTS=true
    fi
fi

if [ "$DATABASE_EXISTS" != "true" ]; then
    # Check if schema.sql exists
    SCHEMA_FILE="$SKILL_DIR/database/schema.sql"
    if [ ! -f "$SCHEMA_FILE" ]; then
        echo -e "${YELLOW}⚠${NC} schema.sql not found. Creating basic database structure..."

        # Create basic schema
        sqlite3 "$DATABASE_PATH" <<EOF
CREATE TABLE IF NOT EXISTS prospects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    company TEXT NOT NULL,
    title TEXT,
    score INTEGER DEFAULT 0,
    play_type TEXT,
    status TEXT DEFAULT 'active',
    last_contacted DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prospect_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER NOT NULL,
    data_type TEXT NOT NULL,
    source TEXT NOT NULL,
    content TEXT,
    collected_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (prospect_id) REFERENCES prospects(id)
);

CREATE TABLE IF NOT EXISTS email_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prospect_id INTEGER NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    priority INTEGER DEFAULT 0,
    status TEXT DEFAULT 'draft',
    sent_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (prospect_id) REFERENCES prospects(id)
);

CREATE INDEX idx_prospects_score ON prospects(score DESC);
CREATE INDEX idx_prospects_status ON prospects(status);
CREATE INDEX idx_prospect_data_prospect_id ON prospect_data(prospect_id);
CREATE INDEX idx_email_queue_status ON email_queue(status);
CREATE INDEX idx_email_queue_priority ON email_queue(priority DESC);
EOF
        echo -e "${GREEN}✓${NC} Basic database schema created"
    else
        echo "Running schema.sql..."
        sqlite3 "$DATABASE_PATH" < "$SCHEMA_FILE"
        echo -e "${GREEN}✓${NC} Database schema created from schema.sql"
    fi
fi

echo ""
echo "Step 5: Installing LaunchAgents..."
echo "-----------------------------------"

# Copy plist files to LaunchAgents directory
PLIST_FILES=(
    "com.nanoclaw.bdr-salesforce-scanner.plist"
    "com.nanoclaw.bdr-confluence-scanner.plist"
    "com.nanoclaw.bdr-linkedin-scanner.plist"
    "com.nanoclaw.bdr-web-crawler.plist"
    "com.nanoclaw.bdr-scoring-engine.plist"
    "com.nanoclaw.bdr-play-classifier.plist"
    "com.nanoclaw.bdr-queue-generator.plist"
)

for plist in "${PLIST_FILES[@]}"; do
    if [ -f "$LAUNCHAGENTS_SRC/$plist" ]; then
        cp "$LAUNCHAGENTS_SRC/$plist" "$LAUNCHAGENTS_DEST/$plist"
        echo -e "${GREEN}✓${NC} Copied $plist"
    else
        echo -e "${RED}✗${NC} Missing $plist"
    fi
done

echo ""
echo "Step 6: Loading LaunchAgents..."
echo "-----------------------------------"

# Unload first (in case they're already loaded)
for plist in "${PLIST_FILES[@]}"; do
    PLIST_PATH="$LAUNCHAGENTS_DEST/$plist"
    if [ -f "$PLIST_PATH" ]; then
        launchctl unload "$PLIST_PATH" 2>/dev/null || true
    fi
done

# Load all agents
for plist in "${PLIST_FILES[@]}"; do
    PLIST_PATH="$LAUNCHAGENTS_DEST/$plist"
    if [ -f "$PLIST_PATH" ]; then
        launchctl load "$PLIST_PATH"
        echo -e "${GREEN}✓${NC} Loaded $plist"
    fi
done

echo ""
echo "Step 7: Verifying installation..."
echo "-----------------------------------"

# Check if agents are loaded
LOADED_COUNT=$(launchctl list | grep -c "com.nanoclaw.bdr" || true)
echo "Loaded agents: $LOADED_COUNT / ${#PLIST_FILES[@]}"

if [ "$LOADED_COUNT" -eq "${#PLIST_FILES[@]}" ]; then
    echo -e "${GREEN}✓${NC} All agents loaded successfully"
else
    echo -e "${YELLOW}⚠${NC} Some agents may not have loaded correctly"
    echo "Check with: launchctl list | grep nanoclaw"
fi

# Check database
if [ -f "$DATABASE_PATH" ]; then
    TABLE_COUNT=$(sqlite3 "$DATABASE_PATH" "SELECT COUNT(*) FROM sqlite_master WHERE type='table';")
    echo -e "${GREEN}✓${NC} Database created with $TABLE_COUNT tables"
else
    echo -e "${RED}✗${NC} Database not found"
fi

echo ""
echo "================================================"
echo -e "${GREEN}Installation Complete!${NC}"
echo "================================================"
echo ""
echo "Next Steps:"
echo "-----------------------------------"
echo ""
echo "1. Configure API credentials:"
echo "   Edit $PROJECT_ROOT/.env"
echo "   Add: SALESFORCE_USERNAME, SALESFORCE_PASSWORD, SALESFORCE_SECURITY_TOKEN"
echo "   Add: CONFLUENCE_BASE_URL, CONFLUENCE_EMAIL, CONFLUENCE_API_TOKEN"
echo "   Add: LINKEDIN_LI_AT_COOKIE"
echo "   Add: ANTHROPIC_API_KEY"
echo ""
echo "2. Test agents manually:"
echo "   cd $PROJECT_ROOT"
echo "   node .claude/skills/add-bdr-automation/agents/salesforce-scanner.js"
echo ""
echo "3. Check logs:"
echo "   tail -f $LOGS_DIR/bdr-*.log"
echo ""
echo "4. Review documentation:"
echo "   cat $SKILL_DIR/README.md"
echo ""
echo "The agents will run automatically on this schedule:"
echo "   6:00 AM - Salesforce Scanner"
echo "   6:10 AM - Confluence Scanner"
echo "   6:20 AM - LinkedIn Scanner"
echo "   6:30 AM - Web Crawler"
echo "   6:45 AM - Scoring Engine"
echo "   6:45 AM - Play Classifier"
echo "   7:00 AM - Queue Generator"
echo ""
echo "Email drafts will be available at:"
echo "   $SKILL_DIR/output/drafts/"
echo ""
echo -e "${GREEN}Happy selling!${NC}"
echo ""
