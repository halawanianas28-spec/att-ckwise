import { expect, test } from '@playwright/test';
import { calculateRisk, type DefenseInput } from '../app/utils/risk-calculation';
import { normalizeFormula, riskFormulas, type RiskFormula } from '../app/utils/risk-formulas';

/**
 * Pure maths checks for every risk formula (no browser). Values are worked out by hand in the comments.
 * Reference case: attack A = 8, two defenses D = 6 and D = 4.
 */
const d = (score: unknown, weight?: unknown, implementation?: unknown): DefenseInput => ({ score, weight, implementation });
const calc = (formula: RiskFormula, attack: unknown, defenses: DefenseInput[]) => calculateRisk(attack, defenses, formula);

test.describe('risk formulas', () => {
  test('list order and names', () => {
    expect(Object.keys(riskFormulas)).toEqual([
      'attackMinusDefense', 'defenseMinusAttack', 'proportional', 'cumulative', 'weighted',
      'implementation', 'meanProtection', 'weightedImplementation', 'weakest',
    ]);
    expect(riskFormulas.attackMinusDefense.ar).toBe('الهجوم − الدفاع');
    expect(riskFormulas.defenseMinusAttack.ar).toBe('الدفاع − الهجوم');
  });

  test('Attack − Defense uses the strongest defense', () => {
    expect(calc('attackMinusDefense', 8, [d(6), d(4)])).toEqual({ defense: 6, result: 2, risk: 2 }); // 8 − 6
    expect(calc('attackMinusDefense', 3, [d(9)])).toEqual({ defense: 9, result: -6, risk: 0 }); // defense stronger → negative, no risk
    expect(calc('attackMinusDefense', 8, [])).toEqual({ defense: 0, result: 8, risk: 8 }); // no defense → D = 0
  });

  test('Defense − Attack is the mirror: higher is better, risk is the same', () => {
    expect(calc('defenseMinusAttack', 8, [d(6), d(4)])).toEqual({ defense: 6, result: -2, risk: 2 }); // 6 − 8
    expect(calc('defenseMinusAttack', 3, [d(9)])).toEqual({ defense: 9, result: 6, risk: 0 }); // 9 − 3
    expect(calc('defenseMinusAttack', 8, [])).toEqual({ defense: 0, result: -8, risk: 8 });
    expect(calc('defenseMinusAttack', 5, [d(5)])).toEqual({ defense: 5, result: 0, risk: 0 }); // equal → covered
  });

  test('Residual risk after protection', () => {
    expect(calc('proportional', 8, [d(6), d(4)])).toEqual({ defense: 6, result: 3.2, risk: 3.2 }); // 8 × (1 − 0.6)
    expect(calc('proportional', 8, [d(10)]).result).toBe(0); // full defense removes all risk
    expect(calc('proportional', 3, [d(9)]).result).toBe(0.3); // never negative
  });

  test('Cumulative protection', () => {
    // 8 × (1 − 0.6) × (1 − 0.4) = 1.92; combined defense = 10 × (1 − 0.24) = 7.6
    expect(calc('cumulative', 8, [d(6), d(4)])).toEqual({ defense: 7.6, result: 1.92, risk: 1.92 });
    expect(calc('cumulative', 8, [d(6)]).result).toBe(3.2); // one defense = proportional
    expect(calc('cumulative', 10, [d(5), d(5), d(5)]).result).toBe(1.25); // 10 × 0.5³
  });

  test('Weighted defense protection', () => {
    expect(calc('weighted', 8, [d(6), d(4)]).result).toBe(4); // equal weights → mean 5 → 8 × 0.5
    expect(calc('weighted', 8, [d(6, 3), d(4, 1)])).toEqual({ defense: 5.5, result: 3.6, risk: 3.6 }); // (18 + 4) / 4
    expect(calc('weighted', 8, [d(6, 0), d(4, 11)]).result).toBe(4); // invalid weights fall back to 1
    expect(calc('weighted', 8, [d(6, 2.5), d(4)]).result).toBe(4); // weights must be whole numbers
  });

  test('Protection by implementation', () => {
    expect(calc('implementation', 8, [d(6, 1, 'full'), d(4, 1, 'partial')])).toEqual({ defense: 6, result: 3.2, risk: 3.2 }); // max(6, 2)
    expect(calc('implementation', 8, [d(6, 1, 'none'), d(4, 1, 'partial')])).toEqual({ defense: 2, result: 6.4, risk: 6.4 }); // max(0, 2)
    expect(calc('implementation', 8, [d(6, 1, 'none')]).result).toBe(8); // not implemented → no protection
    expect(calc('implementation', 8, [d(6, 1, 'full'), d(4)]).result).toBe(3.2); // missing implementation counts as full
    expect(calc('implementation', 8, [d(6, 1, 'maybe')]).result).toBe(3.2); // unknown level counts as full
    expect(calc('implementation', 8, []).result).toBe(8); // nothing to assess
  });

  test('Protection by average defense', () => {
    expect(calc('meanProtection', 8, [d(6), d(4)])).toEqual({ defense: 5, result: 4, risk: 4 }); // 8 × (1 − 0.5)
  });

  test('Weighted protection by implementation', () => {
    // (3·6·0 + 1·4·0.5) / (3 + 1) = 0.5 → 8 × 0.95
    expect(calc('weightedImplementation', 8, [d(6, 3, 'none'), d(4, 1, 'partial')])).toEqual({ defense: 0.5, result: 7.6, risk: 7.6 });
    expect(calc('weightedImplementation', 8, [d(6, 1, 'full'), d(4, 1, 'full')]).result).toBe(4); // all full, equal weights = mean
    expect(calc('weightedImplementation', 8, [d(6, 3, 'full'), d(4, 1, 'full')]).result).toBe(3.6); // all full = weighted
    expect(calc('weightedImplementation', 8, [d(6, 3)]).result).toBe(3.2); // default full
  });

  test('Weakest defense scenario', () => {
    expect(calc('weakest', 8, [d(6), d(4)])).toEqual({ defense: 4, result: 4.8, risk: 4.8 }); // 8 × (1 − 0.4)
  });

  test('every formula: missing or invalid scores give Not Rated, extremes stay in range', () => {
    const noAttack = { defense: null, result: null, risk: null, missing: 'attack' };
    const noDefense = { defense: null, result: null, risk: null, missing: 'defense' };
    for (const formula of Object.keys(riskFormulas) as RiskFormula[]) {
      const impl = formula === 'implementation' || formula === 'weightedImplementation' ? 'full' : undefined;
      expect(calc(formula, undefined, [d(5, 1, impl)]), formula).toEqual(noAttack); // attack not rated
      expect(calc(formula, 8, [d(5, 1, impl), d(undefined, 1, impl)]), formula).toEqual(noDefense); // a defense not rated
      expect(calc(formula, 11, [d(5, 1, impl)]), formula).toEqual(noAttack); // out of range
      expect(calc(formula, 7.5, [d(5, 1, impl)]), formula).toEqual(noAttack); // not a whole number
      for (let a = 0; a <= 10; a++)
        for (let x = 0; x <= 10; x++) {
          const r = calc(formula, a, [d(x, 1, impl), d(10 - x, 2, impl)]);
          expect(r.risk!, `${formula} A=${a} D=${x}`).toBeGreaterThanOrEqual(0);
          expect(r.risk!, `${formula} A=${a} D=${x}`).toBeLessThanOrEqual(10);
          expect(r.risk!, `${formula} A=${a} D=${x}`).toBeLessThanOrEqual(a); // a defense never adds risk
          expect(r.defense!, `${formula} A=${a} D=${x}`).toBeLessThanOrEqual(10);
        }
      // More protection never increases the remaining risk.
      for (let x = 0; x < 10; x++)
        expect(calc(formula, 8, [d(x + 1, 1, impl)]).risk!, formula).toBeLessThanOrEqual(calc(formula, 8, [d(x, 1, impl)]).risk!);
    }
  });

  test('plans saved with old formula names open with Attack − Defense', () => {
    expect(normalizeFormula('strongest')).toBe('attackMinusDefense');
    expect(normalizeFormula('average')).toBe('attackMinusDefense');
    expect(normalizeFormula('sum')).toBe('attackMinusDefense');
    expect(normalizeFormula('weakest')).toBe('weakest');
    expect(normalizeFormula('nonsense')).toBe('attackMinusDefense');
    expect(normalizeFormula(undefined)).toBe('attackMinusDefense');
    // An old id reaching the calculator directly is still calculated as Attack − Defense.
    expect(calculateRisk(8, [d(6)], 'strongest' as RiskFormula)).toEqual({ defense: 6, result: 2, risk: 2 });
  });
});
