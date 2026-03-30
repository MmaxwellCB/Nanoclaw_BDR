# NanoClaw BDR Automation

**Automated customer identification and personalized email draft generation for CloudBees Unify sales**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-macOS-blue)](https://www.apple.com/macos/)

---

## 🎯 What It Does

This system automatically:
- 📊 **Scans** Salesforce, Gmail, Confluence, LinkedIn, and web sources for customer signals
- 🎯 **Scores** accounts (0-100) using weighted ICP and trigger criteria
- 🏷️ **Classifies** accounts into 4 CloudBees Unify plays (Control Plane, Release Orchestration, Smart Tests, Feature Management)
- ✉️ **Generates personalized email drafts** for every qualified account using Claude AI
- 📱 **Delivers** a prioritized queue to your phone every morning at 7 AM

### Daily Output Example

Every morning you receive:

```
🎯 Daily BDR Queue - 20 accounts ready

1. Acme Corp (Score: 87) - Smart Tests
   📧 Email: "QA team scaling—test suite performance"
   📞 Call: "Saw you're hiring QA engineers..."
   💼 LinkedIn: "Noticed team growth..."
   Why now: QA hiring + flaky tests email 3d ago

2. TechStart Inc (Score: 82) - Control Plane
   📧 Email: "Your CBCI renewal + unified visibility"
   ...
```

Each account includes:
- ✅ Personalized email draft (subject + body)
- ✅ Call opener script
- ✅ LinkedIn message
- ✅ 2 discovery questions
- ✅ Score breakdown and "why now" trigger

---

## 💰 Cost

**Monthly: $10-30** (Claude API tokens only)

- ✅ No cloud servers (runs on your Mac)
- ✅ No database hosting (SQLite)
- ✅ No message queues
- ✅ No infrastructure costs

**vs. $1,300/month for cloud-based solution**

**Savings: $15,240/year**

---

## 📋 Features

### Signal Collection (6:00-6:30 AM)
- **Salesforce Scanner** - Renewals, CBCI footprint, closed-lost opportunities
- **Gmail Scanner** - Keyword detection in emails (flaky tests, audit, jenkins, etc.)
- **Confluence Scanner** - Account plans, champion maps, implementation notes
- **LinkedIn Scanner** - Job changes, title changes, promotions (via CRM Sync)
- **Web Crawler** - Hiring signals, blog posts, cloud migrations, AI initiatives

### Scoring & Classification (6:45 AM)
- **ICP Fit (35%)** - Software company, team size, CBCI footprint, multi-tool usage
- **Trigger Strength (25%)** - Renewals, incidents, hiring, audit pressure
- **Relationship (15%)** - Existing customer, prior opportunity, engaged contacts
- **Play Clarity (15%)** - Signal consistency pointing to one play
- **Technical Fit (10%)** - SaaS willing, outbound connectivity, cloud-native

### Email Draft Generation (7:00 AM)
- **Personalized content** using Claude Sonnet 4.6
- **References specific signals** (job postings, blog titles, renewal dates)
- **Matches contact persona** (VP Engineering vs. QA Lead messaging)
- **Aligns with play** (Control Plane vs. Smart Tests value props)
- **Professional tone** (consultative, not salesy)

---

## 🚀 Quick Start

### Prerequisites

- macOS (for LaunchAgent scheduling)
- Node.js 20+
- [NanoClaw](https://github.com/qwibitai/nanoclaw) installed
- Claude API key
- API access to: Salesforce, Confluence, Gmail (OAuth)

### Installation

**1. Clone this repo:**
```bash
cd ~/Claude/nanoclaw/.claude/skills
git clone https://github.com/MmaxwellCB/Nanoclaw_BDR.git add-bdr-automation
cd add-bdr-automation
```

**2. Run the installer:**
```bash
chmod +x install.sh
./install.sh
```

The installer will:
- ✅ Check prerequisites
- ✅ Install npm dependencies (better-sqlite3, @anthropic-ai/sdk, cheerio)
- ✅ Create SQLite database
- ✅ Load LaunchAgents for daily automation
- ✅ Show next steps

**3. Add API credentials:**
```bash
cd ~/Claude/nanoclaw
vim .env
```

Add:
```bash
# Salesforce
SALESFORCE_INSTANCE_URL=https://cloudbees.my.salesforce.com
SALESFORCE_ACCESS_TOKEN=your_token_here

# Confluence
CONFLUENCE_BASE_URL=https://cloudbees.atlassian.net
CONFLUENCE_API_TOKEN=your_token_here
CONFLUENCE_EMAIL=your_email@cloudbees.com

# Claude API (you likely already have this)
ANTHROPIC_API_KEY=sk-ant-...
```

**4. Test agents manually:**
```bash
node agents/salesforce-scanner.js
node agents/gmail-bdr-scanner.js
node agents/scoring-engine.js
node agents/queue-generator.js
```

**5. Tomorrow at 7:00 AM:**
- Queue arrives on your phone via NanoClaw
- 20 email drafts ready to review and send!

---

## 📖 Documentation

- **[Installation Guide](docs/INSTALLATION.md)** - Detailed setup instructions
- **[User Guide](docs/USER_GUIDE.md)** - Daily workflow and usage
- **[Architecture](docs/ARCHITECTURE.md)** - Complete technical design
- **[Agent Instructions](docs/AGENT_INSTRUCTIONS.md)** - NanoClaw agent memory
- **[Build Summary](docs/BUILD_SUMMARY.md)** - What was built and why

---

## 📁 Repository Structure

```
Nanoclaw_BDR/
├── agents/                    # 8 agent scripts
│   ├── salesforce-scanner.js  # Scans Salesforce for signals
│   ├── gmail-bdr-scanner.js   # Scans email for keywords
│   ├── confluence-scanner.js  # Scans internal notes
│   ├── linkedin-scanner.js    # Detects job changes
│   ├── web-crawler.js         # Crawls company websites
│   ├── scoring-engine.js      # Scores all accounts
│   ├── play-classifier.js     # Classifies into plays
│   └── queue-generator.js     # Generates email drafts
│
├── lib/                       # Core libraries
│   ├── database.js            # SQLite operations
│   ├── scoring.js             # Scoring algorithms
│   └── keywords.js            # Keyword loading
│
├── config/                    # Configuration files
│   ├── keywords.json          # BDR keywords → signal mappings
│   └── scoring-weights.json   # Scoring weights & criteria
│
├── database/
│   └── schema.sql             # Database schema (5 tables)
│
├── launchagents/              # macOS schedulers
│   └── com.nanoclaw.bdr-*.plist  # 7 LaunchAgent plists
│
├── docs/                      # Documentation
│   ├── INSTALLATION.md
│   ├── USER_GUIDE.md
│   ├── ARCHITECTURE.md
│   ├── AGENT_INSTRUCTIONS.md
│   └── BUILD_SUMMARY.md
│
├── examples/                  # Example outputs
│   └── bdr-queue-example.txt  # Sample daily queue
│
├── install.sh                 # Automated installer
├── package.json               # Node.js dependencies
├── .env.example               # Environment template
└── README.md                  # This file
```

---

## 🔧 How It Works

### Daily Automation Flow

```
6:00 AM → Salesforce Scanner      (renewals, CBCI, closed-lost)
6:10 AM → Confluence Scanner      (account plans, notes)
6:20 AM → LinkedIn Scanner        (job changes, promotions)
6:30 AM → Web Crawler             (hiring, blogs, news)
6:45 AM → Scoring Engine          (calculate scores 0-100)
6:45 AM → Play Classifier         (assign to plays)
7:00 AM → Queue Generator         (create email drafts)
7:05 AM → Notification to Phone   (via NanoClaw WhatsApp/Telegram)
```

### Database Schema

**5 Tables:**

1. **accounts** - Account data, ICP fields, current score, primary play
2. **contacts** - Contact info, persona, engagement score
3. **signals** - Detected signals with source, type, confidence, evidence
4. **outreach_drafts** - Email drafts, call openers, LinkedIn notes, discovery questions
5. **queue_entries** - Daily queue with rank, score, play, why_now

---

## 📧 Email Draft Quality

Every email draft is:

✅ **Personalized** - References specific signal (hiring, blog post, renewal date)
✅ **Context-aware** - Matches contact persona (exec vs. IC language)
✅ **Play-aligned** - Focused on one play's value proposition
✅ **Pain-first** - Leads with their problem, not CloudBees product
✅ **Concise** - 100-150 words, scannable
✅ **Professional** - Consultative tone, not salesy

### Example Draft

```
TO: jennifer.lee@acmecorp.com
SUBJECT: QA team scaling—test suite performance

Hi Jennifer,

Congrats on the SDET posting I saw this week. Growing the quality
team usually means test suites are feeling the strain.

Most teams at 400-500 engineers hit a wall where test runtimes block
merges. CloudBees Smart Tests uses AI to cut execution time by 40-60%
while keeping full coverage.

Worth a 15-minute call to see if this fits your scaling plans?

Best,
[Your name]
```

---

## 🎓 CloudBees Unify - Four Plays

### 1. Control Plane
**For:** Multi-tool delivery complexity, visibility gaps, governance challenges, audit pressure
**Value:** Single control plane across Jenkins, GitHub Actions, GitLab, etc.

### 2. Release Orchestration
**For:** Multi-team releases, manual approvals, deployment visibility issues
**Value:** Automated coordination, workflow approvals, deployment tracking

### 3. Smart Tests
**For:** Long test suites, flaky tests, rising CI costs, manual test triage
**Value:** AI test selection (40-60% faster), flake detection, cost optimization

### 4. Feature Management
**For:** Risky rollouts, rollback pain, homegrown flags, progressive delivery needs
**Value:** Kill switches, centralized governance, instant rollback, analytics

---

## 💬 Using with NanoClaw Agent

Once installed, interact via NanoClaw:

### Queue Management
```
@Andy show me today's queue
@Andy show details for Acme Corp
@Andy why did GlobalBank show up today?
```

### Email Drafts
```
@Andy show the email draft for Acme Corp
@Andy rewrite the TechStart email to be more technical
@Andy make the GlobalBank email shorter
```

### Sending Emails
```
@Andy send the email to Acme Corp
@Andy send emails to top 5 accounts
```

### Research
```
@Andy what signals triggered Acme Corp?
@Andy show me all Smart Tests opportunities
@Andy find accounts with renewal signals
```

### System Health
```
@Andy show me errors from today's run
@Andy how many signals did we collect today?
@Andy are all scheduled agents running?
```

---

## 📊 Expected Results

### Week 1 (After Setup)
- 50-100 accounts in database
- 100-200 signals collected
- Daily queue generating successfully
- 20 email drafts per day

### Week 2-4 (Ramp Up)
- 200+ accounts in database
- All signal sources working
- 10-15 emails sent per day
- Draft acceptance rate > 70%
- 2-5 meetings booked per week

### Month 2+ (Steady State)
- 500+ accounts in database
- 15-20 emails sent per day
- 5-10 meetings booked per week
- Pipeline contribution measurable
- System running without manual intervention

---

## 🔍 Monitoring & Logs

### Check Agent Status
```bash
# View LaunchAgent status
launchctl list | grep bdr

# View logs
tail -f ~/Claude/nanoclaw/logs/bdr-salesforce-scanner.log
tail -f ~/Claude/nanoclaw/logs/bdr-queue-generator.log
```

### Check Database
```bash
sqlite3 ~/Claude/nanoclaw/data/bdr-automation.db

# View signals collected today
SELECT COUNT(*) FROM signals WHERE date(processed_at) = date('now');

# View top scored accounts
SELECT name, current_score, primary_play FROM accounts
WHERE current_score > 40
ORDER BY current_score DESC LIMIT 10;

# View email drafts generated today
SELECT subject_line FROM outreach_drafts WHERE date(generated_at) = date('now');
```

---

## 🚨 Troubleshooting

### No queue generated
```bash
# Check if agents ran
launchctl list | grep bdr

# Check for errors
tail -f ~/Claude/nanoclaw/logs/bdr-*.log

# Run queue generator manually
node agents/queue-generator.js
```

### Poor draft quality
- Check that signals have evidence (not empty)
- Verify account data is complete (industry, size)
- Review queue-generator.js prompt template

### Agents not running
```bash
# Reload LaunchAgents
cd ~/Library/LaunchAgents
launchctl unload com.nanoclaw.bdr-*.plist
launchctl load com.nanoclaw.bdr-*.plist
```

---

## 🛠️ Configuration

### Scoring Weights

Edit `config/scoring-weights.json`:
```json
{
  "weights": {
    "icp_fit": 0.35,
    "trigger_strength": 0.25,
    "relationship": 0.15,
    "play_clarity": 0.15,
    "technical": 0.10
  }
}
```

### Keywords

Edit `config/keywords.json`:
```json
{
  "flaky test": {
    "type": "quality_pain",
    "play": "Smart_Tests",
    "confidence": 80
  }
}
```

Add your own keywords and signal mappings!

---

## 🤝 Contributing

This is a personal automation tool built for CloudBees BDRs. If you're adapting it for your own use:

1. Fork the repository
2. Customize for your products/plays
3. Update keywords and scoring criteria
4. Modify email templates in queue-generator.js
5. Share improvements via PR!

---

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details

---

## 🙏 Credits

- Built with [NanoClaw](https://github.com/qwibitai/nanoclaw) - AI assistant framework
- Powered by [Claude Sonnet 4.6](https://www.anthropic.com/claude) - Email draft generation
- Designed for [CloudBees Unify](https://www.cloudbees.com/products/unify) sales

---

## 📞 Support

For issues or questions:
1. Check [docs/INSTALLATION.md](docs/INSTALLATION.md) for setup help
2. Check [docs/USER_GUIDE.md](docs/USER_GUIDE.md) for usage questions
3. Open an issue on GitHub
4. Ask the NanoClaw agent: `@Andy help with BDR automation`

---

## 🎉 What You'll Get

**Before:**
- 2+ hours/day researching accounts manually
- Generic outreach that doesn't convert
- Missed opportunities (renewal windows, hiring signals)
- Inconsistent messaging

**After:**
- Wake up to 20 personalized email drafts
- Research done automatically (signals, scoring, classification)
- Never miss a renewal or hiring signal
- Consistent, high-quality messaging aligned with plays
- 10-15 emails sent per day
- 5-10 meetings booked per week

---

**Built with ❤️ for CloudBees BDRs**

**Questions?** Open an issue or ask `@Andy` in NanoClaw!
