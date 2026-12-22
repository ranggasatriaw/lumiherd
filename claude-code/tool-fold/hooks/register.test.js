import { expect, test } from 'claude-code/testing';
const BASH = { stdout: 'a\nb\nc\n', stderr: '', interrupted: false };
const USE = {
    plugin: 'tool-fold',
    component: 'ToolUse',
    requestId: 't1',
    props: { tool_use_id: 't1', tool: 'Bash', input: { command: 'ls' }, isRunning: false, isErrored: false, isInterrupted: false, output: BASH },
};
const RESULT = {
    plugin: 'tool-fold',
    component: 'ToolResult',
    requestId: 't1',
    props: { tool_use_id: 't1', tool: 'Bash', output: BASH, isErrored: false },
};
const GROUP = {
    plugin: 'tool-fold',
    component: 'ToolGroup',
    requestId: 'g1',
    props: { calls: [{ tool_use_id: 't1', tool: 'Bash', input: { command: 'ls' }, isRunning: false, isErrored: false, isInterrupted: false, output: BASH }], isActive: false, isExpanded: false },
};
test('a row folds its result and a press opens it', async ($, on) => {
    on('ui.render', ($, e) => {
        const { Text } = $.ui.resolve(e);
        return <Text>engine</Text>;
    });
    const row = await $.ui.mount({ ...USE, surface: 'terminal' });
    expect((await row.find({ type: 'Text', text: /lines/ }))?.text).toBe('· 3 lines');
    const closed = await $.ui.mount({ ...RESULT, surface: 'terminal' });
    expect(await closed.find({ type: 'Text', text: /engine/ })).toBeUndefined();
    await closed.unmount();
    await row.press({ key: 'fold-t1' });
    const opened = await $.ui.mount({ ...RESULT, surface: 'terminal' });
    expect((await opened.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine');
    // The card's own button, under the result, closes it too.
    await opened.press({ key: 'fold-end-t1' });
    expect(await opened.find({ type: 'Text', text: /engine/ })).toBeUndefined();
    await opened.unmount();
    await row.unmount();
});
test("a group keeps Claude Code's own line, with a bullet for its state", async ($, on) => {
    on('ui.render', ($, e) => {
        const { Text } = $.ui.resolve(e);
        return <Text>engine</Text>;
    });
    const group = await $.ui.mount({ ...GROUP, surface: 'terminal' });
    expect((await group.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine');
    expect((await group.find({ type: 'Text', text: /●/ }))?.props.color).toBe('success');
    expect(await group.find({ type: 'Button' })).toBeUndefined();
    await group.unmount();
    const failed = await $.ui.mount({ ...GROUP, surface: 'terminal', props: { ...GROUP.props, calls: [{ ...GROUP.props.calls[0], isErrored: true }] } });
    expect((await failed.find({ type: 'Text', text: /●/ }))?.props.color).toBe('error');
    await failed.unmount();
});
test('off the terminal every row is the app\'s own', async ($, on) => {
    on('ui.render', ($, e) => {
        const { Text } = $.ui.resolve(e);
        return <Text>engine</Text>;
    });
    for (const surface of ['desktop', 'vscode', 'mobile']) {
        for (const what of [USE, RESULT, GROUP]) {
            const ui = await $.ui.mount({ ...what, surface });
            expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine');
            expect(await ui.find({ type: 'Text', text: /lines|●|Collapse/ })).toBeUndefined();
            expect(await ui.find({ type: 'Button' })).toBeUndefined();
            await ui.unmount();
        }
    }
});
test('a diff shows until it is folded', async ($, on) => {
    on('ui.render', ($, e) => {
        const { Text } = $.ui.resolve(e);
        return <Text>engine</Text>;
    });
    const output = { filePath: '/a.ts', structuredPatch: [{ lines: ['+x', '+y', '-z', ' same'] }] };
    const edit = { tool_use_id: 'e1', tool: 'Edit', isErrored: false, output };
    const use = { plugin: 'tool-fold', component: 'ToolUse', requestId: 'e1', surface: 'terminal', props: { ...edit, input: {}, isRunning: false, isInterrupted: false } };
    const result = { plugin: 'tool-fold', component: 'ToolResult', requestId: 'e1', surface: 'terminal', props: edit };
    const row = await $.ui.mount(use);
    const opened = await $.ui.mount(result);
    expect((await opened.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine');
    await opened.unmount();
    await row.press({ key: 'fold-e1' });
    expect((await row.find({ type: 'Text', text: /−/ }))?.text).toBe('· +2 −1');
    const closed = await $.ui.mount(result);
    expect(await closed.find({ type: 'Text', text: /engine/ })).toBeUndefined();
    await closed.unmount();
    await row.unmount();
});
