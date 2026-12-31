import test from 'node:test'
import assert from 'node:assert/strict'
import { materialJira, prepareFile } from '@/client/pages/GeneratePage/material'
import { generationPrompt, ticket } from '@/client/dsh/generation'

test('Excel 和 CSV 附件只检查文件元数据，保留原文件且不从表格预填 Jira', async () => {
  class OriginalFile extends File {
    override async arrayBuffer(): Promise<ArrayBuffer> {
      throw new Error('不应读取表格字节')
    }
    override async text(): Promise<string> {
      throw new Error('不应解码表格')
    }
  }
  for (const ext of ['xlsx', 'XLS', 'CSV']) {
    const original = new OriginalFile(['Jira: DEMO-1234\n'], '验收.' + ext)
    const item = await prepareFile(original)
    assert.equal(item.file, original)
    assert.equal(materialJira([item]), undefined)
    const note = await prepareFile(new File(['Jira: TEST-42'], '需求.md'))
    assert.equal(materialJira([item, note]), 'TEST-42')
  }
})

test('拒绝空表格文件、超限和伪造后缀，允许原始大小上限', async () => {
  for (const [name, max] of [
    ['用例.xlsx', 5 * 1024 * 1024],
    ['用例.xls', 5 * 1024 * 1024],
    ['用例.csv', 256 * 1024],
  ] as const) {
    const file = new File([new Uint8Array(max)], name)
    assert.equal((await prepareFile(file)).file, file)
    await assert.rejects(prepareFile(new File([], name)), /文件为空/)
    await assert.rejects(prepareFile(new File([file, 'x'], name)), /不能超过/)
    await assert.rejects(prepareFile(new File(['x'], name + '.exe')), /请选择/)
  }
})

test('两种测试阶段都要求 DSH 读取原始表格，普通文本附件无需 Office', () => {
  const csv = new File(['标题,步骤\n添加商品,点击按钮'], '用例.csv')
  const issue = ticket('https://jira.example.org/browse/DEMO-1234')!
  for (const folder of ['jira/DEMO-1234', 'regression/orders/create']) {
    const prompt = (files: File[]) =>
      generationPrompt('abc', issue, { text: '', files }, [], false, folder)
    for (const ext of ['xlsx', 'XLS']) {
      const result = prompt([csv, new File(['test'], '测试表.' + ext)])
      assert.match(result, /2 个附件/)
      assert.match(result, /office/)
      assert.match(result, /document_convert.*临时 ODS/)
      assert.match(result, /工作表/)
      assert.match(result, /操作与预期逐项对应/)
      assert.match(result, /空 cases/)
      assert.doesNotMatch(result, /测试表|添加商品|ego-browser|merges/)
    }
    assert.match(prompt([csv]), /操作与预期逐项对应/)
    assert.doesNotMatch(prompt([csv]), /office/)
    assert.doesNotMatch(
      prompt([new File(['说明'], '需求.txt')]),
      /office|工作表/,
    )
  }
})

test('验收和回归的表格提示按执行编号区分变体，分别提交完整用例和待补齐项', () => {
  const issue = ticket('DEMO-1234')!
  for (const folder of ['jira/DEMO-1234', 'regression/orders/create']) {
    for (const ext of ['xlsx', 'xls', 'csv']) {
      const input = { text: '', files: [new File(['sample'], '样例.' + ext)] }
      const prompt = generationPrompt('abc', issue, input, [], false, folder, [
        'pc',
        'mb',
      ])
      assert.match(prompt, /不同执行编号.*原用例编号.*不得合并/)
      assert.match(prompt, /同一执行编号的多行步骤按原序/)
      assert.match(prompt, /重名时附执行编号/)
      assert.match(prompt, /待开测窗口或版本复核.*仍生成草稿/)
      assert.match(prompt, /待补齐.*只列入 questions，不放入 cases/)
      assert.match(prompt, /每个变体单独一条.*缺失内容.*解除条件/)
      assert.match(prompt, /仍提交其他完整用例/)
      assert.match(prompt, /工作表（如有）和原行号/)
      assert.doesNotMatch(prompt, /按编号和标题分组/)
    }
  }
})
