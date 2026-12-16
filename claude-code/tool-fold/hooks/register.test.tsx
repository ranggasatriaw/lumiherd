import { expect, test } from 'claude-code/testing'

const BASH = { stdout: 'a\nb\nc\n', stderr: '', interrupted: false }
const USE = {
  plugin: 'tool-fold',
  component: 'ToolUse',
  requestId: 't1',
  props: { tool_use_id: 't1', tool: 'Bash', input: { command: 'ls' }, isRunning: false, isErrored: false, isInterrupted: false, output: BASH },
} as const
const RESULT = {
  plugin: 'tool-fold',
  component: 'ToolResult',
  requestId: 't1',
  props: { tool_use_id: 't1', tool: 'Bash', output: BASH, isErrored: false },
} as const
const GROUP = {
  plugin: 'tool-fold',
  component: 'ToolGroup',
  requestId: 'g1',
  props: { calls: [{ tool_use_id: 't1', tool: 'Bash', input: { command: 'ls' }, isRunning: false, isErrored: false, isInterrupted: false, output: BASH }], isActive: false, isExpanded: false },
} as const

test('a row folds its result and a press opens it', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  for (const surface of ['terminal', 'desktop'] as const) {
    const row = await $.ui.mount({ ...USE, surface })
    expect((await row.find({ type: 'Text', text: /lines/ }))?.text).toBe('· 3 lines')
    const closed = await $.ui.mount({ ...RESULT, surface })
    expect(await closed.find({ type: 'Text', text: /engine/ })).toBeUndefined()
    await closed.unmount()
    await row.press({ key: 'fold-t1' })
    const opened = await $.ui.mount({ ...RESULT, surface })
    expect((await opened.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
    // The card's own button, under the result, closes it too.
    await opened.press({ key: 'fold-end-t1' })
    expect(await opened.find({ type: 'Text', text: /engine/ })).toBeUndefined()
    await opened.unmount()
    await row.unmount()
  }
})

test('a group folds and a press unfolds it into a card', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  for (const surface of ['terminal', 'desktop'] as const) {
    const group = await $.ui.mount({ ...GROUP, surface })
    expect(await group.find({ type: 'Text', text: /call/ })).toBeUndefined()
    await group.press({ key: 'fold-group-t1' })
    expect((await group.find({ type: 'Text', text: /call/ }))?.text).toBe('1 call')
    await group.press({ key: 'fold-end-group-t1' })
    expect(await group.find({ type: 'Text', text: /call/ })).toBeUndefined()
    await group.unmount()
  }
})

test('a diff shows until it is folded', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const output = { filePath: '/a.ts', structuredPatch: [{ lines: ['+x', '+y', '-z', ' same'] }] }
  const edit = { tool_use_id: 'e1', tool: 'Edit', isErrored: false, output }
  const use = { plugin: 'tool-fold', component: 'ToolUse', requestId: 'e1', surface: 'terminal', props: { ...edit, input: {}, isRunning: false, isInterrupted: false } } as const
  const result = { plugin: 'tool-fold', component: 'ToolResult', requestId: 'e1', surface: 'terminal', props: edit } as const
  const row = await $.ui.mount(use)
  const opened = await $.ui.mount(result)
  expect((await opened.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await opened.unmount()
  await row.press({ key: 'fold-e1' })
  expect((await row.find({ type: 'Text', text: /−/ }))?.text).toBe('· +2 −1')
  const closed = await $.ui.mount(result)
  expect(await closed.find({ type: 'Text', text: /engine/ })).toBeUndefined()
  await closed.unmount()
  await row.unmount()
})
