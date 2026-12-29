import {it} from 'vitest';
import {runCasterReturn} from './roche-draw-provenance-caster';
it.each([[1,'decline'],[2,'decline']] as const)('real Caster S1 returns a played Betrayal into %s already-held entities (%s) without treating it as draw',(heldBefore,choice)=>runCasterReturn(heldBefore,choice),60000);
