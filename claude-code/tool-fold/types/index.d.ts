export type Open = Record<string, boolean>

declare module 'claude-code' {
  interface PluginState {
    'tool-fold': { open: Shaped<Open> }
  }
}
