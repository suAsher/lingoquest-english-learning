// Server bundle entry: the API validates with exactly the rules the browser uses.
export {
  MAX_USER_TURNS,
  MAX_TURN_CHARS,
  MAX_PARTNER_CHARS,
  ROLEPLAY_CONSENT_VERSION,
  ROLEPLAY_UUID,
  cleanText,
  normalizeTurnText,
  normalizeSource,
  sanitizeDebrief,
  mergeObjectives,
  initialObjectives,
  normalizeCards,
  userTurnCount,
} from "./model";
export { roleplayScenarios, findScenario, isScenarioId } from "./scenarios";
