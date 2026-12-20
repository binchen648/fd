import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {withBaseAssetUrl} from './fd-asset-registry';

const definitionId = 'master.caules.skill.s3';
const names:Readonly<Record<string,string>> = Object.freeze({
  strength:'瘫痪陷阱',agility:'静电浪涌',magic:'神经眩晕',special:'破坏之网',typeless:'感官超载',
});
const rules = contentLibrary.cards.find(card=>card.id===definitionId)?.printedText?.split('\n');

export function caulesThunderFace(card: {definitionId?:string;caulesThunderVariant?:string;attributeOverrides?:readonly string[]}|undefined,
visible:boolean,hasMatchingCatalog:boolean){
  if(!visible || !hasMatchingCatalog || card?.definitionId!==definitionId)return {};
  const variant=card.caulesThunderVariant;
  if(!variant || !Object.prototype.hasOwnProperty.call(names,variant))return {};
  const name=names[variant]!;
  const clause=rules?.find(line=>line.startsWith(name+'-'));
  if(!clause)return {};
  return {
    name,
    imageUrl:withBaseAssetUrl('/assets/fd/real/chm-used/masters/master-caules/thunder-'+variant+'.png'),
    rulesSummaryZh:'绞首刑之雷 · 每局游戏限一次\n'+clause,
    keywords:[...(card.attributeOverrides ?? ['魔术'])],
  };
}
