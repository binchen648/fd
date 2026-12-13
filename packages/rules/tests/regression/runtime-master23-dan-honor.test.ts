import {it,expect} from 'vitest';
import {createMatchSession} from '../../src/match-session';
import {competitionEntryReceipt,suppressesCompetitionOnly} from '../../src/ability/movement-competition-suppression';
it('records a real move into two opponents, not deployment; reads the snapshot only for this winner, site and competition source',()=>{
 const s=createMatchSession({seed:42}).state,loc='miyama_town';const [a,b,c]=s.players;
 for(const p of s.players)p.locationId='shinto';
 a!.locationId=b!.locationId=c!.locationId=loc;
 const e={id:'m1',type:'after_controller_enters_location',playerId:a!.id,locationId:loc,locationChanged:true};
 const read=(event=e)=>competitionEntryReceipt(s,event,a!.id,'source','honor');
 expect(read({...e,type:'after_player_deployed_to_location'})).toBeUndefined();
 expect(read({...e,locationChanged:false})).toBeUndefined();
 const r=read();expect(r).toBeDefined();s.players[3]!.locationId=loc;expect(read()).toBeUndefined();c!.locationId='shinto';b!.locationId='shinto';expect(read()).toBeUndefined();
 for(const source of ['event_vp','ability_vp','location_vp','competition_vp'])expect(suppressesCompetitionOnly(r,s.round.roundNumber,a!.id,loc,source)).toBe(source==='competition_vp');
 expect(suppressesCompetitionOnly(r,s.round.roundNumber,b!.id,loc,'competition_vp')).toBe(false);
 expect(suppressesCompetitionOnly(r,s.round.roundNumber+1,a!.id,loc,'competition_vp')).toBe(false);
 expect(suppressesCompetitionOnly(r,s.round.roundNumber,a!.id,'shinto','competition_vp')).toBe(false);
});
import {isAcceptedTerrainLayer} from '../../src/ability/loader';
it('preserves old layers and admits only the two printed base-layer battlefields, rejecting unrelated keys',()=>{
 const base={type:'terrain_bonus',operation:'add',scope:{subject:'controller'},amount:3,duration:'this_round',layer:'base'};
 for(const locationId of ['miyama_town','shinto'])expect(isAcceptedTerrainLayer({...base,locationId})).toBe(true);
 expect(isAcceptedTerrainLayer(base)).toBe(true);expect(isAcceptedTerrainLayer({...base,layer:'final'})).toBe(true);
 for(const locationId of ['shinto','miyama_town'])expect(isAcceptedTerrainLayer({...base,layer:'final',locationId})).toBe(false);
 for(const locationId of ['magic_workshop','recon','made_up',null])expect(isAcceptedTerrainLayer({...base,locationId})).toBe(false);
 expect(isAcceptedTerrainLayer({...base,locationId:'shinto',unrelated:true})).toBe(false);
});
