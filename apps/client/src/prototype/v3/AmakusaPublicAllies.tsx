import type { PlaytestClientFixture } from '../../state/playtest-fixture-loader';

type PublicPlayer = Pick<PlaytestClientFixture['players'][number], 'id' | 'seat' | 'masterName'>;
type Leader = PublicPlayer & Pick<PlaytestClientFixture['players'][number], 'tokens'>;

export function AmakusaPublicAllies({leader,players}: {leader:Leader;players:readonly PublicPlayer[]}) {
  const marker=leader.tokens?.find(token=>token.id==='amakusa.role.leader' && token.visibility==='public');
  if (!marker || !('relatedPlayerIds' in marker) || !Array.isArray(marker.relatedPlayerIds)) return null;
  const ids=new Set(marker.relatedPlayerIds);
  const allies=players.filter(player=>player.id!==leader.id && ids.has(player.id)).sort((a,b)=>a.seat-b.seat);
  if (!allies.length && ids.size) return null;
  return <section aria-label="当前神仆">
    <h4 style={{margin:'0 0 6px',fontSize:12,color:'#fde68a'}}>当前神仆</h4>
    {allies.length ? <ul style={{margin:0,paddingInlineStart:18}}>
      {allies.map(player=><li key={player.id}>第 {player.seat} 席 · {player.masterName}</li>)}
    </ul> : <p style={{margin:0,fontSize:12,color:'#94a3b8'}}>当前没有神仆</p>}
  </section>;
}
