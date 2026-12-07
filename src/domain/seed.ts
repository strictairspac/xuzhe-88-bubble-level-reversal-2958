import type { Item, Revision, Snapshot, State } from '../core/types'
import { evaluate } from './analysis'
import { scenarios } from './controls'
import { seedRecords } from './records'

// C 尺上午被摔前的读值。同一台面复测后读值已更新，旧值留在上午班签发讲义的快照与修订留底中。
const beforeRemeasure: Record<string, number> = { positive: 1.25, negative: -1.15, gain: 0.2 }

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()

function demoSnapshot(items: Item[], at: string): Snapshot {
  const scenario = scenarios[0]
  const parameters = { ...scenario.values }
  const records = items.map(item => ({ ...item, values: { ...item.values } }))
  return {
    id: crypto.randomUUID(),
    at,
    scenario: scenario.name,
    parameters,
    inputs: records.map(item => item.name + ' · ' + item.id),
    records,
    result: evaluate(records, parameters),
  }
}

export function seedWorkspace(): State {
  const items = structuredClone(seedRecords)
  const remeasured = items.find(item => item.id === 'LV03')
  const morningItems = items.map(item => (item.id === 'LV03' ? { ...item, values: { ...beforeRemeasure } } : item))
  // 上午班：复测前读值演算并签发，讲义已随堂发放。
  const morning = demoSnapshot(morningItems, ago(5))
  // 复测后：修正与课堂结果一起切换，下午班讲义尚未签发。
  const corrected = demoSnapshot(items, ago(1.5))
  const revision: Revision = {
    id: crypto.randomUUID(),
    itemId: 'LV03',
    name: remeasured?.name ?? 'LV03',
    at: ago(2),
    before: { ...beforeRemeasure },
    after: { ...(remeasured?.values ?? beforeRemeasure) },
    note: 'C 尺上午被摔，同一台面复测后更新读值，零偏由在限内变为边界需复测。',
  }
  return {
    items,
    runs: [corrected, morning],
    handoffs: [{ runId: morning.id, at: ago(4.5), note: '上午班讲义已随堂发放，学生人手一份。' }],
    revisions: [revision],
    role: 'operator',
  }
}
