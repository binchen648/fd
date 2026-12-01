import type { ClientAvailableAction } from '../../state/playtest-fixture-loader';

export interface ActionRibbonProps {
  actions: ClientAvailableAction[];
  onAction: (action: ClientAvailableAction) => void;
}

export function ActionRibbon({ actions, onAction }: ActionRibbonProps) {
  if (!actions.length) return null;

  return (
    <section
      className='decision-actions action-ribbon'
      aria-label='当前可用操作'
    >
      {actions.map((action) => (
        <button
          type='button'
          key={action.actionId}
          className={`decision-actions__button is-${action.kind}`}
          onClick={() => onAction(action)}
        >
          {action.label}
        </button>
      ))}
    </section>
  );
}
