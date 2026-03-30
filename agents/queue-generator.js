#!/usr/bin/env node

import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import Anthropic from '@anthropic-ai/sdk';
import Database from '../lib/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from project root
config({ path: join(__dirname, '../../../..', '.env') });

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

if (!ANTHROPIC_API_KEY) {
  console.error('Missing ANTHROPIC_API_KEY in .env');
  process.exit(1);
}

/**
 * Queue Generator
 *
 * Generates daily BDR queue with AI-powered outreach content:
 * 1. Get top 20 accounts (score > 40, not contacted in 14 days)
 * 2. For each account:
 *    - Get top signals and primary contact
 *    - Generate "why now" reason
 *    - Call Claude API to generate outreach package
 *    - Save to database
 * 3. Save queue to file and send to NanoClaw via IPC
 */
class QueueGenerator {
  constructor() {
    this.db = Database;
    this.anthropic = new Anthropic({ apiKey: ANTHROPIC_API_KEY });
  }

  /**
   * Check if account was contacted in last N days
   */
  wasRecentlyContacted(accountId, days = 14) {
    const stmt = this.db.db.prepare(`
      SELECT COUNT(*) as count
      FROM outreach_drafts
      WHERE account_id = ?
        AND status = 'sent'
        AND sent_at >= datetime('now', '-' || ? || ' days')
    `);

    const result = stmt.get(accountId, days);
    return result.count > 0;
  }

  /**
   * Get primary contact (highest engagement)
   */
  getPrimaryContact(accountId) {
    const contacts = this.db.getContacts(accountId);

    if (contacts.length === 0) {
      return null;
    }

    // Sort by engagement score, then by seniority
    const sorted = contacts.sort((a, b) => {
      if (b.engagement_score !== a.engagement_score) {
        return (b.engagement_score || 0) - (a.engagement_score || 0);
      }
      // Prefer VP/Director/Manager titles
      const seniorityScore = (contact) => {
        const title = (contact.title || '').toLowerCase();
        if (title.includes('vp') || title.includes('vice president')) return 3;
        if (title.includes('director')) return 2;
        if (title.includes('manager') || title.includes('head')) return 1;
        return 0;
      };
      return seniorityScore(b) - seniorityScore(a);
    });

    return sorted[0];
  }

  /**
   * Generate "why now" from signals
   */
  generateWhyNow(signals, play) {
    if (signals.length === 0) {
      return 'Recent activity detected';
    }

    const topSignal = signals[0];
    const signalType = topSignal.signal_type || '';

    // Map signal types to "why now" messages
    if (signalType.includes('renewal')) {
      return 'Contract renewal approaching';
    } else if (signalType.includes('hiring') || signalType.includes('job_posting')) {
      return 'Rapid team growth in DevOps/Platform';
    } else if (signalType.includes('funding')) {
      return 'Recent funding round';
    } else if (signalType.includes('executive')) {
      return 'New engineering leadership';
    } else if (signalType.includes('tech_stack')) {
      return 'Technology stack expansion';
    } else if (signalType.includes('pain_signal')) {
      return 'CI/CD pain signals detected';
    } else if (signalType.includes('competitor')) {
      return 'Evaluating CI/CD alternatives';
    } else if (signalType.includes('compliance')) {
      return 'Security/compliance initiative';
    }

    return `Multiple ${play || 'platform'} signals detected`;
  }

  /**
   * Build prompt for Claude API
   */
  buildOutreachPrompt(account, contact, signals, play) {
    const signalsText = signals.map((s, i) => {
      const evidence = s.evidence ? JSON.stringify(s.evidence) : '';
      return `Signal ${i + 1}: ${s.signal_type}
  Source: ${s.source}
  Confidence: ${Math.round((s.confidence || 0) * 100)}%
  Title: ${s.title || 'N/A'}
  Description: ${s.description || 'N/A'}
  Evidence: ${evidence}`;
    }).join('\n\n');

    const playValueDrivers = {
      'jenkins_migration': 'Reduce Jenkins maintenance burden, improve reliability, increase developer velocity',
      'platform_engineering': 'Enable self-service, standardize workflows, reduce cognitive load for developers',
      'security_compliance': 'Meet audit requirements, improve security posture, maintain compliance',
      'scale_performance': 'Handle growth, improve build times, increase deployment frequency',
      'cloud_migration': 'Modernize infrastructure, cloud-native CI/CD, containerized workloads'
    };

    const valueDrivers = playValueDrivers[play] || 'Improve CI/CD reliability, developer productivity, and deployment velocity';

    return `You are a CloudBees BDR (Business Development Representative) writing personalized outreach for a high-value prospect.

## Account Context
- Company: ${account.name}
- Industry: ${account.industry || 'Technology'}
- Size: ${account.employee_count || 'Unknown'} employees (${account.engineer_count || 'Unknown'} engineers)
- Current Score: ${account.current_score || 0}/100
- Relationship: ${account.current_score > 50 ? 'Warm' : 'Cold'}

## Contact Info
- Name: ${contact?.name || 'Unknown'}
- Title: ${contact?.title || 'Engineering Leader'}
- Persona: ${contact?.persona || 'DevOps/Platform Engineer'}

## Top Signals (Why Now)
${signalsText}

## Detected Play
${play || 'General CI/CD modernization'}

## Value Drivers for This Play
${valueDrivers}

## CloudBees Messaging Guidelines
- Lead with business outcomes, not product features
- Use "we" not "I" (you represent CloudBees)
- Be consultative, not sales-y
- Reference specific signals/evidence in your outreach
- Keep email body between 100-150 words
- Use short sentences (15-20 words max)
- Focus on their pain points and timing
- Include a clear, low-friction call-to-action

## Your Task
Generate a complete outreach package with:

1. **Email Subject Line** (50 chars max, reference their situation)
2. **Email Body** (100-150 words, conversational tone)
3. **Call Opener** (30 seconds, conversational, reference a signal)
4. **LinkedIn Note** (200 chars max, personalized)
5. **Discovery Questions** (2 questions to qualify pain/timing)

Format your response EXACTLY like this:

SUBJECT: [your subject line here]

EMAIL:
[your email body here]

CALL_OPENER:
[your call opener script here]

LINKEDIN:
[your linkedin note here]

DISCOVERY_Q1:
[first discovery question]

DISCOVERY_Q2:
[second discovery question]

Remember: Be human, be relevant, be brief. Reference their signals naturally.`;
  }

  /**
   * Parse Claude API response
   */
  parseOutreachResponse(text) {
    const result = {
      subject: '',
      email: '',
      callOpener: '',
      linkedin: '',
      discoveryQuestions: []
    };

    // Extract sections using markers
    const subjectMatch = text.match(/SUBJECT:\s*(.+?)(?=\n\n|EMAIL:)/s);
    if (subjectMatch) {
      result.subject = subjectMatch[1].trim();
    }

    const emailMatch = text.match(/EMAIL:\s*(.+?)(?=\n\nCALL_OPENER:|$)/s);
    if (emailMatch) {
      result.email = emailMatch[1].trim();
    }

    const callMatch = text.match(/CALL_OPENER:\s*(.+?)(?=\n\nLINKEDIN:|$)/s);
    if (callMatch) {
      result.callOpener = callMatch[1].trim();
    }

    const linkedinMatch = text.match(/LINKEDIN:\s*(.+?)(?=\n\nDISCOVERY_Q1:|$)/s);
    if (linkedinMatch) {
      result.linkedin = linkedinMatch[1].trim();
    }

    const q1Match = text.match(/DISCOVERY_Q1:\s*(.+?)(?=\n\nDISCOVERY_Q2:|$)/s);
    if (q1Match) {
      result.discoveryQuestions.push(q1Match[1].trim());
    }

    const q2Match = text.match(/DISCOVERY_Q2:\s*(.+?)$/s);
    if (q2Match) {
      result.discoveryQuestions.push(q2Match[1].trim());
    }

    return result;
  }

  /**
   * Generate outreach content using Claude API
   */
  async generateOutreach(account, contact, signals, play) {
    const prompt = this.buildOutreachPrompt(account, contact, signals, play);

    try {
      const message = await this.anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2000,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ]
      });

      const responseText = message.content[0].text;
      return this.parseOutreachResponse(responseText);
    } catch (error) {
      console.error('Error calling Claude API:', error.message);
      throw error;
    }
  }

  /**
   * Generate queue for today
   */
  async generateQueue() {
    console.log('Starting queue generator...\n');

    const today = new Date().toISOString().split('T')[0];

    // Get top 20 accounts (score > 40, not contacted recently)
    const allAccounts = this.db.getTopAccounts({
      minScore: 40,
      limit: 100,
      withRecentSignals: true
    });

    console.log(`Found ${allAccounts.length} candidate accounts\n`);

    // Filter out recently contacted
    const accounts = allAccounts.filter(acc => !this.wasRecentlyContacted(acc.id, 14)).slice(0, 20);

    console.log(`Generating queue for ${accounts.length} accounts (filtered out recently contacted)\n`);

    const queueEntries = [];
    let generated = 0;
    let errored = 0;

    for (let i = 0; i < accounts.length; i++) {
      const account = accounts[i];
      const rank = i + 1;

      try {
        console.log(`\n[${rank}/${accounts.length}] ${account.name} (Score: ${account.current_score})`);

        // Get top 5 signals
        const signals = this.db.getTopSignals(account.id, { limit: 5 });

        // Get primary contact
        const contact = this.getPrimaryContact(account.id);

        if (!contact) {
          console.log('  ⚠️  No contact found, skipping');
          continue;
        }

        console.log(`  Contact: ${contact.name} (${contact.title || 'No title'})`);
        console.log(`  Signals: ${signals.length} detected`);

        // Generate why now
        const whyNow = this.generateWhyNow(signals, account.primary_play);
        console.log(`  Why now: ${whyNow}`);

        // Generate outreach package
        console.log('  🤖 Generating outreach with Claude...');
        const outreach = await this.generateOutreach(
          account,
          contact,
          signals,
          account.primary_play
        );

        console.log(`  ✓ Generated: "${outreach.subject}"`);

        // Save outreach draft to database
        const draftId = this.db.insertOutreachDraft({
          account_id: account.id,
          contact_id: contact.id,
          channel: 'email',
          play: account.primary_play,
          subject_line: outreach.subject,
          body: outreach.email,
          call_opener: outreach.callOpener,
          discovery_questions: outreach.discoveryQuestions,
          status: 'draft'
        });

        // Save queue entry
        this.db.insertQueueEntry({
          queue_date: today,
          account_id: account.id,
          rank,
          score: account.current_score,
          play: account.primary_play || 'general',
          why_now: whyNow,
          priority: account.current_score >= 75 ? 'high' : account.current_score >= 60 ? 'medium' : 'low',
          status: 'pending'
        });

        queueEntries.push({
          rank,
          account: account.name,
          contact: contact.name,
          score: account.current_score,
          play: account.primary_play,
          whyNow,
          subject: outreach.subject,
          draftId
        });

        generated++;
      } catch (error) {
        console.error(`  ❌ Error generating outreach: ${error.message}`);
        errored++;
      }
    }

    console.log('\n=== Queue Generation Summary ===');
    console.log(`Queue entries generated: ${generated}`);
    console.log(`Errors: ${errored}`);

    return queueEntries;
  }

  /**
   * Format queue message for NanoClaw
   */
  formatQueueMessage(queueEntries) {
    const today = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    let message = `🎯 BDR Queue for ${today}\n\n`;
    message += `Generated ${queueEntries.length} high-priority accounts:\n\n`;

    // Show top 5 in summary
    const top5 = queueEntries.slice(0, 5);

    top5.forEach((entry, i) => {
      const icon = entry.score >= 75 ? '🔥' : entry.score >= 60 ? '⭐' : '✓';
      message += `${icon} #${entry.rank}: ${entry.account}\n`;
      message += `   Score: ${entry.score} | Play: ${entry.play || 'General'}\n`;
      message += `   Contact: ${entry.contact}\n`;
      message += `   Why now: ${entry.whyNow}\n`;
      message += `   Subject: "${entry.subject}"\n\n`;
    });

    if (queueEntries.length > 5) {
      message += `... and ${queueEntries.length - 5} more accounts\n\n`;
    }

    message += `Full queue saved to output/queue-${new Date().toISOString().split('T')[0]}.txt\n`;
    message += `Database: /Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db`;

    return message;
  }

  /**
   * Save queue to file
   */
  saveQueueToFile(queueEntries) {
    const outputDir = join(__dirname, '../output');
    if (!existsSync(outputDir)) {
      mkdirSync(outputDir, { recursive: true });
    }

    const today = new Date().toISOString().split('T')[0];
    const filename = `queue-${today}.txt`;
    const filepath = join(outputDir, filename);

    let content = `BDR Queue - ${today}\n`;
    content += `${'='.repeat(80)}\n\n`;

    queueEntries.forEach(entry => {
      content += `#${entry.rank} - ${entry.account}\n`;
      content += `${'─'.repeat(80)}\n`;
      content += `Score: ${entry.score}\n`;
      content += `Play: ${entry.play || 'General'}\n`;
      content += `Contact: ${entry.contact}\n`;
      content += `Why Now: ${entry.whyNow}\n`;
      content += `Subject: ${entry.subject}\n`;
      content += `Draft ID: ${entry.draftId}\n`;
      content += `\n`;
    });

    writeFileSync(filepath, content, 'utf-8');
    console.log(`\nQueue saved to: ${filepath}`);

    return filepath;
  }

  /**
   * Send queue to NanoClaw via IPC
   */
  sendToNanoClaw(message) {
    const ipcDir = '/Users/mmaxwell/Claude/nanoclaw/groups/main/store/ipc';

    // Create IPC directory if it doesn't exist
    if (!existsSync(ipcDir)) {
      mkdirSync(ipcDir, { recursive: true });
    }

    const timestamp = Date.now();
    const ipcFile = join(ipcDir, `bdr-queue-${timestamp}.json`);

    const ipcMessage = {
      type: 'bdr_queue',
      timestamp,
      message,
      source: 'queue-generator'
    };

    writeFileSync(ipcFile, JSON.stringify(ipcMessage, null, 2), 'utf-8');
    console.log(`\nQueue sent to NanoClaw: ${ipcFile}`);
  }

  async run() {
    try {
      const queueEntries = await this.generateQueue();

      if (queueEntries.length > 0) {
        // Save to file
        this.saveQueueToFile(queueEntries);

        // Format message
        const message = this.formatQueueMessage(queueEntries);

        // Send to NanoClaw
        this.sendToNanoClaw(message);
      }

      console.log('\nQueue generator complete!');
    } catch (error) {
      console.error('Error during queue generation:', error.message);
      throw error;
    } finally {
      this.db.close();
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const generator = new QueueGenerator();
  generator.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default QueueGenerator;
