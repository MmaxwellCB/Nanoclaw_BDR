# Minimal-Cost BDR Automation Using NanoClaw + Agents

**Architecture:** Local execution on your Mac using NanoClaw framework
**Monthly cost:** ~$10-30 (Claude API tokens only)
**Infrastructure:** Zero cloud services - everything runs locally

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    YOUR MAC (Free)                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌────────────────────────────────────────────────────────┐    │
│  │         NanoClaw Service (Node.js)                      │    │
│  │         Runs 24/7 via LaunchAgent                       │    │
│  ├────────────────────────────────────────────────────────┤    │
│  │                                                          │    │
│  │  Scheduled Agents (macOS LaunchAgents - Free):          │    │
│  │  ├─ 6:00 AM: Salesforce Signal Agent                    │    │
│  │  ├─ 6:10 AM: Confluence Signal Agent                    │    │
│  │  ├─ 6:20 AM: LinkedIn Sync Agent                        │    │
│  │  ├─ 6:30 AM: Web Crawler Agent                          │    │
│  │  ├─ 6:45 AM: Account Scoring Agent                      │    │
│  │  └─ 7:00 AM: Queue Generation Agent → Send to WhatsApp  │    │
│  │                                                          │    │
│  │  Real-time Agent (runs continuously):                   │    │
│  │  └─ Gmail Monitor (already working!)                    │    │
│  │                                                          │    │
│  └────────────────────────────────────────────────────────┘    │
│                                                                  │
│  ┌────────────────────────────────────────────────────────┐    │
│  │         SQLite Database (Free)                          │    │
│  │         ~/Claude/nanoclaw/data/bdr-automation.db        │    │
│  │                                                          │    │
│  │  Tables: accounts, contacts, signals,                   │    │
│  │          scores, outreach_drafts, queue_entries         │    │
│  └────────────────────────────────────────────────────────┘    │
│                                                                  │
│  ┌────────────────────────────────────────────────────────┐    │
│  │         NanoClaw Groups (Isolated Contexts)             │    │
│  │                                                          │    │
│  │  groups/bdr-automation/                                 │    │
│  │  ├─ CLAUDE.md (agent memory)                            │    │
│  │  ├─ store/ (agent file storage)                         │    │
│  │  └─ container workspace (isolated)                      │    │
│  └────────────────────────────────────────────────────────┘    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
                  ┌───────────────────────┐
                  │   Claude API ($)      │
                  │   Only for content    │
                  │   generation          │
                  └───────────────────────┘
```

---

## Cost Breakdown

### Monthly Operating Costs

| Component | Cost | Notes |
|-----------|------|-------|
| **Infrastructure** | $0 | Runs on your Mac |
| **NanoClaw** | $0 | Open source, runs locally |
| **SQLite** | $0 | File-based database |
| **LaunchAgent scheduling** | $0 | Built into macOS |
| **Docker/Apple Container** | $0 | Free runtime |
| **API calls** | $0 | Most are free tier |
| **Claude API tokens** | $10-30 | Only for content generation |
| **Total** | **$10-30/month** | 100x cheaper than cloud solution |

### Token Usage Estimate

**Daily token consumption:**
- Account scoring (no LLM, rule-based): 0 tokens
- Play classification (rule-based, LLM only for ambiguous): ~500 tokens/day
- Content generation (20 accounts): 20,000 tokens/day
- **Total: ~20,500 tokens/day = 615K tokens/month**

**Monthly cost at Claude Sonnet 4.6 pricing:**
- Input: ~300K tokens × $3/M = $0.90
- Output: ~315K tokens × $15/M = $4.73
- **Total: ~$5.63/month** (likely less with caching)

---

## Implementation Plan

### Phase 1: Database + Scoring Engine (Week 1)

Create the core data storage and scoring logic without any cloud dependencies.

**Files to create:**
```
~/Claude/nanoclaw/
├── data/
│   └── bdr-automation.db           # SQLite database (auto-created)
├── groups/
│   └── bdr-automation/
│       ├── CLAUDE.md               # Agent memory for BDR context
│       └── store/                  # Agent workspace
└── .claude/skills/add-bdr-automation/
    ├── SKILL.md                    # Installation skill
    ├── README.md                   # User documentation
    ├── database/
    │   └── schema.sql              # Database schema
    ├── agents/
    │   ├── salesforce-scanner.js   # Pulls from Salesforce API
    │   ├── confluence-scanner.js   # Scans Confluence
    │   ├── linkedin-scanner.js     # Processes LinkedIn sync data
    │   ├── web-crawler.js          # Crawls public websites
    │   ├── gmail-bdr-scanner.js    # BDR-specific email scanner
    │   ├── scoring-engine.js       # Scores accounts
    │   ├── play-classifier.js      # Classifies into plays
    │   └── queue-generator.js      # Generates daily queue
    ├── lib/
    │   ├── database.js             # SQLite operations
    │   ├── scoring.js              # Scoring logic
    │   └── keywords.js             # Keyword/pattern definitions
    └── config/
        ├── scoring-weights.json    # Scoring configuration
        └── keywords.json           # Signal keywords
```

### Phase 2: Salesforce Integration (Week 1)

Leverage CloudBees MCP tools or Salesforce REST API.

**Agent: salesforce-scanner.js**
```javascript
#!/usr/bin/env node

// Runs daily via LaunchAgent at 6:00 AM
// Scans Salesforce for renewal signals, CBCI footprint, opportunities

import Database from '../lib/database.js';
import fetch from 'node-fetch';
import dotenv from 'dotenv';

dotenv.config({ path: '/Users/mmaxwell/Claude/nanoclaw/.env' });

const SALESFORCE_API = process.env.SALESFORCE_INSTANCE_URL;
const SF_TOKEN = process.env.SALESFORCE_ACCESS_TOKEN;

const db = new Database('/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db');

async function scanSalesforce() {
  console.log('[Salesforce Scanner] Starting scan...');

  // Query 1: Renewals in next 180 days
  const renewalQuery = `
    SELECT Id, Name, Renewal_Date__c, Account.Domain__c,
           Product_Footprint__c, Engineer_Count__c
    FROM Opportunity
    WHERE Renewal_Date__c >= TODAY
      AND Renewal_Date__c <= NEXT_N_DAYS:180
      AND IsClosed = false
  `;

  const renewals = await querySalesforce(renewalQuery);

  for (const opp of renewals) {
    // Upsert account
    const accountId = await db.upsertAccount({
      salesforceAccountId: opp.Account.Id,
      name: opp.Account.Name,
      domain: opp.Account.Domain__c,
      engineerCount: opp.Account.Engineer_Count__c || 0,
      hasCbciFootprint: opp.Product_Footprint__c?.includes('CBCI'),
      isExistingCustomer: true
    });

    // Insert signal
    await db.insertSignal({
      accountId: accountId,
      source: 'salesforce',
      signalType: 'renewal_window',
      confidence: 100,
      detectedPlay: 'Control_Plane', // Default for renewals
      evidence: `Renewal date: ${opp.Renewal_Date__c}`,
      recommendedAngle: 'Discuss Unify Edition 1 as part of renewal'
    });

    console.log(`  ✓ Renewal signal: ${opp.Account.Name}`);
  }

  // Query 2: Closed-lost in last 12 months
  const closedLostQuery = `
    SELECT Id, Account.Name, CloseDate, Loss_Reason__c,
           Competitor__c, Account.Domain__c
    FROM Opportunity
    WHERE StageName = 'Closed Lost'
      AND CloseDate >= LAST_N_MONTHS:12
  `;

  const closedLost = await querySalesforce(closedLostQuery);

  for (const opp of closedLost) {
    const accountId = await db.upsertAccount({
      salesforceAccountId: opp.Account.Id,
      name: opp.Account.Name,
      domain: opp.Account.Domain__c
    });

    // Determine play from loss reason
    const play = classifyPlayFromLossReason(opp.Loss_Reason__c);

    await db.insertSignal({
      accountId: accountId,
      source: 'salesforce',
      signalType: 'closed_lost',
      confidence: 80,
      detectedPlay: play,
      evidence: `Lost reason: ${opp.Loss_Reason__c}, Competitor: ${opp.Competitor__c}`,
      recommendedAngle: 'Re-engage with solution to their stated pain point'
    });

    console.log(`  ✓ Closed-lost signal: ${opp.Account.Name}`);
  }

  // Query 3: CBCI installed base
  const cbciQuery = `
    SELECT Account.Id, Account.Name, Account.Domain__c,
           Account.Engineer_Count__c, Product_Footprint__c
    FROM Opportunity
    WHERE Product_Footprint__c LIKE '%CBCI%'
      AND Account.Active_Customer__c = true
  `;

  const cbciAccounts = await querySalesforce(cbciQuery);

  for (const opp of cbciAccounts) {
    const accountId = await db.upsertAccount({
      salesforceAccountId: opp.Account.Id,
      name: opp.Account.Name,
      domain: opp.Account.Domain__c,
      engineerCount: opp.Account.Engineer_Count__c || 0,
      hasCbciFootprint: true,
      isExistingCustomer: true
    });

    await db.insertSignal({
      accountId: accountId,
      source: 'salesforce',
      signalType: 'existing_cbci',
      confidence: 100,
      detectedPlay: 'Control_Plane',
      evidence: 'Existing CBCI customer - expansion opportunity to Unify',
      recommendedAngle: 'Unify Edition 1 at no additional cost with renewal'
    });

    console.log(`  ✓ CBCI footprint: ${opp.Account.Name}`);
  }

  console.log(`[Salesforce Scanner] Complete. Processed ${renewals.length + closedLost.length + cbciAccounts.length} records.`);
}

async function querySalesforce(soql) {
  const response = await fetch(`${SALESFORCE_API}/services/data/v60.0/query`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${SF_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ q: soql })
  });

  const data = await response.json();
  return data.records || [];
}

function classifyPlayFromLossReason(reason) {
  if (!reason) return null;

  const reasonLower = reason.toLowerCase();

  if (reasonLower.includes('visibility') || reasonLower.includes('governance')) {
    return 'Control_Plane';
  }
  if (reasonLower.includes('release') || reasonLower.includes('deployment')) {
    return 'Release_Orchestration';
  }
  if (reasonLower.includes('test') || reasonLower.includes('quality')) {
    return 'Smart_Tests';
  }
  if (reasonLower.includes('feature') || reasonLower.includes('rollout')) {
    return 'Feature_Management';
  }

  return null;
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  scanSalesforce().catch(console.error);
}
```

**LaunchAgent:** `~/Library/LaunchAgents/com.nanoclaw.salesforce-scanner.plist`
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.nanoclaw.salesforce-scanner</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/node</string>
    <string>/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/agents/salesforce-scanner.js</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>6</integer>
    <key>Minute</key>
    <integer>0</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>/Users/mmaxwell/Claude/nanoclaw/logs/salesforce-scanner.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/mmaxwell/Claude/nanoclaw/logs/salesforce-scanner-error.log</string>
  <key>WorkingDirectory</key>
  <string>/Users/mmaxwell/Claude/nanoclaw</string>
</dict>
</plist>
```

---

### Phase 3: Gmail BDR Scanner (Week 1)

Extend your existing Gmail agent to detect BDR signals.

**Agent: gmail-bdr-scanner.js**
```javascript
#!/usr/bin/env node

// Enhances existing email-digest.js to detect BDR signals
// Runs at 7:00 AM (existing schedule)

import Database from '../lib/database.js';
import { loadKeywords } from '../lib/keywords.js';
import { google } from 'googleapis';
import dotenv from 'dotenv';

dotenv.config({ path: '/Users/mmaxwell/Claude/nanoclaw/.env' });

const db = new Database('/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db');
const keywords = loadKeywords();

async function scanEmailsForBDRSignals() {
  console.log('[Gmail BDR Scanner] Starting scan...');

  // Reuse existing Gmail OAuth from your setup
  const auth = await getGmailAuth();
  const gmail = google.gmail({ version: 'v1', auth });

  // Get last 24 hours of emails
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const query = `after:${Math.floor(yesterday.getTime() / 1000)}`;

  const response = await gmail.users.messages.list({
    userId: 'me',
    q: query,
    maxResults: 100
  });

  const messages = response.data.messages || [];

  for (const message of messages) {
    const email = await gmail.users.messages.get({
      userId: 'me',
      id: message.id,
      format: 'full'
    });

    // Extract sender domain
    const from = getHeader(email.data, 'From');
    const domain = extractDomain(from);

    // Skip internal emails for BDR purposes
    if (domain === 'cloudbees.com') continue;

    // Get email content
    const subject = getHeader(email.data, 'Subject');
    const body = extractBody(email.data);
    const fullText = `${subject} ${body}`.toLowerCase();

    // Scan for BDR keywords
    const detectedSignals = [];

    for (const [keyword, signalDef] of Object.entries(keywords)) {
      if (fullText.includes(keyword.toLowerCase())) {
        detectedSignals.push({
          keyword: keyword,
          type: signalDef.type,
          play: signalDef.play,
          confidence: signalDef.confidence
        });
      }
    }

    if (detectedSignals.length > 0) {
      // Try to match account by domain
      const accountId = await db.findOrCreateAccountByDomain(domain, from);

      for (const signal of detectedSignals) {
        await db.insertSignal({
          accountId: accountId,
          source: 'email',
          signalType: signal.type,
          confidence: signal.confidence,
          detectedPlay: signal.play,
          evidence: `Email subject: "${subject}"`,
          recommendedAngle: `Mentioned: ${signal.keyword}`
        });

        console.log(`  ✓ Signal detected: ${keyword} in email from ${domain}`);
      }
    }
  }

  console.log(`[Gmail BDR Scanner] Complete. Scanned ${messages.length} emails.`);
}

// Helper functions
function getHeader(email, name) {
  const header = email.payload.headers.find(h => h.name === name);
  return header?.value || '';
}

function extractDomain(emailAddress) {
  const match = emailAddress.match(/@([^>]+)/);
  return match ? match[1].trim() : '';
}

function extractBody(email) {
  if (email.payload.body.data) {
    return Buffer.from(email.payload.body.data, 'base64').toString('utf-8');
  }

  if (email.payload.parts) {
    for (const part of email.payload.parts) {
      if (part.mimeType === 'text/plain' && part.body.data) {
        return Buffer.from(part.body.data, 'base64').toString('utf-8');
      }
    }
  }

  return '';
}

async function getGmailAuth() {
  // Reuse your existing Gmail OAuth setup
  const credPath = `${process.env.HOME}/.gmail-mcp/credentials.json`;
  const { client_id, client_secret, refresh_token } = JSON.parse(
    fs.readFileSync(credPath, 'utf8')
  );

  const oauth2Client = new google.auth.OAuth2(client_id, client_secret);
  oauth2Client.setCredentials({ refresh_token });

  return oauth2Client;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scanEmailsForBDRSignals().catch(console.error);
}
```

---

### Phase 4: Confluence Scanner (Week 2)

Scan internal Confluence for account context.

**Agent: confluence-scanner.js**
```javascript
#!/usr/bin/env node

// Runs daily at 6:10 AM
// Scans Confluence for account plans, champion maps, implementation notes

import Database from '../lib/database.js';
import fetch from 'node-fetch';
import dotenv from 'dotenv';

dotenv.config({ path: '/Users/mmaxwell/Claude/nanoclaw/.env' });

const CONFLUENCE_URL = process.env.CONFLUENCE_BASE_URL;
const CONFLUENCE_TOKEN = process.env.CONFLUENCE_API_TOKEN;

const db = new Database('/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db');

const CQL_QUERIES = [
  'label="account-plan" AND lastModified > now("-7d")',
  'label="champion-map" AND lastModified > now("-7d")',
  'label="implementation-notes" AND lastModified > now("-30d")',
  'text ~ "renewal" AND space="SALES" AND lastModified > now("-7d")',
  'text ~ "proof of value" AND lastModified > now("-14d")'
];

async function scanConfluence() {
  console.log('[Confluence Scanner] Starting scan...');

  for (const cql of CQL_QUERIES) {
    const results = await searchConfluence(cql);

    for (const page of results) {
      // Extract account name from page title or content
      const accountName = extractAccountName(page.title);

      if (!accountName) continue;

      const accountId = await db.findOrCreateAccountByName(accountName);

      // Analyze page content for signals
      const signals = analyzeConfluenceContent(page.content.body);

      for (const signal of signals) {
        await db.insertSignal({
          accountId: accountId,
          source: 'confluence',
          signalType: signal.type,
          confidence: signal.confidence,
          detectedPlay: signal.play,
          evidence: `Confluence page: ${page.title}`,
          recommendedAngle: signal.angle,
          rawContent: page.url
        });

        console.log(`  ✓ Signal: ${signal.type} for ${accountName}`);
      }
    }
  }

  console.log('[Confluence Scanner] Complete.');
}

async function searchConfluence(cql) {
  const response = await fetch(`${CONFLUENCE_URL}/rest/api/search`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${CONFLUENCE_TOKEN}`,
      'Content-Type': 'application/json'
    },
    params: { cql, limit: 50, expand: 'body.view' }
  });

  const data = await response.json();
  return data.results || [];
}

function analyzeConfluenceContent(content) {
  const signals = [];
  const text = content.toLowerCase();

  // Pattern matching for pain points
  const painPoints = {
    'visibility': { type: 'visibility_pain', play: 'Control_Plane', confidence: 70 },
    'governance': { type: 'governance_pain', play: 'Control_Plane', confidence: 70 },
    'release coordination': { type: 'release_pain', play: 'Release_Orchestration', confidence: 80 },
    'flaky': { type: 'quality_pain', play: 'Smart_Tests', confidence: 85 },
    'test suite slow': { type: 'quality_pain', play: 'Smart_Tests', confidence: 85 },
    'rollback': { type: 'rollout_pain', play: 'Feature_Management', confidence: 75 }
  };

  for (const [keyword, signalDef] of Object.entries(painPoints)) {
    if (text.includes(keyword)) {
      signals.push({
        type: signalDef.type,
        play: signalDef.play,
        confidence: signalDef.confidence,
        angle: `Address ${keyword} pain`
      });
    }
  }

  // Pattern: renewal date mentions
  const renewalMatch = text.match(/renewal.{0,30}(\d{4}-\d{2}-\d{2})/);
  if (renewalMatch) {
    signals.push({
      type: 'renewal_discussion',
      play: 'Control_Plane',
      confidence: 90,
      angle: `Renewal approaching: ${renewalMatch[1]}`
    });
  }

  return signals;
}

function extractAccountName(title) {
  // Common patterns: "Account Plan - Acme Corp", "Acme Corp Account Plan"
  const patterns = [
    /Account Plan[:\-\s]+(.+)/i,
    /(.+)[:\-\s]+Account Plan/i,
    /Champion Map[:\-\s]+(.+)/i,
    /(.+)[:\-\s]+Champion Map/i
  ];

  for (const pattern of patterns) {
    const match = title.match(pattern);
    if (match) return match[1].trim();
  }

  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scanConfluence().catch(console.error);
}
```

---

### Phase 5: Web Crawler (Week 2)

Minimal web scraping for public signals.

**Agent: web-crawler.js**
```javascript
#!/usr/bin/env node

// Runs daily at 6:30 AM
// Crawls company websites, careers pages, engineering blogs

import Database from '../lib/database.js';
import fetch from 'node-fetch';
import * as cheerio from 'cheerio';

const db = new Database('/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db');

const SIGNAL_PATTERNS = {
  'platform_engineering_hiring': {
    urls: ['/careers', '/jobs', '/about/careers'],
    keywords: ['platform engineer', 'devex engineer', 'developer productivity engineer'],
    play: 'Control_Plane',
    confidence: 75
  },
  'qa_sdet_hiring': {
    urls: ['/careers', '/jobs'],
    keywords: ['sdet', 'qa engineer', 'test automation engineer', 'quality engineer'],
    play: 'Smart_Tests',
    confidence: 75
  },
  'cloud_migration': {
    urls: ['/blog', '/news', '/press'],
    keywords: ['cloud migration', 'aws migration', 'azure migration', 'cloud-native transformation'],
    play: 'Control_Plane',
    confidence: 70
  },
  'ai_initiative': {
    urls: ['/blog', '/news', '/about'],
    keywords: ['ai-powered', 'artificial intelligence initiative', 'ai strategy', 'machine learning platform'],
    play: 'Feature_Management', // AI rollout benefits from progressive delivery
    confidence: 65
  }
};

async function crawlAccounts() {
  console.log('[Web Crawler] Starting crawl...');

  // Get accounts with domains (limit to active prospects)
  const accounts = await db.getAccountsForCrawling({ limit: 50 });

  for (const account of accounts) {
    if (!account.domain) continue;

    console.log(`  Crawling ${account.domain}...`);

    for (const [signalType, config] of Object.entries(SIGNAL_PATTERNS)) {
      for (const urlPath of config.urls) {
        const url = `https://${account.domain}${urlPath}`;

        try {
          const html = await fetchWithTimeout(url, 5000);
          const $ = cheerio.load(html);
          const text = $('body').text().toLowerCase();

          for (const keyword of config.keywords) {
            if (text.includes(keyword.toLowerCase())) {
              await db.insertSignal({
                accountId: account.id,
                source: 'web',
                signalType: signalType,
                confidence: config.confidence,
                detectedPlay: config.play,
                evidence: `Found "${keyword}" on ${urlPath}`,
                recommendedAngle: `Reference their ${signalType.replace('_', ' ')}`,
                rawContent: url
              });

              console.log(`    ✓ ${signalType}: ${keyword}`);
              break; // One signal per pattern
            }
          }
        } catch (err) {
          // Page not found or timeout - skip silently
          continue;
        }
      }
    }
  }

  console.log('[Web Crawler] Complete.');
}

async function fetchWithTimeout(url, timeout) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'CloudBees BDR Research Bot' }
    });
    clearTimeout(timeoutId);
    return await response.text();
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  crawlAccounts().catch(console.error);
}
```

---

### Phase 6: Scoring Engine (Week 2)

Pure JavaScript scoring - no LLM needed.

**Agent: scoring-engine.js**
```javascript
#!/usr/bin/env node

// Runs daily at 6:45 AM (after all signal sources)
// Scores all accounts with recent signals

import Database from '../lib/database.js';
import { scoringConfig } from '../config/scoring-weights.json' assert { type: 'json' };

const db = new Database('/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db');

async function scoreAllAccounts() {
  console.log('[Scoring Engine] Starting scoring...');

  const accounts = await db.getAccountsWithRecentSignals({ days: 90 });

  for (const account of accounts) {
    const score = await scoreAccount(account);
    await db.updateAccountScore(account.id, score);
    console.log(`  ✓ ${account.name}: ${score.toFixed(2)}`);
  }

  console.log('[Scoring Engine] Complete.');
}

async function scoreAccount(account) {
  const signals = await db.getSignals(account.id, { days: 90 });
  const contacts = await db.getContacts(account.id);

  // Component 1: ICP Fit (35 points)
  const icpScore = scoreICPFit(account);

  // Component 2: Trigger Strength (25 points)
  const triggerScore = scoreTriggers(signals);

  // Component 3: Relationship (15 points)
  const relationshipScore = scoreRelationship(account, contacts, signals);

  // Component 4: Play Clarity (15 points)
  const playClarityScore = scorePlayClarity(signals);

  // Component 5: Technical Fit (10 points)
  const technicalScore = scoreTechnicalFit(account);

  // Weighted total
  const total = (
    icpScore * 0.35 +
    triggerScore * 0.25 +
    relationshipScore * 0.15 +
    playClarityScore * 0.15 +
    technicalScore * 0.10
  );

  // Apply blockers
  let finalScore = total;

  if (account.saasWilling === false) {
    finalScore *= 0.3;
  }
  if (account.outboundConnectivityAllowed === false) {
    finalScore *= 0.4;
  }

  // Check if contacted recently
  const daysSinceContact = account.lastContactedAt
    ? (Date.now() - account.lastContactedAt.getTime()) / (1000 * 60 * 60 * 24)
    : 999;

  if (daysSinceContact < 14) {
    finalScore = 0; // Exclude from queue
  }

  return finalScore;
}

function scoreICPFit(account) {
  let score = 0;

  // Software company (required)
  if (!account.isSoftwareCompany) return 0;
  score += 30;

  // Engineer count
  if (account.engineerCount >= 500) score += 25;
  else if (account.engineerCount >= 100) score += 20;
  else if (account.engineerCount >= 50) score += 10;

  // Multi-team SDLC
  if (account.hasMultiTeamSdlc) score += 15;

  // Regulated/enterprise
  if (account.isRegulated) score += 10;

  // CBCI footprint (strong signal!)
  if (account.hasCbciFootprint) score += 20;

  // Multiple CI tools
  if (account.hasMultipleCiTools) score += 10;

  return Math.min(score, 100);
}

function scoreTriggers(signals) {
  let score = 0;

  const highValueTriggers = [
    'renewal_window', 'release_incident', 'audit_pressure',
    'ma_activity', 'ai_initiative'
  ];

  const mediumValueTriggers = [
    'platform_hiring', 'qa_hiring', 'devops_hiring'
  ];

  for (const signal of signals) {
    let points = 0;

    if (highValueTriggers.includes(signal.signalType)) {
      points = 30;
    } else if (mediumValueTriggers.includes(signal.signalType)) {
      points = 15;
    }

    // Apply confidence multiplier
    points *= (signal.confidence / 100);

    // Recency boost (signals from last 30 days)
    const daysOld = (Date.now() - signal.signalTimestamp.getTime()) / (1000 * 60 * 60 * 24);
    if (daysOld <= 30) {
      points *= 1.2;
    }

    score += points;
  }

  return Math.min(score, 100);
}

function scoreRelationship(account, contacts, signals) {
  let score = 0;

  // Existing customer
  if (account.hasCbciFootprint) score += 50;

  // Prior opportunity
  const hasPriorOpp = signals.some(s => s.signalType === 'closed_lost');
  if (hasPriorOpp) score += 30;

  // Engaged contacts
  const engagedContacts = contacts.filter(c => c.engagementScore > 50);
  score += engagedContacts.length * 10;

  return Math.min(score, 100);
}

function scorePlayClarity(signals) {
  if (signals.length === 0) return 0;

  // Count signals by play
  const playCounts = {};
  for (const signal of signals) {
    if (signal.detectedPlay) {
      playCounts[signal.detectedPlay] = (playCounts[signal.detectedPlay] || 0) + 1;
    }
  }

  if (Object.keys(playCounts).length === 0) return 0;

  // Clarity = (dominant play count / total) * 100
  const total = signals.filter(s => s.detectedPlay).length;
  const maxCount = Math.max(...Object.values(playCounts));

  return (maxCount / total) * 100;
}

function scoreTechnicalFit(account) {
  let score = 0;

  if (account.saasWilling) score += 40;
  if (account.outboundConnectivityAllowed) score += 30;
  if (account.hasMultipleCiTools) score += 20;

  return Math.min(score, 100);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scoreAllAccounts().catch(console.error);
}
```

---

### Phase 7: Queue Generator + Automated Email Draft Creation (Week 3)

**THIS IS THE KEY AUTOMATION - PERSONALIZED EMAIL DRAFTS FOR EVERY ACCOUNT**

**Agent: queue-generator.js**
```javascript
#!/usr/bin/env node

// Runs daily at 7:00 AM (after scoring)
// Generates top 20 accounts + outreach drafts
// Sends results to you via NanoClaw WhatsApp/Telegram

import Database from '../lib/database.js';
import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';

dotenv.config({ path: '/Users/mmaxwell/Claude/nanoclaw/.env' });

const db = new Database('/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db');
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function generateDailyQueue() {
  console.log('[Queue Generator] Generating daily BDR queue...');

  const today = new Date().toISOString().split('T')[0];

  // Get top 20 accounts
  const accounts = await db.getTopAccounts({ limit: 20, minScore: 40 });

  if (accounts.length === 0) {
    console.log('  No accounts meet threshold.');
    await sendNoQueueNotification();
    return;
  }

  const queueEntries = [];

  for (let i = 0; i < accounts.length; i++) {
    const account = accounts[i];
    const rank = i + 1;

    console.log(`  [${rank}/20] Processing ${account.name}...`);

    // Get signals and contacts
    const signals = await db.getTopSignals(account.id, { limit: 5 });
    const contacts = await db.getContacts(account.id);
    const primaryContact = contacts[0]; // Highest engagement score

    // Generate why now
    const whyNow = generateWhyNow(signals);

    // Generate outreach package using Claude API
    const outreach = await generateOutreachPackage(account, primaryContact, signals);

    // Save queue entry
    const entryId = await db.insertQueueEntry({
      queueDate: today,
      accountId: account.id,
      rank: rank,
      score: account.currentScore,
      play: account.primaryPlay,
      whyNow: whyNow,
      topSignals: signals.slice(0, 3),
      likelyPersonas: detectPersonas(contacts)
    });

    // Save outreach drafts
    await db.insertOutreachDraft({
      queueEntryId: entryId,
      accountId: account.id,
      contactId: primaryContact?.id,
      channel: 'email',
      subjectLine: outreach.emailSubject,
      body: outreach.emailBody,
      callOpener: outreach.callOpener,
      linkedinNote: outreach.linkedinNote,
      discoveryQuestions: outreach.discoveryQuestions,
      play: account.primaryPlay
    });

    queueEntries.push({
      rank,
      account,
      score: account.currentScore,
      play: account.primaryPlay,
      whyNow,
      outreach
    });
  }

  // Format and send queue to you via NanoClaw
  const queueMessage = formatQueueMessage(queueEntries);

  // Save to file
  const outputPath = `/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/queue-${today}.txt`;
  await fs.writeFile(outputPath, queueMessage, 'utf8');

  console.log(`[Queue Generator] Complete. Queue saved to ${outputPath}`);

  // Send via NanoClaw to your WhatsApp/Telegram (if configured)
  await sendToNanoClaw(queueMessage);
}

async function generateOutreachPackage(account, contact, signals) {
  const prompt = `You are a BDR at CloudBees writing outreach for ${account.name}.

ACCOUNT CONTEXT:
- Industry: ${account.industry || 'Unknown'}
- Size: ${account.engineerCount || 'Unknown'} engineers
- Existing relationship: ${account.hasCbciFootprint ? 'CBCI customer' : 'Prospect'}

TARGET CONTACT:
- Name: ${contact?.firstName} ${contact?.lastName}
- Title: ${contact?.title || 'Unknown'}

WHY NOW (Recent signals):
${signals.map((s, i) => `${i+1}. [${s.signalType}] ${s.evidence}`).join('\n')}

RECOMMENDED PLAY: ${account.primaryPlay}

Play value drivers:
${getValueDrivers(account.primaryPlay)}

INSTRUCTIONS:
Write concise, pain-focused outreach:

1. Email (100-150 words max):
   - Subject: Focus on THEIR pain, not our product
   - Body: Lead with signal/trigger, one play, one CTA

2. Call opener (30 seconds):
   - Permission-based, reference trigger directly

3. LinkedIn note (200 chars max):
   - Reference shared context

4. Two discovery questions for this play

Format:
===EMAIL===
Subject: <subject>

<body>

===CALL===
<opener>

===LINKEDIN===
<note>

===DISCOVERY===
1. <question 1>
2. <question 2>
`;

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1000,
    messages: [{ role: 'user', content: prompt }]
  });

  const text = response.content[0].text;

  // Parse response
  return parseOutreachPackage(text);
}

function parseOutreachPackage(text) {
  const emailMatch = text.match(/===EMAIL===\s*\nSubject: (.+)\n\n([\s\S]+?)(?=\n===)/);
  const callMatch = text.match(/===CALL===\s*\n([\s\S]+?)(?=\n===)/);
  const linkedinMatch = text.match(/===LINKEDIN===\s*\n([\s\S]+?)(?=\n===)/);
  const discoveryMatch = text.match(/===DISCOVERY===\s*\n([\s\S]+?)$/);

  return {
    emailSubject: emailMatch?.[1]?.trim() || '',
    emailBody: emailMatch?.[2]?.trim() || '',
    callOpener: callMatch?.[1]?.trim() || '',
    linkedinNote: linkedinMatch?.[1]?.trim() || '',
    discoveryQuestions: discoveryMatch?.[1]?.trim().split('\n').filter(q => q.trim()) || []
  };
}

function generateWhyNow(signals) {
  // Prioritize time-sensitive signals
  const priorities = [
    'renewal_window',
    'release_incident',
    'audit_pressure',
    'job_change',
    'ma_activity'
  ];

  for (const type of priorities) {
    const signal = signals.find(s => s.signalType === type);
    if (signal) return signal.evidence;
  }

  return signals[0]?.evidence || 'Proactive outreach opportunity';
}

function detectPersonas(contacts) {
  const personas = contacts.map(c => c.persona).filter(Boolean);
  return [...new Set(personas)]; // Unique personas
}

function formatQueueMessage(entries) {
  let message = `🎯 Daily BDR Queue - ${new Date().toLocaleDateString()}\n`;
  message += `═══════════════════════════════════════\n\n`;
  message += `${entries.length} accounts ready for outreach\n\n`;

  for (const entry of entries.slice(0, 5)) { // Top 5 in summary
    message += `${entry.rank}. ${entry.account.name} (Score: ${entry.score.toFixed(0)})\n`;
    message += `   Play: ${entry.play}\n`;
    message += `   Why now: ${entry.whyNow}\n\n`;
  }

  message += `\nFull queue: ~/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/queue-${new Date().toISOString().split('T')[0]}.txt\n`;

  return message;
}

async function sendToNanoClaw(message) {
  // Write to NanoClaw IPC directory to send message to main group
  const ipcDir = '/Users/mmaxwell/Claude/nanoclaw/groups/main/store/ipc';
  const ipcFile = `${ipcDir}/${Date.now()}-queue.json`;

  await fs.writeFile(ipcFile, JSON.stringify({
    type: 'send-message',
    content: message,
    timestamp: new Date().toISOString()
  }), 'utf8');
}

function getValueDrivers(play) {
  const drivers = {
    'Control_Plane': 'Single control plane, unified visibility, audit automation, AI-powered insights',
    'Release_Orchestration': 'Multi-team coordination, automated approvals, deployment tracking, evidence trails',
    'Smart_Tests': 'AI test selection (40-60% faster), flake detection, cost optimization, faster feedback',
    'Feature_Management': 'Progressive delivery, centralized governance, instant rollback, usage analytics'
  };

  return drivers[play] || '';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateDailyQueue().catch(console.error);
}
```

---

## Database Schema (SQLite)

**File:** `.claude/skills/add-bdr-automation/database/schema.sql`

```sql
-- Accounts
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  salesforce_account_id TEXT UNIQUE,
  name TEXT NOT NULL,
  domain TEXT,
  employee_count INTEGER,
  engineer_count INTEGER,
  industry TEXT,

  -- ICP fields
  is_software_company INTEGER DEFAULT 0,
  has_multi_team_sdlc INTEGER DEFAULT 0,
  is_regulated INTEGER DEFAULT 0,
  has_cbci_footprint INTEGER DEFAULT 0,
  has_multiple_ci_tools INTEGER DEFAULT 0,
  is_existing_customer INTEGER DEFAULT 0,

  -- Scoring
  current_score REAL DEFAULT 0,
  primary_play TEXT,
  play_confidence REAL,

  -- Technical
  saas_willing INTEGER,
  outbound_connectivity_allowed INTEGER,

  -- Timestamps
  last_signal_at TEXT,
  last_contacted_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_accounts_score ON accounts(current_score DESC);
CREATE INDEX IF NOT EXISTS idx_accounts_domain ON accounts(domain);

-- Contacts
CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  account_id TEXT REFERENCES accounts(id),
  salesforce_contact_id TEXT UNIQUE,
  linkedin_url TEXT,

  first_name TEXT,
  last_name TEXT,
  email TEXT,
  title TEXT,

  persona TEXT, -- Platform_Engineering, DevOps_Lead, etc.
  engagement_score REAL DEFAULT 0,

  last_contacted_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_contacts_account ON contacts(account_id);

-- Signals
CREATE TABLE IF NOT EXISTS signals (
  id TEXT PRIMARY KEY,
  account_id TEXT REFERENCES accounts(id),
  contact_id TEXT REFERENCES contacts(id),

  source TEXT NOT NULL, -- salesforce, email, confluence, linkedin, web
  signal_type TEXT NOT NULL,
  confidence REAL NOT NULL,

  detected_play TEXT,
  evidence TEXT,
  recommended_angle TEXT,
  raw_content TEXT,

  signal_timestamp TEXT NOT NULL,
  processed_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_signals_account ON signals(account_id);
CREATE INDEX IF NOT EXISTS idx_signals_timestamp ON signals(signal_timestamp DESC);

-- Outreach Drafts
CREATE TABLE IF NOT EXISTS outreach_drafts (
  id TEXT PRIMARY KEY,
  account_id TEXT REFERENCES accounts(id),
  contact_id TEXT REFERENCES contacts(id),

  channel TEXT NOT NULL, -- email, call, linkedin
  subject_line TEXT,
  body TEXT NOT NULL,
  call_opener TEXT,
  discovery_questions TEXT, -- JSON array

  play TEXT NOT NULL,

  status TEXT DEFAULT 'draft', -- draft, approved, sent, rejected
  generated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_drafts_account ON outreach_drafts(account_id);
CREATE INDEX IF NOT EXISTS idx_drafts_status ON outreach_drafts(status);

-- Queue Entries
CREATE TABLE IF NOT EXISTS queue_entries (
  id TEXT PRIMARY KEY,
  queue_date TEXT NOT NULL,
  account_id TEXT REFERENCES accounts(id),
  rank INTEGER NOT NULL,

  score REAL NOT NULL,
  play TEXT NOT NULL,
  why_now TEXT NOT NULL,
  top_signals TEXT, -- JSON array

  status TEXT DEFAULT 'pending', -- pending, actioned, snoozed, dismissed
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_queue_date ON queue_entries(queue_date, rank);
CREATE UNIQUE INDEX IF NOT EXISTS idx_queue_account_date ON queue_entries(account_id, queue_date);
```

---

## Email Draft Examples

### Example 1: Renewal Signal (Control Plane Play)

**Account:** TechStart Inc
**Signal:** CBCI renewal in 45 days
**Contact:** Mike Chen, DevOps Director

**Generated Email Draft:**
```
Subject: Your CBCI renewal + Unify Edition 1 at no extra cost

Hi Mike,

I noticed your CBCI renewal is coming up in April. I wanted to reach out
because CloudBees is now offering Unify Edition 1 at no additional cost
as part of CBCI renewals.

Unify gives you a unified control plane across all your delivery tools
(Jenkins, GitHub Actions, GitLab, etc.) with automated compliance evidence
and AI-powered insights—while you continue running CBCI where you need it.

Worth a 15-minute conversation to see if it makes sense for your team?

Best,
[Your name]
```

**Call Opener:**
```
"Mike, is now a good time? I'm reaching out about your upcoming CBCI renewal
in April. We have a new option—Unify Edition 1—that we're including at no
extra cost for renewals. Wanted to see if unified visibility across your
delivery tools would help your team."
```

**LinkedIn Note:**
```
Mike - reaching out about your CBCI renewal. We have a new offering (Unify)
that might interest your team. Worth a quick call?
```

**Discovery Questions:**
```
1. Beyond Jenkins, what other CI/CD tools is your team using today?
2. How are you currently handling audit and compliance evidence across those tools?
```

---

### Example 2: Hiring Signal (Smart Tests Play)

**Account:** Acme Corp
**Signal:** QA Engineer hiring posted 3 days ago
**Contact:** Jennifer Lee, VP Engineering

**Generated Email Draft:**
```
Subject: Scaling your QA team—test suite performance

Hi Jennifer,

Congrats on the QA engineer posting I saw this week. Growing the quality
team usually means test suites are feeling the strain.

Most teams we work with hit a wall around 100+ engineers where test runtimes
start blocking velocity. CloudBees Smart Tests uses AI to cut test execution
time by 40-60% while keeping full coverage—no manual test selection needed.

Worth exploring as you scale the team?

Best,
[Your name]
```

**Call Opener:**
```
"Jennifer, is this a good time? Saw you're hiring QA engineers. I'm calling
because most teams tell us that test suites become a blocker right around the
time they're scaling QA. Quick question: are your test runtimes affecting
merge times right now?"
```

**LinkedIn Note:**
```
Jennifer - noticed the QA hiring. Most teams at your scale hit test performance
issues. Worth a conversation about Smart Tests?
```

**Discovery Questions:**
```
1. What's your typical test suite runtime today, and is it blocking developer productivity?
2. Are you seeing flaky tests that require manual investigation?
```

---

### Example 3: Pain Signal from Email (Release Orchestration)

**Account:** FastShip LLC
**Signal:** "Release coordination" mentioned in email thread
**Contact:** David Park, Director of Engineering

**Generated Email Draft:**
```
Subject: RE: Release coordination challenges

Hi David,

I saw the thread about release coordination across your services. We hear
this a lot from teams managing multiple microservices—approvals are manual,
visibility is scattered, and nobody knows what version is running where.

CloudBees Release Orchestration was built for exactly this: automated
approvals with audit trails, real-time release status, and rollback
confidence through immutable evidence.

Would a 20-minute demo make sense for your team?

Best,
[Your name]
```

**Call Opener:**
```
"David, is now okay to talk? I'm following up on the email thread about
release coordination. Quick question: are you tracking releases across
services manually today, or do you have tooling for that?"
```

**LinkedIn Note:**
```
David - following up on release coordination discussion. Built a solution
for this exact problem. Worth 15 min?
```

**Discovery Questions:**
```
1. How many services do your releases typically span, and who needs to approve?
2. When something goes wrong, how quickly can you identify which version is deployed where?
```

---

### Example 4: Web Signal (Cloud Migration)

**Account:** CloudMigrate Co
**Signal:** "AWS migration" blog post published
**Contact:** Lisa Wang, CTO

**Generated Email Draft:**
```
Subject: AWS migration + delivery tooling

Hi Lisa,

Read your blog post about the AWS migration—congrats on the progress.
These migrations usually surface visibility gaps when teams are using
different CI/CD tools across old and new infrastructure.

CloudBees Unify gives you one control plane across everything (Jenkins,
GitHub Actions, CodePipeline, etc.) so you get unified delivery visibility
without forcing tool consolidation during the migration.

Worth discussing as you plan the next phase?

Best,
[Your name]
```

---

## Email Draft Customization

The queue-generator.js creates drafts using Claude API with:

### Customization Factors:
1. **Account context** - Industry, size, existing relationship
2. **Contact persona** - VP Engineering vs. QA Lead vs. Platform Engineering
3. **Primary signal** - What triggered them to appear in queue
4. **Play mapping** - Value drivers specific to Control Plane / Release Orch / Smart Tests / Feature Management
5. **Tone** - Professional, peer-to-peer (not salesy)

### Draft Quality Controls:

**Length limits enforced:**
- Email: 100-150 words (BDRs edit if needed)
- Call opener: 30 seconds max
- LinkedIn: 200 chars max (platform limit: 300)

**Structure enforced:**
- Lead with THEIR trigger/pain, not CloudBees
- One pain point, one play, one CTA
- No product dump, no feature lists
- Permission-based language ("Worth exploring?", "Make sense?")

---

## Refining Email Drafts

### Via NanoClaw Agent (Interactive)

After receiving your daily queue:

```
You: @Andy the email for Acme Corp is too generic.
Rewrite it to focus more on the hiring aspect and less on the product.

Agent: Here's a revised version:

Subject: Growing your QA team—automation timing

Hi Jennifer,

Saw you're hiring QA engineers—that's usually when teams realize their
existing test infrastructure needs help.

Quick question: as you scale the team, is test performance keeping up,
or are slow/flaky tests becoming a blocker?

If it's the latter, worth a 15-minute call about how we've helped teams
at your stage cut test time in half.

Best,
[Your name]

Saved as draft v2 for Acme Corp. Want me to update the others too?
```

### Via Configuration

Edit the prompt template in `queue-generator.js` to match your style:

```javascript
// Add to .env or config file
DRAFT_TONE=casual          // vs. professional, formal, friendly
DRAFT_LENGTH=short         // vs. medium, long
LEAD_WITH=pain            // vs. signal, value, question
CTA_STYLE=direct          // vs. soft, question
```

---

## Workflow: From Signal to Sent Email

### Complete Flow (Automated)

```
Step 1: Signal Detection (6:00-6:30 AM)
├─ Salesforce: "CBCI renewal in 45 days"
├─ Gmail: Email mentions "flaky tests"
├─ Confluence: Account plan mentions "release coordination pain"
├─ Web: Platform engineer job posting
└─ LinkedIn: Contact changed jobs

Step 2: Signal Storage (6:00-6:30 AM)
└─ All signals inserted into SQLite with:
   - Account ID (matched by domain/name)
   - Signal type
   - Detected play
   - Confidence score
   - Evidence/context

Step 3: Account Scoring (6:45 AM)
└─ Scoring engine calculates 100-point score:
   - ICP fit: 35 points
   - Trigger strength: 25 points
   - Relationship: 15 points
   - Play clarity: 15 points
   - Technical fit: 10 points

Step 4: Play Classification (6:45 AM)
└─ Play classifier determines primary play:
   - Control_Plane, Release_Orchestration, Smart_Tests, or Feature_Management
   - Based on signal clustering

Step 5: Queue Generation (7:00 AM)
└─ Top 20 accounts selected (score > 40, not contacted in 14 days)

Step 6: Email Draft Generation (7:00-7:05 AM)
└─ For each of top 20 accounts:
   ├─ Call Claude API with:
   │  - Account context
   │  - Contact persona
   │  - Top 5 signals (why now)
   │  - Play value drivers
   │  - CloudBees messaging guidelines
   │
   ├─ Claude generates:
   │  ✉️ Email draft (subject + body)
   │  📞 Call opener
   │  💼 LinkedIn note
   │  ❓ 2 discovery questions
   │
   └─ Save to database + output file

Step 7: Delivery (7:05 AM)
└─ Send formatted queue to your WhatsApp/Telegram
   - Top 5 summary with drafts
   - Link to full file with all 20 accounts
```

### Human Approval Step (7:00 AM - 5:00 PM)

You receive the queue on your phone:
```
1. Review top 20 accounts
2. Read email drafts
3. Edit if needed (via agent or manually)
4. Approve drafts
5. Send emails (manually or via agent)
```

**Agent can help:**
```
@Andy send the email to Acme Corp using draft #1

@Andy rewrite the TechStart email to be more technical

@Andy show me the full draft package for GlobalBank

@Andy send emails to top 5 accounts (requires approval for each)
```

---

## Sending Emails via Agent

The agent can send emails directly using the Gmail tools:

### Option 1: One-by-one with approval

```
You: @Andy send the email to Acme Corp

Agent: Here's what I'll send to jennifer.lee@acmecorp.com:

---
Subject: Scaling your QA team—test suite performance

Hi Jennifer,

Congrats on the SDET posting I saw this week. Growing the quality team
usually means test suites are feeling the strain...
---

Should I send this? (yes/edit/cancel)

You: yes

Agent: ✅ Email sent to Jennifer Lee at Acme Corp.
Logged activity in Salesforce.
Updated queue entry status to "actioned".
```

### Option 2: Batch send with confirmation

```
You: @Andy send emails to top 5 accounts

Agent: I'll send 5 emails. Here's the summary:

1. ✉️ Acme Corp (jennifer.lee@acmecorp.com)
   Subject: "Scaling your QA team—test suite performance"

2. ✉️ TechStart Inc (mchen@techstart.io)
   Subject: "Your CBCI renewal + unified delivery visibility"

3. ✉️ GlobalBank (sarah.johnson@globalbank.com)
   Subject: "RE: Audit evidence collection"

4. ✉️ FastShip LLC (dpark@fastship.com)
   Subject: "Release coordination across services"

5. ✉️ CloudMigrate Co (lwang@cloudmigrate.co)
   Subject: "AWS migration + delivery tooling"

Proceed with sending all 5? (yes/review individually/cancel)

You: yes

Agent:
✅ Sent 5 emails
✅ Logged 5 activities in Salesforce
✅ Updated queue entries to "actioned"

Next steps: Monitor for responses. I'll alert you when replies arrive.
```

### Option 3: Auto-send with your approval rules

Configure the agent to auto-send based on your rules:

**In groups/bdr-automation/CLAUDE.md:**
```markdown
## Auto-send Rules

You may automatically send emails WITHOUT asking for approval when:
- Score > 80
- Existing CBCI customer (renewal)
- Draft confidence is "high"
- I have approved similar drafts in the past

You MUST ask for approval when:
- Score < 70
- Cold prospect (no prior relationship)
- Regulated industry (finance, healthcare, gov)
- Email mentions pricing or commitments
```

Then just say:
```
@Andy process today's queue using auto-send rules
```

---

## NanoClaw Integration

### Agent Group Setup

Create a dedicated NanoClaw group for BDR automation:

```bash
# In NanoClaw, message your agent:
@Andy create a new group called "BDR Automation"
```

This creates:
- `groups/bdr-automation/CLAUDE.md` - Agent memory for BDR context
- `groups/bdr-automation/store/` - Isolated workspace

### Agent Memory Template

**File:** `groups/bdr-automation/CLAUDE.md`

```markdown
# BDR Automation Agent

You are a BDR automation assistant for CloudBees Unify sales.

## Your Role

You help identify, score, and prioritize outreach opportunities by:
1. Monitoring signals from Salesforce, email, Confluence, LinkedIn, and web
2. Scoring accounts on a 0-100 scale
3. Classifying accounts into four plays: Control Plane, Release Orchestration, Smart Tests, Feature Management
4. Generating personalized outreach drafts
5. Delivering daily prioritized queue

## CloudBees Unify Plays

### Control Plane
**When:** Multi-tool delivery, visibility gaps, governance drift, audit pain, AI adoption blocked
**Value:** Single control plane, unified visibility, automated evidence, AI insights

### Release Orchestration
**When:** Multi-team releases, manual approvals, deployment visibility gaps
**Value:** Automated coordination, approval workflows, deployment tracking, evidence trails

### Smart Tests
**When:** Long test suites, flaky tests, CI cost rising, manual triage
**Value:** AI test selection (40-60% faster), flake detection, cost optimization

### Feature Management
**When:** Risky rollouts, rollback pain, homegrown flags, progressive delivery needs
**Value:** Progressive delivery, centralized governance, instant rollback, analytics

## Database Location

SQLite: `/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db`

## Scoring Weights

- ICP fit: 35%
- Trigger strength: 25%
- Relationship: 15%
- Play clarity: 15%
- Technical fit: 10%

## Commands

When user messages you:
- "Show me today's queue" → Query queue_entries for today
- "What signals for [account]?" → Query signals table
- "Score [account]" → Run scoring logic
- "Generate draft for [account]" → Create outreach package
```

---

## Scheduled Task Setup

### LaunchAgents Schedule (all CST)

```
6:00 AM → Salesforce Scanner
6:10 AM → Confluence Scanner
6:20 AM → LinkedIn Sync Adapter
6:30 AM → Web Crawler
6:45 AM → Scoring Engine
7:00 AM → Queue Generator (sends to your messaging app)
7:00 AM → Gmail BDR Scanner (already running!)
```

### Creating LaunchAgents

For each agent, create a plist file in `~/Library/LaunchAgents/`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.nanoclaw.bdr-salesforce-scanner</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/node</string>
    <string>/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/agents/salesforce-scanner.js</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>6</integer>
    <key>Minute</key>
    <integer>0</integer>
  </dict>
  <key>StandardOutPath</key>
  <string>/Users/mmaxwell/Claude/nanoclaw/logs/salesforce-scanner.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/mmaxwell/Claude/nanoclaw/logs/salesforce-scanner-error.log</string>
  <key>WorkingDirectory</key>
  <string>/Users/mmaxwell/Claude/nanoclaw</string>
</dict>
</plist>
```

Load with:
```bash
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-salesforce-scanner.plist
```

---

## Using Claude Code Agents

For complex analysis, trigger Claude Code agents from within the workflow.

### Example: Play Classification Agent

When play clarity is low (<50%), spawn an agent:

```javascript
// In play-classifier.js

async function classifyAmbiguousAccount(account, signals) {
  // Create prompt file for agent
  const promptPath = `/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/temp/classify-${account.id}.txt`;

  await fs.writeFile(promptPath, `
Classify this account into ONE CloudBees Unify play.

Account: ${account.name}
Industry: ${account.industry}
Engineers: ${account.engineerCount}

Recent signals:
${signals.map(s => `- [${s.signalType}] ${s.evidence} (${s.confidence}% confidence)`).join('\n')}

Plays:
1. Control_Plane - Multi-tool delivery, visibility, governance, audit
2. Release_Orchestration - Multi-team releases, approvals, deployment visibility
3. Smart_Tests - Long/flaky tests, CI cost, test triage
4. Feature_Management - Rollout risk, flags, progressive delivery

Respond with:
Play: <name>
Reason: <1 sentence>
Confidence: <0-100>
`, 'utf8');

  // Trigger Claude Code agent (via CLI)
  // This spawns an isolated agent to analyze the account
  const { execSync } = require('child_process');

  const result = execSync(`echo "Read ${promptPath} and respond with classification" | claude --non-interactive`, {
    encoding: 'utf8'
  });

  return parseClassificationResult(result);
}
```

---

## Interaction Patterns

### Morning Routine (7:00 AM)

You receive a WhatsApp/Telegram message from your NanoClaw agent:

```
🎯 Daily BDR Queue - March 27, 2026
═══════════════════════════════════════

20 accounts ready for outreach

TOP 5:
1. Acme Corp (Score: 87)
   Play: Smart_Tests
   Why now: QA Engineer hiring posted 3 days ago

2. TechStart Inc (Score: 82)
   Play: Control_Plane
   Why now: CBCI renewal in 45 days

3. GlobalBank (Score: 78)
   Play: Control_Plane
   Why now: Audit pressure mentioned in email thread

4. FastShip LLC (Score: 74)
   Play: Release_Orchestration
   Why now: Release incident on status page

5. DataFlow Systems (Score: 71)
   Play: Feature_Management
   Why now: AI initiative announced on blog

Full queue with drafts:
file:///Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/queue-2026-03-27.txt
```

### Interactive Commands

Message your NanoClaw agent:

```
@Andy show me details for Acme Corp

@Andy generate a new draft for TechStart Inc focusing on their Jenkins migration

@Andy what signals triggered GlobalBank to show up today?

@Andy rescore DataFlow Systems - they just responded to my email

@Andy remove FastShip from the queue, we contacted them last week
```

---

## Agent Workflow Examples

### Example 1: Salesforce Signal Detection

**Input:** Salesforce API returns renewal opportunity
**Process:**
1. salesforce-scanner.js queries Salesforce
2. Finds renewal within 180 days
3. Upserts account in SQLite
4. Inserts signal with type: `renewal_window`
5. Sets detected_play to `Control_Plane`

**Output:** Signal ready for scoring

---

### Example 2: Gmail Signal Detection (Already Working!)

**Input:** Email arrives mentioning "flaky tests"
**Process:**
1. gmail-bdr-scanner.js scans email (runs at 7 AM)
2. Keyword match: "flaky tests" → signal_type: `quality_pain`
3. Maps to play: `Smart_Tests`
4. Extracts sender domain → finds/creates account
5. Inserts signal into database

**Output:** Signal ready for scoring

---

### Example 3: Daily Queue Generation

**Input:** 7:00 AM trigger
**Process:**
1. queue-generator.js runs
2. Queries accounts with score > 40
3. Sorts by score descending
4. Takes top 20
5. For each account:
   - Get top 5 signals
   - Generate why now
   - Call Claude API for outreach drafts
   - Save to database
6. Format queue message
7. Send to you via NanoClaw WhatsApp/Telegram

**Output:** You receive morning queue + drafts

---

### Example 4: Interactive Agent Research

**Scenario:** Account classification is ambiguous

You message NanoClaw:
```
@Andy analyze Acme Corp and tell me which play fits best
```

Agent response:
```
Let me analyze Acme Corp...

Recent signals:
• Platform engineer hiring (75% confidence)
• Release incident last week (80% confidence)
• Jenkins + GitHub Actions mentioned in blog (60% confidence)

Recommended play: Control_Plane

Reasoning: Multiple signals point to multi-tool complexity and visibility needs.
The platform engineering hire suggests they're building internal DevEx tooling,
and the Jenkins+GHA coexistence creates governance challenges.

Confidence: 85%

Should I generate an outreach draft focusing on unified visibility?
```

---

## Keyword Configuration

**File:** `.claude/skills/add-bdr-automation/config/keywords.json`

```json
{
  "renewal": {
    "type": "renewal_discussion",
    "play": null,
    "confidence": 70
  },
  "jenkins": {
    "type": "tool_mention",
    "play": "Control_Plane",
    "confidence": 60
  },
  "github actions": {
    "type": "tool_mention",
    "play": "Control_Plane",
    "confidence": 60
  },
  "gitlab": {
    "type": "tool_mention",
    "play": "Control_Plane",
    "confidence": 60
  },
  "flaky test": {
    "type": "quality_pain",
    "play": "Smart_Tests",
    "confidence": 80
  },
  "test suite slow": {
    "type": "quality_pain",
    "play": "Smart_Tests",
    "confidence": 80
  },
  "ci cost": {
    "type": "quality_pain",
    "play": "Smart_Tests",
    "confidence": 75
  },
  "release coordination": {
    "type": "process_pain",
    "play": "Release_Orchestration",
    "confidence": 80
  },
  "deployment visibility": {
    "type": "process_pain",
    "play": "Release_Orchestration",
    "confidence": 75
  },
  "manual approval": {
    "type": "process_pain",
    "play": "Release_Orchestration",
    "confidence": 75
  },
  "feature flag": {
    "type": "tool_need",
    "play": "Feature_Management",
    "confidence": 70
  },
  "rollback": {
    "type": "rollout_pain",
    "play": "Feature_Management",
    "confidence": 80
  },
  "progressive delivery": {
    "type": "rollout_pain",
    "play": "Feature_Management",
    "confidence": 75
  },
  "audit": {
    "type": "compliance_pressure",
    "play": "Control_Plane",
    "confidence": 75
  },
  "security review": {
    "type": "security_initiative",
    "play": "Control_Plane",
    "confidence": 70
  },
  "compliance": {
    "type": "compliance_pressure",
    "play": "Control_Plane",
    "confidence": 70
  }
}
```

---

## Scoring Configuration

**File:** `.claude/skills/add-bdr-automation/config/scoring-weights.json`

```json
{
  "weights": {
    "icp_fit": 0.35,
    "trigger_strength": 0.25,
    "relationship": 0.15,
    "play_clarity": 0.15,
    "technical": 0.10
  },
  "icp": {
    "software_company_required": 30,
    "engineer_tiers": [
      { "min": 500, "points": 25 },
      { "min": 100, "points": 20 },
      { "min": 50, "points": 10 }
    ],
    "multi_team_sdlc": 15,
    "regulated": 10,
    "existing_cbci": 20,
    "multiple_ci_tools": 10
  },
  "triggers": {
    "high_value": {
      "types": ["renewal_window", "release_incident", "audit_pressure", "ma_activity", "ai_initiative"],
      "points": 30,
      "recency_boost": 1.2
    },
    "medium_value": {
      "types": ["platform_hiring", "qa_hiring", "devops_hiring"],
      "points": 15,
      "recency_boost": 1.0
    }
  },
  "blockers": {
    "saas_prohibited": 0.3,
    "no_outbound_connectivity": 0.4,
    "contacted_within_14_days": 0.0
  },
  "min_queue_score": 40
}
```

---

## Environment Variables

**Add to:** `/Users/mmaxwell/Claude/nanoclaw/.env`

```bash
# Existing
ANTHROPIC_API_KEY=sk-ant-...

# Salesforce
SALESFORCE_INSTANCE_URL=https://cloudbees.my.salesforce.com
SALESFORCE_ACCESS_TOKEN=00D...  # Or use OAuth refresh token

# Confluence
CONFLUENCE_BASE_URL=https://cloudbees.atlassian.net
CONFLUENCE_API_TOKEN=ATATT...

# LinkedIn (via Salesforce CRM Sync)
# No separate credentials needed - data flows through Salesforce

# Optional: News API for web signals
NEWS_API_KEY=... # Optional, only if you want automated news scanning
```

---

## Benefits of This Approach

### vs. Cloud Architecture

| Aspect | Cloud | NanoClaw Local |
|--------|-------|----------------|
| **Monthly cost** | $1,300+ | $10-30 |
| **Setup time** | 12 weeks | 2-3 weeks |
| **Infrastructure** | AWS/Azure | Your Mac |
| **Maintenance** | DevOps required | Self-contained |
| **Data security** | Cloud storage | Local SQLite |
| **Customization** | Complex | Just modify code |

### Advantages

✅ **Near-zero cost** - Only pay for Claude API tokens
✅ **No cloud infrastructure** - Runs on your Mac
✅ **Already have NanoClaw** - Gmail integration working
✅ **SQLite = zero cost** - File-based database
✅ **LaunchAgent = built-in** - macOS scheduling free
✅ **Full control** - All code local, easily customizable
✅ **Secure** - Data never leaves your machine
✅ **Fast iteration** - Just edit JavaScript files
✅ **Reuse patterns** - Gmail agent is the template

### Trade-offs

⚠️ **Mac must stay powered on** - Or move to a $5/month cloud VM later
⚠️ **Single machine** - Not distributed (fine for BDR workload)
⚠️ **Manual API setup** - Need Salesforce, Confluence tokens
⚠️ **SQLite concurrency** - Fine for BDR use case (low write volume)

---

## Next Steps

### Immediate Actions (This Week)

1. **Create database schema:**
   ```bash
   cd ~/Claude/nanoclaw
   sqlite3 data/bdr-automation.db < .claude/skills/add-bdr-automation/database/schema.sql
   ```

2. **Create BDR automation skill directory:**
   ```bash
   mkdir -p .claude/skills/add-bdr-automation/{agents,lib,config,database,output}
   ```

3. **Set up environment variables:**
   - Add Salesforce credentials to `.env`
   - Add Confluence credentials to `.env`

4. **Create first agent (Salesforce scanner):**
   - Write `salesforce-scanner.js`
   - Test manually: `node .claude/skills/add-bdr-automation/agents/salesforce-scanner.js`
   - Create LaunchAgent when working

5. **Extend Gmail scanner:**
   - Add BDR keyword detection to existing email-digest.js
   - Insert signals into bdr-automation.db

### Week 1 Deliverables

✅ Database schema created and tested
✅ Salesforce scanner working (renewals + CBCI footprint)
✅ Gmail scanner extended for BDR signals
✅ Basic scoring engine (ICP + trigger scoring only)
✅ Manual queue generation (no LLM content yet)

### Week 2 Deliverables

✅ Confluence scanner working
✅ LinkedIn sync adapter (if CRM Sync is enabled)
✅ Web crawler for hiring signals
✅ Full scoring engine (all 5 components)
✅ Play classification logic

### Week 3 Deliverables

✅ LLM-powered content generation
✅ Queue generator sending to NanoClaw
✅ All LaunchAgents scheduled
✅ BDR agent group configured with memory
✅ Interactive commands working

---

## Cost Comparison

### Original Cloud Architecture
- Infrastructure: $750/month
- APIs: $500/month
- LLM: $50/month
- **Total: $1,300/month**

### NanoClaw Local Architecture
- Infrastructure: $0 (your Mac)
- APIs: $0 (most are free tier, Salesforce/Confluence included in license)
- LLM: $10-30/month (only content generation)
- **Total: $10-30/month**

### Savings: **$1,270/month = $15,240/year**

---

## Sample Output

### Daily Queue Message (via WhatsApp/Telegram)

```
🎯 Daily BDR Queue - March 27, 2026
═══════════════════════════════════════

20 accounts ready | Avg score: 68

TOP 5 TODAY:

1. Acme Corp ⭐ 87
   Play: Smart_Tests
   Why: QA hiring + "flaky tests" in eng blog
   Contact: Jennifer Lee (VP Engineering)

   📧 Draft: "Noticed you're hiring QA engineers..."
   📞 Opener: "Jennifer, saw your QA hiring..."
   💼 LinkedIn: "Congrats on team growth..."

2. TechStart Inc ⭐ 82
   Play: Control_Plane
   Why: CBCI renewal in 45 days
   Contact: Mike Chen (DevOps Director)

   📧 Draft: "Your CBCI renewal is coming up..."
   📞 Opener: "Mike, wanted to touch base..."
   💼 LinkedIn: "Looking forward to renewal..."

3. GlobalBank ⭐ 78
   Play: Control_Plane
   Why: "Audit pressure" in internal notes
   Contact: Sarah Johnson (Security Lead)

   📧 Draft: "Compliance teams are asking..."
   📞 Opener: "Sarah, heard audit season..."
   💼 LinkedIn: "Security compliance..."

[Full queue with all 20 accounts + complete drafts]
file:///Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/queue-2026-03-27.txt
```

### Interactive Follow-up

```
You: @Andy show me all signals for Acme Corp

Agent: Acme Corp - Recent signals (last 90 days):

1. ✅ QA Engineer hiring [web, 3d ago, 75% conf]
   Play: Smart_Tests
   Evidence: Job posting for "Senior SDET"

2. ✅ "Flaky tests" mentioned [email, 5d ago, 80% conf]
   Play: Smart_Tests
   Evidence: Email from jennifer.lee@acme.com

3. ✅ GitHub Actions usage [web, 12d ago, 60% conf]
   Play: Control_Plane
   Evidence: Engineering blog post

4. ✅ Platform engineer hiring [web, 18d ago, 75% conf]
   Play: Control_Plane
   Evidence: Job posting for "Platform Engineer"

Score: 87 (ICP:30 + Trigger:25 + Relationship:10 + Clarity:15 + Technical:7)
Primary play: Smart_Tests (80% clarity - 2 of 4 signals)

Want me to generate a custom outreach angle?
```

---

## Building the System

### Option 1: I Build It For You (Recommended)

I can create all the files right now:
- Database schema
- All 8 agent scripts
- Configuration files
- LaunchAgent plists
- NanoClaw group setup
- Documentation

Then you just:
1. Add API credentials to `.env`
2. Load LaunchAgents
3. Start receiving queues

### Option 2: Phased Build with Your Input

Week by week, we build and test each component together.

### Option 3: Clone and Customize Pattern

I create a template you can customize for your specific needs.

---

## Required Credentials

To make this work, you need:

1. **Salesforce** (you likely have this)
   - Instance URL
   - Access token or OAuth credentials
   - Read access to Accounts, Contacts, Opportunities

2. **Confluence** (you likely have this)
   - Base URL (e.g., https://cloudbees.atlassian.net)
   - API token or OAuth credentials
   - Read access to Sales/Customer Success spaces

3. **Gmail** (already configured! ✅)
   - OAuth credentials in `~/.gmail-mcp/`
   - Already working in your setup

4. **Claude API** (you have this ✅)
   - ANTHROPIC_API_KEY in `.env`

5. **LinkedIn Sales Navigator** (optional)
   - CRM Sync enabled (check with your sales ops team)
   - Data flows through Salesforce, no separate API needed

---

## Security & Privacy

### Data Storage
- All data stays on your Mac
- SQLite database in `~/Claude/nanoclaw/data/`
- No cloud storage = no data breach risk

### API Security
- Credentials in `.env` file (gitignored)
- NanoClaw credential proxy handles injection
- No credentials in logs or prompts

### LinkedIn Compliance
- No scraping or automation
- Only consumes CRM Sync data from Salesforce
- All LinkedIn actions remain human-approved

---

## Monitoring

### Check Agent Status

```bash
# View LaunchAgent status
launchctl list | grep nanoclaw

# View logs
tail -f ~/Claude/nanoclaw/logs/salesforce-scanner.log
tail -f ~/Claude/nanoclaw/logs/scoring-engine.log
tail -f ~/Claude/nanoclaw/logs/queue-generator.log

# Check database
sqlite3 ~/Claude/nanoclaw/data/bdr-automation.db "SELECT COUNT(*) FROM signals WHERE date(signal_timestamp) = date('now');"
```

### Via NanoClaw Agent

```
@Andy how many signals did we collect today?

@Andy show me the last 5 errors in the logs

@Andy what's the average account score?
```

---

## Email Draft Automation Summary

### EVERY identified customer gets:
✅ **Personalized email draft** (subject + body, 100-150 words)
✅ **Call opener** (30-second script)
✅ **LinkedIn message** (200 chars)
✅ **2 discovery questions** (play-specific)

### Drafts are created automatically for:
- Top 20 accounts each day (score > 40)
- All accounts with recent high-confidence signals
- Re-engaged accounts (prior closed-lost, job changes)
- Renewal opportunities
- Hiring signal detections

### Customization per account:
- References specific signals (hiring, pain points, blog posts)
- Matches contact persona (VP Eng vs. QA Lead)
- Aligns with play (Control Plane, Smart Tests, etc.)
- Adjusts tone for relationship stage (cold vs. renewal)

### Token cost:
- ~1,000 tokens per account × 20 accounts = 20,000 tokens/day
- ~600K tokens/month = **$5-6/month**

---

## Complete Automation Flow Example

Let me show you the COMPLETE journey from signal detection to email draft:

### Scenario: Acme Corp Detection

**Day 1 - March 24 (3 days ago):**
```
6:30 AM → Web crawler runs
├─ Crawls acmecorp.com/careers
├─ Finds: "Senior SDET - Test Automation" job posting
├─ Matches keyword: "SDET" → signal_type: qa_hiring
├─ Creates account record: "Acme Corp" (domain: acmecorp.com)
└─ Inserts signal:
    - Type: qa_hiring
    - Play: Smart_Tests
    - Confidence: 75%
    - Evidence: "Job posting for Senior SDET"

6:45 AM → Scoring engine runs
├─ Scores Acme Corp
├─ ICP fit: 28/35 (software company, 450 engineers)
├─ Trigger strength: 18/25 (medium trigger, recent)
└─ Total score: 52 → Below threshold (needs more signals)

Result: Not in queue yet (only 1 signal, score too low)
```

**Day 2 - March 25 (2 days ago):**
```
7:00 AM → Gmail scanner runs
├─ Finds email from jennifer.lee@acmecorp.com
├─ Content: "Our flaky tests are blocking merges again..."
├─ Matches keyword: "flaky tests" → signal_type: quality_pain
└─ Inserts signal:
    - Account: Acme Corp (matched by domain)
    - Type: quality_pain
    - Play: Smart_Tests
    - Confidence: 80%
    - Evidence: "Email mentions flaky tests blocking merges"

6:45 AM → Scoring engine runs
├─ Acme Corp now has 2 signals (both Smart_Tests)
├─ ICP fit: 28/35
├─ Trigger strength: 24/25 (HIGH - pain + hiring)
├─ Play clarity: 15/15 (100% - both signals = Smart_Tests)
└─ Total score: 69 → Still below threshold (needs > 70)

Result: Still not in queue (needs one more signal or better ICP data)
```

**Day 3 - March 26 (yesterday):**
```
6:30 AM → Web crawler runs
├─ Crawls acmecorp.com/blog
├─ Finds: "How we use GitHub Actions for CI/CD"
├─ Matches keyword: "github actions" → signal_type: tool_mention
└─ Inserts signal:
    - Type: tool_mention
    - Play: Control_Plane
    - Confidence: 60%

6:45 AM → Scoring engine runs
├─ Acme Corp now has 3 signals
├─ ICP fit: 28/35
├─ Trigger strength: 24/25
├─ Relationship: 5/15 (no prior contact)
├─ Play clarity: 13/15 (2/3 signals = Smart_Tests)
├─ Technical fit: 8/10 (cloud-native, GitHub Actions)
└─ Total score: 78 → Above threshold!

Result: Eligible for queue
```

**Day 4 - March 27 (today):**
```
6:45 AM → Scoring engine runs final scores
└─ Acme Corp: 87 (gained points from signal recency boost)

7:00 AM → Queue generator runs
├─ Ranks all accounts by score
├─ Acme Corp ranks #1 (highest score)
├─
├─ For Acme Corp:
│  ├─ Get top 5 signals (qa_hiring, quality_pain, tool_mention, ...)
│  ├─ Determine "why now": "QA hiring + flaky tests pain"
│  ├─ Identify primary contact: Jennifer Lee (from email)
│  ├─ Determine persona: VP Engineering
│  ├─
│  └─ Call Claude API:
│     ├─ Input: Account context + signals + play + persona
│     ├─ Prompt: Generate pain-focused outreach
│     └─ Output: Email draft + call opener + LinkedIn note + questions
│
├─ Save to database:
│  ├─ Queue entry (rank 1, score 87, play Smart_Tests)
│  └─ Outreach draft (email, call, linkedin, questions)
│
└─ Format queue message with draft

7:05 AM → Send to your phone
└─ WhatsApp/Telegram notification with:
   - Top 5 accounts summary
   - Full email drafts for all 20
   - Link to detailed file

7:05 AM → You receive on your phone
📱 Notification: "🎯 Daily BDR Queue - 20 accounts ready"
   [Tap to view full queue with drafts]
```

**7:30 AM - You review and take action:**
```
You read the draft for Acme Corp on your phone.

You: @Andy send the Acme Corp email

Agent: ✅ Sent email to jennifer.lee@acmecorp.com
       Subject: "Scaling your QA team—test suite performance"
       📝 Logged activity in Salesforce
       ⏰ Set follow-up reminder for 3 days
```

### Result:
**3 days from signal detection → personalized email sent**
**Zero manual research required**
**Draft quality: Human-approved, AI-generated**

---

## What I'll Build For You

If you approve, I'll create:

1. **Database schema** (schema.sql)
2. **8 agent scripts** (JavaScript files)
3. **Database library** (database.js with all SQLite operations)
4. **Scoring library** (scoring.js with all scoring logic)
5. **Configuration files** (keywords.json, scoring-weights.json)
6. **8 LaunchAgent plists** (scheduled execution)
7. **NanoClaw group** (CLAUDE.md with BDR context)
8. **Documentation** (README with setup instructions)

**Timeline:** I can build this in the next hour.
**Cost:** $0 to build, $10-30/month to run.

Ready to proceed?
