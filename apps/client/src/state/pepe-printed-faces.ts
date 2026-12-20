import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';

// These are printed faces, never a source of in-match visibility or playable identities.
const printed=contentLibrary.cards.filter(card=>card.id.startsWith('master.peperoncino.skill.'));
export const PEPE_NIRVANA='master.peperoncino.skill.ascension';
export function pepePrintedFace(id:string){return printed.find(card=>card.id===id);}

const indiaNames:Readonly<Record<string,string>>=Object.freeze({
  'lotus.1':'莲池','lotus.2':'莲池','hunting.1':'猎场','hunting.2':'猎场',
  'survey.1':'实地考察','survey.2':'实地考察','rock.1':'神之空岩',
  'town.1':'衰败的城镇','plain.1':'凋零的平原','milk.1':'乳海',
});
const prefix='event.india.';
export function pepeIndiaPrintedFace(id:string) {
  const kind=id.startsWith(prefix)?id.slice(prefix.length):'';
  const name=Object.prototype.hasOwnProperty.call(indiaNames,kind)?indiaNames[kind]:undefined;
  const rulesZh=name && pepePrintedFace('master.peperoncino.skill.s4')?.printedText?.split('\n').find(line=>line.startsWith('【'+name+'】'));
  return name && rulesZh ? {name,rulesZh} : undefined;
}
