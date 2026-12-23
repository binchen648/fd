import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans, referenceSevenServants } from './seven-roster-test-helpers';

const auth = { persistenceSecret: 'shakespeare-preview-test', persistenceScope: 'shakespeare:preview' };
const owner = 'p4';
const faces: {id:string;printedText:string}[] = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8')).cards;
const definitionId = 'master.maiya.skill.ascension';
function session(shakespeare: boolean) {
  const startingServantIds = [...referenceSevenServants] as string[];
  if (shakespeare) startingServantIds[3] = 'servant.shakespeare';
  return createPostOpeningSession({ ...auth, seed: 63, preserveRosterOrder: true, humanPlayerIds: humans, startingServantIds });
}

describe('owner-only Shakespeare ascension preview', () => {
  it('offers a definition only to its owner, including after signed restoration', () => {
    const original = session(true);
    for (const m of [original, restoreMatchSession(original.serializeSession(), auth)]) {
      expect(m.state.players.find(p => p.id === owner)).toMatchObject({ masterCardId: 'master.maiya', servantCardId: 'servant.shakespeare' });
      const projection = m.projectToClientState(owner);
      expect(projection).toHaveProperty('ownAscensionPreview', { definitionId, name: expect.any(String), rulesText: faces.find(c=>c.id===definitionId)!.printedText });
      expect(projection.view.cards.some(c => c.definitionId === definitionId)).toBe(false);
      expect(JSON.stringify(projection)).not.toContain('master-ascension:'+owner+':'+definitionId);
      for (const viewer of ['p1', 'spectator:ascension']) {
        expect(m.projectToClientState(viewer)).not.toHaveProperty('ownAscensionPreview');
        expect(JSON.stringify(m.projectToClientState(viewer))).not.toContain(definitionId);
      }
    }
    expect(session(false).projectToClientState(owner)).not.toHaveProperty('ownAscensionPreview');
  });

  it('prefers a native grant and never converts a closed grant back into a preview', () => {
    const m = session(true);
    advanceAbilityPhase(m.state, 'action', 7);
    m.state.round.prioritySeat = 4;
    const source = m.state.cards.find(c => c.ownerPlayerId === owner && c.definitionId === 'servant.shakespeare.skill.sc-shakespeare-2')!;
    const result = m.dispatchPlayerAction(owner, {type:'activate_ability', cardInstanceId:source.instanceId, abilityId:'sc-shakespeare-2.role-reversal'});
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
    const own = m.projectToClientState(owner);
    expect(own).not.toHaveProperty('ownAscensionPreview');
    const granted = own.view.cards.find(c => c.definitionId === definitionId);
    expect(granted?.masterAscension).toBeDefined();
    m.state.abilityRuntime!.cardState[granted!.instanceId]!.faceDown = true;
    expect(m.projectToClientState(owner)).not.toHaveProperty('ownAscensionPreview');
  });

  it('also projects the complete printed face for the independently seated Kayneth', () => {
    const ids = [...referenceSevenServants] as string[]; ids[0]='servant.shakespeare';
    const m=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:ids});
    const id='master.kayneth.skill.ascension', snap=m.projectToClientState('p1');
    expect(snap.ownAscensionPreview?.rulesText).toBe(faces.find(c=>c.id===id)!.printedText);
    expect(snap.ownAscensionPreview?.definitionId).toBe(id);
    expect(snap.view.legalActions.some(a=>JSON.stringify(a).includes(id))).toBe(false);
  });
  it('uses the current servant identity, not former ownership', () => {
    const m = session(true);
    m.state.players.find(p => p.id === owner)!.servantCardId = 'servant.artoria-alt';
    expect(m.projectToClientState(owner)).not.toHaveProperty('ownAscensionPreview');
  });
});
