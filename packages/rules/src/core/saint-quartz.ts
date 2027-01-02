export const DEFAULT_MASTER_SAINT_QUARTZ = 4;

/**
 * Authoritative 3X Saint Quartz ratings for the playable masters,
 * ordered per owner specification (original 4 rows, then roster additions).
 */
export const MASTER_SAINT_QUARTZ_RATING: Readonly<Record<string, number>> = {
  // Row 1 (1-9)
  'master.kayneth': 2,
  'master.shinji': 0,
  'master.kiritsugu': 4,
  'master.maiya': 4,
  'master.gatou': 3,
  'master.irisviel': 2,
  'master.olga-marie': 5,
  'master.u-olga-marie': 2,
  'master.darnic': 6,
  // Row 2 (10-18)
  'master.caules': 2,
  'master.caren': 4,
  'master.celenike': 7,
  'master.taiga': 10,
  'master.waver': 4,
  'master.caules-yggdmillennia': 6,
  'master.fiore': 4,
  'master.zouken': 5,
  'master.dan': 3,
  // Row 3 (19-27)
  'master.bazett': 4,
  'master.amakusa': 5,
  'master.fou': 4,
  'master.akasha': 5,
  'master.araya': 3,
  'master.sieg': 3,
  'master.iliya': 2,
  'master.akiha': 4,
  'master.chaos': 7,
  // Row 4 (28-36)
  'master.fujino': 5,
  'master.peperoncino': 4,
  'master.alice': 7,
  'master.sion': 2,
  'master.rin': 3,
  'master.sakura': 5,
  'master.goredolf': 5,
  'master.ryuunosuke': 6,
  'master.shirou-emiya': 4,
  // Roster additions
  'master.kuzuki': 6,
  'master.tokiomi': 1,
  'master.leonardo': 5,
  'master.shiki-ryougi': 3,
  'master.ciel': 4,
  'master.roche': 5,
  'master.jinako': 6,
  'master.kirei': 3,
  'master.julius': 4,

  'master.artoira': 3,
  'master.shirou-meal': 7,
  'master.shishigou': 4,
  'master.reines': 1,
  'master.rani': 3,
  'master.kariya': 2,
  'master.shiki-nanaya': 1,
  'master.arcueid': 4,
  'master.shiki-tohno': 4,
  'master.kadoc': 5,
};

export function getMasterSaintQuartz(masterId: string): number {
  return MASTER_SAINT_QUARTZ_RATING[masterId] ?? DEFAULT_MASTER_SAINT_QUARTZ;
}

export const DRAFT_MODES = ['classic', 'saint_quartz_3x'] as const;
export type DraftMode = (typeof DRAFT_MODES)[number];

export const SAINT_QUARTZ_PURCHASE_OPTIONS = [
  'extra_servant',
  'extra_mana',
  'pseudo_vp',
] as const;
export type SaintQuartzPurchaseOption = (typeof SAINT_QUARTZ_PURCHASE_OPTIONS)[number];

export interface SaintQuartzPurchaseCounts {
  extra_servant: number;
  extra_mana: number;
  pseudo_vp: number;
}

export function emptySaintQuartzPurchases(): SaintQuartzPurchaseCounts {
  return {
    extra_servant: 0,
    extra_mana: 0,
    pseudo_vp: 0,
  };
}

export function nextSaintQuartzOptionCost(
  purchases: SaintQuartzPurchaseCounts,
  option: SaintQuartzPurchaseOption,
): number {
  return purchases[option] + 1;
}
