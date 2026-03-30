import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Load keywords from configuration file
 * @returns {Object} Keywords mapped to signal metadata
 */
export function loadKeywords() {
  const keywordsPath = path.join(__dirname, '../config/keywords.json');
  return JSON.parse(fs.readFileSync(keywordsPath, 'utf8'));
}

/**
 * Search text for keywords and return matches
 * @param {string} text - Text to search
 * @returns {Array} Array of matched keywords with metadata
 */
export function findKeywords(text) {
  const keywords = loadKeywords();
  const matches = [];
  const lowerText = text.toLowerCase();

  for (const [keyword, metadata] of Object.entries(keywords)) {
    if (lowerText.includes(keyword.toLowerCase())) {
      matches.push({
        keyword,
        ...metadata
      });
    }
  }

  return matches;
}

/**
 * Get all keywords for a specific play
 * @param {string} playName - Name of the play (e.g., "Control_Plane")
 * @returns {Array} Array of keywords for that play
 */
export function getKeywordsForPlay(playName) {
  const keywords = loadKeywords();
  const playKeywords = [];

  for (const [keyword, metadata] of Object.entries(keywords)) {
    if (metadata.play === playName) {
      playKeywords.push({
        keyword,
        ...metadata
      });
    }
  }

  return playKeywords;
}

/**
 * Get all keywords of a specific type
 * @param {string} type - Signal type (e.g., "trigger", "pain_signal", "tech_signal")
 * @returns {Array} Array of keywords of that type
 */
export function getKeywordsByType(type) {
  const keywords = loadKeywords();
  const typeKeywords = [];

  for (const [keyword, metadata] of Object.entries(keywords)) {
    if (metadata.type === type) {
      typeKeywords.push({
        keyword,
        ...metadata
      });
    }
  }

  return typeKeywords;
}
