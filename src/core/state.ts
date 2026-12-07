import { fields } from '../domain/records'
import { controls, scenarios } from '../domain/controls'
import { seedWorkspace } from '../domain/seed'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Item, Parameters, Revision, Role, Snapshot, State } from './types'

function snapshot(items: Item[], parameters: Parameters, scenario: string): Snapshot {
  const records = items.map(item => ({ ...item, values: { ...item.values } }))
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    scenario,
    parameters: { ...parameters },
    inputs: records.map(item => item.name + ' · ' + item.id),
    records,
    result: evaluate(records, parameters),
  }
}

export function createWorkspace() {
  let current: State = readState() ?? seedWorkspace()
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      const existing = current.items.find(row => row.id === item.id)
      if (!existing) return '这条记录已不存在，请刷新后重试。'
      const items = current.items.map(row => (row.id === item.id ? item : row))
      const changed = fields.some(field => !Object.is(existing.values[field.key], item.values[field.key]))
      // 读值未变（如重试或刷新后再次保存同一份复测）：不新增留底，也不新增第二份演算。
      if (!changed) return commit({ ...current, items })
      // 读值修正与课堂结果在同一个提交里切换：任何一步失败都保留旧版。
      const previous = current.runs[0]
      const scenario = previous?.scenario ?? scenarios[0].name
      const parameters = previous ? { ...previous.parameters } : { ...scenarios[0].values }
      const selected = [...new Set([...(previous?.records ?? []).map(record => record.id), item.id])]
        .filter(id => items.some(row => row.id === id))
      const revision: Revision = {
        id: crypto.randomUUID(),
        itemId: item.id,
        name: item.name,
        at: new Date().toISOString(),
        before: { ...existing.values },
        after: { ...item.values },
      }
      try {
        const run = snapshot(items.filter(row => selected.includes(row.id)), parameters, scenario)
        return commit({ ...current, items, revisions: [revision, ...current.revisions], runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，已保留原有读值与课堂结果。'
      }
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        return commit({ ...current, runs: [snapshot(items, parameters, scenario), ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
  }
}

export const workspace = createWorkspace()
