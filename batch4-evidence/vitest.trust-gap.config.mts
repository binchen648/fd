import {defineConfig} from 'vitest/config';
import base from './vitest.batch4.config.mts';
// Focused reproduction and compatibility suite for the shared battle-loss guard.
export default defineConfig({...base,test:{...base.test,include:['batch4-evidence/independent-action-event-gap.probe.ts','packages/rules/tests/regression/battle-loss-unpreventable-vp-trigger.test.ts']}});
