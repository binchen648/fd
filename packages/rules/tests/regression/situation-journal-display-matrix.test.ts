import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { adaptTraceableLogs } from '../../../../apps/client/src/prototype/v3/f06a/f06a-types';
import { readBeats } from '../../../../apps/client/src/prototype/v3/phase-beats';
import { createPostOpeningSession, finishOpening, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const folder = 'docs/agents/evidence/A-SITUATION-EFFECT-CLOSURE-20261212';
const read = (name: string) => JSON.parse(readFileSync(folder+'/'+name,'utf8'));
const seeds = read('SEED-FIXTURES.json') as Record<string,number>;
const cards = read('CARD-CONTRACTS.json').cards as Array<{
  id:string; name:string; family:string; expected:{round?:number};
}>;
const places = new Map([
  ['magic_workshop','Workshop'], ['miyama_town','Miyama'], ['shinto','Shinto'], ['recon','Recon'], ['moon_holy_grail','Moon'],
]);

it.each(cards)('$id opens through Runtime and shows the same public situation for the owner and spectator',card=>{
  const session=createPostOpeningSession({seed:seeds[card.id]??1,startingServantIds:referenceSevenServants,humanPlayerIds:humans});
  if(card.family==='climax') {
    (session as unknown as {startRound(round:number):void}).startRound(card.expected.round!);
    finishOpening(session);
  }
  const results = ['p1','spectator:situation-table-matrix'].map(viewer=>{
    const match=session.projectToClientState(viewer);
    expect(match.currentSituation?.id).toBe(card.id);
    const players=new Map(session.state.players.map(p=>[p.id,p.id]));
    const rawLogs=match.logs.filter(l=>l.round===match.round);
    const rows=adaptTraceableLogs({rawLogs,match,cardsById:new Map(),playerLabelById:players,locationLabelById:places});
    const beats=readBeats(match,rawLogs,{players,locations:places},rows).filter(b=>b.kind==='situation'||b.kind==='effects');
    expect(beats.map(b=>b.kind)).toEqual(['situation','effects']);
    expect(beats[0]?.text).toContain(card.name);
    expect(beats[1]?.text).toContain(match.currentSituation!.rulesText);
    const visible=rows.filter(r=>r.type==='situation_applied');
    expect(visible).toHaveLength(1);
    expect(visible[0]?.message).toContain(card.name);
    return { visible:visible.map(r=>r.message), beats:beats.map(b=>[b.title,b.text]) };
  });
  expect(results[0]).toEqual(results[1]);
});
