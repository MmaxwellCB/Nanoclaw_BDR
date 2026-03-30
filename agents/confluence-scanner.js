#!/usr/bin/env node

import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import Database from '../lib/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from project root
config({ path: join(__dirname, '../../../..', '.env') });

const CONFLUENCE_BASE_URL = process.env.CONFLUENCE_BASE_URL;
const CONFLUENCE_API_TOKEN = process.env.CONFLUENCE_API_TOKEN;
const CONFLUENCE_EMAIL = process.env.CONFLUENCE_EMAIL;

if (!CONFLUENCE_BASE_URL || !CONFLUENCE_API_TOKEN || !CONFLUENCE_EMAIL) {
  console.error('Missing required Confluence credentials in .env');
  process.exit(1);
}

class ConfluenceScanner {
  constructor() {
    this.db = new Database();
    this.baseUrl = CONFLUENCE_BASE_URL;
    this.email = CONFLUENCE_EMAIL;
    this.apiToken = CONFLUENCE_API_TOKEN;
    this.authHeader = `Basic ${Buffer.from(`${this.email}:${this.apiToken}`).toString('base64')}`;

    this.painPointKeywords = [
      'slow',
      'performance',
      'bottleneck',
      'challenge',
      'issue',
      'problem',
      'concern',
      'risk',
      'blocker',
      'delay',
      'inefficient',
      'manual',
      'legacy',
      'technical debt',
      'scaling',
      'outage'
    ];
  }

  async search(cql) {
    const url = `${this.baseUrl}/rest/api/content/search?cql=${encodeURIComponent(cql)}&expand=body.storage,version,space`;

    const response = await fetch(url, {
      headers: {
        'Authorization': this.authHeader,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Confluence API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  async scanAccountPlans() {
    console.log('Scanning Confluence for account plans...');

    const cql = 'type=page AND (title~"account plan" OR title~"strategic account" OR title~"customer plan") ORDER BY lastmodified DESC';

    const result = await this.search(cql);
    console.log(`Found ${result.results.length} account plan pages`);

    for (const page of result.results) {
      await this.processPage(page, 'account_plan');
    }
  }

  async scanChampionMaps() {
    console.log('Scanning Confluence for champion maps...');

    const cql = 'type=page AND (title~"champion" OR title~"stakeholder" OR title~"contact map" OR title~"org chart") ORDER BY lastmodified DESC';

    const result = await this.search(cql);
    console.log(`Found ${result.results.length} champion/stakeholder pages`);

    for (const page of result.results) {
      await this.processPage(page, 'champion_map');
    }
  }

  async scanImplementationNotes() {
    console.log('Scanning Confluence for implementation notes...');

    const cql = 'type=page AND (title~"implementation" OR title~"deployment" OR title~"onboarding" OR title~"setup") AND lastmodified >= -90d ORDER BY lastmodified DESC';

    const result = await this.search(cql);
    console.log(`Found ${result.results.length} implementation pages`);

    for (const page of result.results) {
      await this.processPage(page, 'implementation_note');
    }
  }

  async scanRenewalDiscussions() {
    console.log('Scanning Confluence for renewal discussions...');

    const cql = 'type=page AND (title~"renewal" OR title~"contract" OR text~"renewal discussion") AND lastmodified >= -180d ORDER BY lastmodified DESC';

    const result = await this.search(cql);
    console.log(`Found ${result.results.length} renewal discussion pages`);

    for (const page of result.results) {
      await this.processPage(page, 'renewal_discussion');
    }
  }

  async processPage(page, signalType) {
    const title = page.title;
    const content = page.body?.storage?.value || '';
    const lastModified = page.version?.when || new Date().toISOString();

    // Extract account name from title
    const accountName = this.extractAccountName(title);
    if (!accountName) {
      console.log(`  - Skipping: could not extract account name from "${title}"`);
      return;
    }

    // Find or create account
    let account = this.db.findAccount(accountName);
    if (!account) {
      this.db.createAccount({
        name: accountName,
        domain: this.extractDomainFromName(accountName)
      });
      account = this.db.findAccount(accountName);
    }

    // Analyze content for pain points
    const painPoints = this.findPainPoints(content);

    // Insert signal
    this.db.insertSignal({
      account_id: account.id,
      signal_type: signalType,
      source: 'confluence',
      confidence: 0.8,
      metadata: {
        page_title: title,
        page_id: page.id,
        space: page.space?.name,
        last_modified: lastModified,
        pain_points: painPoints,
        url: `${this.baseUrl}/pages/viewpage.action?pageId=${page.id}`
      }
    });

    console.log(`  - ${accountName}: ${signalType} (${painPoints.length} pain points)`);
  }

  extractAccountName(title) {
    // Try to extract account name from various title formats:
    // "Acme Corp - Account Plan"
    // "Account Plan: Acme Corp"
    // "Acme Corp Account Plan"

    // Remove common suffixes
    let cleaned = title
      .replace(/\s*-\s*(account plan|champion map|stakeholder map|implementation|deployment|renewal|contract|discussion)/gi, '')
      .replace(/\s*(account plan|champion map|stakeholder map|implementation|deployment|renewal|contract|discussion):\s*/gi, '')
      .replace(/\s+(account plan|champion map|stakeholder map|implementation|deployment|renewal|contract|discussion)\s*/gi, '')
      .trim();

    // If we have something reasonable, return it
    if (cleaned.length > 2 && cleaned.length < 100) {
      return cleaned;
    }

    return null;
  }

  findPainPoints(content) {
    const text = content.toLowerCase();
    const found = [];

    for (const keyword of this.painPointKeywords) {
      if (text.includes(keyword.toLowerCase())) {
        found.push(keyword);
      }
    }

    return found;
  }

  extractDomainFromName(name) {
    // Simple heuristic: convert company name to domain
    const normalized = name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/(inc|corp|ltd|llc|corporation|company)$/i, '');
    return `${normalized}.com`;
  }

  async run() {
    try {
      console.log('Starting Confluence scanner...');

      await this.scanAccountPlans();
      await this.scanChampionMaps();
      await this.scanImplementationNotes();
      await this.scanRenewalDiscussions();

      console.log('Confluence scan complete!');
    } catch (error) {
      console.error('Error during Confluence scan:', error.message);
      throw error;
    } finally {
      this.db.close();
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const scanner = new ConfluenceScanner();
  scanner.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default ConfluenceScanner;
