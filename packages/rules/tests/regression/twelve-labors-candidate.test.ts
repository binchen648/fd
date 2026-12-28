import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import { isTwelveLaborsAbility, isTwelveLaborsCandidate, twelveLaborsPermanentPower, validTwelveLaborsForRestore } from '../../src/ability/twelve-labors';
import { createPostOpeningSession } from '../acceptance/seven-roster-test-helpers';

const archive = () => JSON.parse(readFileSync('data/authoring/servants/servant.herc.playtest.json','utf8'));

describe('Twelve Labors candidate authoring/negative boundary', () => {
  it('loads exactly three printed originals and no loader blocking issue', () => {
    const a=archive();
    expect(a.deck).toHaveLength(12);
    expect(a.cards).toHaveLength(3);
    const pack=loadAuthoringJson(a);
    expect(pack.report).toEqual([]);
    for(const c of Object.values(pack.cards)) {
      expect(c.cardFace.cost).toBe(1);
      expect(c.cardFace.basePower).toBe(5);
      expect(c.abilities.some(a=>isTwelveLaborsAbility(a))).toBe(true);
    }
  });
  it('rejects an unsupported sibling effect and trigger substitution', () => {
    for (const mutate of [
      (a:any)=>a.cards[0].abilities[1].effects.push({type:'adjust_mana',amount:100}),
      (a:any)=>a.cards[0].abilities[1].activation.trigger='after_controller_defeated',
      (a:any)=>a.cards[0].abilities[1].responseWindow={order:'turn_order'},
      (a:any)=>a.cards[0].abilities[1].execution.allowedOperations=['move_card'],
      (a:any)=>a.cards[0].abilities[1].visibility={scope:'public'},
      (a:any)=>a.cards[0].abilities[1].nested={effects:[{type:'settle_twelve_labors_loss'}]},
    ]) {
      const a=archive(); mutate(a);
      expect(isTwelveLaborsCandidate(a.cards[0].abilities[1])).toBe(true);
      expect(isTwelveLaborsAbility(a.cards[0].abilities[1],'authoring')).toBe(false);
      expect(loadAuthoringJson(a).report).not.toEqual([]);
    }
  });
  it('unrelated production source gets no bonus and a fabricated historical receipt fails closed', () => {
    const {state}=createPostOpeningSession({seed:31,preserveRosterOrder:true});
    expect(twelveLaborsPermanentPower(state,state.cards[0]!)).toBe(0);
    expect(validTwelveLaborsForRestore(state)).toBe(true);
    state.abilityRuntime!.abilityUsage['twelve-labors-consumed:'+JSON.stringify([state.cards[0]!.instanceId,'forged-result'])]=1;
    expect(validTwelveLaborsForRestore(state)).toBe(false);
  });
});
