<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { controls } from '../domain/controls'
import { fields } from '../domain/records'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const historical = computed(() => Boolean(signed.value && run.value && run.value.id !== app.state.runs[0]?.id))
function handoffOf(id: string) {
  return app.state.handoffs.find(item => item.runId === id)
}
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
            <StatusPill v-if="handoffOf(row.id)" :tone="row.id === app.state.runs[0]?.id ? 'good' : 'neutral'">{{ row.id === app.state.runs[0]?.id ? '已签发' : '历史版本' }}</StatusPill>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="historical" class="signed-note">这份讲义已随上午班发放，保留为历史版本；导出内容与签发时逐字一致，下午班请使用最新演算另行签发。</p>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
        <section class="panel">
          <h2>签发快照 · 正反读值与参数</h2>
          <p>以下为该次演算冻结的读值与参数，随凭证导出，复核员可照着手算。</p>
          <div v-if="run.records.length" class="table-scroll"><table>
            <thead><tr><th scope="col">记录</th>
              <th v-for="field in fields" :key="field.key" scope="col">{{ field.label }} <small v-if="field.unit">{{ field.unit }}</small></th>
            </tr></thead>
            <tbody><tr v-for="record in run.records" :key="record.id"><th scope="row">{{ record.name }}</th>
              <td v-for="field in fields" :key="field.key">{{ record.values[field.key] }}</td>
            </tr></tbody>
          </table></div>
          <ul class="inline-list">
            <li v-for="field in controls" :key="field.key">{{ field.label }} {{ run.parameters[field.key] }} {{ field.unit }}</li>
          </ul>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
