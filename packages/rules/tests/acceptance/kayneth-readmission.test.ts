import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {fixture,player,rejectAtomically} from './seven-roster-test-helpers';
import {restoreMatchSession} from '../../src/match-session';
function deployment(){const f=fixture('master.kayneth.skill.pride');f.session.state.round.activePhase='advance';for(const p of f.session.state.players){delete p.locationId;p.vp=0;}player(f.session,f.playerId).vp=5;const opponent=f.session.state.players.find(p=>p.id!==f.playerId)!;opponent.vp=2;opponent.locationId='shinto';return {...f,opponent};}
describe('Registered Kayneth exact-version re-admission',()=>{
 it('preserves the original archived setup and card metadata outside the authorized changes', () => {
  const original = JSON.parse(readFileSync('packages/rules/tests/fixtures/kayneth-archive-e63cdeb2.json', 'utf8'));
  const current = JSON.parse(readFileSync('data/authoring/masters/master.kayneth.json', 'utf8'));
  const base = 'master.kayneth.deck.volumen-hydrargyrum';
  const alchemist = 'master.kayneth.skill.alchemist';
  const changing = ['master.kayneth.skill.pride', 'master.kayneth.skill.double-master'];
  expect(current.sources).toEqual(original.sources);
  expect(current.publicInformation).toEqual(original.publicInformation);
  const replacement = current.cards.find((card: { id: string }) => card.id === alchemist).abilities[0].effects[0];
  expect(replacement).toEqual({ type: 'create_independent_deck', deckId: 'kayneth-volumen', definitions: [
    { definitionId: base, quantity: 3 },
    { definitionId: base + '-alt', quantity: 2 },
    { definitionId: base + '-zero', quantity: 1 },
  ] });
  for (const previous of original.cards) {
    const next = structuredClone(current.cards.find((card: { id: string }) => card.id === previous.id));
    expect(next).toBeDefined();
    if (previous.id.startsWith('master.kayneth.skill.')) {
      expect(next.cardFace).toEqual({});
      expect(next.playTiming).toEqual({ mode: 'ability_only' });
      next.cardFace = previous.cardFace;
      next.playTiming = previous.playTiming;
    }
    if (changing.includes(previous.id)) {
      expect(next.abilities).not.toEqual(previous.abilities);
      next.abilities = previous.abilities;
    }
    if (previous.id === alchemist) next.abilities[0].effects[0] = previous.abilities[0].effects[0];
    expect(next).toEqual(previous);
  }
 });
 it('pride actually restricts deployment, rejects wrong destination, survives restore and deploys',()=>{const f=deployment();expect(f.session.legalDeploymentActions(f.playerId).map(a=>a.locationId)).toEqual(['shinto']);const before=f.session.getState();expect(f.session.dispatchPlayerCommand(f.playerId,{type:'deploy_player',locationId:'magic_workshop'}).ok).toBe(false);expect(f.session.getState()).toEqual(before);const restored=restoreMatchSession(f.session.serializeSession());expect(restored.dispatchPlayerCommand(f.playerId,{type:'deploy_player',locationId:'shinto'}).ok).toBe(true);expect(player(restored,f.playerId).locationId).toBe('shinto');});
 it('pride falls back when no lower-VP lone opponent exists',()=>{const f=deployment();f.opponent.vp=5;expect(f.session.legalDeploymentActions(f.playerId).map(a=>a.locationId)).toContain('magic_workshop');});
 it('pride rechecks changed VP and occupancy after projection',()=>{const f=deployment();expect(f.session.legalDeploymentActions(f.playerId).map(a=>a.locationId)).toEqual(['shinto']);const other=f.session.state.players.find(p=>p.id!==f.playerId&&p.id!==f.opponent.id)!;other.vp=1;other.locationId='miyama_town';f.opponent.vp=6;const before=f.session.getState();expect(f.session.dispatchPlayerCommand(f.playerId,{type:'deploy_player',locationId:'shinto'}).ok).toBe(false);expect(f.session.getState()).toEqual(before);expect(f.session.legalDeploymentActions(f.playerId).map(a=>a.locationId)).toEqual(['miyama_town']);});
 it('double-master waives the eight-mana gate but pays real printed cost and rejects insufficient mana',()=>{const f=fixture('master.kayneth.skill.double-master');const card=f.session.state.cards.find(c=>{const d=f.session.state.abilityRuntime!.pack.cards[c.definitionId]!;return c.controllerPlayerId===f.playerId&&d.cardType==='servant_skill'&&typeof d.cardFace.cost==='number'&&d.cardFace.cost>0&&d.cardFace.cost<=7&&!d.abilities.some(a=>a.ruleModifiers.some(m=>m.operation==='ignore'&&String(m.rule).includes('skill_zone_mana')));})!;expect(card).toBeDefined();const cost=Number(f.session.state.abilityRuntime!.pack.cards[card.definitionId]!.cardFace.cost);player(f.session,f.playerId).mana=cost-1;rejectAtomically(f.session,f.playerId,{type:'stage_attack_card',cardInstanceId:card.instanceId});player(f.session,f.playerId).mana=7;expect(f.session.dispatchPlayerAction(f.playerId,{type:'stage_attack_card',cardInstanceId:card.instanceId}).ok).toBe(true);const second=f.session.getPlayerView(f.playerId).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;expect(second).toBeDefined();expect(f.session.dispatchPlayerAction(f.playerId,second as any).ok).toBe(true);expect(f.session.dispatchPlayerAction(f.playerId,{type:'confirm_staged_attack'}).ok).toBe(true);expect(player(f.session,f.playerId).mana).toBe(7-cost);expect(f.session.state.abilityRuntime!.cardState[card.instanceId]!.active).toBe(true);});
 it('pride restriction is caused by its live registered source, not a phantom directive',()=>{const f=deployment();expect(f.session.legalDeploymentActions(f.playerId).map(a=>a.locationId)).toEqual(['shinto']);f.session.state.cards.find(c=>c.instanceId===f.sourceId)!.zone='removed_from_game';expect(f.session.legalDeploymentActions(f.playerId).map(a=>a.locationId)).toContain('magic_workshop');});
 it('double-master exception disappears when its source is removed',()=>{const f=fixture('master.kayneth.skill.double-master');const card=f.session.state.cards.find(c=>{const d=f.session.state.abilityRuntime!.pack.cards[c.definitionId]!;return c.controllerPlayerId===f.playerId&&d.cardType==='servant_skill'&&typeof d.cardFace.cost==='number'&&d.cardFace.cost>0&&d.cardFace.cost<=7&&!d.abilities.some(a=>a.ruleModifiers.some(m=>m.operation==='ignore'&&String(m.rule).includes('skill_zone_mana')));})!;expect(card).toBeDefined();player(f.session,f.playerId).mana=7;expect(f.session.getPlayerView(f.playerId).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===card.instanceId&&!a.faceDown)).toBe(true);f.session.state.cards.find(c=>c.instanceId===f.sourceId)!.zone='removed_from_game';rejectAtomically(f.session,f.playerId,{type:'stage_attack_card',cardInstanceId:card.instanceId});});

});
