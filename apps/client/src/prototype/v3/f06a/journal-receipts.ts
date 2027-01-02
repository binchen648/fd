import {explainBattle,originText,powerReason} from '../battle-explanation';
import type { MatchClientState, MatchSessionLogEntry } from '@fd/rules/match-session';
import { locationAwards } from '../BoardSlots';
import { facedownActivationNotice } from '../facedown-activation-notice';
import { knownRefs, publicFace, type JournalContext } from './battle-journal';
import type { F06ATraceableLogEntry as Row } from './f06a-types';

const outcome = new Map([
  ['applied','效果生效'], ['blocked','效果被抵抗'], ['partial','部分效果被抵抗'], ['no_change','未记录到效果变化'],
]);
const kinds = new Map([
  ['event_activation','发动事件'], ['move','移动'], ['play','打出'], ['hidden','暗置打出一张牌'], ['response','响应'], ['activation','发动'],
  ['resolution','结算'], ['trigger','触发'], ['passive','触发被动'],
]);
function amount(n: number) { return (n > 0 ? '+' : '') + n; }
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

function fallbackAutomaticResourceSource(
  source: Record<string, unknown>,
  owner?: { id: string; label: string },
): string {
  switch (source.kind) {
    case 'event':
      return '事件效果';
    case 'situation':
      return '局势效果';
    case 'location':
      return '地点效果';
    case 'command_spell':
      return owner ? `${owner.label}的令咒` : '令咒效果';
    case 'ability':
      return owner ? `${owner.label}的能力` : '玩家能力';
    case 'rule':
      return '规则结算';
    default:
      return '';
  }
}

/** Only explicitly superseded, viewer-visible legacy receipts are replaced. */
export function replacedAutomaticReceipts(logs:readonly {type:string;payload?:Record<string,unknown>}[]): Set<string> {
  const replaced = new Set<string>();
  for (const log of logs) {
    if (log.type!=='automatic_settlement' || !Array.isArray(log.payload?.automaticFacts)) continue;
    for (const value of list(log.payload.replacesLogIds)) if (typeof value === 'string' && value) replaced.add(value);
  }
  return replaced;
}

// This is the regular opening draw, not an additional draw granted by a card.
export function isOpeningHandRefill(log: {type:string;phase?:string;payload?:Record<string,unknown>}) {
  return log.type==='cards_drawn' && log.phase==='round_start' && log.payload?.handLimit===3;
}

// Bind flights to the public, validated score rows of the replacement receipt.
// A win bonus (e.g. shinto.vp) is separate from the location payment.
export function automaticLocationAwards(log: MatchSessionLogEntry, place: string, rows: readonly Row[]) {
  if (log.type !== 'automatic_settlement') return [];
  const sources = place === 'recon' ? ['recon.scout'] : [place + '.competition', place + '.location'];
  const totals = new Map<string, number>();
  const seen = new Set<string>();
  for (const item of list(log.payload?.automaticFacts)) {
    if (!item || typeof item !== 'object') continue;
    const fact = item as Record<string, unknown>;
    if (typeof fact.id !== 'string' || seen.has(fact.id) || fact.audience !== 'public') continue;
    seen.add(fact.id);
    const source = fact.source as Record<string, unknown> | undefined;
    if (source?.kind !== 'score' || typeof source.id !== 'string' || !sources.includes(source.id)) continue;
    const row = rows.find(r => r.receiptId === log.id && r.id === 'automatic:' + fact.id);
    if (!row || row.privateOnly || !row.award || row.award < 0 || !row.actorPlayerId || row.actorPlayerId !== fact.playerId) continue;
    totals.set(row.actorPlayerId, (totals.get(row.actorPlayerId) ?? 0) + row.award);
  }
  return [...totals].map(([id, amount]) => ({ place, id, amount }));
}

/** Automatic settlements carry only the viewer-authorized projection of committed facts. */
const specialLabels=new Map([
    ['basic.preparation.win_bonus','远隔操作'],
    ['event.witch_on_the_holy_night.sleep_not_laugh.individual_event_vp','事件个体加分'],
    ['event.midsummer.vast_ocean.sole_winner_bonus','广阔海洋独胜加分'],
    ['nitocris.egyptian_magic','埋葬事件扣分'],
  ]);

export function automaticJournalRows(log: MatchSessionLogEntry, ctx: JournalContext): Row[] {
  const ids = new Set<string>();
  return list(log.payload?.automaticFacts).flatMap((item): Row[] => {
    if (!item || typeof item !== 'object') return [];
    const f = item as Record<string, unknown>;
    if (typeof f.id !== 'string' || !f.id || ids.has(f.id) ||
        (f.audience !== 'public' && f.audience !== 'owner')) return [];
    const actor = f.playerId==='board' ? {id:'board',label:'场上'} : knownRefs([f.playerId], ctx.playerLabelById)[0];
    if (!actor || !f.change || typeof f.change !== 'object' || !f.source || typeof f.source !== 'object') return [];
    const source = f.source as Record<string, unknown>;
    const change = f.change as Record<string, unknown>;
    const projectedEvent = source.kind==='event' && f.eventSource && typeof f.eventSource==='object'
      ? f.eventSource as Record<string,unknown> : undefined;
    const projectedName = f.sourceCardName ?? projectedEvent?.name ?? source.name;
    const owner = knownRefs([f.sourceOwnerPlayerId],ctx.playerLabelById)[0];
    const sourceTitle = typeof projectedName==='string' && projectedName && projectedName.length<=128 &&
      !/[\u0000-\u001f\u007f-\u009f]/.test(projectedName) ? (owner ? owner.label+'的' : '')+'《'+projectedName+'》' : '';
    const controller=source.kind==='ability' && sourceTitle
      ? knownRefs([f.sourceControllerPlayerId],ctx.playerLabelById)[0] : undefined;
    const control = controller && owner && controller.id!==owner.id ? controller.label+'控制 · ' : '';
    const title = sourceTitle ? control+sourceTitle+' · ' : '';
    const identity = {effectControllerId:controller?.id,id:'automatic:'+f.id,receiptId:log.id,round:log.round,phase:log.phase,
      actorLabel:actor.label,actorPlayerId:actor.id,privateOnly:f.audience === 'owner',
      participantIds:knownRefs([...(title?[f.sourceOwnerPlayerId]:[]),controller?.id,...list(f.affectedPlayerIds)],ctx.playerLabelById).map(p=>p.id)};
    let row: Row | undefined;
    if (change.kind === 'resource') {
      const {before,after,delta,resource} = change;
      const label = resource === 'mana' ? '魔力' : resource === 'vp' ? '战果' : resource === 'command_seals' ? '令咒' : resource === 'power' ? '威力' : undefined;
      if (label && typeof before === 'number' && typeof after === 'number' && typeof delta === 'number' &&
          [before,after,delta].every(Number.isSafeInteger) && delta !== 0 && after-before === delta) {
        const silent = source.kind==='situation' && resource==='mana' && delta>0;
        const fallbackSource = sourceTitle ? '' : fallbackAutomaticResourceSource(source, owner);
        const resourceTitle = title || (fallbackSource ? `${fallbackSource} · ` : '');
        row = {...identity,type:'automatic_resource',category:'resource',message:resourceTitle+label+' '+amount(delta),silent,
          ...(resource==='vp'||resource==='mana' ? {
            resourceChange:{resource,before,after,label:sourceTitle||specialLabels.get(String(source.id))||fallbackSource||label,
              scoreId:source.kind==='score'&&typeof source.id==='string'?source.id:undefined},
            locationId:source.kind==='location'&&typeof source.id==='string'&&ctx.locationLabelById?.has(source.id)?source.id:undefined,
          }:{}),
          ...(f.stage==='scoring' && source.kind==='score' && resource==='vp' ? {award:delta,abilityLabel:sourceTitle||undefined} : {})};
      }
    } else if (change.kind === 'sion_experience') {
      const { before, after, delta } = change;
      if (identity.privateOnly && source.kind==='ability' && typeof f.sourceCardName==='string' && sourceTitle &&
          f.sourceOwnerPlayerId===actor.id && typeof before==='number' && typeof after==='number' && typeof delta==='number' &&
          [before,after,delta].every(Number.isSafeInteger) && before>=0 && delta>0 && after-before===delta) {
        row={...identity,type:'automatic_sion_experience',category:'resource',silent:true,
          message:'《'+f.sourceCardName+'》获得 '+delta+' 点经验，当前共 '+after+' 点'};
      }
    } else if (change.kind === 'deployment') {
      const place = knownRefs([change.to], ctx.locationLabelById)[0];
      if (place) row = {...identity,type:'automatic_deployment',category:'action',message:'进驻 '+place.label,locations:[place],
        locationId:place.id,locationLabel:place.label};
    } else if (change.kind==='board_departure') {
      const place=knownRefs([change.from],ctx.locationLabelById)[0];
      if(place&&f.audience==='public'&&['action','battle'].includes(String(f.stage))&&actor.id!=='board'&&source.kind==='rule'&&source.id==='player.offboard'&&
        Object.keys(f).length===7&&Object.keys(source).length===2&&Object.keys(change).length===2&&
        Array.isArray(f.affectedPlayerIds)&&f.affectedPlayerIds.length===1&&f.affectedPlayerIds[0]===actor.id)
        row={...identity,type:'automatic_board_departure',category:'action',message:'\u79bb\u5f00'+place.label+'\uff0c\u6682\u79bb\u684c\u9762',locations:[place],locationId:place.id,locationLabel:place.label};
    } else if (change.kind==='deck_rebuild') {
      const n=change.count;
      if (typeof n==='number' && Number.isSafeInteger(n) && n>0)
        row={...identity,type:'automatic_deck_rebuild',category:'action',message:'重建牌库：'+n+' 张牌'};
    } else if (change.kind==='identity' && change.identity==='servant_retired') {
      if(f.audience==='public'&&f.stage==='battle'&&actor.id!=='board'&&source.kind==='rule'&&source.id==='servant.retired'&&
        Object.keys(f).length===7&&Object.keys(source).length===2&&Object.keys(change).length===2&&
        Array.isArray(f.affectedPlayerIds)&&f.affectedPlayerIds.length===1&&f.affectedPlayerIds[0]===actor.id)
        row={...identity,type:'automatic_servant_retired',category:'ability',message:'\u4ece\u8005\u5df2\u9000\u573a'};
    } else if (change.kind==='identity' && change.identity==='red_vermilion') {
      row={...identity,type:'automatic_identity',category:'ability',message:'转为红赤朱'};
    } else if (change.kind === 'draw' || change.kind === 'cleanup') {
      const n = change.count;
      if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0) {
        const silent = change.kind==='draw' && source.kind==='rule' && source.id==='preparation.draw' && isOpeningHandRefill(log);
        row = {...identity,type:'automatic_'+change.kind,category:'action',silent,message:title+
          (change.kind === 'draw' ? '抽取 ' : '清理 ')+n+' 张牌'};
      }
    } else if (change.kind === 'defeat') {
      const place = knownRefs([change.locationId], ctx.locationLabelById)[0];
      if (place) row = {...identity,type:'automatic_defeat',category:'battle',message:title+place.label+' · 受到效果败北',
        locations:[place],locationId:place.id,locationLabel:place.label};
    } else if (change.kind === 'elimination' && change.before === 'active' && change.after === 'eliminated') {
      row = {...identity,type:'automatic_elimination',category:'battle',message:title+'淘汰'};
    }
    if (!row) return [];
    ids.add(f.id);
    return [{...row,impactIds:knownRefs(list(f.affectedPlayerIds),ctx.playerLabelById).map(p=>p.id)}];
  });
}


// Read only purpose-built receipts. Neither raw messages nor command arguments
// are evidence of a committed play, target, winner, or paid reward.
export function journalRows(log: MatchSessionLogEntry, ctx: JournalContext): Row[] {
  const base = {round:log.round, phase:log.phase, receiptId:log.id};
  const payload = log.payload ?? {};
  const players = (ids: unknown[]) => knownRefs(ids,ctx.playerLabelById);
  const places = (ids: unknown[]) => knownRefs(ids,ctx.locationLabelById);
  if (log.type === 'deployment_bid_paid' || log.type === 'nitocris_event_buried') {
    const actor=players([payload.playerId])[0];
    if (!actor) return [];
    const row={...base,id:log.id,type:log.type,actorPlayerId:actor.id,actorLabel:actor.label};
    const {bid,printedVp,ownVpReduction}=payload;
    if (log.type==='deployment_bid_paid') {
      const place=places([payload.locationId])[0];
      return place && Number.isSafeInteger(bid) && Number(bid)>0 ? [{...row,locations:[place],category:'resource',
        message:place.label+' · 部署竞价支付 '+bid+' 战果'}] : [];
    }
    if (!Number.isSafeInteger(printedVp)||!Number.isSafeInteger(ownVpReduction)||Number(printedVp)<0||Number(ownVpReduction)<0) return [];
    return [{...row,category:'ability',message:'埋葬事件 · 印刷战果 '+printedVp+' · 自身战果减少 '+ownVpReduction}];
  }
  if (log.type === 'dispatch_ok' || log.type === 'reaction_counter_changed' || log.type === 'public_board_change') {
    return list(payload.tableJournal).flatMap((item,index): Row[] => {
      if (!item || typeof item !== 'object') return [];
      const f = item as Record<string,unknown>;
      const kind = typeof f.kind === 'string' ? f.kind : '';
      const verb = kinds.get(kind);
      const actor = players([f.actor])[0];
      if (!actor || (log.type==='reaction_counter_changed' && kind!=='reaction_counter_changed') ||
          (log.type==='public_board_change' && kind!=='public_board_change')) return [];
      const id = log.id+':fact:'+index;
      const identity = {...base,id,actorLabel:actor.label,actorPlayerId:actor.id};

      if (kind==='public_board_change' && log.type==='public_board_change') {
        const place=places([f.locationId])[0];
        const verb=f.change==='event_removed'?'移除':f.change==='event_placed'?'放置':f.change==='event_challenged'?'挑战':undefined;
        if (!place || !verb) return [];
        const name=typeof f.eventName==='string' && f.eventName?'《'+f.eventName+'》':'一张事件牌';
        return [{...identity,type:'public_board_change',category:'ability',locations:[place],message:verb+' '+name+' · '+place.label}];
      }
      if (kind==='true_name_revealed') {
        return [{...identity,type:'ability_true_name_revealed',category:'ability',message:'真名解放'}];
      }
      if (kind==='true_name_hidden') {
        return [{...identity,type:'ability_true_name_hidden',category:'ability',message:'隐藏真名'}];
      }
      if (kind==='waver_investigation_topdeck') {
        const targets=players(list(f.players));
        if(f.count!==1 || targets.length!==1) return [];
        return [{...identity,impactIds:targets.map(p=>p.id),type:'ability_waver_investigation_topdeck',category:'ability',targets,
          message:'韦伯发动《调查》，将'+targets[0]!.label+'的 1 张手牌放回其牌库顶'}];
      }
      if (kind==='cold_storage_card_removed') {
        if (log.type!=='dispatch_ok'||f.count!==1||Object.keys(f).length!==3||
          !['kind','actor','count'].every(key=>Object.prototype.hasOwnProperty.call(f,key))) return [];
        return [{...identity,type:'ability_cold_storage_card_removed',category:'ability',
          message:'\u3010\u5c38\u4f53\u51b7\u85cf\u3011\uff1a\u5c06 1 \u5f20\u6697\u7f6e\u653b\u51fb\u79fb\u51fa\u6e38\u620f'}];
      }
      if (kind==='india_rock_event_removed') {
        if (f.locationId!=='miyama_town' && f.locationId!=='shinto' && f.locationId!=='moon_holy_grail') return [];
        const place=places([f.locationId])[0];
        if (f.count!==1 || !place) return [];
        return [{...identity,type:'ability_india_rock_event_removed',category:'ability',locations:[place],
          message:'\u3010\u795e\u4e4b\u7a7a\u5ca9\u3011\uff1a'+place.label+' 1 \u5f20\u4e8b\u4ef6\u724c\u79fb\u51fa\u6e38\u620f'}];
      }
      if (kind==='cards_exchanged') {
        const targets=players(list(f.players));
        if (f.count!==1 || targets.length!==2 || targets[0]?.id!==actor.id || targets[1]?.id===actor.id) return [];
        return [{...identity,impactIds:targets.map(p=>p.id),impactBySeat:{[targets[1]!.id]:actor.label+'与你交换了 1 张牌'},
          type:'ability_cards_exchanged',category:'ability',targets:[targets[1]!],message:'交换 1 张牌'}];
      }
      if (kind==='ruler_seal_spent') {
        const targets=players(list(f.players));
        if (targets.length!==1) return [];
        return [{...identity,impactIds:targets.map(p=>p.id),type:'ability_ruler_seal_spent',category:'ability',targets,
          message:'耗用 1 枚裁决者令咒 · 涉及 '+targets[0]!.label}];
      }
      if (kind==='random_hand_discard') {
        const target=players([f.target])[0];
        const cardName=typeof f.cardName==='string'&&f.cardName?f.cardName:undefined;
        if (!target || !cardName) return [];
        const source=typeof f.sourceName==='string'&&f.sourceName?`（${f.sourceName}）`:'';
        const message=target.id===actor.id
          ? `随机弃置了《${cardName}》${source}`
          : `使 ${target.label} 随机弃置了《${cardName}》${source}`;
        return [{...identity,impactIds:[target.id],type:'ability_random_hand_discard',category:'ability',
          ...(target.id===actor.id?{}:{targets:[target]}),message}];
      }
      if (kind==='reaction_counter_changed') {
        const changes=list(f.deltas);
        if (changes.length!==1 || !changes[0] || typeof changes[0]!=='object') return [];
        const {player,resource,amount:delta}=changes[0] as Record<string,unknown>;
        if (player!==actor.id || resource!=='reaction' || typeof delta!=='number' || !Number.isSafeInteger(delta) || delta===0) return [];
        return [{...identity,impactIds:[actor.id],type:'passive_reaction_counter_changed',category:'ability',
          message:'【反应】 '+amount(delta)}];
      }
      if (!verb) return [];
      if (kind === 'hidden') return [{...identity,type:'play_hidden',category:'action',message:verb}];
      if (kind==='event_activation') {
        const place=places(list(f.locations))[0];
        if (!place || typeof f.eventName!=='string' || !f.eventName) return [];
        return [{...identity,type:'ability_event',category:'ability',locations:[place],presentationOnly:true,
          message:'发动事件《'+f.eventName+'》 · '+place.label}];
      }
      if (kind==='move') {
        const place=places(list(f.locations))[0];
        return place ? [{...identity,type:'player_moved',category:'action',locations:[place],message:'移动至 '+place.label}] : [];
      }
      const deniedActivation=facedownActivationNotice(f,actor.id);
      if (deniedActivation) return [{...identity,privateOnly:true,type:'ability_resolution',category:'ability',message:deniedActivation}];
      const privateWho=players(list(f.players))[0];
      if (f.privateAbility==='opponent_category_banned') {
        const category=f.bannedCategory==='seal' ? '令咒' : f.bannedCategory==='np' ? '宝具' : f.bannedCategory==='copy' ? '复制牌' : undefined;
        const sourceLabel=typeof f.publicSourceName==='string' ? '《'+f.publicSourceName+'》' : '技能';
        // expiresAtRound is an exclusive boundary. Keep the receipt tied to its original round.
        const period=Number.isSafeInteger(log.round) && log.round>0 && f.expiresAtRound===log.round+1
          ? '第 '+log.round+' 回合' : '';
        return privateWho && category ? [{...identity,privateOnly:true,type:'ability_resolution',category:'ability',
          personalNotice:{recipient:privateWho.id,restrictionId:'aura.benkei.forbid_'+f.bannedCategory,
            text:actor.label+' · '+sourceLabel+' · '+period+'你不能使用'+category},
          targets:[privateWho],message:sourceLabel+' · '+period+'你不能使用'+category}] : [];
      }
      if (f.privateAbility==='skill_turned_face_down') {
        const sourceLabel=typeof f.publicSourceName==='string' ? '《'+f.publicSourceName+'》' : '技能';
        return privateWho ? [{...identity,privateOnly:true,type:'ability_resolution',category:'ability',
          personalNotice:{recipient:privateWho.id,text:actor.label+' · '+sourceLabel+'使你的一张技能牌暗置'},
          targets:[privateWho],message:sourceLabel+'使你的'+(typeof f.affectedCardName==='string' ? '《'+f.affectedCardName+'》' : '技能牌')+'暗置（牌面仅自己可见）'}] : [];
      }
      // ownerTableJournal is visible to the acting seat only, never to the named target.
      const ownerNotice = (text:string) => ({recipient:actor.id,text});
      if (f.privateAbility==='caren_cloth') {
        const change=list(f.deltas).find((d): d is {player:string;amount:number;resource:'power'} =>
          !!d&&typeof d==='object'&&'player' in d&&d.player===privateWho?.id&&'resource' in d&&d.resource==='power'&&
          'amount' in d&&typeof d.amount==='number'&&Number.isSafeInteger(d.amount)&&d.amount!==0);
        return privateWho&&change ? [{...identity,privateOnly:true,type:'ability_resolution',category:'ability',
          personalNotice:ownerNotice('《抹大拉的圣骸布》 · '+privateWho.label+' 合计威力 '+amount(change.amount)),
          targets:[privateWho],message:'《抹大拉的圣骸布》私密结算 · '+privateWho.label+' 合计威力 '+amount(change.amount)}] : [];
      }
      if (f.privateAbility==='amor_love') {
        const count=f.rulerTransferCount;
        return privateWho&&typeof count==='number'&&Number.isSafeInteger(count)&&count>0 ?
          [{...identity,privateOnly:true,type:'ability_resolution',category:'ability',targets:[privateWho],
            personalNotice:ownerNotice('主之爱 · '+privateWho.label+'获得 '+count+' 枚裁决者令咒'),
            message:'主之爱私密结算 · '+privateWho.label+'获得 '+count+' 枚裁决者令咒'}] : [];
      }
      if (f.privateAbility==='alice_tesla_mana') {
        const changes=list(f.deltas).flatMap(d=>{
          if (!d||typeof d!=='object') return [];
          const w=d as Record<string,unknown>, player=players([w.player])[0];
          return player&&w.resource==='mana'&&typeof w.amount==='number'&&[1,2].includes(w.amount)
            ? [{player,amount:w.amount}] : [];
        });
        return changes.length ? [{...identity,privateOnly:true,type:'ability_resolution',category:'ability',
          personalNotice:ownerNotice('《人类神话·雷电降临》 · '+changes.map(c=>c.player.label+' 魔力 '+amount(c.amount)).join('、')),
          targets:changes.map(c=>c.player),message:'《人类神话·雷电降临》私密结算 · '+
            changes.map(c=>c.player.label+' 魔力 '+amount(c.amount)).join('、')}] : [];
      }
      const sourceCard = publicFace(ctx,f.source);
      const played = kind === 'play';
      // Historical text is immutable; inspection still requires a currently public face.
      const frozenName=typeof f.publicSourceName==='string' && f.publicSourceName.length<=128 &&
        !/[\u0000-\u001f\u007f-\u009f]/.test(f.publicSourceName) ? f.publicSourceName : undefined;
      const owner=players([f.sourceOwnerPlayerId])[0];
      const name = (owner && (frozenName||sourceCard) ? owner.label+'的' : '') + (frozenName ? '\u300a'+frozenName+'\u300b' : sourceCard ? '《'+sourceCard.name+'》' : played ? '一张牌' : '能力');
      const number = sourceCard && Number.isSafeInteger(f.abilityNumber) && Number(f.abilityNumber)>0
        ? '（第'+f.abilityNumber+'项）' : '';
      const result = typeof f.outcome==='string' ? outcome.get(f.outcome) : undefined;
      const targets = players(list(f.players));
      const affectedCards = [...new Set(list(f.cards))].flatMap(id=>publicFace(ctx,id) ?? []);
      const locations = places(list(f.locations));
      const abilityChanges:NonNullable<Row['abilityChanges']>=[];
      const impacts=new Set(players([...list(f.affectedPlayerIds),...list(f.defeatedPlayers),
        ...list(f.immunePlayers),...list(f.zeroedPlayers)]).map(p=>p.id));
      const bySeat = new Map<string,string[]>();
      const note = (id:string, text:string) => {
        const parts=bySeat.get(id) ?? [];
        parts.push(text);
        bySeat.set(id,parts);
      };
      const lines = list(f.deltas).flatMap(d=>{
        if (!d || typeof d !== 'object') return [];
        const {player,amount:n,resource}=d as Record<string,unknown>;
        const who = players([player])[0];
        const label = resource === 'mana' ? '魔力' : resource==='command_seals' ? '令咒' : resource==='terrain' ? '地利' : resource==='power' ? '合计威力' : resource==='vp' ? '战果' : resource === undefined ? '技能战果' : undefined;
        if(who && (resource==='mana'||resource==='vp') && typeof n==='number' && Number.isSafeInteger(n) && n!==0)
          abilityChanges.push({player:who.id,resource,amount:n,label:name||'能力'});
        if (who && label && typeof n==='number' && Number.isSafeInteger(n) && n!==0) {
          impacts.add(who.id);
          note(who.id,label+' '+amount(n));
        }
        return who && label && typeof n==='number' && Number.isSafeInteger(n) && n!==0 ? [who.label+' '+label+' '+amount(n)] : [];
      });

      for (const move of list(f.moves)) {
        if (!move || typeof move!=='object') continue;
        const {player,from,to,pawn}=move as Record<string,unknown>;
        const who=targets.find(t=>t.id===player);
        const [origin,destination]=places([from,to]);
        if (!who || !origin || !destination || origin.id===destination.id || (pawn!=='body' && pawn!=='phantom')) continue;
        impacts.add(who.id);
        note(who.id,(pawn==='phantom'?'你的分身':'你')+'从'+origin.label+'移至'+destination.label);
        lines.push(who.label+(pawn==='phantom'?'的分身':'')+'从'+origin.label+'移至'+destination.label);
      }
      const closedIds=new Set(list(f.cards));
      const closedById=new Map<string,{id:string;label:string;name?:string}>();
      for(const close of list(f.closures)){
        if(!close || typeof close!=='object')continue;
        const {card,player,name:printed}=close as Record<string,unknown>;
        const who=targets.find(t=>t.id===player);
        if(!who || typeof card!=='string' || !closedIds.has(card))continue;
        const name=typeof printed==='string' && printed.length<=128 && !/[\u0000-\u001f\u007f-\u009f]/.test(printed) ? printed : undefined;
        closedById.set(card,{id:who.id,label:who.label,name});
        impacts.add(who.id);
      }
      if (kind==='resolution') {
        const named=new Set<string>();
        for (const value of list(f.closedCards)) {
          if (!value || typeof value!=='object') continue;
          const {instanceId,cardName}=value as Record<string,unknown>;
          if (typeof instanceId!=='string' || !closedIds.has(instanceId) || named.has(instanceId) ||
              typeof cardName!=='string' || !cardName || cardName.length>128 || /[\u0000-\u001f\u007f-\u009f]/.test(cardName)) continue;
          named.add(instanceId);
          if (!closedById.has(instanceId) && targets.length===1) impacts.add(targets[0]!.id);
          const subject=closedById.get(instanceId);
          if(subject) note(subject.id,'你的《'+cardName+'》被关闭');
          closedById.delete(instanceId);
          lines.push('关闭《'+cardName+'》');
        }
      }

      for(const {id,label,name} of closedById.values()){
        note(id,'你的'+(name?'《'+name+'》':'一张牌')+'被关闭');
        lines.push(label+'的'+(name?'《'+name+'》':'一张牌')+'被关闭');
      }
      const immune=players(list(f.immunePlayers));
      for(const who of immune) note(who.id,'你本回合无视败北（原记录保留）');
      if (immune.length) lines.push(immune.map(p=>p.label).join('、')+' 本回合无视败北（原记录保留）');
      const defeated = players(list(f.defeatedPlayers));
      for (const who of defeated) note(who.id,'受到效果败北');
      if (defeated.length) lines.push(defeated.map(p=>p.label).join('、')+' 受到效果败北');
      const zeroed=players(list(f.zeroedPlayers));
      for (const who of zeroed) note(who.id,'合计威力降至 0（全然降服）');
      if (zeroed.length) lines.push('全然降服 · '+zeroed.map(p=>p.label).join('、')+' 合计威力降至 0');
      const transfers=f.rulerTransferCount;
      if (typeof transfers==='number'&&Number.isSafeInteger(transfers)&&transfers>0)
        lines.push('主之爱 · 已转移 '+transfers+' 枚裁决者令咒');
      const details = [...targets,...locations].map(x=>x.label).concat(
        list(f.closures).length || list(f.closedCards).length ? [] : affectedCards.map(c=>'《'+c.name+'》'));
      const origin=owner && owner.id!==actor.id && frozenName
        ? actor.label+(kind==='passive'||kind==='trigger'?'触发':'使用')+name
        : owner?.id===actor.id && frozenName ? name : actor.label+' · '+name;
      // Resistance describes the whole resolution. Do not assign it to any particular target.
      const context=[origin];
      if (result && (f.outcome==='partial' || f.outcome==='blocked')) context.push(result);
      const impactSummary=lines.length ? [...context,...lines].join(' · ') : undefined;
      const impactBySeat=Object.fromEntries([...bySeat].map(([id,parts])=>[id,[...context,...parts].join(' · ')]));
      const message = [verb+name+number, details.length ? '涉及 '+details.join('、') : '', f.outcome==='no_change' && lines.length ? '' : result,...lines].filter(Boolean).join(' · ');
      return [{...identity, impactSummary, impactBySeat, impactIds:[...impacts], message, sourceCard, targets, locations, affectedCards,
        ...(abilityChanges.length?{abilityChanges}:{}),
        presentationOnly:kind==='activation' && !f.outcome && !lines.length && !targets.length && !affectedCards.length,
        participantIds:players([...impacts,...list(f.defeatedPlayers),...list(f.zeroedPlayers),...(owner&&(frozenName||sourceCard)?[owner.id]:[]),...list(f.affectedPlayerIds)]).map(p=>p.id),
        settledNodes:list(f.nodes).filter((v):v is string=>typeof v==='string'),
        type:played ? 'play_public' : kind==='passive' || kind==='trigger' ? 'passive_triggered' : 'ability_'+kind,
        category:played ? 'action' : f.outcome==='blocked' || f.outcome==='partial' ? 'exception' : 'ability'}];
    });
  }
  if (log.type === 'battle_resolved') {
    const battle=journalBattle(log,{players:ctx.playerLabelById,locations:ctx.locationLabelById});
    if (!battle) return [];
    const {participantIds} = battle;
    return [
      ...(battle.powers ? [{...base,participantIds,id:log.id+':power',type:'battle_power',category:'battle' as const,locations:[battle.place],
        message:battle.place.label+' · 战力对比 · '+battle.powers}] : []),
      ...battle.explanations.map(({player,reason,details})=>({...base,participantIds:[player.id],
        id:log.id+':reason:'+player.id,type:'battle_reason',category:'battle' as const,locations:[battle.place],targets:[player],
        message:[battle.place.label,player.label,reason,...details].filter(Boolean).join(' · ')})),
      ...(battle.winning ? [{...base,participantIds,id:log.id,type:log.type,category:'battle' as const,targets:battle.winners,locations:[battle.place],
        message:battle.place.label+' · '+battle.winning}] : []),
    ];
  }
  if (log.type!=='battle_scored' && log.type!=='recon_reward_scored') return [];
  return journalAwardRows(log,{players:ctx.playerLabelById,locations:ctx.locationLabelById}).map((row,index)=>({
    ...base,id:log.id+':award:'+index,type:log.type,category:'battle',actorLabel:row.who.label,actorPlayerId:row.who.id,
    message:row.place.label+' · '+row.heading+' '+row.text,locations:[row.place],award:row.amount,
  }));
}

// Only disjoint public reason groups, never a global or nominal VP delta.
type SpecialAward={label:string;value:number};
export type JournalAward={win:number;place:number;special:SpecialAward[]};
export function journalAwards(log:MatchSessionLogEntry) {
  const payload = log.payload ?? {};
  const recon=log.type==='recon_reward_scored';
  const paid = new Map<string,JournalAward>();
  const add = (player: unknown, key: 'win'|'place', n: unknown) => {
    if (typeof player!=='string' || typeof n!=='number' || !Number.isSafeInteger(n) || n<=0) return;
    const row = paid.get(player) ?? {win:0,place:0,special:[]};
    row[key]+=n;
    paid.set(player,row);
  };
  for (const award of locationAwards(log)) add(award.id,'place',award.amount);
  if (!recon && log.type==='battle_scored') for (const win of list(payload.winAwards)) {
    if (!win || typeof win !== 'object') continue;
    const entry = win as Record<string, unknown>;
    add(entry.playerId,'win',entry.amount);
  }

  function specials(raw:unknown, isRecon:boolean) {
    if (typeof raw!=='object' || !raw) return;
    const {playerId,reasons}=raw as Record<string,unknown>;
    if (typeof playerId!=='string') return;
    for(const entry of list(reasons)) {
      if (typeof entry!=='object' || !entry) continue;
      const {source,label,value}=entry as Record<string,unknown>;
      if (source!==(isRecon?'recon_vp':'battle_vp') || typeof label!=='string' ||
          typeof value!=='number' || !Number.isSafeInteger(value) || (label==='nitocris.egyptian_magic' ? value>=0 : value<=0)) continue;
      const name=isRecon ? label==='akasha.s3.recon' ? '神职特权' : undefined : specialLabels.get(label);
      if (!name) continue;
      const row=paid.get(playerId)??{win:0,place:0,special:[]};
      row.special.push({label:name,value});
      paid.set(playerId,row);
    }
  }
  if (recon) specials(payload,true);
  else if (log.type==='battle_scored') for(const raw of list(payload.specialAwards)) specials(raw,false);
  return paid;
}

function journalAwardTitle(recon:boolean, paid:JournalAward) {
  return paid.special.length ? '已列战果合计' : recon ? '基础侦察' : '胜利与地点战果';
}

function journalAwardText(log:MatchSessionLogEntry, id:string, paid:JournalAward) {
  const total=paid.win+paid.place+paid.special.reduce((sum,r)=>sum+r.value,0);
  const details=journalAwardDetails(log,id,paid);
  return amount(total)+' 战果'+(details.length && (log.type!=='recon_reward_scored' || paid.special.length) ? '（'+details.join('、')+'）' : '');
}

export function journalAwardDetails(log:MatchSessionLogEntry, id:string, paid:JournalAward) {
  const place=log.payload?.battlefieldId;
  const special=paid.special.map(r=>r.label+' '+amount(r.value));
  const parts=paid.win ? ['胜利 +'+paid.win] : [];
  if (log.type==='recon_reward_scored') {
    if (paid.place) parts.push('侦察 +'+paid.place);
    return [...parts,...special];
  }
  if (!paid.place || typeof place!=='string' || !Array.isArray(log.payload?.scoringBreakdown)) return [...parts,...special];
  const reasons=log.payload.scoringBreakdown.filter(r=>r?.playerId===id&&Array.isArray(r.reasons)).flatMap(r=>r.reasons);
  for (const [key,title] of [['competition','竞争'],['location','地点']]) {
    const n=reasons.reduce((sum,r)=>r?.source===key+'_vp'&&r.label===place+'.'+key&&Number.isSafeInteger(r.value)&&r.value>0?sum+r.value:sum,0);
    if (n) parts.push(title+' +'+n);
  }
  return [...parts,...special];
}

export function journalBattle(log:MatchSessionLogEntry,labels:{players:JournalContext['playerLabelById'];locations:JournalContext['locationLabelById']}) {
  const p=log.payload??{};
  const place=knownRefs([p.battlefieldId],labels.locations)[0];
  if (log.type!=='battle_resolved' || !place || place.id==='recon') return;
  const rawWinners=list(p.winnerPlayerIds);
  const winners=knownRefs(rawWinners,labels.players);
  const winning=winners.length && winners.length===rawWinners.length ? winners.map(w=>w.label).join('、')+
    (winners.length>1?' 共同获胜':' 获胜') : undefined;
  const participantIds: string[] = [];
  const comparisons:{player:string;value:string}[]=[];
  const powers=(Array.isArray(p.participantBreakdowns)?p.participantBreakdowns:[]).flatMap(part=>{
    const actor=labels.players.get(part?.playerId);
    if(!actor||!Number.isFinite(part.effectivePower))return [];
    participantIds.push(part.playerId);
    const parts=Number.isFinite(part.basePower)&&Number.isFinite(part.totalModifier)&&part.totalModifier!==0
      ? part.basePower+(part.totalModifier>0?' +':' ')+part.totalModifier+' → ' : '';
    comparisons.push({player:part.playerId,value:parts+part.effectivePower});
    return [actor+' '+parts+part.effectivePower];
  });
  const explanations=knownRefs([...new Set([...participantIds,...list(p.excludedPlayerIds),...list(p.presenceConcealmentDefeatedPlayerIds)])],labels.players).flatMap(player=>{
    const {reason,notes}=explainBattle(p,player.id);
    const part=Array.isArray(p.participantBreakdowns)?p.participantBreakdowns.find(row=>row?.playerId===player.id):undefined;
    const details=[...notes];
    const omission=originText(part?.terrainOmittedBy);
    if(omission) details.push(omission+' · 地利不计入合计威力');
    if(Array.isArray(part?.modifiers)) for(const m of part.modifiers){
      if(typeof m?.label!=='string'||!Number.isFinite(m.value))continue;
      details.push(powerReason(m)+' '+amount(m.value));
      if(originText(m.origin)&&typeof m.origin?.clause==='string')details.push(m.origin.clause);
    }
    return reason||details.length?[{player,reason,details}]:[];
  });
  return {place,winners,winning,participantIds,comparisons,explanations,powers:powers.join('　/　')};
}

export function journalAwardRows(log:MatchSessionLogEntry, labels:{players:JournalContext['playerLabelById'];locations:JournalContext['locationLabelById']}) {
  const place=knownRefs([log.type==='recon_reward_scored'?'recon':log.payload?.battlefieldId],labels.locations)[0];
  if (!place || (place.id==='recon')!==(log.type==='recon_reward_scored')) return [];
  return [...journalAwards(log)].flatMap(([id,parts])=>{
    const who=knownRefs([id],labels.players)[0];
    if (!who) return [];
    return [{who,place,heading:journalAwardTitle(place.id==='recon',parts),text:journalAwardText(log,id,parts),
      amount:parts.win+parts.place+parts.special.reduce((sum,r)=>sum+r.value,0)}];
  });
}

export function publicBoardEvent(log:MatchSessionLogEntry, match?:Pick<MatchClientState,'round'|'currentEventPlacements'|'currentSituation'>) {
  if (log.type!=='event_placed' && log.type!=='event_revealed') return;
  const p=log.payload??{};
  const placement=(p.publicPlacement??p.placement) as {eventCardId?:unknown; locationId?:unknown; victoryPoints?:unknown; visibility?:{scope?:unknown}}|undefined;
  if (placement?.visibility?.scope!=='public' || typeof placement.locationId!=='string' ||
      (typeof placement.eventCardId!=='string' && typeof p.publicEventName!=='string')) return;
  const place=placement.locationId;
  const definition=placement.eventCardId;
  const source=match?.currentSituation;
  const bonus=typeof p.publicExtraName==='string' ? p.publicExtraName :
    source && log.round===match?.round && source.id===p.extraSituationId ? source.name : undefined;
  const extra=bonus ? '《'+bonus+'》增翻' : undefined;
  const faces=(log.round===match?.round ? match?.currentEventPlacements??[] : []).filter(face=>face.visibility==='public' &&
    face.locationId===place && face.definitionId===definition);
  const face=faces[0];
  const visible=face?.visibility==='public' ? face : undefined;
  const name=typeof p.publicEventName==='string' ? p.publicEventName : visible?.name;
  if (!name || name===definition) return {place};
  const vp=placement.victoryPoints ?? (faces.every(f=>f.visibility==='public'&&f.poolVp===visible?.poolVp) ? visible?.poolVp : undefined);
  const reward=typeof vp==='number' && Number.isSafeInteger(vp) && vp>=0 ? ' · 奖池 '+vp+' 战果' : '';
  return {place,face:visible,text:'《'+name+'》'+reward,extra};
}

type Situation = MatchClientState['currentSituation'];
export function situationEffects(s:Situation, forAnnouncement=false) {
  return s?.effects.filter(e=>e.sourceId===s.id && e.status!=='pending' && (!forAnnouncement || e.kind!=='resource')).map(e=>e.label) ?? [];
}
export function settledSituation(before:Situation,after:Situation,forAnnouncement=false) {
  if (!before || before.id!==after?.id) return [];
  const pending=new Set(before.effects.filter(e=>e.sourceId===before.id && e.status==='pending').map(e=>e.id));
  return after.effects.filter(e=>e.sourceId===after.id && e.status==='resolved' && pending.has(e.id) && (!forAnnouncement || e.kind!=='resource')).map(e=>e.label);
}

export function journalTurn(match: MatchClientState, ctx: JournalContext): string | undefined {
  if (match.outcome || !['action','battle'].includes(match.phase)) return;
  const chain = match.view.activeChain;
  const node = chain?.nodes.find(n=>n.nodeId===chain.resolvingNodeId);
  const phase = match.phase==='battle' ? '战斗' : '行动';
  if (node && (node.status==='waiting' || node.status==='resolving')) {
    const actor = node.actorPlayerId && ctx.playerLabelById.get(node.actorPlayerId);
    const face = publicFace(ctx,node.kind==='response' ? node.responseCardInstanceId : node.sourceCardInstanceId);
    const action = node.status==='waiting' ? node.kind==='response' ? '正在决定是否响应' : '正在选择' : '正在结算';
    return phase+' · '+(actor ?? '')+action+(face ? '《'+face.name+'》' : '');
  }
  const window=match.interactionWindows?.find(w=>w.kind==='response' || w.kind==='target' || w.kind==='mode');
  if (window) {
    const player=ctx.playerLabelById.get(window.controllerId);
    const face=window.kind==='response' ? undefined : publicFace(ctx,window.sourceCardInstanceId);
    if (player) return phase+' · '+player+(window.kind==='response' ? '正在决定是否响应' : '正在选择')+(face ? '《'+face.name+'》' : '');
  }
  if (match.view.waitingLabel || match.pendingReveal) return;
  const label = ctx.playerLabelById.get(match.priorityPlayerId);
  return label ? phase+' · '+label+(match.phase==='battle' ? ' 正在决定是否发动能力' : ' 正在选择行动') : undefined;
}

export function journalSpeech(rows: readonly Row[]) {
  return rows.filter(r=>r.receiptId&&!r.privateOnly&&!r.silent).map(r=>[r.actorLabel,r.message].filter(Boolean).join(' ')).join(' → ');
}
