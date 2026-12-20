import { reactive } from 'vue';
import { referenceLabels } from '~/utils/reference-labels';
import { parentLabels } from '~/utils/reference-labels-parents';
import { subLabels } from '~/utils/reference-labels-subs';
import { mitigationDescriptionsAr } from '~/utils/mitigation-descriptions';
import { d3fendLabelsAr, d3fendTacticsAr } from '~/utils/d3fend-labels';
import { d3fendArtifactsAr, d3fendRelationsAr, platformsAr } from '~/utils/d3fend-evidence-labels';

const d3 = (id?: string) => (id && id.startsWith('d3f:') ? d3fendLabelsAr[id.slice(4)] : undefined);

export type Lang = 'ar' | 'en';
export type Theme = 'indigo' | 'ember';

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Preference applies to this session only. */
  }
};

const ui = reactive({
  lang: (read('attackwise-language') === 'en' ? 'en' : 'ar') as Lang,
  theme: (read('attackwise-theme') === 'ember' ? 'ember' : 'indigo') as Theme,
  /** Technique search, shared by the header and the attack step. */
  search: '',

  tr(en: string, ar: string): string {
    return ui.lang === 'ar' ? ar : en;
  },
  /** Arabic display label when one exists; the dataset's English name otherwise. */
  name(item: { name: string; attackID: string }): string {
    if (ui.lang !== 'ar') return item.name;
    return d3(item.attackID)?.[0] || referenceLabels[item.attackID] || parentLabels[item.attackID] || (item.attackID.includes('.') ? subLabels[item.name] : '') || item.name;
  },
  /** Arabic description for an ATT&CK mitigation when one exists; the dataset text otherwise. */
  desc(attackID: string | undefined, english: string): string {
    if (ui.lang !== 'ar' || !attackID) return english;
    return d3(attackID)?.[1] || mitigationDescriptionsAr[attackID] || english;
  },
  /** Arabic name of a D3FEND tactic (Detect, Harden, ...). */
  d3Tactic(tactic: string): string {
    return ui.lang === 'ar' ? d3fendTacticsAr[tactic] || tactic : tactic;
  },
  /** D3FEND relation verb (filters, produces, ...). */
  rel(verb: string): string {
    return ui.lang === 'ar' ? d3fendRelationsAr[verb] || verb : verb;
  },
  /** D3FEND digital artifact (Email, File, ...). */
  artifact(name: string): string {
    return ui.lang === 'ar' ? d3fendArtifactsAr[name] || name : name;
  },
  /** ATT&CK platform name; OS and product names stay as they are. */
  platform(name: string): string {
    return ui.lang === 'ar' ? platformsAr[name] || name : name;
  },
  /** True when an Arabic description exists for this item. */
  hasDesc(attackID: string | undefined): boolean {
    return !!attackID && (!!d3(attackID) || !!mitigationDescriptionsAr[attackID]);
  },
  /** Translates the mapping-source strings built by the planner. */
  source(text: string): string {
    if (ui.lang !== 'ar') return text;
    return text
      .replace('User-defined mapping · Not an official ATT&CK relationship', 'ربط يدوي · ليس علاقة رسمية من ATT&CK')
      .replace('D3FEND inferred mapping', 'علاقة مستنتجة من D3FEND')
      .replace('Mapping type not specified', 'نوع العلاقة غير محدد')
      .replace('Direct mapping', 'علاقة مباشرة')
      .replace('Parent mapping', 'علاقة عبر التقنية الأم');
  },
  toggle() {
    ui.lang = ui.lang === 'ar' ? 'en' : 'ar';
    store('attackwise-language', ui.lang);
    apply();
  },
  setTheme(theme: Theme) {
    ui.theme = theme;
    store('attackwise-theme', theme);
    apply();
  },
});

function apply() {
  const root = document.documentElement;
  root.lang = ui.lang;
  root.dir = ui.lang === 'ar' ? 'rtl' : 'ltr';
  root.dataset.attackwiseTheme = ui.theme;
}

let applied = false;

/** Language, theme and shared search. One instance for the whole app. */
export function useUi() {
  if (!applied && typeof document !== 'undefined') {
    applied = true;
    apply();
  }
  return ui;
}
