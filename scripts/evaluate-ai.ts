import { personalActionScore, personalLocationScore, HABIT_BIAS_LIMITS } from '../packages/rules/src/ai/habit-bias';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fitPlayerHabitProfile, validatePlayerMatchTrace, type PlayerMatchTraceV1 } from '../packages/rules/src/ai';
import { parseTraceInput } from './analyze-player-traces';

const ratio = (value:number,n:number) => n ? value/n : null;

// V1 does not store every policy score. Report preference ranking on sampled
// candidates, not a simulated policy win rate. Split before fitting any profile.
export function evaluateTraces(rows: readonly PlayerMatchTraceV1[]) {
  const groups = new Map<string,PlayerMatchTraceV1[]>(), seen = new Set<string>();
  for (const t of rows) {
    if (!validatePlayerMatchTrace(t).ok || !t.matchOutcome.finished || t.resumedFromSave ||
        !Number.isFinite(Date.parse(t.createdAt)) || seen.has(t.traceId)) continue;
    seen.add(t.traceId);
    const key = JSON.stringify([t.playerStyleId,t.rulesVersion,t.catalogHash,t.heuristicVersion]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(t);
  }
  let train=0,test=0,decisions=0,top1=0,top3=0,pairs=0,wins=0,skipped=0,truncated=0;
  let informative=0,uniform=0;
  let compared=0,delta=0,misses=0,recovered=0,routes=0,routeHits=0;
  for (const matches of groups.values()) {
    matches.sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt));
    let cut=Math.floor(matches.length*0.8);
    while (cut && Date.parse(matches[cut-1]!.createdAt)===Date.parse(matches[cut]!.createdAt)) cut--;
    if (!cut) continue;
    const fit=fitPlayerHabitProfile(matches.slice(0,cut),undefined,{nowIso:matches[cut-1]!.createdAt});
    train+=cut;
    test+=matches.length-cut;
    for (const trace of matches.slice(cut)) for (const round of trace.rounds) for (const sample of round.strategicDecisions) {
      const options = new Map(sample.legalCandidates.map(c=>[c.templateKey,c]));
      const chosen=options.get(sample.chosenKey);
      if (!chosen || options.size<2) { skipped++; continue; }
      if (sample.totalLegalCount>sample.legalCandidates.length) truncated++;
      const route=sample.windowKind==='deploy'||sample.windowKind==='move';
      const limit=HABIT_BIAS_LIMITS.MAX_ACTION_CARD_BIAS;
      const scores=[...options.values()].map(c=>
        Math.max(-limit,Math.min(limit,personalActionScore(fit,c)))+
        (route && c.locationId ? personalLocationScore(fit,c.locationId) : 0));
      uniform+=1/options.size;
      if (new Set(scores).size>1) informative++;
      const score=scores[[...options.keys()].indexOf(sample.chosenKey)]!;
      const above=scores.filter(v=>v>score).length, tied=scores.filter(v=>v===score).length;
      // Fractional tie credit prevents the recorder's candidate order leaking the answer.
      const hit=above===0 ? 1/tied : 0;
      decisions++; top1+=hit; top3+=Math.min(1,Math.max(0,3-above)/tied);
      pairs+=scores.length-1; wins+=scores.length-above-tied+(tied-1)/2;
      if (chosen.locationId && (sample.windowKind==='deploy'||sample.windowKind==='move')) {
        routes++;
        const max=Math.max(...scores);
        routeHits+=[...options.values()].filter((c,i)=>scores[i]===max && c.locationId===chosen.locationId).length /
          scores.filter(v=>v===max).length;
      }
      if (sample.heuristicTopKey && options.has(sample.heuristicTopKey)) {
        const correct=sample.heuristicTopKey===sample.chosenKey;
        compared++; delta+=hit-Number(correct);
        if (!correct) {misses++;recovered+=hit;}
      }
    }
  }
  return {train,test,excluded:rows.length-train-test,decisions,skipped,truncated,
    informative,uniformTop1:ratio(uniform,decisions),liftOverUniform:ratio(top1-uniform,decisions),
    top1:ratio(top1,decisions),top3:ratio(top3,decisions),pairwise:ratio(wins,pairs),
    routes,routeHit:ratio(routeHits,routes),compared,deltaTop1:ratio(delta,compared),
    disagreementHit:ratio(recovered,misses)};
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Expected a .fdtrace.json or .jsonl file');
  const {traces,skipped} = parseTraceInput(readFileSync(process.argv[2],'utf8'));
  console.log(JSON.stringify({invalid:skipped,preferenceRanking:evaluateTraces(traces)},null,2));
}
