#!/usr/bin/env node

import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import Database from '../lib/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from project root
config({ path: join(__dirname, '../../../..', '.env') });

/**
 * Play Classifier
 *
 * Classifies accounts into primary plays based on signal patterns:
 * - Jenkins Migration (legacy Jenkins pain)
 * - Platform Engineering (building IDP/platform)
 * - Security & Compliance (audit, SOC2, security requirements)
 * - Scale & Performance (growth, velocity needs)
 * - Cloud Migration (modernization, cloud-native)
 *
 * Uses rule-based classification when play clarity > 50%
 */
class PlayClassifier {
  constructor() {
    this.db = Database;
  }

  /**
   * Classify account into primary play
   */
  classifyAccount(account, signals) {
    // Count signals by detected_play
    const playCounts = {};
    let totalSignals = 0;

    signals.forEach(signal => {
      if (signal.detected_play) {
        playCounts[signal.detected_play] = (playCounts[signal.detected_play] || 0) + 1;
        totalSignals++;
      }
    });

    if (totalSignals === 0) {
      return {
        primaryPlay: null,
        confidence: 0,
        reason: 'No play signals detected'
      };
    }

    // Find dominant play
    let dominantPlay = null;
    let dominantCount = 0;

    for (const [play, count] of Object.entries(playCounts)) {
      if (count > dominantCount) {
        dominantPlay = play;
        dominantCount = count;
      }
    }

    // Calculate play clarity (% of signals pointing to dominant play)
    const playClarity = (dominantCount / totalSignals) * 100;

    // Use rule-based classification if clarity > 50%
    if (playClarity > 50) {
      return {
        primaryPlay: dominantPlay,
        confidence: playClarity,
        reason: `${dominantCount}/${totalSignals} signals point to ${dominantPlay}`,
        playCounts
      };
    }

    // If clarity is low, still classify but with lower confidence
    return {
      primaryPlay: dominantPlay,
      confidence: playClarity,
      reason: `Low clarity: ${Object.keys(playCounts).length} plays detected`,
      playCounts
    };
  }

  /**
   * Classify all accounts with score > threshold
   */
  async classifyAccounts() {
    console.log('Starting play classifier...\n');

    // Get accounts with score > 40
    const accounts = this.db.getTopAccounts({
      minScore: 40,
      limit: 500,
      withRecentSignals: true
    });

    console.log(`Found ${accounts.length} accounts to classify\n`);

    let classified = 0;
    let unclear = 0;
    let errored = 0;

    const playStats = {};

    for (const account of accounts) {
      try {
        // Get all signals
        const signals = this.db.getSignals(account.id, { activeOnly: true });

        // Classify account
        const classification = this.classifyAccount(account, signals);

        if (classification.primaryPlay) {
          // Update account in database
          this.db.updateAccountPlay(
            account.id,
            classification.primaryPlay,
            classification.confidence / 100
          );

          // Track stats
          playStats[classification.primaryPlay] = (playStats[classification.primaryPlay] || 0) + 1;

          // Log result
          const icon = classification.confidence >= 70 ? '🎯' : classification.confidence >= 50 ? '✓' : '~';
          console.log(`  ${icon} ${account.name}`);
          console.log(`     Play: ${classification.primaryPlay} (${Math.round(classification.confidence)}% confidence)`);
          console.log(`     ${classification.reason}`);

          classified++;

          if (classification.confidence < 50) {
            unclear++;
          }
        } else {
          console.log(`  ○ ${account.name}: No clear play detected`);
          unclear++;
        }
      } catch (error) {
        console.error(`  ❌ Error classifying ${account.name}: ${error.message}`);
        errored++;
      }
    }

    console.log('\n=== Classification Summary ===');
    console.log(`Accounts classified: ${classified}`);
    console.log(`Unclear classifications: ${unclear}`);
    console.log(`Errors: ${errored}`);

    console.log('\n=== Play Distribution ===');
    for (const [play, count] of Object.entries(playStats).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${play}: ${count} accounts`);
    }
  }

  async run() {
    try {
      await this.classifyAccounts();
      console.log('\nPlay classifier complete!');
    } catch (error) {
      console.error('Error during classification:', error.message);
      throw error;
    } finally {
      this.db.close();
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const classifier = new PlayClassifier();
  classifier.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default PlayClassifier;
