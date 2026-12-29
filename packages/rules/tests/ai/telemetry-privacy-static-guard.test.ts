import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const GUARDED_FILES = [
  'packages/rules/src/ai/telemetry-types.ts',
  'packages/rules/src/ai/telemetry-codec.ts',
  'packages/rules/src/ai/habit-fitter.ts',
  'packages/rules/src/ai/habit-bias.ts',
  'packages/rules/src/ai/playbook-types.ts',
  'packages/rules/src/ai/playbooks/index.ts',
];

const FORBIDDEN_IMPORTS = [
  {
    pattern: /from\s+['"][^'"]*(?:ability\/interpreter|match-room|core\/game-loop|core\/combat-resolver)['"]/,
    reason: 'AI 遥测与习惯/剧本模块禁止引用服务端全知状态或核心引擎实现',
    alternative: '仅允许 import type 自 ../ability/types、../match-session (MatchClientState/ProjectedVisualEvent) 与 ../schema/game (BattleResultState)',
  },
  {
    pattern: /import\s+(?!type\b)[^;]*from\s+['"][^'"]*match-session['"]/,
    reason: '禁止运行时导入 match-session（仅允许 import type 消费受限客户端投影类型）',
    alternative: '改用 import type { MatchClientState, ProjectedVisualEvent } from "../match-session"',
  },
  {
    pattern: /from\s+['"](?:node:fs|node:http|node:https|node:net|node:child_process|fs|http|https|net)['"]/,
    reason: 'AI 纯函数模块禁止导入文件系统或网络 I/O 模块',
    alternative: '保持 packages/rules/src/ai/* 纯内存无副作用，I/O 逻辑放到 apps/client 或 apps/server',
  },
];

const FORBIDDEN_ACCESSES = [
  {
    pattern: /\bGameState\b/,
    reason: '禁止触碰服务端全知 GameState，避免将对手暗置牌或未公开从者泄露进训练集或策略',
    alternative: '改用 AbilityPlayerView 与公开 MatchClientState',
  },
  {
    pattern: /\b(?:battleEventPrintedVp|battleEventEffectiveVp)\b/,
    reason: 'battleEventPrintedVp 为服务端私有字段，禁止采集端或策略层读取',
    alternative: '仅读取公开的 vpAdjustments 与 participantBreakdowns',
  },
  {
    pattern: /\bservantPackage\b/,
    reason: '禁止直接读取对手 servantPackage 防止未公开从者泄露',
    alternative: '主从 ID 仅在终局/己方公开信息中记录，不作为对手实时特征读取',
  },
  {
    pattern: /\b(?:window|document|indexedDB|localStorage|sessionStorage|XMLHttpRequest|WebSocket)\b|\bfetch\s*\(/,
    reason: 'AI 纯规则模块禁止访问 DOM、浏览器存储或网络 API',
    alternative: '将持久化与网络同步逻辑隔离到 apps/client/src/session/ 或 apps/server/',
  },
  {
    pattern: /\bMath\.random\s*\(|\bDate\.now\s*\(/,
    reason: '禁止使用 Math.random() 或 Date.now() 破坏确定性与可复现性',
    alternative: '使用外部注入的确定性 rng/seed 或由调用方传入时间戳参数',
  },
  {
    pattern: /^let\s+/m,
    reason: '禁止模块级可变变量（let）作为跨调用缓存，防止多席位串台与读档状态不一致',
    alternative: '改为纯函数局部变量，从 AbilityPlayerView / MatchClientState 实时推导',
  },
  {
    pattern: /^(?:export\s+)?const\s+\w+\s*=\s*new\s+Map\b/m,
    reason: '禁止模块级 Map 缓存，防止多席位串台与内存泄漏',
    alternative: '在函数内部创建局部 Map 或使用不可变常量数组/对象',
  },
];

describe('AI telemetry, habit-bias & playbook static privacy/purity guard', () => {
  for (const relPath of GUARDED_FILES) {
    it(`${relPath} respects viewer-only privacy, purity, and import boundaries`, () => {
      const absPath = resolve(process.cwd(), relPath);
      const source = readFileSync(absPath, 'utf8');

      for (const rule of FORBIDDEN_IMPORTS) {
        expect(
          rule.pattern.test(source),
          `[违规位置] ${relPath}\n[禁止原因] ${rule.reason}\n[推荐替代] ${rule.alternative}`,
        ).toBe(false);
      }
      for (const rule of FORBIDDEN_ACCESSES) {
        expect(
          rule.pattern.test(source),
          `[违规位置] ${relPath}\n[禁止原因] ${rule.reason}\n[推荐替代] ${rule.alternative}`,
        ).toBe(false);
      }
    });
  }
});
