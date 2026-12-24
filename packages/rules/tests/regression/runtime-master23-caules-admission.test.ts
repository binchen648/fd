import {afterEach, describe, expect, it, vi} from 'vitest';
import {compileLoadedPlaytestPack, loadPlaytestContentPack} from '../../../content/src/playtest-pack-loader';
import {compileExecutableCardPack} from '../../src/ability/executable-card-pack';
// Independent snapshot of the ordinary master's B archive; two execution flags upgraded only for this candidate.
const source = {
  "schemaVersion": "fd-card-authoring-v1",
  "archiveType": "master_skill_card_archive",
  "id": "master.caules",
  "name": "考列斯·弗尔维吉",
  "class": "Master",
  "publicInformation": {
    "type": "master_package",
    "initialMana": 4
  },
  "sourcePolicy": {
    "phase3EvidenceCommit": "6932fec00c9e3a3e3a09521c24875eef98a7e10d",
    "referenceMetadataCommit": "b2f9fa15fba07c63530bbf4612b03b8b704755f9",
    "note": "Frozen Caules source evidence and accepted FM08 s1a preservation are authoritative. Accepted PR #529 complete identity-free definition-variant/Battery readiness provides runtime authority; locked Reference corroborates static metadata and behavior only."
  },
  "cards": [
    {
      "id": "master.caules.skill.s1",
      "aliases": [
        "s1"
      ],
      "legacyId": "s1",
      "name": "生物电学",
      "cardType": "master_skill",
      "owner": {
        "type": "master",
        "id": "master.caules"
      },
      "printedText": "当你位于魔术工房时，可以使用【巴格达电池】。每回合只可使用【巴格达电池】的一项能力。",
      "cardFace": {
        "typeLabel": "被动",
        "attributes": []
      },
      "playTiming": {
        "mode": "ability_only"
      },
      "playRequirements": [],
      "abilities": [
        {
          "id": "caules.s1.battery-access",
          "kind": "passive",
          "printedClause": "当你位于魔术工房时，可以使用【巴格达电池】。每回合只可使用【巴格达电池】的一项能力。",
          "activation": {
            "trigger": "while_active"
          },
          "conditions": [],
          "targets": [],
          "effects": [
            {
              "type": "definition_variant_battery_access_rule",
              "batteryDefinitionId": "master.caules.skill.s2",
              "workshopLocationId": "magic_workshop",
              "sharedUsageKey": "caules.battery.shared"
            }
          ],
          "cost": [],
          "ruleModifiers": [],
          "creates": [],
          "lifecycle": {},
          "responseWindow": {
            "order": "turn_order",
            "passBehavior": "decline_this_window"
          },
          "limit": {},
          "visibility": {},
          "execution": {
            "mode": "automatic",
            "allowedOperations": []
          }
        }
      ],
      "verification": {
        "implementationStatus": "complete"
      }
    },
    {
      "id": "master.caules.skill.s1a",
      "aliases": [
        "s1a"
      ],
      "legacyId": "s1a",
      "name": "资质平庸",
      "cardType": "master_skill",
      "owner": {
        "type": "master",
        "id": "master.caules"
      },
      "printedText": "你每次从非高潮局势牌获得魔力最多为1点。",
      "cardFace": {
        "typeLabel": "被动",
        "attributes": []
      },
      "playTiming": {
        "mode": "ability_only"
      },
      "playRequirements": [],
      "abilities": [
        {
          "id": "master.caules.skill.s1a.game-start-rules",
          "kind": "forced_trigger",
          "printedClause": "你每次从非高潮局势牌获得魔力最多为1点。",
          "activation": {
            "trigger": "game_start"
          },
          "conditions": [],
          "targets": [],
          "cost": [],
          "creates": [],
          "ruleModifiers": [],
          "lifecycle": {},
          "responseWindow": {},
          "limit": {},
          "visibility": {},
          "effects": [
            {
              "type": "install_rule_override",
              "player": "controller",
              "rule": "non_climax_situation_mana_gain_cap",
              "value": 1
            }
          ],
          "execution": {
            "mode": "automatic"
          }
        }
      ],
      "phase3Evidence": {
        "f1Commit": "59f145434695d29bdd17e4cb3adc887e84182377",
        "f1SourceReferences": [
          {
            "kind": "development-image",
            "document": "Fate_Domination-开发版",
            "category": "master",
            "page": "images/masters/考列斯·弗尔维吉.png",
            "locator": "master.caules/考列斯·弗尔维吉"
          },
          {
            "kind": "legacy",
            "document": "legacy-content.json",
            "locator": "master/master.caules/s1a"
          }
        ],
        "f1ClauseSources": [
          {
            "document": "src/content/generated/legacy-content.json",
            "locator": "masters[67].skills[1].text#line=1",
            "sha256": "16dc09cc37b8a95665d4fb5301e6048b0be422af19b9836d3fff07d9ef7e3c32"
          }
        ],
        "sourceTextSha256": "16dc09cc37b8a95665d4fb5301e6048b0be422af19b9836d3fff07d9ef7e3c32",
        "referenceStaticMetadata": {
          "commit": "b2f9fa15fba07c63530bbf4612b03b8b704755f9",
          "legacySkillId": "s1a",
          "cost": 0,
          "basePower": 0,
          "legacyRequirement": null,
          "typeLabel": "被动"
        },
        "acceptedContracts": {
          "gameStartRuleOverrides": "P3-R39/FB2-14"
        }
      }
    },
    {
      "id": "master.caules.skill.s2",
      "aliases": [
        "s2"
      ],
      "legacyId": "s2",
      "name": "巴格达电池",
      "cardType": "master_skill",
      "owner": {
        "type": "master",
        "id": "master.caules"
      },
      "printedText": "充电-前哨阶段：花费X点战果，获得2X+1点魔力。\n检修-前哨阶段：花费2点魔力，你无视【败北】状态至回合结束。\n过载-战斗阶段：将一张游戏外的【绞首刑之雷】暗置且加入你的技能区（不展示）。",
      "cardFace": {
        "typeLabel": "前哨",
        "attributes": []
      },
      "playTiming": {
        "mode": "ability_only"
      },
      "playRequirements": [],
      "abilities": [
        {
          "id": "caules.s2.recharge",
          "kind": "phase_action",
          "printedClause": "充电-前哨阶段：花费X点战果，获得2X+1点魔力。",
          "activation": {
            "phase": "advance",
            "opens": "controller_action_window"
          },
          "conditions": [],
          "targets": [
            {
              "id": "vp_spend",
              "type": "choice",
              "options": [
                {
                  "id": "dynamic",
                  "label": "X"
                }
              ],
              "count": {
                "min": 1,
                "max": 1
              }
            }
          ],
          "effects": [
            {
              "type": "definition_variant_battery_recharge",
              "workshopLocationId": "magic_workshop",
              "sharedUsageKey": "caules.battery.shared",
              "accessProviderDefinitionId": "master.caules.skill.s1",
              "enhancedProviderDefinitionId": "master.caules.skill.ascension",
              "enhancedAttribute": "魔术",
              "enhancedPowerBonus": 2,
              "vpTargetId": "vp_spend",
              "manaBase": 1,
              "manaPerVp": 2
            }
          ],
          "cost": [],
          "ruleModifiers": [],
          "creates": [],
          "lifecycle": {},
          "responseWindow": {
            "order": "turn_order",
            "passBehavior": "decline_this_window"
          },
          "limit": {},
          "visibility": {},
          "execution": {
            "mode": "host_adjudicated",
            "allowedOperations": []
          }
        },
        {
          "id": "caules.s2.overhaul",
          "kind": "phase_action",
          "printedClause": "检修-前哨阶段：花费2点魔力，你无视【败北】状态至回合结束。",
          "activation": {
            "phase": "advance",
            "opens": "controller_action_window"
          },
          "conditions": [],
          "targets": [],
          "effects": [
            {
              "type": "definition_variant_battery_ignore_defeat_round",
              "workshopLocationId": "magic_workshop",
              "sharedUsageKey": "caules.battery.shared",
              "accessProviderDefinitionId": "master.caules.skill.s1",
              "enhancedProviderDefinitionId": "master.caules.skill.ascension",
              "enhancedAttribute": "魔术",
              "enhancedPowerBonus": 2
            }
          ],
          "cost": [
            {
              "type": "pay_mana",
              "amount": 2
            }
          ],
          "ruleModifiers": [],
          "creates": [],
          "lifecycle": {},
          "responseWindow": {
            "order": "turn_order",
            "passBehavior": "decline_this_window"
          },
          "limit": {},
          "visibility": {},
          "execution": {
            "mode": "host_adjudicated",
            "allowedOperations": []
          }
        },
        {
          "id": "caules.s2.overload",
          "kind": "phase_action",
          "printedClause": "过载-战斗阶段：将一张游戏外的【绞首刑之雷】暗置且加入你的技能区（不展示）。",
          "activation": {
            "phase": "combat",
            "opens": "controller_combat_action_window"
          },
          "conditions": [],
          "targets": [
            {
              "id": "definition_variant",
              "type": "choice",
              "options": [
                {
                  "id": "strength",
                  "label": "瘫痪陷阱"
                },
                {
                  "id": "agility",
                  "label": "静电浪涌"
                },
                {
                  "id": "magic",
                  "label": "神经眩晕"
                },
                {
                  "id": "special",
                  "label": "破坏之网"
                },
                {
                  "id": "typeless",
                  "label": "感官超载"
                }
              ],
              "count": {
                "min": 1,
                "max": 1
              }
            }
          ],
          "effects": [
            {
              "type": "definition_variant_battery_overload",
              "workshopLocationId": "magic_workshop",
              "sharedUsageKey": "caules.battery.shared",
              "accessProviderDefinitionId": "master.caules.skill.s1",
              "enhancedProviderDefinitionId": "master.caules.skill.ascension",
              "enhancedAttribute": "魔术",
              "enhancedPowerBonus": 2,
              "variantDefinitionId": "master.caules.skill.s3",
              "variantTargetId": "definition_variant",
              "variants": [
                {
                  "id": "strength",
                  "attribute": "力量",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "agility",
                  "attribute": "迅捷",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "magic",
                  "attribute": "魔术",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "special",
                  "attribute": "特殊",
                  "excludeDefinitionIds": [
                    "basic.luck"
                  ],
                  "excludeCardTypes": []
                },
                {
                  "id": "typeless",
                  "attribute": "无属性",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": [
                    "command_spell"
                  ]
                }
              ]
            }
          ],
          "cost": [],
          "ruleModifiers": [],
          "creates": [],
          "lifecycle": {},
          "responseWindow": {
            "order": "turn_order",
            "passBehavior": "decline_this_window"
          },
          "limit": {},
          "visibility": {},
          "execution": {
            "mode": "automatic",
            "allowedOperations": []
          }
        }
      ],
      "verification": {
        "implementationStatus": "complete"
      }
    },
    {
      "id": "master.caules.skill.s3",
      "aliases": [
        "s3"
      ],
      "legacyId": "s3",
      "name": "绞首刑之雷",
      "cardType": "master_skill",
      "owner": {
        "type": "master",
        "id": "master.caules"
      },
      "initialPlacement": "outside_game",
      "playRequirements": [
        {
          "type": "skill_zone_mana_at_least",
          "value": 3
        }
      ],
      "printedText": "魔术3耗3需6威。<每局游戏限一次>\n五种变体（各限一次）：\n瘫痪陷阱-与你位于同一地点的力量属性牌上的能力无法被使用。\n静电浪涌-与你位于同一地点的敏捷属性牌上的能力无法被使用。\n神经眩晕-与你位于同一地点的魔术属性牌上的能力无法被使用。\n破坏之网-与你位于同一地点的，除【幸运】外的特殊属性牌上的能力无法被使用。\n感官超载-与你位于同一地点的，除令咒外的无属性牌上的能力无法被使用。",
      "cardFace": {
        "typeLabel": "魔术",
        "attributes": [
          "魔术"
        ],
        "cost": 3,
        "basePower": 6
      },
      "playTiming": {
        "phase": "action",
        "window": "controller_play_card_window",
        "role": "regular_attack"
      },
      "abilities": [
        {
          "id": "caules.s3.attribute-lock",
          "kind": "passive",
          "printedClause": "五种变体（各限一次）会禁止同地点对应属性牌上的能力；【幸运】与令咒按原文排除。",
          "activation": {
            "trigger": "while_active"
          },
          "conditions": [],
          "targets": [],
          "effects": [
            {
              "type": "definition_variant_activation_lock",
              "variants": [
                {
                  "id": "strength",
                  "attribute": "力量",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "agility",
                  "attribute": "迅捷",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "magic",
                  "attribute": "魔术",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "special",
                  "attribute": "特殊",
                  "excludeDefinitionIds": [
                    "basic.luck"
                  ],
                  "excludeCardTypes": []
                },
                {
                  "id": "typeless",
                  "attribute": "无属性",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": [
                    "command_spell"
                  ]
                }
              ]
            }
          ],
          "cost": [],
          "ruleModifiers": [],
          "creates": [],
          "lifecycle": {},
          "responseWindow": {
            "order": "turn_order",
            "passBehavior": "decline_this_window"
          },
          "limit": {},
          "visibility": {},
          "execution": {
            "mode": "automatic",
            "allowedOperations": []
          }
        }
      ],
      "verification": {
        "implementationStatus": "complete"
      }
    },
    {
      "id": "master.caules.skill.ascension",
      "aliases": [
        "ascension"
      ],
      "legacyId": "ascension",
      "name": "回路增强",
      "cardType": "master_skill",
      "owner": {
        "type": "master",
        "id": "master.caules"
      },
      "initialPlacement": "outside_game",
      "printedText": "将所有【绞首刑之雷】加入你的技能区。\n你无法再过载。当你使用【巴格达电池】后，你的魔术攻击+2威力直至回合结束。",
      "cardFace": {
        "typeLabel": "升华技",
        "attributes": []
      },
      "playTiming": {
        "mode": "ability_only"
      },
      "playRequirements": [],
      "abilities": [
        {
          "id": "caules.ascension.stock-thunder",
          "kind": "forced_trigger",
          "printedClause": "将所有【绞首刑之雷】加入你的技能区。你无法再过载。",
          "activation": {
            "trigger": "after_master_ascension_unlocked"
          },
          "conditions": [],
          "targets": [],
          "effects": [
            {
              "type": "definition_variant_ascension_stock",
              "variantDefinitionId": "master.caules.skill.s3",
              "variants": [
                {
                  "id": "strength",
                  "attribute": "力量",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "agility",
                  "attribute": "迅捷",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "magic",
                  "attribute": "魔术",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": []
                },
                {
                  "id": "special",
                  "attribute": "特殊",
                  "excludeDefinitionIds": [
                    "basic.luck"
                  ],
                  "excludeCardTypes": []
                },
                {
                  "id": "typeless",
                  "attribute": "无属性",
                  "excludeDefinitionIds": [],
                  "excludeCardTypes": [
                    "command_spell"
                  ]
                }
              ]
            }
          ],
          "cost": [],
          "ruleModifiers": [],
          "creates": [],
          "lifecycle": {},
          "responseWindow": {
            "order": "turn_order",
            "passBehavior": "decline_this_window"
          },
          "limit": {},
          "visibility": {},
          "execution": {
            "mode": "automatic",
            "allowedOperations": []
          }
        }
      ],
      "verification": {
        "implementationStatus": "complete"
      }
    }
  ],
  "sources": [
    {
      "id": "development_card_images",
      "type": "development_image_set",
      "imageOrder": [
        "../../Fate_Domination-开发版/images/masters/考列斯·弗尔维吉.png"
      ]
    }
  ]
};
function candidate() {
  const m = structuredClone(source);
  for (const c of m.cards) for (const a of c.abilities)
    if (['caules.s2.recharge','caules.s2.overhaul'].includes(a.id)) a.execution.mode='automatic';
  return m;
}
function library(m:typeof source) {
  const l=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  l.rules.archives=l.rules.archives.filter(a=>a.id!==m.id);l.rules.archives.push(m as unknown as typeof l.rules.archives[number]);return l;
}
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});
describe('ordinary Caules: full strict candidate (not Yggdmillennia)',()=>{
  it('rejects host, direct internal marker, reduced cost and unknown activation phase',()=>{
    expect(()=>compileExecutableCardPack(library(source))).toThrow();
    for(const edit of ['internal','cost','phase']) {
      const m=candidate(), a=m.cards.flatMap(c=>c.abilities).find(x=>x.id==='caules.s2.overhaul')!;
      if(edit==='internal') (a.effects as unknown[])=[{type:'battery_commit_use',key:'test'}];
      if(edit==='cost') (a.cost as {amount:number}[])[0]!.amount=1;
      if(edit==='phase') (a.activation as {phase:string}).phase='unknown';
      expect(()=>compileExecutableCardPack(library(m))).toThrow();
    }
  });
  it('compiles every printed card; actual selected master gets a payable exclusive battery action',async()=>{
    const m=candidate(), before=JSON.stringify(m), l=library(m), rules=compileExecutableCardPack(l);
    expect(JSON.stringify(m)).toBe(before);
    for(const c of m.cards) expect(rules.cards[c.id]?.abilities.map(a=>a.id)).toEqual(c.abilities.map(a=>a.id));
    const battery=m.cards.find(c=>c.id.endsWith('.s2'))!;
    expect(rules.cards[battery.id]?.playTiming).toMatchObject({mode:'ability_only'});
    expect(rules.cards[battery.id]?.cardFace).not.toHaveProperty('cost');
    const recharge=rules.cards[battery.id]!.abilities.find(a=>a.id==='caules.s2.recharge')!;
    expect(recharge.cost).toEqual([{type:'pay_victory_points',amount:{var:'X'}}]);
    expect(recharge.conditions[0]?.type).toBe('battery_workshop_available');
    expect(recharge.effects.map(e=>e.type)).toEqual(['adjust_mana','battery_commit_use']);
    vi.resetModules();vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...l,rules}}));
    const rt=await import('../../src/match-session');
    const roster=Object.values(rules.characters);
    const masters=[m.id,...roster.filter(x=>x.kind==='master' && x.id!==m.id).slice(0,6).map(x=>x.id)];
    const servants=roster.filter(x=>x.kind==='servant'&&rules.decks[x.id]?.length===12).slice(0,7).map(x=>x.id);
    const session=rt.createMatchSession({startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],seed:72});
for(let i=0;i<24;i++){const state=session.state,rt=state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];if(!d&&!w)break;const res=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(res.ok,JSON.stringify(res.rejection)).toBe(true);}
    const owner=session.state.players.find(p=>p.masterCardId===m.id)!;
    const physical=session.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===battery.id)!;
    expect(physical.zone).toBe('skill');
    owner.locationId='magic_workshop';owner.vp=3;owner.mana=1;
    session.state.round.activePhase='advance';session.state.round.prioritySeat=owner.seat;
    const cmd={type:'activate_ability' as const,cardInstanceId:physical.instanceId,abilityId:recharge.id,variables:{X:2}};
    const offered=session.getPlayerView(owner.id).legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===physical.instanceId&&a.abilityId===recharge.id);
    expect(offered).toBe(true);
    const result=session.dispatchPlayerAction(owner.id,cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    expect(session.state.players.find(p=>p.id===owner.id)).toMatchObject({vp:1,mana:6});
    expect(session.dispatchPlayerAction(owner.id,{...cmd,abilityId:'caules.s2.overhaul'}).ok).toBe(false);
    const action=(id:string)=>({type:'activate_ability' as const,cardInstanceId:physical.instanceId,abilityId:'caules.s2.'+id});
    const button=(id:string)=>session.getPlayerView(owner.id).legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===physical.instanceId&&a.abilityId==='caules.s2.'+id);
    session.state.round.roundNumber++;
    expect(button('overhaul')).toBe(true);
    const repair=session.dispatchPlayerAction(owner.id,action('overhaul'));expect(repair.ok,JSON.stringify(repair.rejection)).toBe(true);
    expect(session.state.players.find(p=>p.id===owner.id)?.mana).toBe(4);
    session.state.round.activePhase='battle';expect(button('overload')).toBe(false);
    session.state.round.roundNumber++;expect(button('overload')).toBe(true);
    expect(session.dispatchPlayerAction(owner.id,action('overload')).ok).toBe(true);
    const pending=session.state.abilityRuntime!.pendingDecision!;
    const other=session.state.players.find(p=>p.id!==owner.id)!;
    expect(pending.candidates).toHaveLength(5);
    expect(session.getClientProjection(other.id).view.pendingDecision?.candidates??[]).toEqual([]);
    const select={type:'choose_target' as const,decisionId:pending.id,selectedIds:['magic']};
    expect(session.dispatchPlayerAction(other.id,select).ok).toBe(false);
    expect(session.dispatchPlayerAction(owner.id,select).ok).toBe(true);
    const thunder=session.state.cards.find(c=>c.generatedBy===physical.instanceId && c.definitionId===m.id+'.skill.s3')!;
    expect(thunder.zone).toBe('skill');expect(session.state.abilityRuntime!.cardState[thunder.instanceId]!.faceDown).toBe(true);
    expect(JSON.stringify(session.getClientProjection(other.id).view)).not.toContain(thunder.instanceId);
    expect(rules.cards[thunder.definitionId]).toMatchObject({ playKind: 'attack', destinationZone: 'attack_area' });

    // Playing Hanging Thunder in action phase routes to attack_area as a regular attack with 6 power.
    session.state.round.activePhase='action';
    session.state.round.prioritySeat=owner.seat;
    owner.locationId='shinto';
    owner.mana=6;
    const { initializeActionTurns } = await import('../../src/ability/interpreter');
    initializeActionTurns(session.state);
    expect(session.dispatchPlayerAction(owner.id,{type:'skip_normal_move'}).ok).toBe(true);
    const stageThunder=session.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:thunder.instanceId,faceDown:false});
    expect(stageThunder.ok,JSON.stringify(stageThunder.rejection)).toBe(true);
    const basicInHand=session.state.cards.find(c=>c.controllerPlayerId===owner.id && c.zone==='hand')!;
    const stageBasic=session.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:basicInHand.instanceId,faceDown:false});
    expect(stageBasic.ok,JSON.stringify(stageBasic.rejection)).toBe(true);
    const commit=session.dispatchPlayerAction(owner.id,{type:'confirm_staged_attack'});
    expect(commit.ok,JSON.stringify(commit.rejection)).toBe(true);
    const playedThunder=session.state.cards.find(c=>c.instanceId===thunder.instanceId)!;
    expect(playedThunder.zone).toBe('attack_area');
    expect(session.state.abilityRuntime!.cardState[thunder.instanceId]?.active).toBe(true);
    expect(session.getClientProjection(owner.id).view.cards.find(c=>c.instanceId===thunder.instanceId)?.currentPower).toBe(6);
  });
});
