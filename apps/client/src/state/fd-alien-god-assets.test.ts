import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createMatchRoom } from '@fd/rules/match-room';
import source from '../../../../data/authoring/sideboards/alien-god-lostbelt.source.json';
import { projectRemoteRoomFixture } from './remote-room-fixture';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';
import { resolveCardImageUrl, resolveEntityImageUrl, resolvePublicAssetPath } from './fd-asset-registry';

const u = source.master.id;
const olga = 'master.olga-marie';
const sha = (url: string) => createHash('sha256')
  .update(readFileSync(resolve(__dirname, '../../public', resolvePublicAssetPath(url)!))).digest('hex');

it('resolves only authenticated Alien God overview and climax artwork, without changing the original master', () => {
  const portrait = resolveEntityImageUrl('master', u);
  expect(sha(portrait)).toBe(source.master.source.sha256);
  expect(resolveCardImageUrl({definitionId:u,cardType:'master_overview'})).toBe(portrait);
  expect(resolveCardImageUrl({definitionId:u+'.overview',cardType:'master_overview'})).toBe(portrait);
  expect(resolveEntityImageUrl('master',olga)).toContain('/master-olga-marie/00.png');
  expect(resolveCardImageUrl({definitionId:u+'.command-spell',cardType:'command_spell'})).toBe(
    resolveCardImageUrl({definitionId:'unregistered.command-spell',cardType:'command_spell'}));
  for (const climax of source.climaxes) {
    const url = resolveCardImageUrl({definitionId:climax.id,cardType:'situation'});
    expect(sha(url)).toBe(climax.source.sha256);
  }
});

it('keeps the local and multiplayer V3 consumers aligned with the authoritative post-R8 master and situation', () => {
  const id='seat-1';
  const room=createMatchRoom({seed:63,hostClientId:id,preserveRosterOrder:true,
    startingMasterIds:[olga,'master.alice','master.fujino','master.sieg','master.fiore','master.bazett','master.akasha']});
  room.selectSeat(id,1);
  room.startMatch(id);
  const session=room.session!;
  const player=room.getProjection(id).viewer.playerId!;
  const assertMaster=(expected:string)=>{
    for (const fixture of [projectSevenAuthoringSessionFixture(session,player),projectRemoteRoomFixture(room.getProjection(id))!]) {
      const row=fixture.players.find(p=>p.id===player)!;
      expect(row.masterImageUrl).toBe(resolveEntityImageUrl('master',expected));
      expect(fixture.cards.find(c=>c.instanceId===row.publicMasterCardId)).toMatchObject({
        definitionId:expected,imageUrl:resolveEntityImageUrl('master',expected),
      });
    }
  };
  assertMaster(olga);
  // The rules layer owns proving the R8 transition. Exercise both V3 consumers from its public post-transition state.
  session.state.players.find(p=>p.id===player)!.masterCardId=u;
  assertMaster(u);
  for (const [index,climax] of source.climaxes.entries()) {
    session.state.round.roundNumber=9+index;
    session.state.currentSituationCardId=climax.id;
    for (const fixture of [projectSevenAuthoringSessionFixture(session,player),projectRemoteRoomFixture(room.getProjection(id))!]) {
      const card=fixture.cards.find(c=>c.instanceId===fixture.situation?.cardId)!;
      expect(card).toMatchObject({definitionId:climax.id,name:climax.name});
      expect(sha(card.imageUrl!)).toBe(climax.source.sha256);
    }
  }
});
