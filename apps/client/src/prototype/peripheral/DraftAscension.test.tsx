import { createMatchRoom, type RoomDraftProjection } from '@fd/rules/match-room';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { compiledDraftAscension, loadCompiledCandidatePool } from '../v3/sandbox/roster-candidate-pool';
import { PeripheralDraftPage } from './PeripheralDraftPage';

function dealAt(seed: number) {
  const room = createMatchRoom({ seed, hostClientId: 'owner', emptySeats: true });
  room.joinRoom({ clientId: 'watch', displayName: '观众', role: 'spectator' });
  room.manageBotSeat('owner', 'fill_all');
  room.startDraft('owner', {});
  return room;
}

function deal(required = ['master.alice', 'master.maiya']) {
  // Keep the regression valid when the roster grows and shuffles different offers.
  for (let seed = 100002; seed < 102002; seed++) {
    const room = dealAt(seed);
    const choices = room.getProjection('owner').draft!.myDraft!.masterChoices;
    if (required.every(id => choices.includes(id))) return room;
  }
  throw new Error('No matching offer found for ' + required.join(', '));
}

const pool = loadCompiledCandidatePool();
const pick = vi.fn();
function page(draft: RoomDraftProjection, masters = pool.masters) {
  return <PeripheralDraftPage masters={masters} servants={pool.servants} draft={draft} reduceMotion
    animationSpeed={0} onPickMaster={pick} onPickServant={vi.fn()} onBackToPrep={vi.fn()} />;
}
const alice = () => fireEvent.click(screen.getByRole('radio', { name: '御主 爱丽丝' }));
const noPreview = () => {
  expect(document.body.innerHTML).not.toMatch(/女王城堡|master-alice\/05.png|master\.alice\.skill\.ascension/);
  expect(screen.queryByRole('button', { name: /预览升华技/ })).toBeNull();
};

describe('御主候选 · 私有升华预览', () => {
  it('matches exact master definitions, not a label or the optional legacy ascension flag', () => {
    const { masterCatalogueHash } = deal().getProjection('owner').draft!;
    for (const master of pool.masters) {
      const preview = compiledDraftAscension(master, masterCatalogueHash);
      const reserved = master.cards.filter(c => c.id === master.id + '.skill.ascension');
      expect(preview ? [preview] : []).toEqual(reserved);
    }
    const aliceMaster = pool.masters.find(m => m.id === 'master.alice')!;
    const wrong = { ...aliceMaster, cards: aliceMaster.cards.map(c => ({ ...c, cardType: 'servant_skill' })) };
    expect(compiledDraftAscension(wrong, masterCatalogueHash)).toBeUndefined();
  });

  it('never shows a preview when the candidate has no ascension card', () => {
    const lacksAscension = (m: typeof pool.masters[number]) =>
      !m.cards.some(c => c.id === m.id + '.skill.ascension');
    const actual = pool.masters.find(lacksAscension);
    // If every master eventually has an ascension, keep testing an incomplete candidate
    // instead of freezing the roster or dropping this negative assertion.
    const control = actual ?? pool.masters.find(m => m.id === 'master.maiya')!;
    const masters = actual ? pool.masters : pool.masters.map(m => m !== control ? m :
      { ...m, cards: m.cards.filter(c => c.id !== m.id + '.skill.ascension') });
    const draft = deal([control.id]).getProjection('owner').draft!;
    render(page(draft, masters));
    fireEvent.click(screen.getByRole('radio', { name: '御主 ' + control.name }));
    noPreview();
  });

  it('only offers catalogue identity to a seat choosing its master; never persists it', () => {
    const room = deal();
    const draft = room.getProjection('owner').draft!;
    expect(draft.masterCatalogueHash).toMatch(/^[a-f0-9]{64}$/);
    expect(room.getProjection('watch').draft).not.toHaveProperty('masterCatalogueHash');
    expect(room.serializeRoom(false).draft).not.toHaveProperty('masterCatalogueHash');
    room.pickDraftMaster('owner', draft.myDraft!.masterChoices[0]!);
    expect(room.getProjection('owner').draft).not.toHaveProperty('masterCatalogueHash');
  });

  it('keeps preview out of normal skills, never commits on inspect, clears it after lock', () => {
    const room = deal();
    const draft = room.getProjection('owner').draft!;
    const { rerender } = render(page(draft));
    fireEvent.click(screen.getByRole('radio', { name: '御主 久宇舞弥' }));
    expect(screen.getByRole('button', { name: '预览升华技：甜品狂热者' })).toBeVisible();
    expect(within(screen.getByRole('list')).queryByText('甜品狂热者')).toBeNull();
    alice();
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('专属卡 2 张')).toBeVisible();
    const preview = screen.getByRole('button', { name: '预览升华技：女王城堡' });
    preview.focus();
    fireEvent.click(preview);
    expect(screen.getByRole('dialog')).toHaveTextContent('爱丽丝 · 升华技');
    expect(screen.getByRole('dialog')).toHaveTextContent('将幻影爱丽丝从桌面移除');
    expect(pick).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(preview).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: /锁定御主/ }));
    expect(pick).toHaveBeenCalledTimes(1);
    expect(pick).toHaveBeenCalledWith('master.alice');
    room.pickDraftMaster('owner', 'master.alice');
    rerender(page(room.getProjection('owner').draft!));
    fireEvent.click(screen.getByTitle('点击检视已契约御主卡面'));
    noPreview();
  });

  it('drops open modal and face on legacy, mismatch, imported candidate or lost private projection', () => {
    const draft = deal().getProjection('owner').draft!;
    const { rerender } = render(page(draft));
    alice();
    fireEvent.click(screen.getByRole('button', { name: /预览升华技/ }));
    rerender(page({ ...draft, masterCatalogueHash: 'other' }));
    noPreview();
    rerender(page({ ...draft, masterCatalogueHash: undefined }));
    noPreview();
    rerender(page(draft, pool.masters.map(m => ({ ...m, source: 'browser_imported' as const }))));
    noPreview();
    rerender(page({ ...draft, myDraft: null }));
    noPreview();
  });
});

it('lets only the U-Olga candidate inspect Gravity Circle as an ascension without locking the draft', () => {
  const master = pool.masters.find(m => m.id === 'master.u-olga-marie')!;
  const room = deal([master.id]);
  const draft = room.getProjection('owner').draft!;
  render(page(draft));
  fireEvent.click(screen.getByRole('radio', { name: '御主 ' + master.name }));
  const openingCards = within(screen.getByRole('list'));
  expect(openingCards.queryByText('重力圈')).toBeNull();
  expect(openingCards.getByText('使徒·千子村正')).toBeVisible();
  expect(openingCards.queryByText('无元剑制')).toBeNull();
  expect(openingCards.queryByText('零落泛滥的暗黑心脏')).toBeNull();
  expect(openingCards.queryByText('狂澜怒涛·恶灵左府')).toBeNull();
  const preview = screen.getByRole('button', { name: '预览升华技：重力圈' });
  const picks = pick.mock.calls.length;
  fireEvent.click(preview);
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveTextContent('高潮');
  expect(dialog).toHaveTextContent('神之使徒');
  expect(pick).toHaveBeenCalledTimes(picks);
  expect(room.getProjection('watch').draft).not.toHaveProperty('masterCatalogueHash');
});

it('the seven-seat room offers Robin by ID; his public draft summary uses the official face once', () => {
  const target = 'servant.robin.skill.sc-robin-2';
  for (let seed=23; seed<1023; seed++) {
    const room=dealAt(seed);
    room.pickDraftMaster('owner', room.getProjection('owner').draft!.myDraft!.masterChoices[0]!);
    const draft=room.getProjection('owner').draft!;
    if (!draft.myDraft!.servantChoices.includes('servant.robin')) continue;
    expect(room.getProjection('watch').draft?.myDraft).toBeNull();
    const face=pool.servants.find(s=>s.id==='servant.robin')!.cards.find(c=>c.id===target)!;
    expect(face.printedText.split('\n')).toHaveLength(2);
    render(page(draft));
    fireEvent.click(screen.getByRole('radio',{name:/罗宾汉/}));
    const item=screen.getAllByRole('listitem').find(el=>el.textContent?.includes('无貌之王'))!;
    expect(item.querySelector('p')?.textContent).toBe(face.printedText);
    fireEvent.click(item);
    expect(within(screen.getByRole('dialog')).getByText(face.printedText,{normalizer:s=>s})).toBeTruthy();
    return;
  }
  throw new Error('No Robin offer');
});
