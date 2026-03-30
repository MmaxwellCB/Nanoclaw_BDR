#!/usr/bin/env node

import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import Database from '../lib/database.js';
import { scoreAccount } from '../lib/scoring.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from project root
config({ path: join(__dirname, '../../../..', '.env') });

/**
 * Scoring Engine
 *
 * Calculates account scores based on:
 * - ICP fit (industry, size, geography)
 * - Trigger strength (urgency, timing)
 * - Relationship depth (contacts, engagement)
 * - Play clarity (signal alignment)
 * - Technical fit (tech stack compatibility)
 *
 * Applies blockers and excludes recently contacted accounts
 */
class ScoringEngine {
  constructor() {
    this.db = Database;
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
   * Score all accounts with recent signals
   */
  async scoreAccounts() {
    console.log('Starting scoring engine...\n');

    // Get accounts with signals in last 90 days
    const accounts = this.db.getAccountsWithRecentSignals({
      daysBack: 90,
      minSignals: 1,
      limit: 500
    });

    console.log(`Found ${accounts.length} accounts with recent signals\n`);

    let scored = 0;
    let excluded = 0;
    let errored = 0;

    for (const account of accounts) {
      try {
        // Check if recently contacted
        if (this.wasRecentlyContacted(account.id, 14)) {
          console.log(`  ⏭️  ${account.name}: Recently contacted, skipping`);
          excluded++;
          continue;
        }

        // Get signals and contacts
        const signals = this.db.getSignals(account.id, { activeOnly: true });
        const contacts = this.db.getContacts(account.id);

        // Calculate score
        const scoreResult = scoreAccount(account, signals, contacts);

        // Apply blockers
        let finalScore = scoreResult.final_score;
        const blockers = [];

        // Check for SaaS prohibition (no outbound connectivity)
        if (account.saas_prohibited === true || account.no_outbound_connectivity === true) {
          finalScore *= 0.3;
          blockers.push('saas_prohibited');
        }

        // Check for budget freeze
        if (account.budget_frozen === true) {
          finalScore *= 0.5;
          blockers.push('budget_frozen');
        }

        // Update account score in database
        this.db.updateAccountScore(account.id, Math.round(finalScore));

        // Log result
        const icon = finalScore >= 75 ? '🔥' : finalScore >= 60 ? '⭐' : finalScore >= 40 ? '✓' : '○';
        console.log(`  ${icon} ${account.name}: ${Math.round(finalScore)} (was ${account.current_score || 0})`);

        if (blockers.length > 0) {
          console.log(`     Blockers: ${blockers.join(', ')}`);
        }

        scored++;
      } catch (error) {
        console.error(`  ❌ Error scoring ${account.name}: ${error.message}`);
        errored++;
      }
    }

    console.log('\n=== Scoring Summary ===');
    console.log(`Accounts scored: ${scored}`);
    console.log(`Accounts excluded (recently contacted): ${excluded}`);
    console.log(`Errors: ${errored}`);
  }

  async run() {
    try {
      await this.scoreAccounts();
      console.log('\nScoring engine complete!');
    } catch (error) {
      console.error('Error during scoring:', error.message);
      throw error;
    } finally {
      this.db.close();
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const engine = new ScoringEngine();
  engine.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default ScoringEngine;
