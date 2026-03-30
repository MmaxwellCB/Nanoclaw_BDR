import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load scoring configuration
function loadConfig() {
  const configPath = path.join(__dirname, '../config/scoring-weights.json');
  return JSON.parse(fs.readFileSync(configPath, 'utf8'));
}

/**
 * Score ICP fit based on company attributes
 * @param {Object} account - Account data from Salesforce
 * @returns {number} Score 0-100
 */
export function scoreICPFit(account) {
  const config = loadConfig();
  const criteria = config.icp_criteria;
  let score = 0;

  // Software company check
  if (account.industry?.toLowerCase().includes('software') ||
      account.industry?.toLowerCase().includes('technology') ||
      account.type === 'Software Company') {
    score += criteria.software_company;
  }

  // Engineer count tiers
  const engineers = account.number_of_engineers || 0;
  if (engineers >= 500) {
    score += criteria.engineer_tiers['500_plus'];
  } else if (engineers >= 200) {
    score += criteria.engineer_tiers['200_to_499'];
  } else if (engineers >= 100) {
    score += criteria.engineer_tiers['100_to_199'];
  } else if (engineers >= 50) {
    score += criteria.engineer_tiers['50_to_99'];
  }

  // DevOps team presence
  if (account.has_devops_team === true ||
      account.description?.toLowerCase().includes('devops')) {
    score += criteria.has_devops_team;
  }

  // Enterprise segment
  if (account.annual_revenue >= 100000000 || // $100M+
      account.employees >= 1000 ||
      account.segment === 'Enterprise') {
    score += criteria.enterprise_segment;
  }

  return Math.min(100, score);
}

/**
 * Score trigger strength from signals
 * @param {Array} signals - Array of signal objects
 * @returns {number} Score 0-100
 */
export function scoreTriggers(signals) {
  const config = loadConfig();
  const triggerValues = config.trigger_values;
  let score = 0;
  let triggerCount = 0;

  const triggerSignals = signals.filter(s => s.type === 'trigger');

  triggerSignals.forEach(signal => {
    const signalType = signal.signal_type?.toLowerCase() || '';

    // High value triggers
    if (signalType.includes('renewal') && signal.days_until_event <= 60) {
      score += triggerValues.high_value.renewal_60_days;
      triggerCount++;
    } else if (signalType.includes('renewal') && signal.days_until_event <= 90) {
      score += triggerValues.high_value.renewal_90_days;
      triggerCount++;
    } else if (signalType.includes('executive') || signalType.includes('leadership')) {
      score += triggerValues.high_value.executive_change;
      triggerCount++;
    } else if (signalType.includes('funding')) {
      score += triggerValues.high_value.funding_round;
      triggerCount++;
    } else if (signalType.includes('compliance') || signalType.includes('audit')) {
      score += triggerValues.high_value.compliance_deadline;
      triggerCount++;
    }
    // Medium value triggers
    else if (signalType.includes('product launch')) {
      score += triggerValues.medium_value.product_launch;
      triggerCount++;
    } else if (signalType.includes('hiring') || signalType.includes('team growth')) {
      score += triggerValues.medium_value.team_growth;
      triggerCount++;
    } else if (signalType.includes('tech stack')) {
      score += triggerValues.medium_value.tech_stack_change;
      triggerCount++;
    } else if (signalType.includes('competitor')) {
      score += triggerValues.medium_value.competitor_mention;
      triggerCount++;
    }
    // Low value triggers
    else {
      score += triggerValues.low_value.general_inquiry;
      triggerCount++;
    }
  });

  // Bonus for multiple triggers
  if (triggerCount >= 3) {
    score *= 1.15;
  } else if (triggerCount >= 2) {
    score *= 1.1;
  }

  return Math.min(100, score);
}

/**
 * Score relationship strength
 * @param {Object} account - Account data
 * @param {Array} contacts - Contact records
 * @param {Array} signals - Signal records
 * @returns {number} Score 0-100
 */
export function scoreRelationship(account, contacts, signals) {
  const config = loadConfig();
  const factors = config.relationship_factors;
  let score = 0;

  // Check for champion
  const hasChampion = contacts.some(c =>
    c.role?.toLowerCase().includes('champion') ||
    c.engagement_level === 'High' ||
    c.influence_level === 'High'
  );
  if (hasChampion) {
    score += factors.champion_identified;
  }

  // Active engagement in last 30 days
  const recentEngagement = signals.some(s => {
    if (!s.created_date) return false;
    const daysAgo = Math.floor((Date.now() - new Date(s.created_date).getTime()) / (1000 * 60 * 60 * 24));
    return daysAgo <= 30;
  });
  if (recentEngagement) {
    score += factors.active_engagement;
  }

  // Multiple contacts
  const activeContacts = contacts.filter(c => c.status !== 'Inactive').length;
  if (activeContacts >= 3) {
    score += factors.multiple_contacts;
  } else if (activeContacts >= 2) {
    score += factors.multiple_contacts * 0.7;
  }

  // Recent interaction
  const lastTouchDate = account.last_activity_date;
  if (lastTouchDate) {
    const daysAgo = Math.floor((Date.now() - new Date(lastTouchDate).getTime()) / (1000 * 60 * 60 * 24));
    if (daysAgo <= 14) {
      score += factors.recent_interaction;
    } else if (daysAgo <= 30) {
      score += factors.recent_interaction * 0.6;
    }
  }

  // Penalty for cold accounts
  if (score === 0) {
    score = factors.cold_account;
  }

  return Math.min(100, score);
}

/**
 * Score play clarity from signals
 * @param {Array} signals - Signal records
 * @returns {number} Score 0-100
 */
export function scorePlayClarity(signals) {
  const config = loadConfig();
  const bonuses = config.play_clarity_bonuses;
  let score = 0;

  // Count signals per play
  const playSignals = {};
  signals.forEach(signal => {
    if (signal.detected_play) {
      playSignals[signal.detected_play] = (playSignals[signal.detected_play] || 0) + 1;
    }
  });

  const playsIdentified = Object.keys(playSignals).length;
  const maxSignalsForOnePlay = Math.max(...Object.values(playSignals), 0);

  // Score based on clarity
  if (playsIdentified === 1) {
    score += bonuses.single_clear_play;
    // Bonus for multiple signals pointing to same play
    if (maxSignalsForOnePlay >= 3) {
      score += bonuses.multiple_signals_one_play;
    }
  } else if (playsIdentified === 2) {
    score += bonuses.two_plays_identified;
  } else if (playsIdentified === 3) {
    score += bonuses.three_plays_identified;
  } else if (playsIdentified > 3) {
    // Too many plays = unclear focus
    score += bonuses.vague_signals;
  } else {
    // No clear play identified
    score += bonuses.vague_signals;
  }

  // Additional boost for high-confidence signals
  const highConfidenceSignals = signals.filter(s => s.confidence >= 80).length;
  if (highConfidenceSignals >= 3) {
    score *= 1.2;
  } else if (highConfidenceSignals >= 2) {
    score *= 1.1;
  }

  return Math.min(100, score);
}

/**
 * Score technical fit
 * @param {Object} account - Account data with tech stack info
 * @returns {number} Score 0-100
 */
export function scoreTechnicalFit(account) {
  const config = loadConfig();
  const criteria = config.technical_fit_criteria;
  let score = 0;

  const techStack = (account.tech_stack || '').toLowerCase();
  const description = (account.description || '').toLowerCase();
  const combined = techStack + ' ' + description;

  // Compatible tools
  const compatibleTools = ['jenkins', 'github actions', 'gitlab', 'circleci', 'bitbucket'];
  const hasCompatibleTool = compatibleTools.some(tool => combined.includes(tool));
  if (hasCompatibleTool) {
    score += criteria.known_compatible_tools;
  }

  // Cloud native
  if (combined.includes('cloud') || combined.includes('aws') ||
      combined.includes('azure') || combined.includes('gcp')) {
    score += criteria.cloud_native;
  }

  // Microservices
  if (combined.includes('microservice') || combined.includes('micro-service')) {
    score += criteria.microservices;
  }

  // Kubernetes
  if (combined.includes('kubernetes') || combined.includes('k8s')) {
    score += criteria.kubernetes;
  }

  // Legacy penalty
  if (combined.includes('monolith') || combined.includes('legacy')) {
    score = Math.max(score, criteria.legacy_monolith);
  }

  return Math.min(100, score);
}

/**
 * Calculate final weighted score for an account
 * @param {Object} account - Account data
 * @param {Array} signals - Signal records
 * @param {Array} contacts - Contact records
 * @param {Object} options - Optional config overrides
 * @returns {Object} Scoring breakdown and final score
 */
export function scoreAccount(account, signals, contacts, options = {}) {
  const config = loadConfig();
  const weights = config.component_weights;

  // Calculate component scores
  const icpScore = scoreICPFit(account);
  const triggerScore = scoreTriggers(signals);
  const relationshipScore = scoreRelationship(account, contacts, signals);
  const playScore = scorePlayClarity(signals);
  const techScore = scoreTechnicalFit(account);

  // Calculate weighted score
  let finalScore =
    (icpScore * weights.icp_fit) +
    (triggerScore * weights.trigger_strength) +
    (relationshipScore * weights.relationship) +
    (playScore * weights.play_clarity) +
    (techScore * weights.technical_fit);

  // Apply blockers
  const blockers = [];
  if (account.saas_prohibited === true) {
    finalScore *= config.blockers.saas_prohibited;
    blockers.push('saas_prohibited');
  }
  if (account.budget_frozen === true) {
    finalScore *= config.blockers.budget_frozen;
    blockers.push('budget_frozen');
  }
  if (account.recent_competitive_loss === true) {
    finalScore *= config.blockers.recent_competitive_win;
    blockers.push('recent_competitive_win');
  }
  if (contacts.length === 0 || !contacts.some(c => c.is_decision_maker === true)) {
    finalScore *= config.blockers.no_decision_maker_access;
    blockers.push('no_decision_maker_access');
  }

  // Data quality adjustment
  const dataQuality = determineDataQuality(account, signals, contacts);
  finalScore *= config.confidence_adjustments[dataQuality];

  // Determine tier
  const thresholds = config.thresholds;
  let tier;
  if (finalScore >= thresholds.tier_1_min) {
    tier = 'Tier 1';
  } else if (finalScore >= thresholds.tier_2_min) {
    tier = 'Tier 2';
  } else if (finalScore >= thresholds.tier_3_min) {
    tier = 'Tier 3';
  } else {
    tier = 'Disqualified';
  }

  return {
    final_score: Math.round(finalScore * 10) / 10,
    tier,
    components: {
      icp_fit: Math.round(icpScore * 10) / 10,
      trigger_strength: Math.round(triggerScore * 10) / 10,
      relationship: Math.round(relationshipScore * 10) / 10,
      play_clarity: Math.round(playScore * 10) / 10,
      technical_fit: Math.round(techScore * 10) / 10
    },
    blockers,
    data_quality: dataQuality,
    weights_applied: weights
  };
}

/**
 * Determine data quality level
 * @param {Object} account - Account data
 * @param {Array} signals - Signals
 * @param {Array} contacts - Contacts
 * @returns {string} Quality level
 */
function determineDataQuality(account, signals, contacts) {
  let score = 0;

  // Account completeness
  if (account.industry) score++;
  if (account.annual_revenue) score++;
  if (account.employees) score++;
  if (account.description) score++;

  // Signal richness
  if (signals.length >= 3) score += 2;
  else if (signals.length >= 1) score++;

  // Contact data
  if (contacts.length >= 2) score += 2;
  else if (contacts.length >= 1) score++;

  if (score >= 8) return 'high_data_quality';
  if (score >= 5) return 'medium_data_quality';
  if (score >= 3) return 'low_data_quality';
  return 'minimal_data';
}
