const CORRUPTED_GRAIL_TOKEN_ID = 'sakura.corrupted-grail.infinite-mana';

export function hasPublicUnlimitedMana(
  tokens: readonly { id: string; visibility: string; stacks: number }[] | undefined,
): boolean {
  return tokens?.some(token => token.id === CORRUPTED_GRAIL_TOKEN_ID &&
    token.visibility === 'public' && Number.isFinite(token.stacks) && token.stacks > 0) ?? false;
}

export function PublicUnlimitedMana() {
  return <span role="img" aria-label="魔力无限" title="魔力无限">∞</span>;
}
