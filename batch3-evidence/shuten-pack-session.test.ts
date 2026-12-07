import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
it('loads the full Shuten pilot next to the eight verified candidates without changing the official pack',async()=>{
 const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
 vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const ids=['servant.shuten','servant.nero','servant.arthur','servant.sitonai','servant.chiron','servant.cu','servant.vlad'];
 const pids=['p1','p2','p3','p4','p5','p6','p7'];
 const m=createMatchSession({seed:20261205,startingServantIds:ids,humanPlayerIds:pids});
 const restored=restoreMatchSession(m.serializeSession());
 const player=restored.state.players.find(p=>p.servantCardId==='servant.shuten')!;
 const cards=restored.state.cards.filter(c=>c.ownerPlayerId===player.id);
 expect(cards.filter(c=>c.zone==='skill' && c.definitionId.startsWith('servant.shuten.'))).toHaveLength(3);
 expect(cards.filter(c=>['deck','hand'].includes(c.zone))).toHaveLength(12);
 const poison=restored.state.abilityRuntime!.pack.cards['servant.shuten.skill.sc-shuten-2'];
 expect(poison?.abilities.find(a=>a.id==='sc-shuten-2.delirium')?.execution.mode).toBe('automatic');
 const viewer=pids.find(p=>p!==player.id)!;
 expect(restored.getPlayerView(viewer).players.find(p=>p.id===player.id)?.servantPackage).toBeUndefined();
});
