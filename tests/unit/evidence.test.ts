import assert from 'node:assert/strict'
import test from 'node:test'
import { readStepResults } from '@/client/utils/evidence'

test('用实际步骤编号关联结果，缺失步骤不会导致后续结果错位', () => {
  const { results, note } = readStepResults(
    '1. PASS 已保存 1.png（12 KB）\r\n3. FAIL 数量仍为 1\n10. BLOCKED 缺少数据',
    10,
  )
  assert.equal(note, '')
  assert.equal(results.get(1)?.actual, '已保存 1.png（12 KB）')
  assert.equal(results.has(2), false)
  assert.deepEqual(results.get(3), { status: 'FAIL', actual: '数量仍为 1' })
  assert.deepEqual(results.get(10), { status: 'BLOCKED', actual: '缺少数据' })
})

test('保留任务提示和未能匹配步骤的原始回执', () => {
  const { results, note } = readStepResults(
    '任务已中断\n1. PASS 已打开\n1. FAIL 其他结果\n3. PASS 超出范围',
    2,
  )
  assert.equal(results.get(1)?.actual, '已打开')
  assert.equal(note, '任务已中断\n1. FAIL 其他结果\n3. PASS 超出范围')
})
