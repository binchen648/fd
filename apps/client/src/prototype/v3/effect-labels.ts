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
