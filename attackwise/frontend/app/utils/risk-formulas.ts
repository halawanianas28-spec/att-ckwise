/**
 * Risk formulas offered in the final report.
 * A = attack score (0–10); D = scores of the selected defenses linked to the attack (0–10);
 * w = defense importance (1–10, default 1); C = implementation (full 1, partial 0.5, none 0).
 * `hint` explains in plain words what the formula calculates.
 */
export const riskFormulas = {
  attackMinusDefense: {
    en: 'Attack − Defense',
    ar: 'الهجوم − الدفاع',
    expression: 'A − max(D)',
    hintEn: 'Attack score minus the strongest selected defense. Lower is better; below 0 means the defense is stronger than the attack.',
    hintAr: 'درجة الهجوم ناقص أقوى دفاع مختار. الأقل أفضل؛ أقل من 0 يعني أن الدفاع أقوى من الهجوم.',
  },
  defenseMinusAttack: {
    en: 'Defense − Attack',
    ar: 'الدفاع − الهجوم',
    expression: 'max(D) − A',
    hintEn: 'Strongest selected defense minus the attack score. Higher is better; above 0 means the defense is stronger than the attack.',
    hintAr: 'أقوى دفاع مختار ناقص درجة الهجوم. الأعلى أفضل؛ أكبر من 0 يعني أن الدفاع أقوى من الهجوم.',
  },
  proportional: {
    en: 'Residual risk after protection',
    ar: 'الخطر المتبقي بعد نسبة الحماية',
    expression: 'A × (1 − max(D) / 10)',
    hintEn: 'The strongest defense removes a percentage of the attack: a defense of 6 removes 60%.',
    hintAr: 'أقوى دفاع يزيل نسبة من الهجوم: دفاع بدرجة 6 يزيل 60% منه.',
  },
  cumulative: {
    en: 'Cumulative protection',
    ar: 'الحماية التراكمية للدفاعات',
    expression: 'A × ∏(1 − Dᵢ / 10)',
    hintEn: 'Each defense removes its percentage from what is left. Similar defenses can overstate protection.',
    hintAr: 'كل دفاع يزيل نسبته مما تبقى من الخطر. الدفاعات المتشابهة قد تبالغ في تقدير الحماية.',
  },
  weighted: {
    en: 'Weighted defense protection',
    ar: 'الحماية بمتوسط الدفاع المرجّح',
    expression: 'A × (1 − Σ(wᵢ × Dᵢ) / Σwᵢ / 10)',
    hintEn: 'Average of the defenses weighted by importance (set in the table, 1–10), used as a protection percentage.',
    hintAr: 'متوسط الدفاعات مرجّحاً بأهميتها (تُحدَّد في الجدول من 1 إلى 10)، ويُستخدم كنسبة حماية.',
  },
  implementation: {
    en: 'Protection by implementation',
    ar: 'الحماية حسب درجة التطبيق',
    expression: 'A × (1 − max(Dᵢ × Cᵢ) / 10)',
    hintEn: 'Each defense counts by how well it is implemented (full 1, partial 0.5, none 0); the best result is used.',
    hintAr: 'كل دفاع يُحسب حسب درجة تطبيقه (كامل 1، جزئي 0.5، غير مطبق 0)، ويُستخدم أفضل ناتج.',
  },
  meanProtection: {
    en: 'Protection by average defense',
    ar: 'الحماية بمتوسط الدفاعات',
    expression: 'A × (1 − mean(D) / 10)',
    hintEn: 'Average of all selected defenses used as a protection percentage. All defenses count equally.',
    hintAr: 'متوسط كل الدفاعات المختارة يُستخدم كنسبة حماية. كل الدفاعات لها نفس الأهمية.',
  },
  weightedImplementation: {
    en: 'Weighted protection by implementation',
    ar: 'الحماية المرجّحة حسب درجة التطبيق',
    expression: 'A × (1 − Σ(wᵢ × Dᵢ × Cᵢ) / Σwᵢ / 10)',
    hintEn: 'Combines importance and implementation. A defense that is not implemented still counts in the weights but adds no protection.',
    hintAr: 'يجمع بين الأهمية ودرجة التطبيق. الدفاع غير المطبق يبقى ضمن الأوزان لكنه لا يضيف حماية.',
  },
  weakest: {
    en: 'Weakest defense scenario',
    ar: 'سيناريو أضعف دفاع',
    expression: 'A × (1 − min(D) / 10)',
    hintEn: 'Conservative: protection is only as good as the weakest selected defense.',
    hintAr: 'تقدير متحفظ: الحماية بقدر أضعف دفاع مختار فقط.',
  },
} as const;

export type RiskFormula = keyof typeof riskFormulas;
export const DEFAULT_FORMULA: RiskFormula = 'attackMinusDefense';

/** Formula ids saved by earlier versions → current id (same maths where possible). */
const LEGACY: Record<string, RiskFormula> = { strongest: 'attackMinusDefense', average: 'attackMinusDefense', sum: 'attackMinusDefense' };

export const isRiskFormula = (value: unknown): value is RiskFormula => typeof value === 'string' && Object.hasOwn(riskFormulas, value);
export const normalizeFormula = (value: unknown): RiskFormula =>
  isRiskFormula(value) ? value : typeof value === 'string' && LEGACY[value] ? LEGACY[value] : DEFAULT_FORMULA;

/** Subtraction formulas can go negative; protection formulas stay between 0 and A. */
export const isSubtraction = (formula: RiskFormula) => formula === 'attackMinusDefense' || formula === 'defenseMinusAttack';
/** Only "Defense − Attack" reads the other way round: a higher result is better. */
export const higherIsBetter = (formula: RiskFormula) => formula === 'defenseMinusAttack';
export const usesWeights = (formula: RiskFormula) => formula === 'weighted' || formula === 'weightedImplementation';
export const usesImplementation = (formula: RiskFormula) => formula === 'implementation' || formula === 'weightedImplementation';
export const validWeight = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;

/** Implementation level → coefficient Cᵢ. */
export const implementationValue: Record<string, number> = { full: 1, partial: 0.5, none: 0 };
