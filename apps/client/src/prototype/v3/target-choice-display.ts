
import type { ClientInteractionWindow } from '../../state/playtest-fixture-loader';

type Candidate = NonNullable<ClientInteractionWindow['candidates']>[number];
export function targetChoiceLabel(candidate: Candidate, index: number) {
  const label = candidate.label?.trim();
  return !label || label === candidate.id ? '选项 ' + (index + 1) : label;
}
