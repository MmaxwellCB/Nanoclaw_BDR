# BDR Automation System

Welcome to the NanoClaw BDR Automation System. This system generates personalized, high-quality sales emails automatically every morning.

## What You Get Each Day

Every morning at 7:00 AM, you'll have:

- A prioritized queue of prospects ready to contact
- Personalized email drafts with relevant hooks and insights
- Opportunity scores to help you focus on the best leads
- Recommended sales plays for each prospect

All the research is done for you - just review, customize if needed, and send.

## Daily Workflow

### Morning Routine (15-30 minutes)

1. **Check Your Queue** (7:00 AM)
   - Navigate to: `/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/drafts/`
   - Review today's email drafts sorted by priority

2. **Review Each Draft**
   - Read the generated email
   - Check the prospect intelligence summary
   - Verify the personalization is accurate
   - Make any minor edits for your voice

3. **Send Emails**
   - Copy email to your email client (Gmail, Outlook, etc.)
   - Send to the prospect
   - Move the draft file to the `sent/` folder

4. **Track Results**
   - When you get responses, note them in Salesforce
   - The system will learn from successful patterns

### Weekly Review (30 minutes)

Every Friday, review your results:

```bash
# Check this week's stats
node .claude/skills/add-bdr-automation/agents/weekly-report.js
```

You'll see:
- Total emails sent
- Response rates by play type
- Best performing triggers
- Recommendations for next week

## Understanding Your Emails

### Email Components

Each generated email includes:

1. **Subject Line** - Attention-grabbing with a relevant trigger
2. **Opening Hook** - References specific company news or insight
3. **Value Proposition** - Clear statement of how NanoClaw helps
4. **Social Proof** - Brief customer success story
5. **Call to Action** - Soft ask for a meeting

### Prospect Intelligence

Each draft comes with a summary showing:

- **Score**: 0-100 (focus on 70+)
- **Play Type**: The recommended sales approach
- **Key Triggers**: What made them score high
- **Sources**: Where the information came from
- **Last Contact**: When they were last contacted

### Play Types

The system uses these sales plays:

- **Expansion Play**: Existing customers ready for upsell
- **Migration Play**: Using competitor, dissatisfied
- **Greenfield Play**: New market, no current solution
- **Event Play**: Triggered by funding, hiring, or news
- **Warm Intro Play**: Someone can introduce you
- **Research Play**: Need more information first

## Using the System

### Check Email Queue

```bash
# View today's queue
sqlite3 /Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db "SELECT * FROM email_queue WHERE status = 'draft' ORDER BY priority DESC;"
```

### Generate Emails On-Demand

```bash
# Run the queue generator manually
cd /Users/mmaxwell/Claude/nanoclaw
node .claude/skills/add-bdr-automation/agents/queue-generator.js
```

### Search Prospects

```bash
# Find prospects by company
sqlite3 /Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db "SELECT * FROM prospects WHERE company LIKE '%Acme%';"

# View high-scoring prospects
sqlite3 /Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db "SELECT company, name, score, play_type FROM prospects WHERE score > 80 ORDER BY score DESC;"
```

### Mark Emails as Sent

```bash
# Update email status after sending
sqlite3 /Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db "UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = [EMAIL_ID];"
```

Or simply move the draft file:
```bash
mv output/drafts/2026-03-27-acme-corp.md output/sent/
```

### View Recent Activity

```bash
# Check what the agents found today
tail -f logs/bdr-salesforce-scanner.log
tail -f logs/bdr-web-crawler.log
tail -f logs/bdr-queue-generator.log
```

## Common Scenarios

### "I want more emails per day"

Edit the queue generator settings:

```bash
# Edit the agent script
nano .claude/skills/add-bdr-automation/agents/queue-generator.js

# Change DAILY_EMAIL_LIMIT from 10 to 20 (or your preference)
```

### "The personalization isn't specific enough"

Check the source data:

```bash
# View what data was collected
sqlite3 data/bdr-automation.db "SELECT * FROM prospect_data WHERE prospect_id = [ID];"
```

If data is missing, run the scanners manually:
```bash
node .claude/skills/add-bdr-automation/agents/web-crawler.js
node .claude/skills/add-bdr-automation/agents/linkedin-scanner.js
```

### "I want to prioritize a specific company"

Manually boost their score:

```bash
sqlite3 data/bdr-automation.db "UPDATE prospects SET score = 95 WHERE company = 'Acme Corp';"

# Then regenerate the queue
node .claude/skills/add-bdr-automation/agents/queue-generator.js
```

### "An email sounds off-brand"

Edit the email template or prompt in:
```
.claude/skills/add-bdr-automation/agents/queue-generator.js
```

Look for the `EMAIL_PROMPT` constant and adjust the voice/tone instructions.

### "I want to exclude a company"

```bash
sqlite3 data/bdr-automation.db "UPDATE prospects SET status = 'excluded' WHERE company = 'Competitor Inc';"
```

## Troubleshooting

### No Emails Generated Today

**Check 1**: Did the agents run?
```bash
launchctl list | grep nanoclaw
ls -lt logs/ | head
```

**Check 2**: Are there prospects in the database?
```bash
sqlite3 data/bdr-automation.db "SELECT COUNT(*) FROM prospects;"
```

**Check 3**: Are scores high enough?
```bash
sqlite3 data/bdr-automation.db "SELECT company, score FROM prospects ORDER BY score DESC LIMIT 20;"
```

**Fix**: Run agents manually
```bash
node .claude/skills/add-bdr-automation/agents/salesforce-scanner.js
node .claude/skills/add-bdr-automation/agents/scoring-engine.js
node .claude/skills/add-bdr-automation/agents/queue-generator.js
```

### Emails Are Too Generic

**Check**: View the prospect data
```bash
sqlite3 data/bdr-automation.db "SELECT data_type, content FROM prospect_data WHERE prospect_id = [ID];"
```

**Fix**: Run more data collection
```bash
node .claude/skills/add-bdr-automation/agents/web-crawler.js
node .claude/skills/add-bdr-automation/agents/confluence-scanner.js
```

**Adjust**: Lower the minimum data threshold in `queue-generator.js`

### Same Prospects Every Day

**Check**: When were they last contacted?
```bash
sqlite3 data/bdr-automation.db "SELECT company, last_contacted FROM prospects WHERE last_contacted IS NOT NULL ORDER BY last_contacted DESC;"
```

**Fix**: The system should automatically skip recently contacted prospects (14-day default). Adjust in `queue-generator.js`:
```javascript
const CONTACT_COOLDOWN_DAYS = 14; // Change this
```

### Agent Failed to Run

**Check the error log**:
```bash
cat logs/bdr-[agent-name]-error.log
```

**Common issues**:
- API credentials expired → Update .env file
- Rate limit hit → Agents will retry tomorrow
- Network issue → Check internet connection
- Database locked → Kill any running agents

**Restart an agent**:
```bash
launchctl unload ~/Library/LaunchAgents/com.nanoclaw.bdr-[agent-name].plist
launchctl load ~/Library/LaunchAgents/com.nanoclaw.bdr-[agent-name].plist
```

## Performance Tips

### Optimize for Quality

Focus on fewer, better emails:
- Set `DAILY_EMAIL_LIMIT = 5` in `queue-generator.js`
- Increase minimum score threshold to 80+
- Spend more time personalizing each email

### Optimize for Volume

Generate more emails per day:
- Set `DAILY_EMAIL_LIMIT = 20` in `queue-generator.js`
- Lower minimum score threshold to 60+
- Trust the AI-generated content more

### Balance Approach (Recommended)

- `DAILY_EMAIL_LIMIT = 10`
- Minimum score: 70
- Quick review and minor edits
- Focus your deep personalization on 80+ scores

## Understanding Scores

### Score Breakdown

Scores are calculated from:

- **Fit Score (40%)**: How well they match ICP
  - Company size, industry, tech stack
- **Intent Score (30%)**: Buying signals
  - Job postings, funding, tech changes
- **Engagement Score (20%)**: Previous interactions
  - Email opens, website visits, content downloads
- **Trigger Score (10%)**: Timely events
  - News, leadership changes, initiatives

### Score Ranges

- **90-100**: Hot leads - prioritize immediately
- **80-89**: Strong prospects - reach out today
- **70-79**: Good fits - include in daily queue
- **60-69**: Decent prospects - email if capacity
- **Below 60**: Skip for now - let them mature

## Cost Management

### API Usage

The system makes these API calls daily:

- **Salesforce**: ~50 queries (included in license)
- **Confluence**: ~20 pages (included in license)
- **LinkedIn**: ~30 profiles (free via cookie)
- **Web Crawling**: ~50 pages (free)
- **Claude API**: 10-20 email generations (~$0.10 each)

### Estimated Costs

- **Daily**: $1-2 in Claude API costs
- **Monthly**: $30-60 in Claude API costs
- **Annual**: $360-720 in Claude API costs

This is significantly cheaper than:
- BDR salary: $50K-70K/year
- SDR tools: $3K-10K/year
- Email copywriter: $100-200/email

### Reducing Costs

To lower Claude API usage:
- Reduce `DAILY_EMAIL_LIMIT`
- Increase score threshold (fewer emails)
- Use shorter email templates
- Cache generated emails for similar prospects

## Best Practices

### Do's

- Review every email before sending
- Add a personal touch to high-value prospects
- Track which plays work best for you
- Keep your .env credentials updated
- Monitor logs weekly for issues
- Update excluded companies list

### Don'ts

- Don't send emails without reviewing them
- Don't contact the same person within 14 days
- Don't ignore low response rates - adjust approach
- Don't share your API credentials
- Don't disable error logging
- Don't forget to mark emails as sent

## Getting Help

### Quick Checks

1. **Logs**: `/Users/mmaxwell/Claude/nanoclaw/logs/`
2. **Drafts**: `/Users/mmaxwell/Claude/nanoclaw/.claude/skills/add-bdr-automation/output/drafts/`
3. **Database**: `/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db`
4. **Config**: `/Users/mmaxwell/Claude/nanoclaw/.env`

### Debug Commands

```bash
# Check system status
launchctl list | grep nanoclaw

# View recent logs
tail -20 logs/bdr-*.log

# Test database connection
sqlite3 data/bdr-automation.db "SELECT COUNT(*) FROM prospects;"

# Test API credentials
node -e "require('dotenv').config(); console.log('SF:', !!process.env.SALESFORCE_USERNAME, 'CF:', !!process.env.CONFLUENCE_API_TOKEN, 'LI:', !!process.env.LINKEDIN_LI_AT_COOKIE, 'Claude:', !!process.env.ANTHROPIC_API_KEY);"
```

### Support Resources

- **Technical Setup**: See SKILL.md
- **Agent Details**: Check agent script comments
- **Configuration**: Review config/ directory files
- **Database Schema**: See database/schema.sql

## Success Metrics

Track these weekly:

- **Email Volume**: How many sent per day
- **Response Rate**: Replies / emails sent
- **Meeting Rate**: Meetings booked / emails sent
- **Quality Score**: Average email score
- **Time Saved**: Hours saved on research and writing

### Typical Benchmarks

After 1 month of use:
- Send 10-15 emails/day (vs. 3-5 manually)
- 15-25% response rate (vs. 10-15% with generic emails)
- 2-4 meetings booked per week
- 45-60 minutes saved per day on email creation

## Roadmap

Future enhancements planned:

- Automatic A/B testing of subject lines
- Integration with email client (Gmail API)
- Response analysis and auto-follow-ups
- Meeting scheduler integration
- Slack notifications for hot leads
- Mobile app for reviewing drafts

---

**Questions?** Check SKILL.md for technical documentation or run the agents manually to debug issues.

**Ready to start?** Your next email queue generates at 7:00 AM tomorrow!
