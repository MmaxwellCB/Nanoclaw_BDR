#!/usr/bin/env node

import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import Database from '../lib/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from project root
config({ path: join(__dirname, '../../../..', '.env') });

const SALESFORCE_INSTANCE_URL = process.env.SALESFORCE_INSTANCE_URL;
const SALESFORCE_ACCESS_TOKEN = process.env.SALESFORCE_ACCESS_TOKEN;

if (!SALESFORCE_INSTANCE_URL || !SALESFORCE_ACCESS_TOKEN) {
  console.error('Missing required Salesforce credentials in .env');
  process.exit(1);
}

class LinkedInScanner {
  constructor() {
    this.db = new Database();
    this.instanceUrl = SALESFORCE_INSTANCE_URL;
    this.accessToken = SALESFORCE_ACCESS_TOKEN;

    // Key persona patterns
    this.personaPatterns = {
      'Platform Engineering': ['platform engineer', 'platform engineering', 'infrastructure engineer'],
      'DevOps': ['devops', 'site reliability', 'sre', 'release engineer'],
      'QA/Test': ['qa', 'quality assurance', 'test engineer', 'sdet', 'software development engineer in test'],
      'Engineering Leadership': ['vp engineering', 'director of engineering', 'head of engineering', 'cto', 'chief technology officer'],
      'Development': ['software engineer', 'developer', 'programmer', 'software developer']
    };
  }

  async query(soql) {
    const url = `${this.instanceUrl}/services/data/v59.0/query?q=${encodeURIComponent(soql)}`;
    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Salesforce API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  async scanJobChanges() {
    console.log('Scanning Salesforce LinkedIn CRM Sync for job changes...');

    // Calculate date 30 days ago
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);
    const cutoffDateStr = cutoffDate.toISOString().split('T')[0];

    // Query contacts with recent job changes
    // Note: Field names may vary based on LinkedIn CRM Sync configuration
    const soql = `
      SELECT Id, Name, Title, AccountId, Account.Name, Email,
             Job_Change_Date__c, Previous_Company__c, LinkedIn_URL__c
      FROM Contact
      WHERE Job_Change_Date__c >= ${cutoffDateStr}
        AND AccountId != null
      ORDER BY Job_Change_Date__c DESC
    `;

    try {
      const result = await this.query(soql);
      console.log(`Found ${result.records.length} contacts with recent job changes`);

      for (const contact of result.records) {
        await this.processJobChange(contact);
      }
    } catch (error) {
      console.error('Error querying job changes:', error.message);
      // Field might not exist - try alternative approach
      await this.scanJobChangesFallback();
    }
  }

  async scanJobChangesFallback() {
    console.log('Using fallback method for job change detection...');

    // Query contacts modified in last 30 days where Account changed
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);
    const cutoffDateStr = cutoffDate.toISOString().split('T')[0];

    const soql = `
      SELECT Id, Name, Title, AccountId, Account.Name, Email,
             LastModifiedDate, LinkedIn_URL__c
      FROM Contact
      WHERE LastModifiedDate >= ${cutoffDateStr}T00:00:00Z
        AND AccountId != null
      ORDER BY LastModifiedDate DESC
      LIMIT 500
    `;

    const result = await this.query(soql);
    console.log(`Found ${result.records.length} recently modified contacts`);

    for (const contact of result.records) {
      await this.processJobChange(contact, true);
    }
  }

  async scanTitleChanges() {
    console.log('Scanning Salesforce LinkedIn CRM Sync for title changes...');

    // Calculate date 30 days ago
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);
    const cutoffDateStr = cutoffDate.toISOString().split('T')[0];

    // Query contacts with recent title changes
    const soql = `
      SELECT Id, Name, Title, Previous_Title__c, AccountId, Account.Name,
             Email, Title_Changed_Date__c, LinkedIn_URL__c
      FROM Contact
      WHERE Title_Changed_Date__c >= ${cutoffDateStr}
        AND AccountId != null
      ORDER BY Title_Changed_Date__c DESC
    `;

    try {
      const result = await this.query(soql);
      console.log(`Found ${result.records.length} contacts with recent title changes`);

      for (const contact of result.records) {
        await this.processTitleChange(contact);
      }
    } catch (error) {
      console.error('Error querying title changes:', error.message);
      console.log('Title change tracking may not be configured in Salesforce');
    }
  }

  async processJobChange(contact, isFallback = false) {
    const accountName = contact.Account?.Name;
    if (!accountName) return;

    // Find or create account
    let account = this.db.findAccount(accountName);
    if (!account) {
      this.db.createAccount({
        name: accountName,
        salesforce_id: contact.AccountId,
        domain: this.extractDomainFromName(accountName)
      });
      account = this.db.findAccount(accountName);
    }

    // Detect persona from title
    const persona = this.detectPersona(contact.Title);

    // Insert job change signal
    this.db.insertSignal({
      account_id: account.id,
      signal_type: 'job_change',
      source: 'linkedin',
      confidence: isFallback ? 0.6 : 0.9,
      metadata: {
        contact_name: contact.Name,
        contact_id: contact.Id,
        new_title: contact.Title,
        previous_company: contact.Previous_Company__c,
        job_change_date: contact.Job_Change_Date__c || contact.LastModifiedDate,
        linkedin_url: contact.LinkedIn_URL__c,
        persona: persona,
        email: contact.Email
      }
    });

    console.log(`  - ${accountName}: ${contact.Name} joined (${persona || 'unknown role'})`);
  }

  async processTitleChange(contact) {
    const accountName = contact.Account?.Name;
    if (!accountName) return;

    // Find or create account
    let account = this.db.findAccount(accountName);
    if (!account) {
      this.db.createAccount({
        name: accountName,
        salesforce_id: contact.AccountId,
        domain: this.extractDomainFromName(accountName)
      });
      account = this.db.findAccount(accountName);
    }

    // Detect personas from both titles
    const oldPersona = this.detectPersona(contact.Previous_Title__c);
    const newPersona = this.detectPersona(contact.Title);

    // Determine if this is a promotion
    const isPromotion = this.isPromotion(contact.Previous_Title__c, contact.Title);

    // Insert title change signal
    this.db.insertSignal({
      account_id: account.id,
      signal_type: 'title_change',
      source: 'linkedin',
      confidence: 0.9,
      metadata: {
        contact_name: contact.Name,
        contact_id: contact.Id,
        old_title: contact.Previous_Title__c,
        new_title: contact.Title,
        old_persona: oldPersona,
        new_persona: newPersona,
        is_promotion: isPromotion,
        title_changed_date: contact.Title_Changed_Date__c,
        linkedin_url: contact.LinkedIn_URL__c,
        email: contact.Email
      }
    });

    const changeType = isPromotion ? 'promoted' : 'changed title';
    console.log(`  - ${accountName}: ${contact.Name} ${changeType} (${newPersona || 'unknown role'})`);
  }

  detectPersona(title) {
    if (!title) return null;

    const titleLower = title.toLowerCase();

    for (const [persona, patterns] of Object.entries(this.personaPatterns)) {
      for (const pattern of patterns) {
        if (titleLower.includes(pattern)) {
          return persona;
        }
      }
    }

    return null;
  }

  isPromotion(oldTitle, newTitle) {
    if (!oldTitle || !newTitle) return false;

    const promotionIndicators = [
      { from: 'engineer', to: 'senior' },
      { from: 'senior', to: 'staff' },
      { from: 'senior', to: 'principal' },
      { from: 'senior', to: 'lead' },
      { from: 'manager', to: 'director' },
      { from: 'director', to: 'vp' },
      { from: 'director', to: 'vice president' },
      { from: 'vp', to: 'svp' },
      { from: 'vp', to: 'senior vice president' }
    ];

    const oldLower = oldTitle.toLowerCase();
    const newLower = newTitle.toLowerCase();

    for (const indicator of promotionIndicators) {
      if (oldLower.includes(indicator.from) && newLower.includes(indicator.to)) {
        return true;
      }
    }

    return false;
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
      console.log('Starting LinkedIn scanner...');

      await this.scanJobChanges();
      await this.scanTitleChanges();

      console.log('LinkedIn scan complete!');
    } catch (error) {
      console.error('Error during LinkedIn scan:', error.message);
      throw error;
    } finally {
      this.db.close();
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const scanner = new LinkedInScanner();
  scanner.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default LinkedInScanner;
