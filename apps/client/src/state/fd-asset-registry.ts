import { isPrintedBasicAttackId, printedLegacyBasicAttackFace } from '@fd/rules/client';
import { fdRealAssetManifest } from './fd-asset-manifest';
import productionServantArt from './fd-production-servant-art.json';
import eventOriginalArt from './fd-event-original-art.json';

const originalEventFaces: Readonly<Record<string, string>> = eventOriginalArt;
export const MOON_CELL_BACKGROUND_URL = '/assets/fd/locations/moon-cell-back.png';

// Authentic CHM mappings pinned by the Alien God sideboard source record.
const alienGodPortrait = '/assets/fd/real/alien-god/u-olga-marie.png';
const alienGodFaces: ReadonlyMap<string, string> = new Map([
  ['master.u-olga-marie', alienGodPortrait],
  ['master.u-olga-marie.overview', alienGodPortrait],
  ['master.u-olga-marie.identity', '/assets/fd/real/alien-god/identity.png'],
  ['master.u-olga-marie.skill.apostle-muramasa', '/assets/fd/real/alien-god/apostle-muramasa.png'],
  ['master.u-olga-marie.skill.apostle-rasputin', '/assets/fd/real/alien-god/apostle-rasputin.png'],
  ['master.u-olga-marie.skill.apostle-douman', '/assets/fd/real/alien-god/apostle-douman.png'],
  ['master.u-olga-marie.skill.ascension', '/assets/fd/real/alien-god/ascension.png'],
  ['master.u-olga-marie.skill.np-muramasa', '/assets/fd/real/alien-god/np-muramasa.png'],
  ['master.u-olga-marie.skill.np-rasputin', '/assets/fd/real/alien-god/np-rasputin.png'],
  ['master.u-olga-marie.skill.np-douman', '/assets/fd/real/alien-god/np-douman.png'],
  ['situation.alien_god.blank_earth', '/assets/fd/real/alien-god/blank_earth.png'],
  ['situation.alien_god.lostbelt_expansion', '/assets/fd/real/alien-god/lostbelt_expansion.png'],
  ['situation.alien_god.fantasy_tree', '/assets/fd/real/alien-god/fantasy_tree.png'],
]);

const productionPortraits: Readonly<Record<string, string>> = productionServantArt.entities;
const productionCardArt: Readonly<Record<string, string>> = productionServantArt.cards;

export const approvedAuthoringMasterIds = [
  'master.sakura',
  'master.peperoncino',
  'master.alice',
  'master.fujino',
  'master.sion',
  'master.chaos',
  'master.akiha',
  'master.amakusa',
  'master.fou',
  'master.akasha',
  'master.araya',
  'master.sieg',
  'master.iliya',
  'master.bazett',
  'master.dan',
  'master.caren',
  'master.celenike',
  'master.fiore',
  'master.taiga',
  'master.waver',
  'master.caules',
  'master.caules-yggdmillennia',
  'master.darnic',
  'master.gatou',
  'master.irisviel',
  'master.kayneth',
  'master.kiritsugu',
  'master.maiya',
  'master.olga-marie',
  'master.shinji',
  'master.zouken',
  'master.rin',
  'master.shirou-emiya',
] as const;

export const approvedAuthoringServantIds = [
  'servant.achilles',
  'servant.artoria-alt',
  'servant.artoriac',
  'servant.drake',
  'servant.ereshkigal',
  'servant.kintoki',
  'servant.tomoe',
] as const;

type EntityKind = 'master' | 'servant';

const approvedAuthoringMasterIdSet = new Set<string>(approvedAuthoringMasterIds);
const approvedAuthoringServantIdSet = new Set<string>(approvedAuthoringServantIds);

const placeholders = {
  card: '/assets/fd/placeholders/card.svg',
  commandSpell: '/assets/fd/placeholders/command-spell.svg',
  event: '/assets/fd/placeholders/event.svg',
  master: '/assets/fd/placeholders/master.svg',
  servant: '/assets/fd/placeholders/servant.svg',
  situation: '/assets/fd/placeholders/situation.svg',
  skill: '/assets/fd/placeholders/skill.svg',
} as const;

const masterPortraits: Record<string, string> = {
  'master.dan_blackmore': '/assets/fd/masters/dan.png',
  'master.gatou': '/assets/fd/masters/monji.png',
  'master.julius_harwey': '/assets/fd/masters/julius.png',
  'master.kayneth': '/assets/fd/masters/kayneth.png',
  'master.kayneth_archibald': '/assets/fd/masters/kayneth.png',
  'master.kiritsugu': '/assets/fd/masters/kiritsugu.png',
  'master.kiritsugu_emiya': '/assets/fd/masters/kiritsugu.png',
  'master.maiya': '/assets/fd/masters/maiya.png',
  'master.maiya_hisau': '/assets/fd/masters/maiya.png',
  'master.matou_shinji': '/assets/fd/masters/shinji.png',
  'master.monji_gatou': '/assets/fd/masters/monji.png',
  'master.shinji': '/assets/fd/masters/shinji.png',
};

const servantPortraits: Record<string, string> = {
  'servant.francis_drake': '/assets/fd/servants/drake.png',
  'servant.drake': '/assets/fd/servants/drake.png',
  'servant.galatea': '/assets/fd/servants/galatea.png',
  'servant.henry_jekyll': '/assets/fd/servants/jekyll.png',
  'servant.jing_ke': '/assets/fd/servants/jing-ke.png',
  'servant.suzuka_gozen': '/assets/fd/servants/suzuka.png',
};

// These fourteen abilities are printed on their owner's reviewed overview card.
// Enumerate identities: an arbitrary master.skill prefix must retain the unknown fallback.
const printedMasterSkillOwners: Record<string, keyof typeof fdRealAssetManifest.entities> = {
  'master.kayneth.skill.double-master': 'master.kayneth',
  'master.kayneth.skill.alchemist': 'master.kayneth',
  'master.kayneth.skill.pride': 'master.kayneth',
  'master.shinji.skill.drain-command': 'master.shinji',
  'master.shinji.skill.useless-person': 'master.shinji',
  'master.shinji.skill.clown': 'master.shinji',
  'master.kiritsugu.skill.magus-killer': 'master.kiritsugu',
  'master.kiritsugu.skill.time-alter': 'master.kiritsugu',
  'master.kiritsugu.skill.square-accel': 'master.kiritsugu',
  'master.maiya.skill.military': 'master.maiya',
  'master.gatou.skill.seeker': 'master.gatou',
  'master.irisviel.skill.proxy-master': 'master.irisviel',
  'master.irisviel.skill.conversion-magic': 'master.irisviel',
  'master.olga-marie.skill.astronomical-science': 'master.olga-marie',
};

const basicAttackLabels = { strength: '力量', agility: '敏捷', magecraft: '魔术' } as const;

export function resolvePrintedAttackFace(definitionId: string) {
  const isBasic = isPrintedBasicAttackId(definitionId);
  const legacy = printedLegacyBasicAttackFace(definitionId);
  if (legacy) {
    // The existing face files use printed power, while the legacy ID suffix is a card index.
    const hasMatchingFace = legacy.cost === ({ 2: 0, 3: 0, 4: 0, 5: 1, 7: 3, 9: 5 } as Record<number, number>)[legacy.basePower]
      && (legacy.basePower !== 9 || legacy.family === 'strength');
    return {
      name: legacy.name,
      isBasic,
      attribute: legacy.attribute,
      power: legacy.basePower,
      cost: legacy.cost,
      imageUrl: hasMatchingFace
        ? `/assets/fd/real/basic-attacks/basic-${legacy.family}-${legacy.basePower}.png`
        : placeholders.card,
    };
  }
  const match = /^basic\.(strength|agility|magecraft)\.([1-5])$/i.exec(definitionId);
  if (!match) return undefined;
  const family = match[1]!.toLowerCase() as keyof typeof basicAttackLabels;
  const attribute = basicAttackLabels[family];
  const power = Number(match[2]);
  return {
    name: `${attribute}攻击${power}`,
    isBasic,
    attribute,
    power,
    cost: power === 5 ? 1 : 0,
    imageUrl: `/assets/fd/cards/basic-${family}-${power}.svg`,
  };
}

/** Compatibility name for older art callers; the face may be a non-Basic attack. */
export const resolveBasicAttackFace = resolvePrintedAttackFace;

const cardArt: Record<string, string> = {
  'basic.preparation': '/assets/fd/real/basic-attacks/basic-preparation.png',
  'basic.surveil': '/assets/fd/real/basic-attacks/basic-surveil.png',
  'basic.luck': '/assets/fd/real/basic-attacks/basic-luck.png',
  'card.luck': '/assets/fd/real/basic-attacks/basic-luck.png',
  'basic.special.2': '/assets/fd/cards/basic-special-2.svg',
  'event.waxing_moon_ritual.bloody_sunset': '/assets/fd/placeholders/event.svg',
  'event.waxing_moon_ritual.dark_current': '/assets/fd/placeholders/event.svg',
  'event.waxing_moon_ritual.ritual': '/assets/fd/placeholders/event.svg',
  'master.dan_blackmore.overview': masterPortraits['master.dan_blackmore'],
  'master.gatou': masterPortraits['master.gatou'],
  'master.gatou.command-spell': placeholders.commandSpell,
  'master.irisviel': placeholders.master,
  'master.julius_harwey.overview': masterPortraits['master.julius_harwey'],
  'master.kayneth': masterPortraits['master.kayneth'],
  'master.kayneth_archibald.overview': masterPortraits['master.kayneth_archibald'],
  'master.kiritsugu': masterPortraits['master.kiritsugu'],
  'master.kiritsugu_emiya.overview': masterPortraits['master.kiritsugu_emiya'],
  'master.maiya': masterPortraits['master.maiya'],
  'master.maiya_hisau.overview': masterPortraits['master.maiya_hisau'],
  'master.matou_shinji.overview': masterPortraits['master.matou_shinji'],
  'master.monji_gatou.overview': masterPortraits['master.monji_gatou'],
  'master.olga-marie': placeholders.master,
  'master.olga-marie.command-spell': placeholders.commandSpell,
  'master.shinji': masterPortraits['master.shinji'],
  'servant.drake': servantPortraits['servant.drake'],
  'servant.francis_drake.skill.riding': '/assets/fd/skills/riding.png',
  'servant.francis_drake.skill.golden_hind_and_stormy_night': '/assets/fd/placeholders/skill.svg',
  'servant.francis_drake.skill.stormy_voyager': '/assets/fd/placeholders/skill.svg',
  'servant.drake.skill.sc-drake-1': '/assets/fd/skills/riding.png',
  'situation.turning_point': '/assets/fd/situations/turning_point.png',
  'situation.battle_of_shinto': '/assets/fd/situations/battle_of_shinto.png',
  'situation.miyama_murderer': '/assets/fd/situations/miyama_murderer.png',
  'situation.furious': '/assets/fd/situations/furious.png',
  'situation.calm_before_storm': '/assets/fd/situations/calm_before_storm.png',
  'situation.perfect_flow': '/assets/fd/situations/perfect_flow.png',
  'situation.angra_mainyu_substance': '/assets/fd/situations/angra_mainyu_substance.png',
  'situation.angra_mainyu_shadow': '/assets/fd/situations/angra_mainyu_shadow.png',
  'situation.angra_mainyu_curse': '/assets/fd/situations/angra_mainyu_curse.png',
  'situation.longing_for_future': '/assets/fd/situations/longing_for_future.png',
  'situation.fate_night': '/assets/fd/situations/fate_night.png',
  'situation.gate_of_hell': '/assets/fd/situations/gate_of_hell.png',
  'situation.heavens_cup': '/assets/fd/situations/heavens_cup.png',
};

export function withBaseAssetUrl(url: string): string {
  if (!url.startsWith('/assets/')) return url;
  const base = (
    (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'
  ).replace(/\/?$/, '/');
  return `${base}${url.slice(1)}`;
}

// Fujino's S4 is an aggregate definition, not a single printed card.
// Projected owner-only token IDs select the exact physical print.
const projectedTokenArt: Readonly<Record<string, string>> = {
  'fujino.injury.head': '/assets/fd/real/chm-used/masters/master-fujino/03.png',
  'fujino.injury.shoulder': '/assets/fd/real/chm-used/masters/master-fujino/04.png',
  'fujino.injury.stomach': '/assets/fd/real/chm-used/masters/master-fujino/05.png',
  'fujino.injury.wrist': '/assets/fd/real/chm-used/masters/master-fujino/06.png',
  'fujino.injury.leg': '/assets/fd/real/chm-used/masters/master-fujino/07.png',
  'fujino.injury.spine': '/assets/fd/real/chm-used/masters/master-fujino/08.png',
  'fujino.pain': '/assets/fd/real/chm-used/masters/master-fujino/09.png',
};

export function resolveProjectedTokenImageUrl(tokenId: string): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(projectedTokenArt, tokenId)) return undefined;
  return withBaseAssetUrl(projectedTokenArt[tokenId]!);
}

export function resolveEntityImageUrl(kind: EntityKind, id: string): string {
  if (kind === 'master' && id === 'master.u-olga-marie') return withBaseAssetUrl(alienGodPortrait);
  if (kind === 'servant' && productionPortraits[id]) return withBaseAssetUrl(productionPortraits[id]);
  const realAsset = fdRealAssetManifest.entities[id as keyof typeof fdRealAssetManifest.entities];
  if (realAsset) return withBaseAssetUrl(realAsset);

  if (kind === 'master') return withBaseAssetUrl(masterPortraits[id] ?? placeholders.master);
  return withBaseAssetUrl(servantPortraits[id] ?? placeholders.servant);
}

export function resolveCardImageUrl(input: { definitionId: string; cardType?: string }): string {
  const alienGodFace = alienGodFaces.get(input.definitionId);
  if (alienGodFace) return withBaseAssetUrl(alienGodFace);
  const basic = resolvePrintedAttackFace(input.definitionId);
  if (basic) return withBaseAssetUrl(basic.imageUrl);
  if (productionCardArt[input.definitionId]) return withBaseAssetUrl(productionCardArt[input.definitionId]);
  const realAsset = fdRealAssetManifest.cards[input.definitionId as keyof typeof fdRealAssetManifest.cards];
  if (realAsset) return withBaseAssetUrl(realAsset);

  const printedMaster = printedMasterSkillOwners[input.definitionId];
  if (printedMaster) return withBaseAssetUrl(fdRealAssetManifest.entities[printedMaster]);

  if (input.cardType === 'master_overview' && approvedAuthoringMasterIdSet.has(input.definitionId)) {
    return resolveEntityImageUrl('master', input.definitionId);
  }
  if (input.cardType === 'servant_overview' && approvedAuthoringServantIdSet.has(input.definitionId)) {
    return resolveEntityImageUrl('servant', input.definitionId);
  }

  const originalEventFace = originalEventFaces[input.definitionId];
  if (originalEventFace) return withBaseAssetUrl(originalEventFace);

  const mapped = cardArt[input.definitionId];
  if (mapped) return withBaseAssetUrl(mapped);

  if (input.cardType === 'command_spell' || input.definitionId.includes('command-spell')) {
    return withBaseAssetUrl(placeholders.commandSpell);
  }
  if (input.cardType === 'event' || input.definitionId.startsWith('event.')) {
    return withBaseAssetUrl(placeholders.event);
  }
  if (input.cardType === 'situation' || input.definitionId.startsWith('situation.')) {
    return withBaseAssetUrl(placeholders.situation);
  }
  if (input.cardType?.includes('skill') || input.definitionId.includes('.skill.')) {
    return withBaseAssetUrl(placeholders.skill);
  }
  if (input.cardType === 'master_overview' || approvedAuthoringMasterIdSet.has(input.definitionId)) {
    return resolveEntityImageUrl('master', input.definitionId);
  }
  if (input.cardType === 'servant_overview' || approvedAuthoringServantIdSet.has(input.definitionId)) {
    return resolveEntityImageUrl('servant', input.definitionId);
  }

  return withBaseAssetUrl(placeholders.card);
}

export function resolvePublicAssetPath(url: string): string | undefined {
  const idx = url.indexOf('/assets/');
  return idx >= 0 ? url.slice(idx + 1) : undefined;
}
