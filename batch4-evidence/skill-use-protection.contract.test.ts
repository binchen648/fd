import { describe, expect, it } from 'vitest';
import { advanceSkillUseProtection, createSkillUseProtection, protectsFromSkillUse, readSkillUseProtectionDecision,
  type PendingSkillUseProtection, type SkillUseProtectionCommand } from '../packages/rules/src/ability/skill-use-protection';

const use = { id: 'use-1', round: 3, controllerId: 'opponent', sourceCardId: 'skill-1', abilityId: 'skill-effect' };
const guard = { protectorId: 'bradamante', sourceCardId: 'ring' };
const start = () => createSkillUseProtection(use, [guard], new Set());
function submit(state: PendingSkillUseProtection, type: SkillUseProtectionCommand['type'], mana = 2) {
  const d = readSkillUseProtectionDecision(state, 3, mana)!;
  const result = advanceSkillUseProtection(state, 3, mana, { actorId: d.actorId, decisionId: d.id, type });
  expect(result).toBeDefined();
  return result!;
}

describe('skill use protection continuation contract', () => {
  it('does not ask self, ask twice on the same use, or ask after using the ability this round', () => {
    expect(createSkillUseProtection(use, [guard, guard, { ...guard, protectorId: use.controllerId }], new Set()).offers).toEqual([guard]);
    expect(createSkillUseProtection(use, [guard], new Set([guard.protectorId])).stage).toBe('settled');
    expect(createSkillUseProtection({ ...use, round: 4 }, [guard], new Set()).stage).toBe('offer');
  });
  it('passing neither consumes the per-round use nor protects anybody', () => {
    const result = submit(start(), 'pass');
    expect(result.consumeRoundUseFor).toBeUndefined();
    expect(result.pending.stage).toBe('settled');
    expect(result.pending.recipientIds).toEqual([]);
  });
  it('asking consumes the use even if the opponent later pays', () => {
    const requested = submit(start(), 'ask');
    expect(requested.consumeRoundUseFor).toBe(guard.protectorId);
    const result = submit(requested.pending, 'pay');
    expect(result.manaPayment).toEqual({ playerId: use.controllerId, amount: 2 });
    expect(result.pending.recipientIds).toEqual([]);
  });
  it('with insufficient mana, offers only refuse, which protects only the responding player', () => {
    const pending = submit(start(), 'ask').pending;
    const d = readSkillUseProtectionDecision(pending, 3, 1)!;
    expect(d).toMatchObject({actorId: use.controllerId, options: ['refuse']});
    expect(advanceSkillUseProtection(pending, 3, 1, { type: 'pay', actorId: d.actorId, decisionId: d.id })).toBeUndefined();
    const result = submit(pending, 'refuse', 1);
    expect(result.manaPayment).toBeUndefined();
    expect(protectsFromSkillUse(result.pending, use, guard.protectorId)).toBe(true);
    expect(protectsFromSkillUse(result.pending, use, 'third-player')).toBe(false);
    expect(protectsFromSkillUse(result.pending, use, use.controllerId)).toBe(false);
  });
  it('does not extend protection to another use even of the same physical skill', () => {
    const result = submit(submit(start(), 'ask').pending, 'refuse');
    for (const unrelated of [{ ...use, id: 'use-2' }, { ...use, abilityId: 'another-effect' },
      { ...use, sourceCardId: 'copy' }, { ...use, round: 4 }, { ...use, controllerId: 'new-actor' }]) {
      expect(protectsFromSkillUse(result.pending, unrelated, guard.protectorId)).toBe(false);
    }
  });
  it('restores the same pending decision after serialization and rejects the wrong actor, round, or repeat', () => {
    const restored: PendingSkillUseProtection = JSON.parse(JSON.stringify(submit(start(), 'ask').pending));
    const d = readSkillUseProtectionDecision(restored, 3, 2)!;
    expect(advanceSkillUseProtection(restored, 3, 2, { type: 'pay', actorId: 'third', decisionId: d.id })).toBeUndefined();
    expect(advanceSkillUseProtection(restored, 4, 2, { type: 'pay', actorId: d.actorId, decisionId: d.id })).toBeUndefined();
    const command = { type: 'pay', actorId: d.actorId, decisionId: d.id } as const;
    const finished = advanceSkillUseProtection(restored, 3, 2, command)!;
    expect(advanceSkillUseProtection(finished.pending, 3, 2, command)).toBeUndefined();
  });
  it('processes multiple eligible protectors separately in the supplied turn order', () => {
    const state = createSkillUseProtection(use, [guard, { protectorId: 'second', sourceCardId: 'copied-ring' }], new Set());
    const first = submit(submit(state, 'ask').pending, 'refuse');
    const second = submit(submit(first.pending, 'ask').pending, 'pay');
    expect(second.pending.recipientIds).toEqual([guard.protectorId]);
    expect(second.manaPayment).toEqual({playerId:use.controllerId, amount:2});
  });
});
