import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  loadCompiledCandidatePool,
  parseCandidateAuthoringJson,
  validateSevenSeatRoster,
} from './roster-candidate-pool';
import { V3RosterSandbox } from './V3RosterSandbox';
import { createMatchSession } from '@fd/rules/match-session';

describe('V3RosterSandbox — Candidate Pool & 7-Seat Mandatory Setup', () => {
  it('loads the production roster and starts a Session with every selectable servant', () => {
    const pool = loadCompiledCandidatePool();
    expect(pool.masters).toHaveLength(7);
    expect(pool.servants).toHaveLength(100);
    expect(new Set(pool.servants.map(s=>s.id)).size).toBe(100);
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
    expect(pool.servants.some(servant => servant.id === 'servant.saitou')).toBe(true);
    expect(pool.servants.some(servant => servant.id === 'servant.altera')).toBe(true);
    const ids = pool.servants.map(servant => servant.id);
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
    for (let offset = 0; offset < ids.length; offset += 7) {
      const group = ids.slice(offset, offset + 7);
      const startingServantIds = [...group, ...ids.filter(id => !group.includes(id))].slice(0, 7);
      const session = createMatchSession({ startingServantIds, humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'] });
      expect(session.pairings.map(pairing => pairing.servant.id).sort()).toEqual(startingServantIds.sort());
    }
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
    expect(startBtn).not.toBeDisabled();

    // Start live 7-player hotseat table with QA controls
    fireEvent.click(startBtn);
    expect(screen.getByLabelText('FD Arcane Table 真实对局牌桌')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'QA: 设为 8 蓝' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '保存快照' })).toBeTruthy();
  });
});
