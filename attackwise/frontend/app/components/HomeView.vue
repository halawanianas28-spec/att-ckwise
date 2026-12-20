<script setup lang="ts">
import type { SavedPlan } from '~/utils/plan-storage';

const ui = useUi();
const { workspace, createPlan, resumePlan, deleteSavedPlan, openUploadPrompt } = useWorkspace();

const planName = ref('');
const deleteCandidate = ref('');

async function submit() {
  if (await createPlan(planName.value)) planName.value = '';
}

function remove(plan: SavedPlan) {
  deleteSavedPlan(plan);
  deleteCandidate.value = '';
}

const savedPlanDate = (plan: SavedPlan) =>
  new Date(plan.updated).toLocaleString(ui.lang === 'ar' ? 'ar' : undefined, { dateStyle: 'medium', timeStyle: 'short' });
</script>

<template>
  <main class="wise-home">
    <div class="home-grid">
      <div class="home-left">
        <h1>{{ ui.tr('Threat modeling with MITRE ATT&CK', 'نمذجة التهديدات باستخدام MITRE ATT&CK') }}</h1>
        <p class="wise-tagline">
          {{ ui.tr('Create a plan, choose the techniques that apply to your organization, and track your defenses.', 'أنشئ خطة، واختر التقنيات التي تنطبق على مؤسستك، وتابع دفاعاتك.') }}
        </p>

        <section v-if="workspace.savedPlans.length" class="wise-saved-plans" :aria-label="ui.tr('Saved plans', 'الخطط المحفوظة')">
          <h2>{{ ui.tr('Your saved plans', 'خططك المحفوظة') }}</h2>
          <p>{{ ui.tr('Plans are saved automatically in this browser.', 'تُحفظ الخطط تلقائياً في هذا المتصفح.') }}</p>
          <ul>
            <li v-for="plan in workspace.savedPlans" :key="plan.id">
              <button class="saved-plan-open" type="button" :disabled="workspace.busy" @click="resumePlan(plan)">
                <strong>{{ plan.name }}</strong>
                <small>{{ ui.tr('Last saved', 'آخر حفظ') }} · {{ savedPlanDate(plan) }}</small>
              </button>
              <button
                v-if="deleteCandidate !== plan.id"
                class="saved-plan-delete"
                type="button"
                :aria-label="ui.tr('Delete plan', 'حذف الخطة') + ' ' + plan.name"
                @click="deleteCandidate = plan.id"
              >
                <AwIcon name="close" />
              </button>
              <span v-else class="saved-plan-confirm">
                <button type="button" class="danger" @click="remove(plan)">{{ ui.tr('Delete', 'حذف') }}</button>
                <button type="button" @click="deleteCandidate = ''">{{ ui.tr('Cancel', 'إلغاء') }}</button>
              </span>
            </li>
          </ul>
        </section>
      </div>

      <form class="wise-create" novalidate @submit.prevent="submit">
        <h2>{{ ui.tr('Create new threat plan', 'إنشاء خطة تهديد جديدة') }}</h2>
        <p class="create-sub">{{ ui.tr('Give your plan a name to get started.', 'أعطِ خطتك اسماً للبدء.') }}</p>
        <label for="plan-name">{{ ui.tr('Plan name', 'اسم الخطة') }}</label>
        <input
          id="plan-name"
          v-model="planName"
          name="planName"
          maxlength="100"
          required
          :placeholder="ui.tr('e.g. Financial Threat Plan', 'مثال: خطة التهديدات المالية')"
          :aria-invalid="!!workspace.error"
          aria-describedby="plan-error"
          :disabled="workspace.busy"
        />
        <p class="enterprise-only" dir="ltr">Enterprise ATT&amp;CK</p>
        <p v-if="workspace.error" id="plan-error" role="alert" class="wise-error">{{ workspace.error }}</p>
        <button class="wise-primary" type="submit" :disabled="workspace.busy">
          {{ workspace.busy ? ui.tr('Loading ATT&CK…', 'جارٍ تحميل ATT&CK…') : ui.tr('Start threat assessment', 'ابدأ تقييم التهديدات') }}
        </button>
        <button class="wise-import" type="button" @click="openUploadPrompt()">↑ {{ ui.tr('Open existing .json plan', 'فتح خطة .json موجودة') }}</button>
      </form>
    </div>

    <div class="wise-workflow-preview">
      <article>
        <h3>{{ ui.tr('Map the adversary', 'حدّد الخصم') }}</h3>
        <p>{{ ui.tr('Explore tactics and techniques and pick the threats that matter to you.', 'استكشف التكتيكات والتقنيات واختر التهديدات التي تهمّك.') }}</p>
      </article>
      <article>
        <h3>{{ ui.tr('Design your defense', 'صمّم دفاعك') }}</h3>
        <p>{{ ui.tr('Connect attacks to mitigations and assess how well they’re implemented.', 'اربط الهجمات بإجراءات التخفيف وقيّم مدى جودة تطبيقها.') }}</p>
      </article>
      <article>
        <h3>{{ ui.tr('Make risk visible', 'اجعل الخطر مرئياً') }}</h3>
        <p>{{ ui.tr('Find the gaps, set priorities and share an executive summary.', 'اكتشف الثغرات، وحدّد الأولويات، وشارك ملخصاً تنفيذياً.') }}</p>
      </article>
    </div>
  </main>
</template>
