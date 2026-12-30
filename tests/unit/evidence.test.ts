import assert from 'node:assert/strict'
import test from 'node:test'
import {
  describeExecutionError,
  readStepResults,
} from '@/client/utils/evidence'

test('新旧通信异常均突出中文原因，原始错误保留在详情中', () => {
  const detail = 'DeepSeek Messages transport failed'
  for (const text of [detail, '模型通信失败（' + detail + '）。'])
    assert.deepEqual(describeExecutionError(text), {
      title: '模型通信失败',
      detail,
    })
  assert.deepEqual(describeExecutionError('模型请求超时（TIMEOUT）。'), {
    title: '模型请求超时',
    detail: 'TIMEOUT',
  })
  assert.deepEqual(describeExecutionError('其他异常'), {
    title: '执行异常',
    detail: '其他异常',
  })
  assert.equal(describeExecutionError('模型通信失败').detail, '')
})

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
