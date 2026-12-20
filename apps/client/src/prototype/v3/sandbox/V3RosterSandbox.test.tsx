import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  loadCompiledCandidatePool,
  parseCandidateAuthoringJson,
  saveBrowserImportedCandidates,
  validateSevenSeatRoster,
} from './roster-candidate-pool';
import { V3RosterSandbox } from './V3RosterSandbox';
import { createMatchSession } from '@fd/rules/match-session';
import contentLibrary from '../../../../../../data/generated/fd-playtest-v1.content-library.json';
import contentPack from '../../../../../../data/packs/fd-playtest-v1/pack.json';
import { approvedAuthoringMasterIds } from '../../../state/fd-asset-registry';

describe('V3RosterSandbox — Candidate Pool & 7-Seat Mandatory Setup', () => {
  it('loads the production roster and starts Sessions with every selectable master and servant', () => {
    const pool = loadCompiledCandidatePool();
    expect(pool.masters).toHaveLength(approvedAuthoringMasterIds.length);
    const sakuraAdmitted = contentPack.authoringMasterFiles.some(path => path.endsWith('/master.sakura.playtest.json') || path.endsWith('/master.sakura.json'));
    const excludedMasters = contentLibrary.masters.filter(master => !pool.masters.some(starting => starting.id === master.id));
    expect(contentLibrary.masters).toHaveLength(contentPack.masterFiles.length + contentPack.authoringMasterFiles.length);
    expect(excludedMasters.map(master => master.id)).toEqual(sakuraAdmitted ? ['master.sakura'] : []);
    expect(pool.masters.map(master => master.id).sort()).toEqual([...approvedAuthoringMasterIds].sort());
    expect(pool.masters.some(m=>m.id==='master.chaos')).toBe(true);
    expect(pool.masters.some(master => master.id === 'master.fou')).toBe(true);
    expect(pool.masters.some(master => master.id === 'master.akasha')).toBe(true);
    expect(pool.masters.map(master => master.id)).toEqual(expect.arrayContaining(['master.darnic', 'master.caules', 'master.caren', 'master.celenike', 'master.taiga', 'master.waver', 'master.caules-yggdmillennia', 'master.fiore', 'master.zouken', 'master.dan', 'master.bazett', 'master.amakusa', 'master.araya', 'master.sieg', 'master.iliya', 'master.akiha', 'master.sion', 'master.alice', 'master.fujino', 'master.peperoncino']));
    expect(contentLibrary.servants).toHaveLength(102);
    expect(pool.servants).toHaveLength(101);
    const excluded = contentLibrary.servants.filter(servant => !pool.servants.some(starting => starting.id === servant.id));
    expect(excluded.map(servant => servant.id)).toEqual(['servant.albion']);
    expect(new Set(pool.servants.map(s=>s.id)).size).toBe(101);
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
    const saved = JSON.parse(window.localStorage.getItem('fd.roster-sandbox.match-snapshot.v1')!);
    expect(saved.startingMasterIds).toEqual(pickedMasters);
    expect(saved.session.state.players.map((player: { masterCardId: string }) => player.masterCardId).sort())
      .toEqual([...saved.startingMasterIds].sort());
    window.localStorage.removeItem('fd.roster-sandbox.match-snapshot.v1');
  });
});
