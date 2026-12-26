import { lazy, Suspense } from 'react';
import { PeripheralRulesPage } from './prototype/peripheral/PeripheralRulesPage';
import { FdPeripheralApp } from './prototype/peripheral/FdPeripheralApp';
import { MobileLandscapeShell } from './components/MobileLandscapeShell';
// The old table imported these shared document resets as a side effect. V3 needs
// them independently of that table, including on a direct load of the menu.
import './styles/arcane-tokens.css';
import './styles/arcane-layout.css';

const DeveloperApp = import.meta.env.DEV ? lazy(() => import('./DeveloperApp')) : null;

export function shouldUseDeveloperApp(): boolean {
  if (import.meta.env.DEV) {
    const query = new URLSearchParams(window.location.search);
    const prototype = query.get('prototype');
    const explicitDeveloperMode = prototype && [
      'roster-sandbox', 'f04-live', 'fx-playground', 'f05b-fixture', 'f05d-showcase',
      'f06a-showcase', 'battlefield', 'exploration',
    ].includes(prototype);
    return Boolean(explicitDeveloperMode || query.get('e2e') === 'interaction' ||
        (import.meta.env.VITE_DEV_LEGACY_HARNESS === '1' && !prototype));
  }
  return false;
}

export default function App() {
  // Compile this branch out of release artifacts, not merely hide its buttons.
  if (import.meta.env.DEV && DeveloperApp && shouldUseDeveloperApp()) {
    return <Suspense fallback={null}><DeveloperApp /></Suspense>;
  }
  return (
    <MobileLandscapeShell>
      {new URLSearchParams(window.location.search).has('rules')
        ? <div className="fd-peri-shell hb-standalone">
            <PeripheralRulesPage onBack={()=>window.location.assign(window.location.pathname)} />
          </div>
        : <FdPeripheralApp />}
    </MobileLandscapeShell>
  );
}
