import { atom, read, update } from 'claude-code'
import type { Register, StateDollar } from 'claude-code'

import type { Open } from '../types'

// tool_use_id (or a group's first one) -> opened or closed by a click. Absent: the
// default, closed unless the call errored or its result is a diff.
const open = atom({ plugin: 'tool-fold', key: 'open' } as const, {}, { shape: 'open-1' })

function isOpen(map: Open, id: string, byDefault: boolean) {
  return map[id] ?? byDefault
}

function isDiff(output: unknown) {
  return Array.isArray((output as { structuredPatch?: unknown } | null | undefined)?.structuredPatch)
}

function toggle($: StateDollar, id: string, now: boolean) {
  return update($, open, map => {
    const entries: [string, boolean][] = [...Object.entries(map).filter(([k]) => k !== id), [id, !now]]
    return Object.fromEntries(entries.slice(-500))
  })
}

// A card's background: the terminal's own band behind a prompt you sent. The apps
// have no such key, and draw their cards themselves.
function cardColor(surface: string) {
  return surface === 'terminal' ? 'userMessageBackground' : undefined
}

function lines(text: unknown) {
  return typeof text === 'string' && text.trim() ? text.trimEnd().split('\n').length : 0
}

// What a closed container hides, in a few words; null when it hides nothing.
function hidden(tool: string, output: unknown, errored: boolean): string | null {
  if (output == null) return null
  if (errored || typeof output === 'string') {
    const n = lines(output)
    return n ? `${n} line${n === 1 ? '' : 's'}` : null
  }
  const o = output as Record<string, unknown>
  if (tool === 'Bash') {
    const n = lines(o.stdout) + lines(o.stderr)
    return n ? `${n} line${n === 1 ? '' : 's'}` : null
  }
  const hunks = o.structuredPatch
  if (Array.isArray(hunks)) {
    let add = 0
    let del = 0
    for (const h of hunks) for (const l of (h as { lines?: string[] }).lines ?? []) {
      if (l.startsWith('+')) add += 1
      else if (l.startsWith('-')) del += 1
    }
    return add || del ? `+${add} −${del}` : null
  }
  return 'result'
}

export const register: Register = on => {
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const p = e.props
    if (p.isExpanded) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const row = await next(e)
    const hint = p.isRunning ? null : hidden(p.tool, p.output, p.isErrored)
    if (!hint) {
      return (
        <Box flexDirection="row" gap={1}>
          <Text> </Text>
          {row}
        </Box>
      )
    }
    const shown = isOpen(await read($, open), p.tool_use_id, p.isErrored || isDiff(p.output))
    return (
      <Box key={`row-${p.tool_use_id}`} flexDirection="row" gap={1}>
        <Box marginTop={1}>
          <Button key={`fold-${p.tool_use_id}`} plain label={shown ? '▼' : '▶'} onPress={() => toggle($, p.tool_use_id, shown)}>
            <Text color="inactive" hover={{ color: 'claude' }}>{shown ? '▼' : '▶'}</Text>
          </Button>
        </Box>
        {row}
        {!shown && (
          <Box marginTop={1} flexShrink={0}>
            <Text color="inactive">· {hint}</Text>
          </Box>
        )}
      </Box>
    )
  })

  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    const p = e.props
    if (p.isExpanded) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    if (!hidden(p.tool, p.output, p.isErrored)) return next(e)
    if (!isOpen(await read($, open), p.tool_use_id, p.isErrored || isDiff(p.output))) return <Box />
    return (
      <Box key={`card-${p.tool_use_id}`} marginLeft={2} paddingX={1} flexDirection="column" borderStyle="round"
        borderColor={p.isErrored ? 'error' : 'subtle'} backgroundColor={cardColor(e.surface)}>
        {await next(e)}
        <Button key={`fold-end-${p.tool_use_id}`} plain label="▲ Collapse" onPress={() => toggle($, p.tool_use_id, true)}>
          <Text color="inactive" hover={{ color: 'claude' }}>▲ Collapse</Text>
        </Button>
      </Box>
    )
  })

  // A group's line also opens on a click of its text, in full and with no card:
  // Claude Code's own, which a mod can't turn off. Its line is indented two columns
  // where a row has its bullet: the group's goes there.
  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    const p = e.props
    const id = p.calls[0]?.tool_use_id
    if (p.isExpanded || !id) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const key = `group-${id}`
    const shown = isOpen(await read($, open), key, false)
    const arrow = (
      <Button key={`fold-${key}`} plain label={shown ? '▼' : '▶'} onPress={() => toggle($, key, shown)}>
        <Text color="inactive" hover={{ color: 'claude' }}>{shown ? '▼' : '▶'}</Text>
      </Button>
    )
    const state = p.calls.some(c => c.isErrored) ? 'error' : p.isActive || p.calls.some(c => c.isRunning) ? 'inactive' : 'success'
    const bullet = <Text color={state}>●</Text>
    if (!shown) {
      return (
        <Box key={`row-${key}`} flexDirection="row" gap={1}>
          <Box marginTop={1}>{arrow}</Box>
          {await next(e)}
          <Box position="absolute" top={1} left={2}>{bullet}</Box>
        </Box>
      )
    }
    return (
      <Box flexDirection="column" marginTop={1}>
        <Box key={`row-${key}`} flexDirection="row" gap={1}>
          {arrow}
          {bullet}
          <Text color="inactive">{p.calls.length === 1 ? '1 call' : `${p.calls.length} calls`}</Text>
        </Box>
        <Box key={`card-${key}`} marginLeft={2} paddingX={1} flexDirection="column" borderStyle="round" borderColor="subtle"
          backgroundColor={cardColor(e.surface)}>
          {await next({ ...e, props: { ...p, isExpanded: true } })}
          <Button key={`fold-end-${key}`} plain label="▲ Collapse" onPress={() => toggle($, key, true)}>
            <Text color="inactive" hover={{ color: 'claude' }}>▲ Collapse</Text>
          </Button>
        </Box>
      </Box>
    )
  })
}
