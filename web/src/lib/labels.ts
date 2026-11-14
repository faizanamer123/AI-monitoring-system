/** Shared labels for capability status chips. */
export const SCORED_LABEL = { scored: 'Tested', offline: 'Tested offline', 'not-scored': 'Not tested yet' } as const;
export const statusLabel = (status: 'default' | 'opt-in', _flag?: string) =>
  status === 'default' ? 'On by default' : 'Optional, off by default';
