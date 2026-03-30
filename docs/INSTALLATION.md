# BDR Automation Skill

## Overview

This skill provides intelligent BDR (Business Development Representative) automation for the NanoClaw sales team. It automatically gathers prospect intelligence from multiple sources, scores opportunities, classifies sales plays, and generates personalized email drafts daily.

## What It Does

The system runs 7 automated agents each morning that:

1. **Salesforce Scanner** (6:00 AM) - Scans Salesforce for new leads and opportunities
2. **Confluence Scanner** (6:10 AM) - Extracts account research from Confluence pages
3. **LinkedIn Scanner** (6:20 AM) - Gathers prospect information from LinkedIn
4. **Web Crawler** (6:30 AM) - Crawls company websites for triggers and insights
5. **Scoring Engine** (6:45 AM) - Calculates opportunity scores based on multiple factors
6. **Play Classifier** (6:45 AM) - Determines the best sales play for each account
7. **Queue Generator** (7:00 AM) - Creates prioritized email drafts ready for review

By 7:00 AM, you'll have a prioritized queue of personalized email drafts ready to review and send.

## Prerequisites

Before installing this skill, you need:

- Node.js (v16 or higher)
- SQLite3
- API credentials for:
  - **Salesforce** - Username, password, security token
  - **Confluence** - API token with read access
  - **LinkedIn** - Valid session cookie (li_at)
  - **Anthropic Claude API** - API key for email generation

## Installation

### Step 1: Run the Installation Script

```bash
cd /Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation
chmod +x install.sh
./install.sh
```

The installation script will:
- Check for required dependencies
- Create the SQLite database
- Initialize the database schema
- Copy LaunchAgent plists to ~/Library/LaunchAgents/
- Load the LaunchAgents
- Create necessary log directories

### Step 2: Configure API Credentials

Add your API credentials to the project's `.env` file:

```bash
# Navigate to project root
cd /Users/mmaxwell/Claude/nanoclaw

# Edit .env file (create if it doesn't exist)
nano .env
```

Add the following credentials:

```env
# Salesforce
SALESFORCE_USERNAME=your-username@nanoclaw.com
SALESFORCE_PASSWORD=your-password
SALESFORCE_SECURITY_TOKEN=your-security-token
SALESFORCE_LOGIN_URL=https://login.salesforce.com

# Confluence
CONFLUENCE_BASE_URL=https://nanoclaw.atlassian.net
CONFLUENCE_EMAIL=your-email@nanoclaw.com
CONFLUENCE_API_TOKEN=your-confluence-api-token

# LinkedIn
LINKEDIN_LI_AT_COOKIE=your-li-at-cookie-value

# Anthropic Claude API
ANTHROPIC_API_KEY=sk-ant-your-api-key

# Database
DATABASE_PATH=./data/bdr-automation.db
```

### Step 3: Get LinkedIn Cookie

1. Log into LinkedIn in your browser
2. Open Developer Tools (F12)
3. Go to Application > Cookies > https://www.linkedin.com
4. Find the `li_at` cookie
5. Copy its value to the .env file

### Step 4: Initialize Database

```bash
cd /Users/mmaxwell/Claude/nanoclaw
node .claude/skills/add-bdr-automation/database/init-db.js
```

### Step 5: Test Agents Manually

Before relying on the automated schedule, test each agent:

```bash
# Test individual agents
node .claude/skills/add-bdr-automation/agents/salesforce-scanner.js
node .claude/skills/add-bdr-automation/agents/confluence-scanner.js
node .claude/skills/add-bdr-automation/agents/linkedin-scanner.js
node .claude/skills/add-bdr-automation/agents/web-crawler.js
node .claude/skills/add-bdr-automation/agents/scoring-engine.js
node .claude/skills/add-bdr-automation/agents/play-classifier.js
node .claude/skills/add-bdr-automation/agents/queue-generator.js
```

Check the logs in `/Users/mmaxwell/Claude/nanoclaw/logs/` for any errors.

## Loading LaunchAgents

If the install script didn't load them automatically, you can manually load the LaunchAgents:

```bash
# Load all agents
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-salesforce-scanner.plist
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-confluence-scanner.plist
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-linkedin-scanner.plist
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-web-crawler.plist
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-scoring-engine.plist
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-play-classifier.plist
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-queue-generator.plist
```

To check if they're loaded:

```bash
launchctl list | grep nanoclaw
```

## Using the System

### Daily Workflow

1. **6:00-7:00 AM** - Agents run automatically
2. **7:00 AM onwards** - Review email drafts in the output directory
3. Send approved emails through your email client
4. Mark emails as sent in the system

### Reviewing Email Drafts

Email drafts are saved to:
```
/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/drafts/
```

Each draft includes:
- Prospect name and company
- Opportunity score
- Recommended play
- Personalized email content
- Source data used for personalization

### Manual Commands

Run agents on-demand:
```bash
# Scan new Salesforce leads
node .claude/skills/add-bdr-automation/agents/salesforce-scanner.js

# Generate email queue immediately
node .claude/skills/add-bdr-automation/agents/queue-generator.js
```

Query the database:
```bash
sqlite3 /Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db

# Example queries
SELECT * FROM prospects ORDER BY score DESC LIMIT 10;
SELECT * FROM email_queue WHERE status = 'draft';
SELECT play_type, COUNT(*) FROM prospects GROUP BY play_type;
```

## Troubleshooting

### Agents Not Running

Check LaunchAgent status:
```bash
launchctl list | grep nanoclaw
```

View recent logs:
```bash
tail -f /Users/mmaxwell/Claude/nanoclaw/logs/bdr-*-error.log
```

### API Authentication Errors

Verify .env credentials:
```bash
cat /Users/mmaxwell/Claude/nanoclaw/.env | grep -E "SALESFORCE|CONFLUENCE|LINKEDIN|ANTHROPIC"
```

Test API connections manually in each agent script.

### Database Issues

Reset the database:
```bash
rm /Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db
node .claude/skills/add-bdr-automation/database/init-db.js
```

### Missing Dependencies

Install Node packages:
```bash
cd /Users/mmaxwell/Claude/nanoclaw
npm install jsforce axios cheerio dotenv better-sqlite3
```

## Configuration

### Adjusting Scoring Weights

Edit scoring weights in:
```
/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/config/scoring-weights.json
```

### Customizing Keywords

Edit trigger keywords in:
```
/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/config/keywords.json
```

### Changing Schedule

Edit the `.plist` files in `~/Library/LaunchAgents/` to adjust timing:
```xml
<key>StartCalendarInterval</key>
<dict>
    <key>Hour</key>
    <integer>6</integer>  <!-- Change this -->
    <key>Minute</key>
    <integer>0</integer>  <!-- Change this -->
</dict>
```

After editing, reload:
```bash
launchctl unload ~/Library/LaunchAgents/com.nanoclaw.bdr-*.plist
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-*.plist
```

## Cost Information

API usage costs (approximate per day):

- **Salesforce API**: Included in license (no extra cost)
- **Confluence API**: Included in license (no extra cost)
- **LinkedIn**: Free (using session cookie)
- **Anthropic Claude API**: ~$0.50-2.00/day depending on volume
  - Email generation: ~$0.10 per email
  - Typically 5-20 emails per day

Monthly estimate: $15-60 in Claude API costs.

## Support

For issues or questions:
1. Check logs in `/Users/mmaxwell/Claude/nanoclaw/logs/`
2. Review the README.md for user documentation
3. Test agents manually to isolate issues
4. Verify API credentials in .env file

## Architecture

```
add-bdr-automation/
├── agents/           # 7 automated agent scripts
├── config/           # Configuration files (weights, keywords, plays)
├── database/         # SQLite schema and initialization
├── launchagents/     # macOS LaunchAgent plist files
├── lib/              # Shared libraries (database, scoring)
├── output/           # Email drafts and reports
├── SKILL.md          # This file
├── README.md         # User documentation
└── install.sh        # Installation script
```
