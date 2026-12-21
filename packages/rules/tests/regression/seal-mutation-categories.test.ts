import { expect, it } from 'vitest';
import { classifyAdjustedSeals, sealReceiptSemantic } from '../../src/ability/seal-mutation';

it('issues ordinary-use evidence for a real use only', () => {
  expect((['use','payment','forced_removal','conversion','grant'] as const).map(sealReceiptSemantic))
    .toEqual(['actual_ordinary_use', undefined, 'forced_removal', undefined, undefined]);
  expect(classifyAdjustedSeals(-1,true,true,'spend_command_spell')).toBe('use');
  expect(classifyAdjustedSeals(-1,true,false,'spend_command_spell')).toBe('payment');
  expect(classifyAdjustedSeals(-1,false,true,'spend_command_spell')).toBe('forced_removal');
  expect(classifyAdjustedSeals(1,true,true,'spend_command_spell')).toBe('grant');
  expect(classifyAdjustedSeals(0,true,true,'spend_command_spell')).toBeUndefined();
});
