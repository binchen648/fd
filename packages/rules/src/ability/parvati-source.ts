import type {GameState} from '../schema/game';
import {isHistoricalServantSource} from './servant-source-provenance';
const slots=[1,2,3].map(index=>'servant.parvati.skill.sc-parvati-'+index);
export function isHistoricalParvatiSource(s:GameState,sourceId:string,definitionId:string,actor:string,round:number,beforeIndex:number):boolean {
 return isHistoricalServantSource(s,sourceId,definitionId,actor,round,beforeIndex,'servant.parvati',slots);
}
