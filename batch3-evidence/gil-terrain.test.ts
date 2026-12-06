
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as rules from '../packages/rules/src/index';
import { terrainBonusAt } from '../packages/rules/src/core/terrain-advantage';
import { createSeededGameState } from '../packages/rules/src/tools/seeded-state';

it('Babylon doubles only its controller’s real terrain contribution and expires next round',()=>{
 const raw=JSON.parse(readFileSync('batch3-evidence/gil-source-bound.json','utf8'));
 const id='servant.gil.skill.sc-gil-2';
 const card=raw.cards.find((c:{id:string})=>c.id===id);
 const {playSelection: _unused, ...fixture}=card;
 const pack=rules.loadAuthoringJson({...raw,cards:[{...fixture,cardFace:{...card.cardFace,cost:1}}]}); // isolate terrain; never used in a play action
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2]});
 const battlefield=s.map.locations.find(l=>l.tags.includes('battlefield')&&l.terrainBonuses?.some(v=>v>0))!;
 const idx=battlefield.terrainBonuses!.findIndex(v=>v>0);
 s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players)p.locationId=battlefield.id;
 // Fixture installs an already-played attack; it does not treat the unimplemented X payment as zero.
 s.cards=[{instanceId:'babylon',definitionId:id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}}];
 rules.initializeAbilityRuntime(s,pack);
 s.abilityRuntime!.cardState.babylon={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const a=rules.getLegalActions(s,'p1').find(a=>a.type==='activate_ability'&&a.abilityId==='sc-gil-2.remote');
 expect(a).toBeDefined();
 const base=terrainBonusAt(s,battlefield.id,'p1',idx)!;
 expect(base).toBeGreaterThan(0);
 expect(rules.dispatchAbilityCommand(s,'p1',a!).ok).toBe(true);
 expect(terrainBonusAt(s,battlefield.id,'p1',idx)).toBe(base*2);
 expect(terrainBonusAt(s,battlefield.id,'p2',idx)).toBe(base);
 expect(rules.dispatchAbilityCommand(s,'p1',a!).ok).toBe(false);
 s.round.roundNumber++;
 expect(terrainBonusAt(s,battlefield.id,'p1',idx)).toBe(base);
});
