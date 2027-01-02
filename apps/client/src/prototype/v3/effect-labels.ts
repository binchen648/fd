// Display-only vocabulary. Never resolve a source ID to a card or servant.
const terms = new Map(Object.entries({
  currentmanacost:'当前魔力消耗', currentpower:'当前威力', npc:'非玩家角色',
  totalpower:'合计威力', basepower:'基础威力', totalmodifier:'修正合计',
  buff:'增益', debuff:'减益', neutral:'状态', modifier:'修正', power:'威力',
  total_power:'合计威力', base_power:'基础威力', attack:'攻击', basic_attack:'基础攻击',
  strength:'力量', agility:'敏捷', quick:'迅捷', magic:'魔术', magecraft:'魔术',
  noble_phantasm:'宝具', np:'宝具', special:'特殊', vp:'战果', mana:'魔力',
  skill:'技能', event:'事件', situation:'局势', location:'地点', terrain:'地利',
  defense:'防御', damage:'伤害', cost:'消耗', mana_cost:'魔力消耗',
  power_buff:'威力增益', power_debuff:'威力减益', power_modifier:'威力修正',
  total_power_modifier:'合计威力修正', terrain_bonus:'地利', reversed:'反转',
}));

export function effectText(text: string, fallback: string): string {
  if (!/[a-zA-Z]/.test(text)) return text;
  const localized = text.replace(/[a-zA-Z][a-zA-Z_]*(?:[.:-][a-zA-Z0-9_-]+)*/g,
    word => terms.get(word.toLowerCase()) ?? word);
  if (/[a-zA-Z]/.test(localized.replace(/\b(?:P\d+|X|EX|[A-E][+-]?)\b/g,''))) return fallback;
  return localized.replace(/([\u4e00-\u9fff]) +(?=[\u4e00-\u9fff])/g,'$1');
}

const sources = new Map(Object.entries({
  skill:'技能修正', situation:'局势修正', event:'事件修正', location:'地点修正',
  'total_power.command_spell':'令咒加战',
  'total_power.command_spell_debuff':'令咒减战',
  'total_power.self_buff':'自身效果加战',
  'total_power.self_debuff':'自身效果减战',
  'total_power.other_buff':'他人效果加战',
  'total_power.other_debuff':'他人效果减战',
}));

export function modifierLabel(label: string, source?: string) {
  const reversed = label.endsWith('.reversed');
  const key = label.replace(/\.reversed$/, '');
  const fallback = sources.get(source ?? key) ?? '其他修正';
  const name = /(?:^|\.)terrain_\d+$/.test(key) ? '地利'
    : sources.get(key) ?? effectText(key || fallback, fallback);
  return reversed ? name + '（反转）' : name;
}

const fields=(x:unknown):Record<string,unknown>=>x && typeof x==='object'?x as Record<string,unknown>:{};
function display(x:unknown){
  return typeof x==='string' && x.trim() && x.length<=512 && !/[\u0000-\u001f]/.test(x) ? x.trim() : '';
}
export function originText(raw:unknown){
  const {name,controllerSeat}=fields(raw);
  const title=display(name);
  if (!title) return '';
  const seat=typeof controllerSeat==='number' && Number.isSafeInteger(controllerSeat)?'P'+controllerSeat+' · ':'';
  return seat+(title==='玩家能力'?title:'《'+title+'》');
}
export function powerReason(m:{origin?:unknown;setTo?:unknown;label:string;source?:string;displayLabel?:string}){
  const label=modifierLabel(m.displayLabel??m.label,m.source);
  const origin=originText(m.origin);
  const title=origin?(origin+(m.label.endsWith('.reversed')?'（反转）':'')):label;
  return title+(Number.isFinite(m.setTo)?' · 设为 '+m.setTo:'');
}

export type PowerBreakdownCategoryKey =
  | 'base'
  | 'terrain'
  | 'event'
  | 'situation'
  | 'ability'
  | 'command_spell';

export interface PowerBreakdownItem {
  label: string;
  value: number;
  source?: string;
}

export interface PowerBreakdownCategory {
  key: PowerBreakdownCategoryKey;
  label: string;
  total: number;
  items: readonly PowerBreakdownItem[];
}

export interface SixCategoryPowerBreakdown {
  basePower: number;
  totalModifier: number;
  effectivePower: number;
  categories: readonly PowerBreakdownCategory[];
  detailLines: readonly string[];
}

export interface PowerBreakdownInput {
  basePower: number;
  totalModifier: number;
  effectivePower: number;
  terrainOmittedBy?: unknown;
  modifiers: readonly {
    source?: string;
    label: string;
    origin?: unknown;
    setTo?: number;
    displayLabel?: string;
    value: number;
  }[];
}

const POWER_CATEGORY_META: ReadonlyArray<{ key: PowerBreakdownCategoryKey; label: string }> = [
  { key: 'base', label: '基础威力' },
  { key: 'terrain', label: '地利' },
  { key: 'event', label: '事件修正' },
  { key: 'situation', label: '局势修正' },
  { key: 'ability', label: '玩家能力' },
  { key: 'command_spell', label: '令咒' },
];

export function classifyPowerModifierCategory(
  label: string,
  source?: string,
  displayLabel?: string,
): Exclude<PowerBreakdownCategoryKey, 'base'> {
  const key = label.replace(/\.reversed$/, '');
  const displayKey = (displayLabel ?? '').replace(/\.reversed$/, '');
  if (
    source === 'command_spell' ||
    /^total_power\.command_spell(?:$|[_.-])/.test(displayKey) ||
    /^total_power\.command_spell(?:$|[_.-])/.test(key)
  ) {
    return 'command_spell';
  }
  if (
    source === 'location' ||
    /(?:^|\.)terrain_\d+$/.test(key) ||
    /(?:^|\.)terrain_\d+$/.test(displayKey) ||
    key === 'terrain_bonus' ||
    key === 'terrain' ||
    displayKey === 'terrain_bonus' ||
    displayKey === 'terrain'
  ) {
    return 'terrain';
  }
  if (source === 'event') return 'event';
  if (source === 'situation') return 'situation';
  return 'ability';
}

function formatSignedNumber(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

function sanitizeDetailSegment(text: string): string {
  return text.replace(/ · /g, '·');
}

/**
 * Classifies authoritative server BattlePowerBreakdownProjection modifiers into the
 * 6 canonical display categories without ever recalculating effectivePower.
 */
export function formatSixCategoryPowerBreakdown(
  bd: PowerBreakdownInput,
  options?: {
    terrainExcluded?: boolean;
    effectivePowerOverride?: number;
  },
): SixCategoryPowerBreakdown {
  const buckets = new Map<PowerBreakdownCategoryKey, PowerBreakdownItem[]>(
    POWER_CATEGORY_META.map(({ key }) => [key, []]),
  );

  for (const m of bd.modifiers) {
    const category = classifyPowerModifierCategory(m.label, m.source, m.displayLabel);
    const displayText = sanitizeDetailSegment(powerReason(m));
    buckets.get(category)!.push({
      label: displayText,
      value: m.value,
      source: m.source,
    });
  }

  const categories: PowerBreakdownCategory[] = POWER_CATEGORY_META.map(({ key, label }) => {
    if (key === 'base') {
      return {
        key,
        label,
        total: bd.basePower,
        items: [],
      };
    }
    const items = buckets.get(key) ?? [];
    const total = items.reduce((sum, item) => sum + item.value, 0);
    return {
      key,
      label,
      total,
      items,
    };
  });

  const effectivePower = options?.effectivePowerOverride ?? bd.effectivePower;
  const detailLines: string[] = [`基础威力 ${bd.basePower}`];
  for (const cat of categories) {
    if (cat.key === 'base') continue;
    if (cat.key==='terrain' && originText(bd.terrainOmittedBy) && cat.items.length===0) {
      detailLines.push('地利未计入 · '+originText(bd.terrainOmittedBy));
      continue;
    }
    if (cat.key === 'terrain' && options?.terrainExcluded && cat.items.length === 0) {
      detailLines.push('地利 0（当前未计入）');
      continue;
    }
    if (cat.items.length === 0) continue;
    const itemSummary = cat.items
      .map((item) => `${item.label} ${formatSignedNumber(item.value)}`)
      .join('、');
    const isRedundantSingle =
      cat.items.length === 1 && cat.items[0]!.label === cat.label;
    const suffix =
      cat.key === 'terrain' && options?.terrainExcluded
        ? '（当前未计入）'
        : isRedundantSingle
          ? ''
          : `（${itemSummary}）`;
    const formattedTotal =
      cat.key === 'terrain' && options?.terrainExcluded && cat.total === 0
        ? '0'
        : formatSignedNumber(cat.total);
    detailLines.push(`${cat.label} ${formattedTotal}${suffix}`);
  }
  detailLines.push(`合计 ${effectivePower}`);

  return {
    basePower: bd.basePower,
    totalModifier: bd.totalModifier,
    effectivePower,
    categories,
    detailLines,
  };
}
