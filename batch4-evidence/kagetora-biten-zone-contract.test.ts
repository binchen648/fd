import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
const raw=JSON.parse(readFileSync(new URL('./kagetora-biten.partial.json',import.meta.url),'utf8'));

it('accepts the precise on-play dual-source contract',()=>{
 expect(loadAuthoringJson(raw).report).toEqual([]);
});
it.each(['hand','skill','foreign','discard','faceDown','count','noPower','wrongTrigger'] as const)(
  'keeps existing hand-only authoring and denies unsupported dual-source variations: %s',variant=>{
 const draft=structuredClone(raw),a=draft.cards[0].abilities[0],target=a.targets[0];
 if(variant==='hand'||variant==='skill')target.scope.zone=variant;
 if(variant==='foreign')target.scope.owner='any';
 if(variant==='discard')target.scope.zone=['hand','discard'];
 if(variant==='faceDown')a.effects[0].face='face_down';
 if(variant==='count')target.count.max=2;
 if(variant==='noPower')target.constraints.pop();
 if(variant==='wrongTrigger')a.activation.trigger='game_start';
 const {report}=loadAuthoringJson(draft);
 if(variant==='hand') expect(report).toEqual([]);
 else expect(report).toEqual(expect.arrayContaining([expect.objectContaining({path:'effects.target',status:'unsupported'})]));
});
