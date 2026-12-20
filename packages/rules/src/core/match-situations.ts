import { ALIEN_CLIMAX_IDS } from '../ability/olga-olive-branch';
import type { LocationId } from '../schema/location';
export interface MatchSituationDefinition {
  id: string;
  name: string;
  mana: number;
  desc: string;
  isClimax?: boolean;
  minimumRemainingPlayers?: number;
  battleModifiers?: Array<{ sourceId: string; targetTag: string; value: number; condition?: 'has_attribute' | 'lacks_attribute' | 'has_repeated_attribute' }>;
  extraEvents?: Array<{ locationId: LocationId; visibility: 'public' | 'hidden' }>;
  forbidAttributes?: string[];
  deploymentLimitOnly?: Partial<Record<LocationId, number>>;
  closedLocations?: LocationId[];
}
export const nonClimaxSituations: MatchSituationDefinition[] = [
  { id: 'situation.turning_point', name: '转机', mana: 2, desc: '于深山町和新都各增加一张正面事件牌。恢复2点魔力', extraEvents: [{ locationId: 'miyama_town', visibility: 'public' }, { locationId: 'shinto', visibility: 'public' }] },
  { id: 'situation.battle_of_shinto', name: '新都之战', mana: 2, desc: '于新都增加一张正面事件牌。恢复2点魔力', extraEvents: [{ locationId: 'shinto', visibility: 'public' }] },
  { id: 'situation.miyama_murderer', name: '深山町的杀人魔', mana: 2, desc: '于深山町增加一张正面事件牌。恢复2点魔力', extraEvents: [{ locationId: 'miyama_town', visibility: 'public' }] },
  { id: 'situation.furious', name: '怒不可遏', mana: 2, desc: '力量攻击于深山町和新都获得威力+2。恢复两点魔力', battleModifiers: [{ sourceId: 'situation.furious', targetTag: '力量', value: 2 }] },
  { id: 'situation.calm_before_storm', name: '暴风雨前的宁静', mana: 2, desc: '敏捷攻击于深山町和新都获得威力+2。恢复两点魔力', battleModifiers: [{ sourceId: 'situation.calm_before_storm', targetTag: '敏捷', value: 2 }] },
  { id: 'situation.perfect_flow', name: '完美的流动', mana: 2, desc: '魔术攻击于深山町和新都获得威力+2。恢复两点魔力', battleModifiers: [{ sourceId: 'situation.perfect_flow', targetTag: '魔术', value: 2 }] },
  { id: 'situation.angra_mainyu_substance', name: '安哥拉·曼纽的实质', mana: 0, desc: '魔术攻击于深山町和新都获得威力+1。宝具禁止使用', battleModifiers: [{ sourceId: 'situation.angra_mainyu_substance', targetTag: '魔术', value: 1 }], forbidAttributes: ['宝具'] },
  { id: 'situation.angra_mainyu_shadow', name: '安哥拉·曼纽的阴影', mana: 0, desc: '敏捷攻击于深山町和新都获得威力+1。宝具禁止使用', battleModifiers: [{ sourceId: 'situation.angra_mainyu_shadow', targetTag: '敏捷', value: 1 }], forbidAttributes: ['宝具'] },
  { id: 'situation.angra_mainyu_curse', name: '安哥拉·曼纽的诅咒', mana: 0, desc: '力量攻击于深山町和新都获得威力+1。宝具禁止使用', battleModifiers: [{ sourceId: 'situation.angra_mainyu_curse', targetTag: '力量', value: 1 }], forbidAttributes: ['宝具'] },
  { id: 'situation.longing_for_future', name: '对未来的憧憬', mana: 0, desc: '位于深山町和新都的玩家，若其所有攻击至少有一种属性相同，则合计威力+3。', battleModifiers: [{ sourceId: 'situation.longing_for_future', targetTag: 'same_attribute', value: 3, condition: 'has_repeated_attribute' }] },
];

export const climaxSituations: MatchSituationDefinition[] = [
  { id: 'situation.fate_night', name: '命运之夜', mana: 4, isClimax: true, minimumRemainingPlayers: 4, desc: '高潮：剩余4+人。于深山町和新都增加一张正面事件牌。恢复魔力4点', extraEvents: [{ locationId: 'miyama_town', visibility: 'public' }, { locationId: 'shinto', visibility: 'public' }] },
  { id: 'situation.gate_of_hell', name: '身处地狱之门', mana: 4, isClimax: true, minimumRemainingPlayers: 3, desc: '高潮：剩余3+人。无法部署/进入新都与侦察。魔术工房仅限一人部署。于深山町增加一张正面事件牌。恢复魔力4点', extraEvents: [{ locationId: 'miyama_town', visibility: 'public' }], deploymentLimitOnly: { magic_workshop: 1 }, closedLocations: ['shinto', 'recon'] },
  { id: 'situation.heavens_cup', name: '天之杯', mana: 6, isClimax: true, minimumRemainingPlayers: 2, desc: '高潮：剩余2+人。关闭新都，无法部署/进入新都与侦察。魔术工房仅限一人部署。于深山町增加两张正面事件牌。恢复魔力6点', extraEvents: [{ locationId: 'miyama_town', visibility: 'public' }, { locationId: 'miyama_town', visibility: 'public' }], deploymentLimitOnly: { magic_workshop: 1 }, closedLocations: ['shinto', 'recon'] },
];

export const alienLostbeltClimaxes: MatchSituationDefinition[] = [
  {id:ALIEN_CLIMAX_IDS[0],name:'白纸化',mana:4,isClimax:true,minimumRemainingPlayers:4,
    desc:'高潮：剩余4+人。于深山町和新都各增加一张正面事件牌。除异星神外的玩家不受事件牌影响；事件牌展示后，异星神可以选择本回合不受该事件牌影响。',
    extraEvents:[{locationId:'miyama_town',visibility:'public'},{locationId:'shinto',visibility:'public'}]},
  {id:ALIEN_CLIMAX_IDS[1],name:'异闻带扩张',mana:4,isClimax:true,minimumRemainingPlayers:3,
    desc:'高潮：剩余3+人。无法部署或进入新都与侦察；魔术工房仅限一人部署。于深山町增加一张正面事件牌，使用异闻带牌堆为深山町抽取。抽取前所有隐匿者可进行一次扩张。',
    extraEvents:[{locationId:'miyama_town',visibility:'public'}],deploymentLimitOnly:{magic_workshop:1},closedLocations:['shinto','recon']},
  {id:ALIEN_CLIMAX_IDS[2],name:'空想树',mana:6,isClimax:true,minimumRemainingPlayers:2,
    desc:'高潮：剩余2+人。无法部署或进入新都与侦察；魔术工房仅限一人部署。于深山町增加两张正面事件牌，使用异闻带牌堆为深山町抽取。若异星神赢得本回合战斗，其获得游戏胜利。',
    extraEvents:[{locationId:'miyama_town',visibility:'public'},{locationId:'miyama_town',visibility:'public'}],deploymentLimitOnly:{magic_workshop:1},closedLocations:['shinto','recon']},
];

export const situationById = new Map([...nonClimaxSituations, ...climaxSituations, ...alienLostbeltClimaxes].map((situation) => [situation.id, situation] as const));
