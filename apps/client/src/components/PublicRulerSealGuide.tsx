import type { PlaytestClientFixture } from '../state/playtest-fixture-loader';
import './PublicRulerSealGuide.css';

/** A private action, hidden lineup, or source card must never advertise a rule to the table. */
export function PublicRulerSealGuide({ players }: Pick<PlaytestClientFixture, 'players'>) {
  if (!players.some(p => p.tokens?.some(t => t.id === 'ruler.seal' && t.visibility === 'public' && t.stacks > 0))) return null;
  return <details className="public-ruler-seal-guide">
    <summary>全局规则 · 裁决者令咒</summary>
    <div><strong>谁能使用？</strong>令咒的绑定关系决定谁可以对谁使用；席位上的印记不等于使用权。具体以授予令咒的牌面为准。
      <p>行动阶段，对被束缚者选择一项：</p>
      <ol><li>移动至【深山町】或【新都】。</li><li>本回合不能移动。</li><li>免费打出一张手牌。无论是否打出，若被束缚者获胜，使用者获得 2 点战果。</li></ol>
      <p>每局使用限制以操作牌的印文为准。本说明不消耗令咒，也不授予操作权限。</p>
    </div>
  </details>;
}
