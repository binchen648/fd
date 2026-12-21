import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createMatchRoom } from '@fd/rules/match-room';
import start from '../../../../data/authoring/masters/master.u-olga-marie.json';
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


it('maps the identity and the three direct-start Apostles to distinct authenticated prints', () => {
  expect(sha(resolveCardImageUrl({definitionId:u+'.identity'}))).toBe(source.master.identitySource.sha256);
  const apostles=start.cards.filter(card=>card.id.includes('.skill.apostle-'));
  expect(apostles.map(card=>[card.name,card.cardFace.typeLabel,card.cardFace.cost,card.cardFace.basePower])).toEqual([
    ['使徒·千子村正','力量',1,5], ['使徒·拉斯普京','敏捷',2,4], ['使徒·芦屋道满','魔术',3,3],
  ]);
  for (const card of apostles) {
    expect(sha(resolveCardImageUrl({definitionId:card.id,cardType:card.cardType}))).toBe(card.source.imageSha256);
    expect(card.initialPlacement).toBe('outside_game');
    expect(card.abilities.filter(a=>'limit' in a&&a.limit?.type==='per_game')).toHaveLength(1);
  }
});

it('authenticates Gravity Circle and the three equally mapped upgrades from the printed package',()=>{
  const upgrades = ['ascension','np-muramasa','np-rasputin','np-douman'].map(id=>start.cards.find(card=>card.id===u+'.skill.'+id));
  expect(upgrades.map(card=>card?.name)).toEqual(['重力圈','无元剑制','零落泛滥的暗黑心脏','狂澜怒涛·恶灵左府']);
  for (const card of upgrades) {
    expect(card?.initialPlacement).toBe('outside_game');
    expect(sha(resolveCardImageUrl({definitionId:card!.id,cardType:card!.cardType}))).toBe(card!.source.imageSha256);
  }
  expect(upgrades[0]).toMatchObject({ascensionSkill:true,playTiming:{mode:'ability_only'}});
  expect(upgrades.slice(1).map(card=>[card?.cardFace.attributes,card?.cardFace.cost,card?.cardFace.basePower])).toEqual([
    [['力量','宝具'],1,5],[['敏捷','宝具'],2,6],[['魔术','宝具'],3,3],
  ]);
});
