import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { randomUUID } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DB_PATH = '/Users/mmaxwell/Claude/nanoclaw/data/bdr-automation.db';
const SCHEMA_PATH = join(__dirname, '../database/schema.sql');

/**
 * Database class for BDR automation system
 * Provides methods for managing accounts, contacts, signals, outreach, and queue
 */
export class BDRDatabase {
  constructor(dbPath = DB_PATH) {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
  }

  /**
   * Initialize database with schema
   */
  initialize() {
    try {
      const schema = readFileSync(SCHEMA_PATH, 'utf-8');
      this.db.exec(schema);
      return { success: true };
    } catch (error) {
      throw new Error(`Failed to initialize database: ${error.message}`);
    }
  }

  /**
   * Close database connection
   */
  close() {
    this.db.close();
  }

  // ==================== ACCOUNT METHODS ====================

  /**
   * Insert or update an account
   * @param {Object} accountData - Account data
   * @returns {string} Account ID
   */
  upsertAccount(accountData) {
    const {
      id = randomUUID(),
      salesforce_account_id,
      name,
      domain,
      website,
      industry,
      employee_count,
      engineer_count,
      annual_revenue,
      is_target_industry,
      is_target_size,
      is_target_geography,
      icp_score,
      intent_score,
      engagement_score,
      fit_score,
      current_score,
      primary_play,
      play_confidence,
    } = accountData;

    const stmt = this.db.prepare(`
      INSERT INTO accounts (
        id, salesforce_account_id, name, domain, website, industry,
        employee_count, engineer_count, annual_revenue,
        is_target_industry, is_target_size, is_target_geography, icp_score,
        intent_score, engagement_score, fit_score, current_score,
        primary_play, play_confidence, updated_at
      ) VALUES (
        @id, @salesforce_account_id, @name, @domain, @website, @industry,
        @employee_count, @engineer_count, @annual_revenue,
        @is_target_industry, @is_target_size, @is_target_geography, @icp_score,
        @intent_score, @engagement_score, @fit_score, @current_score,
        @primary_play, @play_confidence, CURRENT_TIMESTAMP
      )
      ON CONFLICT(id) DO UPDATE SET
        salesforce_account_id = COALESCE(@salesforce_account_id, salesforce_account_id),
        name = COALESCE(@name, name),
        domain = COALESCE(@domain, domain),
        website = COALESCE(@website, website),
        industry = COALESCE(@industry, industry),
        employee_count = COALESCE(@employee_count, employee_count),
        engineer_count = COALESCE(@engineer_count, engineer_count),
        annual_revenue = COALESCE(@annual_revenue, annual_revenue),
        is_target_industry = COALESCE(@is_target_industry, is_target_industry),
        is_target_size = COALESCE(@is_target_size, is_target_size),
        is_target_geography = COALESCE(@is_target_geography, is_target_geography),
        icp_score = COALESCE(@icp_score, icp_score),
        intent_score = COALESCE(@intent_score, intent_score),
        engagement_score = COALESCE(@engagement_score, engagement_score),
        fit_score = COALESCE(@fit_score, fit_score),
        current_score = COALESCE(@current_score, current_score),
        primary_play = COALESCE(@primary_play, primary_play),
        play_confidence = COALESCE(@play_confidence, play_confidence),
        updated_at = CURRENT_TIMESTAMP
      ON CONFLICT(domain) DO UPDATE SET
        salesforce_account_id = COALESCE(@salesforce_account_id, salesforce_account_id),
        name = COALESCE(@name, name),
        website = COALESCE(@website, website),
        industry = COALESCE(@industry, industry),
        employee_count = COALESCE(@employee_count, employee_count),
        engineer_count = COALESCE(@engineer_count, engineer_count),
        annual_revenue = COALESCE(@annual_revenue, annual_revenue),
        is_target_industry = COALESCE(@is_target_industry, is_target_industry),
        is_target_size = COALESCE(@is_target_size, is_target_size),
        is_target_geography = COALESCE(@is_target_geography, is_target_geography),
        icp_score = COALESCE(@icp_score, icp_score),
        intent_score = COALESCE(@intent_score, intent_score),
        engagement_score = COALESCE(@engagement_score, engagement_score),
        fit_score = COALESCE(@fit_score, fit_score),
        current_score = COALESCE(@current_score, current_score),
        primary_play = COALESCE(@primary_play, primary_play),
        play_confidence = COALESCE(@play_confidence, play_confidence),
        updated_at = CURRENT_TIMESTAMP
    `);

    stmt.run({
      id,
      salesforce_account_id: salesforce_account_id || null,
      name,
      domain: domain || null,
      website: website || null,
      industry: industry || null,
      employee_count: employee_count || null,
      engineer_count: engineer_count || null,
      annual_revenue: annual_revenue || null,
      is_target_industry: is_target_industry !== undefined ? is_target_industry : null,
      is_target_size: is_target_size !== undefined ? is_target_size : null,
      is_target_geography: is_target_geography !== undefined ? is_target_geography : null,
      icp_score: icp_score !== undefined ? icp_score : null,
      intent_score: intent_score !== undefined ? intent_score : null,
      engagement_score: engagement_score !== undefined ? engagement_score : null,
      fit_score: fit_score !== undefined ? fit_score : null,
      current_score: current_score !== undefined ? current_score : null,
      primary_play: primary_play || null,
      play_confidence: play_confidence !== undefined ? play_confidence : null,
    });

    // Return the actual account ID (either from existing or newly created)
    if (domain) {
      const account = this.db.prepare('SELECT id FROM accounts WHERE domain = ?').get(domain);
      return account.id;
    }
    return id;
  }

  /**
   * Find account by domain or create new account from email
   * @param {string} domain - Account domain
   * @param {string} fromEmail - Email address to extract account info
   * @returns {Object} Account
   */
  findOrCreateAccountByDomain(domain, fromEmail = null) {
    // Try to find existing account
    let account = this.db.prepare('SELECT * FROM accounts WHERE domain = ?').get(domain);

    if (!account) {
      // Create new account
      const accountId = this.upsertAccount({
        name: domain, // Will be updated later with enriched data
        domain,
        website: `https://${domain}`,
      });

      account = this.db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
    }

    return account;
  }

  /**
   * Find account by name or create new account
   * @param {string} name - Account name
   * @returns {Object} Account
   */
  findOrCreateAccountByName(name) {
    // Try to find existing account (case-insensitive)
    let account = this.db.prepare('SELECT * FROM accounts WHERE LOWER(name) = LOWER(?)').get(name);

    if (!account) {
      // Create new account
      const accountId = this.upsertAccount({ name });
      account = this.db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
    }

    return account;
  }

  /**
   * Update account score
   * @param {string} accountId - Account ID
   * @param {number} score - New score
   */
  updateAccountScore(accountId, score) {
    const stmt = this.db.prepare(`
      UPDATE accounts
      SET current_score = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(score, accountId);
  }

  /**
   * Update account play
   * @param {string} accountId - Account ID
   * @param {string} play - Play name
   * @param {number} confidence - Confidence score
   */
  updateAccountPlay(accountId, play, confidence) {
    const stmt = this.db.prepare(`
      UPDATE accounts
      SET primary_play = ?, play_confidence = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(play, confidence, accountId);
  }

  /**
   * Get accounts with recent signals
   * @param {Object} options - Query options
   * @returns {Array} Accounts
   */
  getAccountsWithRecentSignals(options = {}) {
    const {
      daysBack = 7,
      minSignals = 1,
      limit = 100,
      offset = 0,
    } = options;

    const stmt = this.db.prepare(`
      SELECT
        a.*,
        COUNT(s.id) as signal_count,
        MAX(s.detected_at) as latest_signal_at
      FROM accounts a
      INNER JOIN signals s ON a.id = s.account_id
      WHERE s.detected_at >= datetime('now', '-' || ? || ' days')
        AND s.is_active = 1
      GROUP BY a.id
      HAVING COUNT(s.id) >= ?
      ORDER BY signal_count DESC, latest_signal_at DESC
      LIMIT ? OFFSET ?
    `);

    return stmt.all(daysBack, minSignals, limit, offset);
  }

  /**
   * Get top scored accounts for queue
   * @param {Object} options - Query options
   * @returns {Array} Accounts
   */
  getTopAccounts(options = {}) {
    const {
      minScore = 50,
      limit = 20,
      offset = 0,
      withRecentSignals = true,
    } = options;

    let query = `
      SELECT DISTINCT a.*
      FROM accounts a
      WHERE a.current_score >= ?
    `;

    if (withRecentSignals) {
      query += `
        AND EXISTS (
          SELECT 1 FROM signals s
          WHERE s.account_id = a.id
            AND s.detected_at >= datetime('now', '-7 days')
            AND s.is_active = 1
        )
      `;
    }

    query += `
      ORDER BY a.current_score DESC, a.last_signal_at DESC
      LIMIT ? OFFSET ?
    `;

    const stmt = this.db.prepare(query);
    return stmt.all(minScore, limit, offset);
  }

  // ==================== CONTACT METHODS ====================

  /**
   * Insert a contact
   * @param {Object} contactData - Contact data
   * @returns {string} Contact ID
   */
  insertContact(contactData) {
    const {
      id = randomUUID(),
      account_id,
      salesforce_contact_id,
      name,
      email,
      title,
      department,
      seniority_level,
      persona,
      persona_confidence,
      engagement_score,
    } = contactData;

    const stmt = this.db.prepare(`
      INSERT INTO contacts (
        id, account_id, salesforce_contact_id, name, email, title,
        department, seniority_level, persona, persona_confidence, engagement_score
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
      ON CONFLICT(email) DO UPDATE SET
        account_id = COALESCE(?, account_id),
        name = COALESCE(?, name),
        title = COALESCE(?, title),
        department = COALESCE(?, department),
        seniority_level = COALESCE(?, seniority_level),
        persona = COALESCE(?, persona),
        persona_confidence = COALESCE(?, persona_confidence),
        engagement_score = COALESCE(?, engagement_score),
        updated_at = CURRENT_TIMESTAMP
    `);

    stmt.run(
      id, account_id, salesforce_contact_id || null, name, email,
      title || null, department || null, seniority_level || null,
      persona || null, persona_confidence || null, engagement_score || 0,
      account_id, name, title, department, seniority_level,
      persona, persona_confidence, engagement_score
    );

    // Return the actual contact ID
    const contact = this.db.prepare('SELECT id FROM contacts WHERE email = ?').get(email);
    return contact.id;
  }

  /**
   * Get contacts for an account
   * @param {string} accountId - Account ID
   * @returns {Array} Contacts
   */
  getContacts(accountId) {
    const stmt = this.db.prepare(`
      SELECT * FROM contacts
      WHERE account_id = ?
      ORDER BY engagement_score DESC, created_at DESC
    `);
    return stmt.all(accountId);
  }

  // ==================== SIGNAL METHODS ====================

  /**
   * Insert a signal
   * @param {Object} signalData - Signal data
   * @returns {string} Signal ID
   */
  insertSignal(signalData) {
    const {
      id = randomUUID(),
      account_id,
      source,
      signal_type,
      confidence,
      detected_play,
      title,
      description,
      evidence,
      url,
      expires_at,
    } = signalData;

    const stmt = this.db.prepare(`
      INSERT INTO signals (
        id, account_id, source, signal_type, confidence, detected_play,
        title, description, evidence, url, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id, account_id, source, signal_type,
      confidence || null, detected_play || null,
      title || null, description || null,
      evidence ? JSON.stringify(evidence) : null,
      url || null, expires_at || null
    );

    // Update account's last_signal_at
    this.db.prepare(`
      UPDATE accounts
      SET last_signal_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(account_id);

    return id;
  }

  /**
   * Get signals for an account
   * @param {string} accountId - Account ID
   * @param {Object} options - Query options
   * @returns {Array} Signals
   */
  getSignals(accountId, options = {}) {
    const {
      activeOnly = true,
      signalType = null,
      source = null,
      limit = 100,
      offset = 0,
    } = options;

    let query = 'SELECT * FROM signals WHERE account_id = ?';
    const params = [accountId];

    if (activeOnly) {
      query += ' AND is_active = 1';
    }

    if (signalType) {
      query += ' AND signal_type = ?';
      params.push(signalType);
    }

    if (source) {
      query += ' AND source = ?';
      params.push(source);
    }

    query += ' ORDER BY detected_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const stmt = this.db.prepare(query);
    const signals = stmt.all(...params);

    // Parse evidence JSON
    return signals.map(signal => ({
      ...signal,
      evidence: signal.evidence ? JSON.parse(signal.evidence) : null,
    }));
  }

  /**
   * Get top N signals for an account
   * @param {string} accountId - Account ID
   * @param {Object} options - Query options
   * @returns {Array} Top signals
   */
  getTopSignals(accountId, options = {}) {
    const {
      limit = 5,
      minConfidence = 0.5,
      activeOnly = true,
    } = options;

    let query = `
      SELECT * FROM signals
      WHERE account_id = ?
    `;
    const params = [accountId];

    if (activeOnly) {
      query += ' AND is_active = 1';
    }

    if (minConfidence) {
      query += ' AND confidence >= ?';
      params.push(minConfidence);
    }

    query += `
      ORDER BY confidence DESC, detected_at DESC
      LIMIT ?
    `;
    params.push(limit);

    const stmt = this.db.prepare(query);
    const signals = stmt.all(...params);

    // Parse evidence JSON
    return signals.map(signal => ({
      ...signal,
      evidence: signal.evidence ? JSON.parse(signal.evidence) : null,
    }));
  }

  // ==================== OUTREACH METHODS ====================

  /**
   * Insert an outreach draft
   * @param {Object} draftData - Draft data
   * @returns {string} Draft ID
   */
  insertOutreachDraft(draftData) {
    const {
      id = randomUUID(),
      account_id,
      contact_id,
      channel,
      play,
      subject_line,
      body,
      call_opener,
      discovery_questions,
      status = 'draft',
    } = draftData;

    const stmt = this.db.prepare(`
      INSERT INTO outreach_drafts (
        id, account_id, contact_id, channel, play,
        subject_line, body, call_opener, discovery_questions, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id, account_id, contact_id || null, channel, play || null,
      subject_line || null, body || null, call_opener || null,
      discovery_questions ? JSON.stringify(discovery_questions) : null,
      status
    );

    return id;
  }

  // ==================== QUEUE METHODS ====================

  /**
   * Insert a queue entry
   * @param {Object} queueData - Queue data
   * @returns {string} Queue entry ID
   */
  insertQueueEntry(queueData) {
    const {
      id = randomUUID(),
      queue_date,
      account_id,
      rank,
      score,
      play,
      why_now,
      priority = 'medium',
      status = 'pending',
    } = queueData;

    const stmt = this.db.prepare(`
      INSERT INTO queue_entries (
        id, queue_date, account_id, rank, score, play,
        why_now, priority, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(queue_date, account_id) DO UPDATE SET
        rank = ?,
        score = ?,
        play = ?,
        why_now = ?,
        priority = ?,
        updated_at = CURRENT_TIMESTAMP
    `);

    stmt.run(
      id, queue_date, account_id, rank, score, play,
      why_now || null, priority, status,
      rank, score, play, why_now, priority
    );

    return id;
  }

  /**
   * Get queue for a specific date
   * @param {string} date - Queue date (YYYY-MM-DD)
   * @returns {Array} Queue entries with account details
   */
  getQueueForDate(date) {
    const stmt = this.db.prepare(`
      SELECT
        q.*,
        a.name as account_name,
        a.domain as account_domain,
        a.industry as account_industry,
        a.current_score as account_score
      FROM queue_entries q
      INNER JOIN accounts a ON q.account_id = a.id
      WHERE q.queue_date = ?
      ORDER BY q.rank ASC
    `);

    return stmt.all(date);
  }
}

// Export singleton instance
export default new BDRDatabase();
