/** Render only the typed, already actor-scoped journal receipt; do not inspect
 * an opponent card or repeat arbitrary backend text. */
export function facedownActivationNotice(fact: unknown, viewerPlayerId?: string): string | undefined {
  if (!viewerPlayerId || !fact || typeof fact !== 'object') return;
  const row = fact as Record<string, unknown>;
  if (row.kind === 'resolution' && row.actor === viewerPlayerId && row.privateAbility === 'facedown_activation_forbidden') {
    return '\u300a\u62f7\u95ee\u6280\u672f\u300b\uff1a\u5f53\u524d\u89c4\u5219\u7981\u6b62\u6fc0\u6d3b\u6240\u9009\u6697\u7f6e\u653b\u51fb\uff0c\u672c\u6b21\u80fd\u529b\u5df2\u6d88\u8017\u3002';
  }
}
