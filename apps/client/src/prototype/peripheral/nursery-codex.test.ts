import { describe, expect, it } from 'vitest';
import { loadRealCodexEntries } from './peripheral-store';

describe('Nursery Rhyme Codex display (Gate B)', () => {
  it('shows complete 2-line printedText including 【殇】 play requirement for Jabberwock', () => {
    const entries = loadRealCodexEntries();
    const jabberwock = entries.find((e) => e.id === 'servant.nursery.skill.sc-nursery-3');
    expect(jabberwock).toBeDefined();
    expect(jabberwock!.rulesText).toContain('作为【殇】展示后洗入一名与你位于同一地点的对手的牌库中才可打出此牌');
    expect(jabberwock!.rulesText).toContain('残留：你的战斗阶段结束时，若你的交战对手控制与【殇】相同的攻击，关闭此牌。');
  });
});
