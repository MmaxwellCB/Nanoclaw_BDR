# Quick Start Guide - NanoClaw BDR Automation

Get up and running in 15 minutes!

---

## Prerequisites Check

Before starting, make sure you have:

- [ ] macOS computer
- [ ] Node.js 20+ installed (`node --version`)
- [ ] NanoClaw installed at `~/Claude/nanoclaw`
- [ ] Claude API key
- [ ] Salesforce API access
- [ ] Confluence API access

---

## Installation (5 minutes)

### Step 1: Clone into NanoClaw

```bash
cd ~/Claude/nanoclaw/.claude/skills
git clone https://github.com/MmaxwellCB/Nanoclaw_BDR.git add-bdr-automation
cd add-bdr-automation
```

### Step 2: Run Installer

```bash
chmod +x install.sh
./install.sh
```

This will:
- ✅ Install npm dependencies
- ✅ Create SQLite database
- ✅ Load LaunchAgents
- ✅ Set up directory structure

### Step 3: Add Credentials

```bash
cd ~/Claude/nanoclaw
vim .env
```

Copy from `.env.example` and fill in:
```bash
ANTHROPIC_API_KEY=sk-ant-your-key
SALESFORCE_INSTANCE_URL=https://cloudbees.my.salesforce.com
SALESFORCE_ACCESS_TOKEN=your-token
CONFLUENCE_BASE_URL=https://cloudbees.atlassian.net
CONFLUENCE_API_TOKEN=your-token
CONFLUENCE_EMAIL=your@email.com
```

---

## Testing (5 minutes)

### Test Each Agent Individually

```bash
cd ~/Claude/nanoclaw/.claude/skills/add-bdr-automation

# Test Salesforce scanner
node agents/salesforce-scanner.js
# Should show: ✓ Renewal signal: [Company]

# Test Gmail scanner (reuses existing Gmail setup)
node agents/gmail-bdr-scanner.js
# Should show: ✓ Signal detected: [keyword]

# Test scoring
node agents/scoring-engine.js
# Should show: ✓ [Company]: 72.50

# Test queue generation (creates email drafts!)
node agents/queue-generator.js
# Should show: 📧 [1/20] Processing [Company]...
```

### Check Database

```bash
sqlite3 ~/Claude/nanoclaw/data/bdr-automation.db

# Check signals collected
SELECT COUNT(*) FROM signals;

# Check accounts scored
SELECT name, current_score FROM accounts ORDER BY current_score DESC LIMIT 5;

# Check email drafts generated
SELECT subject_line FROM outreach_drafts LIMIT 5;

# Exit sqlite3
.quit
```

### View Output

```bash
cat ~/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/queue-$(date +%Y-%m-%d).txt
```

---

## Going Live (5 minutes)

### Verify LaunchAgents Loaded

```bash
launchctl list | grep bdr

# Should show 7 agents:
# - com.nanoclaw.bdr-salesforce-scanner
# - com.nanoclaw.bdr-confluence-scanner
# - com.nanoclaw.bdr-linkedin-scanner
# - com.nanoclaw.bdr-web-crawler
# - com.nanoclaw.bdr-scoring-engine
# - com.nanoclaw.bdr-play-classifier
# - com.nanoclaw.bdr-queue-generator
```

### Check Schedule

Agents will run:
- 6:00 AM - Salesforce scanner
- 6:10 AM - Confluence scanner
- 6:20 AM - LinkedIn scanner
- 6:30 AM - Web crawler
- 6:45 AM - Scoring engine + play classifier
- 7:00 AM - Queue generator (sends to your phone)

### Configure NanoClaw Messaging

Make sure NanoClaw is sending to your phone:

```bash
# Check NanoClaw is running
cd ~/Claude/nanoclaw
npm start

# Or check LaunchAgent
launchctl list | grep nanoclaw
```

Make sure you have WhatsApp or Telegram configured in NanoClaw!

---

## Tomorrow Morning (Automatic)

### 7:00 AM - You Receive Queue

Your phone will show:
```
🎯 Daily BDR Queue - 20 accounts ready

1. Acme Corp (87) - Smart Tests
   📧 "QA team scaling—test suite performance"
   Why: QA hiring + flaky tests email

2. TechStart Inc (82) - Control Plane
   📧 "Your CBCI renewal + unified visibility"
   Why: Renewal in 45 days

[Full queue link]
```

### Review Drafts

On your computer:
```bash
cat ~/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/queue-$(date +%Y-%m-%d).txt
```

Or via NanoClaw agent:
```
@Andy show me today's queue
@Andy show the email draft for Acme Corp
```

### Send Emails

Via agent:
```
@Andy send the email to Acme Corp
```

Or manually:
1. Copy draft from queue file
2. Paste into Gmail
3. Edit if needed
4. Send
5. Mark as contacted: `@Andy mark Acme Corp as contacted`

---

## Next Steps

### Week 1 Goals
- [ ] Send 10-15 emails using drafts
- [ ] Track which drafts you edit vs. send as-is
- [ ] Book 2-3 meetings

### Optimization
- [ ] Tune scoring weights if queue quality is off
- [ ] Add custom keywords to `config/keywords.json`
- [ ] Adjust email template in `agents/queue-generator.js`

### Monitoring
```bash
# Check logs daily
tail -f ~/Claude/nanoclaw/logs/bdr-*.log

# Check database growth
sqlite3 ~/Claude/nanoclaw/data/bdr-automation.db "SELECT COUNT(*) FROM accounts;"

# Check draft quality
sqlite3 ~/Claude/nanoclaw/data/bdr-automation.db "SELECT subject_line FROM outreach_drafts WHERE date(generated_at) = date('now');"
```

---

## Common Issues

### No queue generated
```bash
# Check if agents ran
launchctl list | grep bdr

# Check logs
tail ~/Claude/nanoclaw/logs/bdr-queue-generator.log
```

### Agents not loaded
```bash
cd ~/Library/LaunchAgents
launchctl load com.nanoclaw.bdr-*.plist
```

### Database errors
```bash
# Recreate database
cd ~/Claude/nanoclaw
rm data/bdr-automation.db
sqlite3 data/bdr-automation.db < .claude/skills/add-bdr-automation/database/schema.sql
```

### API errors
Check `.env` credentials are correct:
```bash
cat ~/Claude/nanoclaw/.env | grep SALESFORCE
cat ~/Claude/nanoclaw/.env | grep CONFLUENCE
```

---

## Agent Commands Reference

### Queue & Drafts
```
@Andy show me today's queue
@Andy show the email draft for [Company]
@Andy rewrite the [Company] email to be more technical
```

### Sending
```
@Andy send the email to [Company]
@Andy send emails to top 5 accounts
```

### Research
```
@Andy what signals triggered [Company]?
@Andy why is [Company]'s score so high?
@Andy show me all Smart Tests opportunities
```

### System Health
```
@Andy how many signals did we collect today?
@Andy are all scheduled agents running?
@Andy show me errors from today's run
```

---

## Success Metrics

Track these weekly:

- **Signals collected** - Should increase over time
- **Accounts in database** - Target: 200+ by week 4
- **Draft acceptance rate** - Target: 70%+ (sent without edits)
- **Emails sent** - Target: 10-15 per day by week 2
- **Meetings booked** - Target: 5+ per week by week 4
- **Token costs** - Should stay under $30/month

---

## Getting Help

1. **Documentation:**
   - [Installation Guide](docs/INSTALLATION.md)
   - [User Guide](docs/USER_GUIDE.md)
   - [Architecture](docs/ARCHITECTURE.md)

2. **Ask the Agent:**
   ```
   @Andy help with BDR automation setup
   @Andy troubleshoot [issue]
   ```

3. **GitHub Issues:**
   - Open issue at: https://github.com/MmaxwellCB/Nanoclaw_BDR/issues

---

## What to Expect

### Day 1 (Setup)
- Install and configure system
- Test agents manually
- Verify database creation

### Day 2 (First Queue)
- Wake up to queue on phone
- Review 20 email drafts
- Send 2-3 test emails

### Week 1 (Learning)
- Adjust to morning workflow
- Tune draft quality
- Track what works

### Week 2-4 (Scaling)
- 10-15 emails per day
- 5+ meetings per week
- System runs smoothly

### Month 2+ (Optimized)
- Minimal manual intervention
- High draft acceptance rate
- Consistent pipeline generation

---

## Tips for Success

1. **Review drafts every morning** - Don't skip the queue review
2. **Track edits** - Note which drafts you edit and why
3. **Update keywords** - Add new patterns as you discover them
4. **Monitor signals** - Make sure all sources are collecting data
5. **Tune scoring** - Adjust weights based on what converts
6. **Keep credentials fresh** - Rotate tokens regularly
7. **Check logs weekly** - Catch errors early
8. **Celebrate wins** - Track meetings booked from the system!

---

**Ready to start booking more meetings?**

Run `./install.sh` and see you tomorrow at 7 AM! 🚀
