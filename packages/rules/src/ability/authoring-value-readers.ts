import type { RuleNode } from './types';

export function node(value: unknown): RuleNode {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RuleNode : {};
}
export function nodes(value: unknown): RuleNode[] { return Array.isArray(value) ? value.map(node) : []; }
export function str(value: unknown): string { return typeof value === 'string' ? value : ''; }
