import type { ScopeKey } from '../types';

export type TopologyKind = 'chain' | 'fan_out' | 'fan_in' | 'diamond' | 'parallel' | 'branch' | 'cross_repo';

export const SCENARIO_TOPOLOGY: Record<string, { kind: TopologyKind; en: string; zh: string }> = {
  A1: { kind: 'fan_out', en: 'Chain / Fan-out', zh: '链式 / 扇出' },
  A2: { kind: 'chain', en: 'Chain / Fan-out', zh: '链式 / 扇出' },
  B1: { kind: 'parallel', en: 'Parallel / Fan-out', zh: '并列 / 扇出' },
  B2: { kind: 'fan_in', en: 'Fan-in / Diamond / DAG', zh: '扇入 / 菱形 / DAG' },
  C1: { kind: 'fan_out', en: 'Chain / Fan-out', zh: '链式 / 扇出' },
  C2: { kind: 'chain', en: 'Chain / Fan-out', zh: '链式 / 扇出' },
  D1: { kind: 'diamond', en: 'Chain / Fan-out–Fan-in', zh: '链式 / 扇出—扇入' },
  D2: { kind: 'diamond', en: 'Chain / Fan-out–Fan-in', zh: '链式 / 扇出—扇入' },
  E1: { kind: 'chain', en: 'Chain / Fan-out', zh: '链式 / 扇出' },
  E2: { kind: 'chain', en: 'Chain', zh: '链式' },
  F1: { kind: 'branch', en: 'Cross-Branch Chain / Fan-out', zh: '跨分支链式 / 扇出' },
  F2: { kind: 'branch', en: 'Cross-Branch Chain / Fan-out', zh: '跨分支链式 / 扇出' },
  F3: { kind: 'branch', en: 'Cross-Branch Chain / DAG', zh: '跨分支链式 / DAG' },
  G1: { kind: 'fan_in', en: 'Fan-in / Diamond / DAG', zh: '扇入 / 菱形 / DAG' },
  G2: { kind: 'diamond', en: 'Fan-in / Diamond', zh: '扇入 / 菱形' },
  H1: { kind: 'cross_repo', en: 'Cross-Repo Chain / Fan-out', zh: '跨仓链式 / 扇出' },
  H2: { kind: 'cross_repo', en: 'Cross-Repo Chain / Fan-out', zh: '跨仓链式 / 扇出' },
  J1: { kind: 'cross_repo', en: 'Cross-Repo Chain / Fan-out', zh: '跨仓链式 / 扇出' },
  J2: { kind: 'fan_out', en: 'Spec Fan-out / Parallel', zh: '规范扇出 / 并列' },
  J3: { kind: 'cross_repo', en: 'Cross-Repo Chain / Diamond', zh: '跨仓链式 / 菱形' },
};

export const ACADEMIC_GROUPS: Record<ScopeKey, {
  key: string;
  codes: string[];
  zh: { name: string; note: string };
  en: { name: string; note: string };
}[]> = {
  same_branch: [
    {
      key: 'A',
      codes: ['A1', 'A2'],
      zh: { name: '功能增量演进与前置重构', note: '后续提交建立在前序变更构建的接口或重构后的模块结构之上。' },
      en: { name: 'Incremental Extension & Pre-Refactoring', note: 'Subsequent pull requests build directly upon interfaces or module structures established by preceding changes.' },
    },
    {
      key: 'B',
      codes: ['B1', 'B2'],
      zh: { name: '并行任务分解与多路集成', note: '单一需求拆分为并列子任务独立实现，或经扇入节点汇集多个前置模块成果。' },
      en: { name: 'Task Decomposition & Multi-Branch Integration', note: 'A shared specification decomposes into independent sibling tasks or converges at a fan-in integration pull request.' },
    },
    {
      key: 'C',
      codes: ['C1', 'C2'],
      zh: { name: '接口演进与依赖升级', note: '接口变更或依赖版本升级后，多个模块需要协同完成调用迁移与兼容性适配。' },
      en: { name: 'Interface Evolution & Dependency Upgrades', note: 'Signature modifications or toolchain upgrades necessitate coordinated caller migrations across internal modules.' },
    },
    {
      key: 'D',
      codes: ['D1', 'D2'],
      zh: { name: '接口渐进弃用与双实现切换', note: '新旧接口或新旧实现在过渡期内并存，按阶段完成调用迁移并清理旧代码。' },
      en: { name: 'Staged Deprecation & Implementation Cutover', note: 'Legacy and replacement implementations coexist temporarily before full caller migration and final removal.' },
    },
    {
      key: 'E',
      codes: ['E1', 'E2'],
      zh: { name: '引入回归修复与多轮缺陷迭代', note: '前序提交引入功能回归，或首次补丁未覆盖全部边界条件而触发连续修正。' },
      en: { name: 'Regression Recovery & Iterative Defect Repair', note: 'Follow-up commits resolve regressions introduced by earlier changes or refine incomplete initial fixes.' },
    },
  ],
  cross_branch: [
    {
      key: 'F',
      codes: ['F1', 'F2', 'F3'],
      zh: { name: '跨分支变更移植与前置补齐', note: '目标维护分支与源分支存在结构或接口差异，需适配实现或连带移植缺失的前置依赖。' },
      en: { name: 'Cross-Branch Porting & Prerequisite Backports', note: 'Divergent branch states require structural adaptation of patches or ordered backporting of missing prerequisites.' },
    },
    {
      key: 'G',
      codes: ['G1', 'G2'],
      zh: { name: '分化分支冲突合流与选择性同步', note: '长期独立演化的分支合流时产生语义或文本冲突，或需甄别已局部移植的历史提交。' },
      en: { name: 'Conflicting Convergence & Selective Synchronization', note: 'Long-lived branches reconcile semantic conflicts upon merge or selectively cherry-pick ranges with prior partial ports.' },
    },
  ],
  cross_repo: [
    {
      key: 'H',
      codes: ['H1', 'H2'],
      zh: { name: '下游跟进外部上游演化', note: '上游依赖库独立发布接口弃用或行为变更，下游仓库在不修改上游的前提下完成兼容适配。' },
      en: { name: 'Downstream Adaptation to External Upstream Evolution', note: 'External upstream releases deprecate APIs or alter runtime behavior, requiring downstream-only diagnosis and adaptation.' },
    },
    {
      key: 'J',
      codes: ['J1', 'J2', 'J3'],
      zh: { name: '跨仓库协同开发与根因修复', note: '同一开发链路横跨上游扩展与下游接入、多语言规范对齐，或由下游追溯至上游修复根因。' },
      en: { name: 'Coordinated Cross-Repository Development', note: 'Linked changes span upstream capability exposure, multi-SDK specification alignment, or upstream root-cause repair.' },
    },
  ],
};

export const ACADEMIC_SCENARIOS: Record<string, { zh: string; en: string }> = {
  A1: {
    zh: '前序 PR 实现基础功能或核心抽象，后续 PR 在此基础上扩展能力或将其复用于其他模块。',
    en: 'An initial PR establishes a core capability or abstraction; subsequent PRs extend its functionality or apply it across additional modules.',
  },
  A2: {
    zh: '前序 PR 在保持外部行为不变的前提下重构代码结构（如抽取公共模块），后续 PR 基于新结构开发功能或修复缺陷。',
    en: 'A behavior-preserving refactoring PR reorganizes internal structure, followed by feature implementation or defect repair on the refactored codebase.',
  },
  B1: {
    zh: '同一需求拆分为多个目标独立的子任务分别合入，共享需求约束与模块边界但互不以彼此产物为前置条件。',
    en: 'A shared requirement decomposes into self-contained sibling PRs that share architectural constraints without depending on one another’s outputs.',
  },
  B2: {
    zh: '多个前置 PR 分别交付独立子模块或基础设施，后续集成 PR 同时依赖上述产物并将其组装为完整功能。',
    en: 'Multiple prerequisite PRs deliver distinct components, which a downstream fan-in PR integrates into a complete end-to-end feature.',
  },
  C1: {
    zh: '前序 PR 修改函数、类或模块签名及语义约定，后续 PR 相应迁移仓库内各模块的受影响调用点。',
    en: 'An upstream PR modifies function, class, or module contracts, followed by systematic caller migrations across dependent internal packages.',
  },
  C2: {
    zh: '第三方依赖库、语言运行时或构建工具链版本升级后，多个 PR 分步完成配置更新与不兼容代码适配。',
    en: 'Upgrades to third-party libraries, language runtimes, or build toolchains drive staged compatibility adjustments across code and tests.',
  },
  D1: {
    zh: '前序 PR 引入替代接口并将旧接口标记为弃用，经后续 PR 逐步完成调用方迁移后，最终移除旧接口实现。',
    en: 'A replacement API is introduced alongside deprecation markers, callers migrate incrementally across PRs, and the legacy API is finally removed.',
  },
  D2: {
    zh: '新旧两套实现通过配置或特性开关并存运行，后续 PR 按模块逐步切换至新实现并在稳定后清理旧路径。',
    en: 'New and legacy implementations coexist behind configuration flags while workloads cut over incrementally prior to legacy code removal.',
  },
  E1: {
    zh: '前序功能或重构 PR 引入非预期行为退化，后续一个或多个修复 PR 定位回归根因并恢复原有语义。',
    en: 'A prior feature or refactoring PR introduces an unintended regression, which subsequent repair PRs isolate and resolve.',
  },
  E2: {
    zh: '首次修复未能完整覆盖边界条件或深层根因，后续 PR 在既有补丁基础上持续修正同一缺陷。',
    en: 'An initial bugfix leaves edge cases or root causes unresolved, prompting follow-up PRs that iteratively refine the repair.',
  },
  F1: {
    zh: '将某一分支已落地的功能、重构或依赖升级移植至代码结构或兼容要求不同的其他目标分支，并完成实现适配。',
    en: 'Ports a feature, refactoring, or dependency upgrade to another branch whose divergent code structure or compatibility contract requires adaptation.',
  },
  F2: {
    zh: '将主干缺陷修复回移至维护分支；因目标分支接口或底层逻辑不同，需改写补丁实现并验证缺陷触发条件。',
    en: 'Backports a defect repair to a maintenance branch, adapting the patch to older interfaces and verifying applicability on the target branch.',
  },
  F3: {
    zh: '目标分支缺失待移植变更所依赖的前置提交，需先识别并按拓扑顺序补齐必要前置 PR，再完成目标变更移植。',
    en: 'Target branch lacks prerequisite commits required by a change; necessary dependencies must be identified and ported in order first.',
  },
  G1: {
    zh: '两条长期演化的分支各自引入互不兼容的代码或语义修改，合流时需消解文本与逻辑冲突以保证协同工作。',
    en: 'Two long-lived branches evolve incompatible code or behavioral changes, requiring conflict resolution and semantic reconciliation during merge.',
  },
  G2: {
    zh: '通过 cherry-pick 将源分支区间内的提交同步至目标分支，需识别并跳过已原样或改写合入过的变更以避免重复应用。',
    en: 'Synchronizes a commit range across branches via selective cherry-picking, skipping changes already present verbatim or in adapted form.',
  },
  H1: {
    zh: '外部上游仓库弃用、更名或替换公开接口，下游仓库在兼容既有版本约束的前提下将旧调用迁移至新接口。',
    en: 'An external upstream library deprecates or renames public APIs, prompting downstream migration while preserving required version compatibility.',
  },
  H2: {
    zh: '外部上游新版本引入行为变化或缺陷并导致下游测试失败，下游从异常现象出发定位上游变更并实施适配或规避。',
    en: 'An upstream release alters runtime behavior or introduces defects that break downstream tests, requiring cross-repo diagnosis and downstream adaptation.',
  },
  J1: {
    zh: '先在上游仓库新增或扩展接口能力并发布，随后在下游仓库接入该接口以实现新功能或替代内部非公开调用。',
    en: 'Exposes or extends an API capability in the upstream repository first, then adopts the new contract in the downstream repository.',
  },
  J2: {
    zh: '共享协议或规范更新某项语义要求后，同一生态下的多个实现仓库（常跨不同编程语言）分别完成一致性对齐。',
    en: 'Following an update to a shared specification, multiple implementation repositories—often across different languages—align their behavior.',
  },
  J3: {
    zh: '下游暴露出的故障经排查确认根因位于上游仓库，开发者直接修改上游代码修复根因，并结合下游复现用例完成验证。',
    en: 'A failure observed downstream traces to an upstream root cause; the fix is authored directly upstream and verified against downstream reproduction cases.',
  },
};

export const AUDIT_FALLBACK = {
  benchmarks_total: 28,
  union: {
    tasks: 6978,
    split: 3103,
    harness: 3991,
    both: 116,
    split_only: 2987,
    harness_only: 3875,
    scope: 81440,
    rate: 0.085683,
  },
} as const;
