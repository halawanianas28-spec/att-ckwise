import { validScore } from './planning-state';
import { higherIsBetter, implementationValue, isSubtraction, normalizeFormula, usesImplementation, validWeight, type RiskFormula } from './risk-formulas';

/** One selected defense linked to the attack: its score D, importance weight w and implementation level C. */
export interface DefenseInput {
  score: unknown;
  /** 1–10, defaults to 1 when missing or invalid. Only used by weighted formulas. */
  weight?: unknown;
  /** 'full' | 'partial' | 'none'. Only used by implementation formulas; missing or unknown counts as 'full'. */
  implementation?: unknown;
}

export interface RiskResult {
  /** Combined defense score D used by the formula (0–10). */
  defense: number | null;
  /** What the formula returns, exactly as displayed. */
  result: number | null;
  /** Remaining risk on a 0–10 scale (0 = fully covered, 10 = no protection). Drives colours, status and the risk index. */
  risk: number | null;
  /** Why the result is Not Rated: the attack score or a defense score is missing. */
  missing?: 'attack' | 'defense';
}

const round = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number) => Math.max(0, Math.min(10, value));
const notRated = (missing: 'attack' | 'defense'): RiskResult => ({ defense: null, result: null, risk: null, missing });

export function calculateRisk(attack: unknown, defenses: DefenseInput[], requested: RiskFormula): RiskResult {
  const formula = normalizeFormula(requested); // tolerate ids from older versions
  if (!validScore(attack)) return notRated('attack');
  if (defenses.some((d) => !validScore(d.score))) return notRated('defense');
  const scores = defenses.map((d) => d.score as number);
  const weights = defenses.map((d) => (validWeight(d.weight) ? d.weight : 1));
  let coefficients: number[] = [];
  if (usesImplementation(formula))
    coefficients = defenses.map((d) => (typeof d.implementation === 'string' && Object.hasOwn(implementationValue, d.implementation) ? implementationValue[d.implementation]! : 1));

  const n = scores.length;
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  // With no selected defense, D = 0 for every formula.
  let defense = 0;
  if (n) {
    switch (formula) {
      case 'attackMinusDefense':
      case 'defenseMinusAttack':
      case 'proportional':
        defense = Math.max(...scores);
        break;
      case 'cumulative':
        // Effective protection of independent layers: 10 × (1 − ∏(1 − Dᵢ/10)).
        defense = 10 * (1 - scores.reduce((p, d) => p * (1 - d / 10), 1));
        break;
      case 'weighted':
        defense = sum(scores.map((d, i) => weights[i]! * d)) / sum(weights);
        break;
      case 'implementation':
        defense = Math.max(...scores.map((d, i) => d * coefficients[i]!));
        break;
      case 'meanProtection':
        defense = sum(scores) / n;
        break;
      case 'weightedImplementation':
        defense = sum(scores.map((d, i) => weights[i]! * d * coefficients[i]!)) / sum(weights);
        break;
      case 'weakest':
        defense = Math.min(...scores);
        break;
    }
  }

  let result: number;
  let risk: number;
  if (isSubtraction(formula)) {
    const gap = attack - defense; // remaining risk; negative = defense stronger than attack
    result = higherIsBetter(formula) ? defense - attack : gap;
    risk = clamp(gap);
  } else {
    result = attack * (1 - defense / 10);
    risk = clamp(result);
  }
  return { defense: round(defense), result: round(result), risk: round(risk) };
}
