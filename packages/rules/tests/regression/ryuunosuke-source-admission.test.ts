import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const candidate = () => JSON.parse(readFileSync(resolve(root, 'data/authoring-candidates/master-ryuunosuke/master.ryuunosuke.json'), 'utf8'));
describe('Ryuunosuke source admission boundary', () => {
  it('retains the official base, gated life siphon and ascension, with separate activation identities', () => {
    const pack = candidate();
    expect(pack.id).toBe('master.ryuunosuke');
    expect(JSON.parse(readFileSync(resolve(root,'data/authoring/masters/master.ryuunosuke.json'),'utf8'))).toEqual(pack);
    const manifest=JSON.parse(readFileSync(resolve(root,'data/packs/fd-playtest-v1/pack.json'),'utf8'));
    expect(manifest.authoringMasterFiles.filter((file:string)=>file.endsWith('/master.ryuunosuke.json'))).toEqual(['data/authoring/masters/master.ryuunosuke.json']);
    expect(pack.sources[0].path).toBe('chm-extract/雨生龙之介.htm');
    expect(pack.cards.map((c: {name:string}) => c.name)).toEqual(['连环杀手', '死之艺术', '渎神者']);
    const [serial, siphon, ascension] = pack.cards;
    expect(serial.abilities.map((a: {activation:{trigger:string}}) => a.activation.trigger)).toEqual([
      'game_start', 'after_player_deployed_to_location', 'after_controller_wins_battle',
    ]);
    expect(serial.abilities[0].effects).toEqual([{ type: 'provision_skill_cards', player: 'controller', targetDefinitionIds: [siphon.id] }]);
    for (const a of serial.abilities.slice(1)) expect(a.effects).toEqual([{ type: 'activate_card_by_id', definitionId: siphon.id }]);
    for (const c of [siphon, ascension]) expect(c.abilities[0].activation).toEqual({
      phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active',
    });
    expect(pack.cards[1].printedText).toContain('然后关闭【死之艺术】');
    expect(pack.cards[2].printedText).toContain('花费2X点魔力');
    expect(pack.cards[2].printedText).toContain('合计威力-2X');
  });
});
