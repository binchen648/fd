import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  loadCompiledCandidatePool,
  parseCandidateAuthoringJson,
  saveBrowserImportedCandidates,
  validateSevenSeatRoster,
} from './roster-candidate-pool';
import { V3RosterSandbox } from './V3RosterSandbox';
import { decodeLocalRoomSnapshot } from '../../../state/local-room-snapshot';
import { createMatchSession } from '@fd/rules/match-session';
import contentLibrary from '../../../../../../data/generated/fd-playtest-v1.content-library.json';
import { approvedAuthoringMasterIds } from '../../../state/fd-asset-registry';

describe('V3RosterSandbox — Candidate Pool & 7-Seat Mandatory Setup', () => {
  it('loads the production roster and starts Sessions with every selectable master and servant', () => {
    const pool = loadCompiledCandidatePool();
    const releases = contentLibrary.rules.characters as Record<string, {kind: string; publicInformation?: {initialRoster?: string}}>;
    const starters = Object.keys(releases).filter(id => releases[id]?.kind === 'master' &&
      releases[id]?.publicInformation?.initialRoster !== 'replacement_only').sort();
    const replacements = Object.keys(releases).filter(id => releases[id]?.kind === 'master' &&
      releases[id]?.publicInformation?.initialRoster === 'replacement_only').sort();
    const published = contentLibrary.masters.map(m => m.id).sort();
    const choices = pool.masters.map(m => m.id).sort();
    expect(published).toEqual([...starters, ...replacements].sort());
    expect(choices).toEqual(starters);
    expect(published.filter(id => !choices.includes(id))).toEqual(replacements);
    expect(choices).toEqual([...approvedAuthoringMasterIds].sort());
    expect(pool.masters.find(m => m.id === 'master.sakura')).toMatchObject({name: '间桐樱', source: 'compiled_runtime'});
    expect(pool.masters.some(m=>m.id==='master.chaos')).toBe(true);
    expect(pool.masters.some(master => master.id === 'master.fou')).toBe(true);
    expect(pool.masters.some(master => master.id === 'master.akasha')).toBe(true);
    expect(pool.masters.map(master => master.id)).toEqual(expect.arrayContaining(['master.darnic', 'master.caules', 'master.caren', 'master.celenike', 'master.taiga', 'master.waver', 'master.caules-yggdmillennia', 'master.fiore', 'master.zouken', 'master.dan', 'master.bazett', 'master.amakusa', 'master.araya', 'master.sieg', 'master.iliya', 'master.akiha', 'master.sion', 'master.alice', 'master.fujino', 'master.peperoncino']));
    const releasedServants = Object.keys(releases).filter(id => releases[id]?.kind === 'servant').sort();
    const servantStarters = releasedServants.filter(id => releases[id]?.publicInformation?.initialRoster !== 'replacement_only');
    const servantReplacements = releasedServants.filter(id => releases[id]?.publicInformation?.initialRoster === 'replacement_only');
    const servantChoices = pool.servants.map(servant => servant.id).sort();
    const publishedServants = contentLibrary.servants.map(servant => servant.id).sort();
    expect(publishedServants).toEqual(releasedServants);
    expect(servantChoices).toEqual(servantStarters);
    expect(servantStarters.every(id => (contentLibrary.rules.decks as Record<string, readonly string[]>)[id]?.length === 12)).toBe(true);
    expect(publishedServants.filter(id => !servantChoices.includes(id))).toEqual(servantReplacements);
    expect(servantReplacements).toContain('servant.albion');
    expect(pool.servants.find(servant => servant.id === 'servant.shakespeare')).toBeDefined();
    expect(pool.servants.some(servant => servant.id === 'servant.saitou')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.altera')).toBe(true);
    expect(pool.servants.map(servant => servant.id)).toEqual(expect.arrayContaining([
      "servant.iskandar",
      "servant.vlad",
      "servant.tristan",
      "servant.cu",
      "servant.chiron",
      "servant.sitonai",
      "servant.arthur",
      "servant.nero",
      "servant.shuten",
      "servant.boudica",
      "servant.robin",
      "servant.saber",
      "servant.gil",
      "servant.atalanta",
      "servant.okita",
      "servant.mordred",
      "servant.enkidu",
      "servant.medusa"
    ]));
    expect(pool.servants.some(servant => servant.id === 'servant.albion')).toBe(false);
    expect(pool.servants.some(servant => servant.id === 'servant.melusine')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.sasaki')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.carmilla')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.skadi')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.tezcat')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.valkyrie')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.hijikata')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.morgan')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.nitocris')).toBe(true);
    const ids = pool.servants.map(servant => servant.id);
    expect([...ids].sort()).toEqual(contentLibrary.servants.filter(servant => servant.id !== 'servant.albion').map(servant => servant.id).sort());
    expect(ids).toEqual(expect.arrayContaining([
      'servant.orion',
      'servant.hassanser',
      'servant.leonidas',
      'servant.scathach',
      'servant.nobunaga',
      'servant.edison',
      'servant.kotarou',
      'servant.nursery',
      'servant.ryouma',
      'servant.molay',
    ]));
    const masterIds = pool.masters.map(master => master.id);
    const startedMasterIds = new Set<string>();
    for (let offset = 0; offset < ids.length; offset += 7) {
      const group = ids.slice(offset, offset + 7);
      const startingServantIds = [...group, ...ids.filter(id => !group.includes(id))].slice(0, 7);
      const startingMasterIds = Array.from({ length: 7 }, (_, index) => masterIds[(offset + index) % masterIds.length]!);
      const session = createMatchSession({ startingMasterIds, startingServantIds, humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'] });
      const actualMasterIds = session.pairings.map(pairing => pairing.master.id);
      expect(actualMasterIds.sort()).toEqual([...startingMasterIds].sort());
      actualMasterIds.forEach(id => startedMasterIds.add(id));
      expect(session.pairings.map(pairing => pairing.servant.id).sort()).toEqual(startingServantIds.sort());
    }
    expect([...startedMasterIds].sort()).toEqual([...masterIds].sort());
  });

  it('parses an external B-track candidate authoring JSON for browser-local preview', () => {
    const entry = parseCandidateAuthoringJson(
      JSON.stringify({
        id: 'servant.candidate-medusa',
        name: '美杜莎（候选）',
        class: 'Rider',
        cards: [
          {
            id: 'sc-medusa-1',
            name: '骑英之缰绳',
            cardType: 'servant_skill',
            cardFace: { cost: 6, basePower: 11 },
            printedText: '真名解放。',
          },
        ],
      }),
    );
    expect(entry.kind).toBe('servant');
    expect(entry.source).toBe('browser_imported');
    expect(entry.cards[0]?.cost).toBe(6);
    expect(entry.cards[0]?.power).toBe(11);
  });

  it('does not turn browser-imported replacement definitions into start choices', () => {
    const knownReplacement = parseCandidateAuthoringJson(JSON.stringify({ id: 'servant.albion', name: 'Albion import' }));
    const importedReplacement = parseCandidateAuthoringJson(JSON.stringify({
      id: 'master.candidate-replacement', name: 'Replacement master',
      publicInformation: { initialRoster: 'replacement_only' },
    }));
    expect(importedReplacement.initialRoster).toBe('replacement_only');
    saveBrowserImportedCandidates([knownReplacement, importedReplacement]);
    try {
      render(<V3RosterSandbox />);
      const masterSelect = screen.getByRole('combobox', { name: 'P1 御主' });
      const servantSelect = screen.getByRole('combobox', { name: 'P1 从者' });
      expect(masterSelect.querySelector('option[value="master.candidate-replacement"]')).toBeNull();
      expect(servantSelect.querySelector('option[value="servant.albion"]')).toBeNull();
    } finally {
      saveBrowserImportedCandidates([]);
    }
  });

  it('blocks starting match until all 7 seats have unique compiled Masters & Servants, then launches live hotseat table', () => {
    const pool = loadCompiledCandidatePool();
    const compiledIds = new Set([...pool.masters.map((m) => m.id), ...pool.servants.map((s) => s.id)]);

    // Empty roster is invalid
    const emptyCheck = validateSevenSeatRoster(
      Array.from({ length: 7 }, (_, i) => ({ seat: i + 1, masterId: '', servantId: '' })),
      compiledIds,
    );
    expect(emptyCheck.valid).toBe(false);

    render(<V3RosterSandbox />);
    const startBtn = screen.getByRole('button', { name: /开始 7 人全手动真机测试局/ });
    expect(startBtn).toBeDisabled();

    // Quick-fill 7 unique compiled seats -> enables start button
    fireEvent.click(screen.getByRole('button', { name: '一键填入默认 7 席' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'P1 从者' }), { target: { value: 'servant.xiangyu' } });
    const pickedMasters = ['master.chaos','master.akasha','master.akiha','master.darnic','master.caules'];
    pickedMasters.push(...pool.masters.filter(master => !pickedMasters.includes(master.id)).slice(0,2).map(master => master.id));
    pickedMasters.forEach((masterId,index) => fireEvent.change(
      screen.getByRole('combobox', { name: 'P'+(index+1)+' 御主' }), { target: { value: masterId } },
    ));
    expect(startBtn).not.toBeDisabled();

    // Start live 7-player hotseat table with QA controls
    fireEvent.click(startBtn);
    expect(screen.getByLabelText('FD Arcane Table 真实对局牌桌')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'QA: 设为 8 蓝' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '保存快照' }));
    const key = 'fd.roster-sandbox.match-snapshot.v1';
    const raw = window.localStorage.getItem(key)!;
    const saved = decodeLocalRoomSnapshot(raw);
    expect(saved.startingMasterIds).toEqual(pickedMasters);
    expect(saved.session!.state.players.map(player => player.masterCardId).sort())
      .toEqual([...saved.startingMasterIds!].sort());
    expect(raw.length).toBeLessThan(JSON.stringify(saved).length);
    expect(raw.length).toBeLessThan(5_000_000);
    fireEvent.click(screen.getByRole('button', { name: '回档快照' }));
    expect(screen.getByText('已回档至本地快照')).toHaveAttribute('role', 'status');
    window.localStorage.removeItem(key);
    // Fill the real jsdom quota, without mocking persistence or relaxing the limit.
    const fillerKey = 'fd.roster-sandbox.quota-test';
    try {
      window.localStorage.setItem(fillerKey, 'x'.repeat(4_900_000));
      fireEvent.click(screen.getByRole('button', { name: '保存快照' }));
      expect(window.localStorage.getItem(key)).toBeNull();
      expect(screen.getByText('本地快照保存失败，存储空间不足或不可用')).toHaveAttribute('role', 'status');
    } finally {
      window.localStorage.removeItem(fillerKey);
      window.localStorage.removeItem(key);
    }
  });
});

it('uses exact published prose for every admitted draft card, including repeated-clause definitions', () => {
  const faces=new Map(contentLibrary.cards.map(c=>[String(c.id),c.printedText]));
  const pool=loadCompiledCandidatePool();
  for(const roster of [...pool.servants,...pool.masters]) for(const card of roster.cards){
    const printed=faces.get(card.id);
    if (printed?.trim()) expect(card.printedText,card.id).toBe(printed);
  }
});

it('local and remote V3 adapters preserve the authorized official Robin face, not hidden enemy identities', async () => {
  const { createMatchRoom }=await import('@fd/rules/match-room');
  const { projectRemoteRoomFixture }=await import('../../../state/remote-room-fixture');
  const { projectSevenAuthoringSessionFixture }=await import('../../../state/seven-authoring-smoke-fixture');
  const options={seed:23,preserveRosterOrder:true,startingServantIds:['servant.robin','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']};
  const cardId='servant.robin.skill.sc-robin-2';
  const face=contentLibrary.cards.find(c=>c.id===cardId)!.printedText;
  const local=createMatchSession({...options,humanPlayerId:'p1',humanPlayerIds:['p1','p2']});
  const room=createMatchRoom({...options,hostClientId:'a'});
  room.selectSeat('a',1);room.joinRoom({clientId:'b',displayName:'B'});room.selectSeat('b',2);
  room.joinRoom({clientId:'w',displayName:'W',role:'spectator'});room.startMatch('a');
  expect(projectSevenAuthoringSessionFixture(local,'p1').cards.find(c=>c.definitionId===cardId)?.rulesSummaryZh).toBe(face);
  expect(projectRemoteRoomFixture(room.getProjection('a'))!.cards.find(c=>c.definitionId===cardId)?.rulesSummaryZh).toBe(face);
  for (const viewer of ['b','w']) expect(projectRemoteRoomFixture(room.getProjection(viewer))!.cards.some(c=>c.definitionId===cardId)).toBe(false);
});
