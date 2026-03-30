#!/usr/bin/env node

import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';
import { google } from 'googleapis';
import Database from '../lib/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from project root
config({ path: join(__dirname, '../../../..', '.env') });

const GMAIL_CREDENTIALS_PATH = join(process.env.HOME, '.gmail-mcp', 'credentials.json');

class GmailBDRScanner {
  constructor() {
    this.db = new Database();
    this.keywords = this.loadKeywords();
    this.gmail = null;
  }

  loadKeywords() {
    // Load keywords from config
    const configPath = join(__dirname, '../config/keywords.json');
    try {
      const config = JSON.parse(readFileSync(configPath, 'utf8'));
      return config.keywords || [];
    } catch (error) {
      console.warn('Could not load keywords.json, using defaults');
      return [
        'renewal',
        'contract',
        'pricing',
        'quote',
        'platform engineering',
        'devops',
        'ci/cd',
        'jenkins',
        'cloudbees',
        'expansion',
        'upgrade',
        'budget',
        'champion',
        'stakeholder'
      ];
    }
  }

  async authenticate() {
    console.log('Authenticating with Gmail...');

    try {
      const credentials = JSON.parse(readFileSync(GMAIL_CREDENTIALS_PATH, 'utf8'));

      const oauth2Client = new google.auth.OAuth2(
        credentials.client_id,
        credentials.client_secret,
        credentials.redirect_uri
      );

      oauth2Client.setCredentials({
        refresh_token: credentials.refresh_token,
        access_token: credentials.access_token
      });

      this.gmail = google.gmail({ version: 'v1', auth: oauth2Client });
      console.log('Gmail authentication successful');
    } catch (error) {
      throw new Error(`Gmail authentication failed: ${error.message}`);
    }
  }

  async scanEmails() {
    console.log('Scanning emails from last 24 hours...');

    // Calculate date for 24 hours ago
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const dateStr = yesterday.toISOString().split('T')[0].replace(/-/g, '/');

    // Search for emails after yesterday
    const query = `after:${dateStr}`;

    try {
      const response = await this.gmail.users.messages.list({
        userId: 'me',
        q: query,
        maxResults: 500
      });

      const messages = response.data.messages || [];
      console.log(`Found ${messages.length} emails in last 24 hours`);

      let signalsCreated = 0;

      for (const message of messages) {
        try {
          const signals = await this.processMessage(message.id);
          signalsCreated += signals;
        } catch (error) {
          console.error(`Error processing message ${message.id}:`, error.message);
        }
      }

      console.log(`Created ${signalsCreated} signals from email scan`);
    } catch (error) {
      throw new Error(`Failed to scan emails: ${error.message}`);
    }
  }

  async processMessage(messageId) {
    const response = await this.gmail.users.messages.get({
      userId: 'me',
      id: messageId,
      format: 'full'
    });

    const message = response.data;
    const headers = message.payload.headers;

    // Extract key fields
    const subject = headers.find(h => h.name === 'Subject')?.value || '';
    const from = headers.find(h => h.name === 'From')?.value || '';
    const date = headers.find(h => h.name === 'Date')?.value || '';

    // Get email body
    const body = this.extractBody(message.payload);

    // Check for keyword matches
    const matchedKeywords = this.findKeywordMatches(subject, body);

    if (matchedKeywords.length === 0) {
      return 0;
    }

    // Extract sender domain
    const domain = this.extractDomain(from);
    if (!domain) {
      return 0;
    }

    // Find or create account by domain
    let account = this.db.findAccountByDomain(domain);
    if (!account) {
      // Extract name from email (heuristic)
      const accountName = this.extractAccountName(from, domain);
      this.db.createAccount({
        name: accountName,
        domain: domain
      });
      account = this.db.findAccountByDomain(domain);
    }

    // Insert signal
    this.db.insertSignal({
      account_id: account.id,
      signal_type: 'email_keyword_match',
      source: 'gmail',
      confidence: 0.7,
      metadata: {
        subject: subject,
        from: from,
        date: date,
        matched_keywords: matchedKeywords,
        snippet: body.substring(0, 200)
      }
    });

    console.log(`  - ${account.name}: matched keywords [${matchedKeywords.join(', ')}]`);
    return 1;
  }

  extractBody(payload) {
    let body = '';

    if (payload.body?.data) {
      body = Buffer.from(payload.body.data, 'base64').toString('utf8');
    } else if (payload.parts) {
      for (const part of payload.parts) {
        if (part.mimeType === 'text/plain' && part.body?.data) {
          body += Buffer.from(part.body.data, 'base64').toString('utf8');
        }
      }
    }

    return body;
  }

  findKeywordMatches(subject, body) {
    const text = `${subject} ${body}`.toLowerCase();
    const matched = [];

    for (const keyword of this.keywords) {
      if (text.includes(keyword.toLowerCase())) {
        matched.push(keyword);
      }
    }

    return matched;
  }

  extractDomain(email) {
    const match = email.match(/@([a-z0-9.-]+\.[a-z]{2,})/i);
    return match ? match[1].toLowerCase() : null;
  }

  extractAccountName(from, domain) {
    // Try to extract company name from email
    // e.g., "John Doe <john@acme.com>" or "john@acme.com"

    // If domain has company name, use it
    const domainParts = domain.split('.');
    const companyPart = domainParts[0];

    // Capitalize first letter
    return companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
  }

  async run() {
    try {
      console.log('Starting Gmail BDR scanner...');

      await this.authenticate();
      await this.scanEmails();

      console.log('Gmail scan complete!');
    } catch (error) {
      console.error('Error during Gmail scan:', error.message);
      throw error;
    } finally {
      this.db.close();
    }
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const scanner = new GmailBDRScanner();
  scanner.run().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default GmailBDRScanner;
