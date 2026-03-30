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

class SalesforceScanner {
  constructor() {
    this.db = new Database();
    this.instanceUrl = SALESFORCE_INSTANCE_URL;
    this.accessToken = SALESFORCE_ACCESS_TOKEN;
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

  async scanRenewals() {
    console.log('Scanning Salesforce for upcoming renewals...');

    // Query opportunities with renewal dates in next 180 days
    const today = new Date();
    const futureDate = new Date();
    futureDate.setDate(today.getDate() + 180);

    const todayStr = today.toISOString().split('T')[0];
    const futureDateStr = futureDate.toISOString().split('T')[0];

    const soql = `
      SELECT Id, Name, AccountId, Account.Name, Amount, CloseDate,
             StageName, Type, Renewal_Date__c
      FROM Opportunity
      WHERE Type = 'Renewal'
        AND CloseDate >= ${todayStr}
        AND CloseDate <= ${futureDateStr}
        AND IsClosed = false
      ORDER BY CloseDate ASC
    `;

    const result = await this.query(soql);

    console.log(`Found ${result.records.length} upcoming renewals`);

    for (const opp of result.records) {
      const accountName = opp.Account?.Name;
      if (!accountName) continue;

      // Find or create account
      let account = this.db.findAccount(accountName);
      if (!account) {
        this.db.createAccount({
          name: accountName,
          salesforce_id: opp.AccountId,
          domain: this.extractDomainFromName(accountName)
        });
        account = this.db.findAccount(accountName);
      }

      // Calculate days until renewal
      const closeDate = new Date(opp.CloseDate);
      const daysUntil = Math.ceil((closeDate - today) / (1000 * 60 * 60 * 24));

      // Insert renewal signal
      this.db.insertSignal({
        account_id: account.id,
        signal_type: 'renewal_upcoming',
        source: 'salesforce',
        confidence: 1.0,
        metadata: {
          opportunity_id: opp.Id,
          opportunity_name: opp.Name,
          amount: opp.Amount,
          close_date: opp.CloseDate,
          days_until_renewal: daysUntil,
          stage: opp.StageName
        }
      });

      console.log(`  - ${accountName}: renewal in ${daysUntil} days ($${opp.Amount || 0})`);
    }
  }

  async scanCBCIFootprint() {
    console.log('Scanning Salesforce for CBCI footprint data...');

    const soql = `
      SELECT AccountId, Account.Name, CBCI_Version__c, CBCI_Controllers__c,
             CBCI_Agents__c, Last_Login_Date__c
      FROM Asset
      WHERE Product2.Name LIKE '%CBCI%'
        AND Status = 'Active'
    `;

    const result = await this.query(soql);

    console.log(`Found ${result.records.length} CBCI installations`);

    for (const asset of result.records) {
      const accountName = asset.Account?.Name;
      if (!accountName) continue;

      let account = this.db.findAccount(accountName);
      if (!account) {
        this.db.createAccount({
          name: accountName,
          salesforce_id: asset.AccountId,
          domain: this.extractDomainFromName(accountName)
        });
        account = this.db.findAccount(accountName);
      }

      // Insert footprint signal
      this.db.insertSignal({
        account_id: account.id,
        signal_type: 'cbci_footprint',
        source: 'salesforce',
        confidence: 1.0,
        metadata: {
          version: asset.CBCI_Version__c,
          controllers: asset.CBCI_Controllers__c,
          agents: asset.CBCI_Agents__c,
          last_login: asset.Last_Login_Date__c
        }
      });

      console.log(`  - ${accountName}: ${asset.CBCI_Controllers__c || 0} controllers, ${asset.CBCI_Agents__c || 0} agents`);
    }
  }

  async scanClosedLostOpportunities() {
    console.log('Scanning Salesforce for recent closed-lost opportunities...');

    // Look for opportunities closed-lost in last 90 days
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);
    const cutoffDateStr = cutoffDate.toISOString().split('T')[0];

    const soql = `
      SELECT Id, Name, AccountId, Account.Name, Amount, CloseDate,
             Loss_Reason__c, Loss_Description__c
      FROM Opportunity
      WHERE IsWon = false
        AND IsClosed = true
        AND CloseDate >= ${cutoffDateStr}
      ORDER BY CloseDate DESC
    `;

    const result = await this.query(soql);

    console.log(`Found ${result.records.length} closed-lost opportunities`);

    for (const opp of result.records) {
      const accountName = opp.Account?.Name;
      if (!accountName) continue;

      let account = this.db.findAccount(accountName);
      if (!account) {
        this.db.createAccount({
          name: accountName,
          salesforce_id: opp.AccountId,
          domain: this.extractDomainFromName(accountName)
        });
        account = this.db.findAccount(accountName);
      }

      // Insert closed-lost signal
      this.db.insertSignal({
        account_id: account.id,
        signal_type: 'closed_lost',
        source: 'salesforce',
        confidence: 1.0,
        metadata: {
          opportunity_id: opp.Id,
          opportunity_name: opp.Name,
          amount: opp.Amount,
          close_date: opp.CloseDate,
          loss_reason: opp.Loss_Reason__c,
          loss_description: opp.Loss_Description__c
        }
      });

      console.log(`  - ${accountName}: lost ${opp.CloseDate} - ${opp.Loss_Reason__c || 'no reason'}`);
    }
  }

  extractDomainFromName(name) {
    // Simple heuristic: convert company name to domain
    // e.g., "Acme Corp" -> "acme.com"
    const normalized = name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/(inc|corp|ltd|llc|corporation|company)$/i, '');
    return `${normalized}.com`;
  }

  async run() {
    try {
      console.log('Starting Salesforce scanner...');

      await this.scanRenewals();
      await this.scanCBCIFootprint();
      await this.scanClosedLostOpportunities();

      console.log('Salesforce scan complete!');
    } catch (error) {
      console.error('Error during Salesforce scan:', error.message);
      throw error;
    } finally {
      this.db.close();
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const scanner = new SalesforceScanner();
  scanner.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default SalesforceScanner;
