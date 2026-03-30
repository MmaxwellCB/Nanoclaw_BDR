#!/usr/bin/env node

import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as cheerio from 'cheerio';
import Database from '../lib/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from project root
config({ path: join(__dirname, '../../../..', '.env') });

class WebCrawler {
  constructor() {
    this.db = new Database();

    // Patterns to detect in web content
    this.patterns = {
      'platform_engineer_hiring': {
        keywords: ['platform engineer', 'infrastructure engineer', 'cloud engineer', 'kubernetes engineer'],
        signalType: 'platform_engineer_hiring',
        confidence: 0.8
      },
      'qa_hiring': {
        keywords: ['qa engineer', 'quality assurance', 'test engineer', 'sdet', 'automation engineer'],
        signalType: 'qa_hiring',
        confidence: 0.8
      },
      'devops_hiring': {
        keywords: ['devops engineer', 'site reliability', 'sre', 'release engineer', 'ci/cd engineer'],
        signalType: 'devops_hiring',
        confidence: 0.8
      },
      'cloud_migration': {
        keywords: ['cloud migration', 'moving to cloud', 'aws migration', 'azure migration', 'gcp migration', 'digital transformation'],
        signalType: 'cloud_migration',
        confidence: 0.7
      },
      'ai_initiative': {
        keywords: ['ai initiative', 'artificial intelligence', 'machine learning', 'ai/ml', 'ai strategy', 'generative ai'],
        signalType: 'ai_initiative',
        confidence: 0.7
      },
      'devops_transformation': {
        keywords: ['devops transformation', 'agile transformation', 'continuous delivery', 'ci/cd pipeline', 'automation initiative'],
        signalType: 'devops_transformation',
        confidence: 0.7
      }
    };

    // Paths to crawl
    this.crawlPaths = [
      '/careers',
      '/jobs',
      '/about/careers',
      '/company/careers',
      '/blog',
      '/news',
      '/press',
      '/about/news'
    ];
  }

  async getAccountsToCrawl(limit = 50) {
    // Get accounts from database
    const accounts = this.db.getAllAccounts();

    // Prioritize accounts with existing signals or renewals
    const prioritized = accounts
      .filter(a => a.domain)
      .sort((a, b) => {
        // Simple priority: accounts with more signals first
        const aSignals = this.db.getSignalsByAccount(a.id).length;
        const bSignals = this.db.getSignalsByAccount(b.id).length;
        return bSignals - aSignals;
      })
      .slice(0, limit);

    return prioritized;
  }

  async crawlAccount(account) {
    console.log(`Crawling ${account.name} (${account.domain})...`);

    let signalsFound = 0;

    for (const path of this.crawlPaths) {
      try {
        const url = `https://${account.domain}${path}`;
        const signals = await this.crawlPage(account, url);
        signalsFound += signals;

        // Small delay to be respectful
        await this.sleep(500);
      } catch (error) {
        // Page might not exist, continue
        continue;
      }
    }

    if (signalsFound > 0) {
      console.log(`  Found ${signalsFound} signals`);
    }

    return signalsFound;
  }

  async crawlPage(account, url) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; CloudBees-BDR-Bot/1.0)'
        },
        redirect: 'follow',
        timeout: 10000
      });

      if (!response.ok) {
        return 0;
      }

      const html = await response.text();
      const $ = cheerio.load(html);

      // Extract text content
      const text = $('body').text().toLowerCase();

      // Check for pattern matches
      let signalsFound = 0;

      for (const [patternName, pattern] of Object.entries(this.patterns)) {
        const matches = this.findPatternMatches(text, pattern.keywords);

        if (matches.length > 0) {
          // Insert signal
          this.db.insertSignal({
            account_id: account.id,
            signal_type: pattern.signalType,
            source: 'web_crawler',
            confidence: pattern.confidence,
            metadata: {
              url: url,
              matched_keywords: matches,
              crawled_at: new Date().toISOString()
            }
          });

          console.log(`  - ${pattern.signalType} detected on ${url}`);
          signalsFound++;
        }
      }

      return signalsFound;
    } catch (error) {
      // Ignore fetch errors (timeouts, DNS failures, etc.)
      return 0;
    }
  }

  findPatternMatches(text, keywords) {
    const matches = [];

    for (const keyword of keywords) {
      if (text.includes(keyword.toLowerCase())) {
        matches.push(keyword);
      }
    }

    return matches;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async run() {
    try {
      console.log('Starting web crawler...');

      const accounts = await this.getAccountsToCrawl(50);
      console.log(`Crawling ${accounts.length} accounts...`);

      let totalSignals = 0;

      for (const account of accounts) {
        try {
          const signals = await this.crawlAccount(account);
          totalSignals += signals;
        } catch (error) {
          console.error(`Error crawling ${account.name}:`, error.message);
        }
      }

      console.log(`Web crawl complete! Found ${totalSignals} signals across ${accounts.length} accounts`);
    } catch (error) {
      console.error('Error during web crawl:', error.message);
      throw error;
    } finally {
      this.db.close();
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const crawler = new WebCrawler();
  crawler.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default WebCrawler;
