import { format } from '../types';
import snapshot from './snapshot.json';

export const projectText = {
  en: {
    project: 'Overview', data: 'Scenarios', verification: 'Verification',
    nav: 'Main navigation', menu: 'Menu', back: 'Back to top', skip: 'Skip to content',
    title: 'Scaling Real-World Development Data with Reliable Verification for Coding Agents',
    intro: 'SWE-Ark turns real open-source development histories into linked, reliably verified tasks for training and evaluating coding agents.',
    open: 'Explore graphs', preview: 'Explore scenarios',
    graphs: 'Development graphs', prs: 'Distinct pull requests', repos: 'Repositories', types: 'Scenario types',

    dataKicker: 'Part I · Real-World Development Data',
    dataTitle: 'Development Graphs Across Commits, Branches, and Repositories',
    dataIntro: `Real software development unfolds as linked pull requests rather than isolated single-commit patches. From the version histories of ${format(snapshot.n_repos)} active open-source repositories, SWE-Ark mines verified code, symbol, and history dependencies to construct ${format(snapshot.n_graphs)} directed development graphs across three evolution scopes, 9 scenario groups, and 20 concrete development patterns.`,
    settingNotes: [
      'Incremental capability growth, refactoring, parallel decomposition, fan-in integration, staged API deprecation, and iterative bugfixes on one target branch.',
      'Feature and bugfix porting, prerequisite backports, conflicting branch convergence, and selective commit sync across divergent release branches.',
      'Downstream migration and failure recovery under external upstream releases, plus coordinated development across upstream and downstream repositories.',
    ],
    tierShareLabel: 'of total',
    scenariosCountUnit: 'scenarios',
    scopeNote: 'Counts reflect attributed development graphs (including shared prerequisite PRs and read-only upstream reference nodes).',

    verifyKicker: 'Part II · Reliable Verification & Suite Rectification',
    verifyTitle: 'Distortion-Free Test Verification and Existing Task Suite Rectification',
    verifyBridge: 'While constructing SWE-Ark tasks, we enforce strict separation between reference implementations and test patches alongside isolated container build-and-test checks—ensuring accurate test cases and distortion-free evaluation. Applying this exact verification pipeline to existing open-source coding suites (SWE-Rectify), we systematically audited and rectified defects across current public task collections.',
    auditCardTitle: 'SWE-Rectify Audit Scale & Defect Breakdown',
    auditKpis: ['Affected task suites', 'Tasks audited', 'Confirmed distorted tasks'],
    auditBarLabels: ['Patch-split issues only', 'Both defect types', 'Harness scoring errors only'],
    auditLink: 'Inspect full Rectify report',
    pillarsHeading: 'Core Verification & Rectification Logic',
    pillars: [
      {
        tag: '01 · Patch Boundary Check',
        count: '3,103 tasks flagged',
        title: 'Reference Fix vs. Test Patch Separation',
        body: 'Verifies whether injected test.patch files leak product deliverables the agent is supposed to write, or whether solution.patch withholds test scaffolding, fixtures, and graded assertions required for valid solutions to pass.',
      },
      {
        tag: '02 · Harness Execution Check',
        count: '3,991 tasks flagged',
        title: 'Container Build & Scoring Fidelity',
        body: 'Checks whether evaluation scripts overwrite valid model edits during whole-file test restoration, skip post-patch dependency installation or compilation (causing even reference solutions to fail), or misparse test verdicts.',
      },
    ],
    note: 'Graph snapshot', close: 'Close',
  },
  zh: {
    project: '项目首页', data: '开发场景', verification: '可靠验证',
    nav: '主导航', menu: '菜单', back: '回到顶部', skip: '跳到正文',
    title: '面向代码智能体的真实开发数据规模化构建与可靠验证',
    intro: '从开源软件演进历史中规模化挖掘相互关联的开发图，通过自动化验证，为代码智能体的持续学习与能力评测提供高质量数据。',
    open: '探索开发图', preview: '查看开发场景',
    graphs: '开发图', prs: '去重后的 PR', repos: '开源仓库', types: '开发场景',

    dataKicker: '第一部分 · 真实开发数据与规模',
    dataTitle: '覆盖同分支、跨分支与跨仓库的二十类真实开发场景',
    dataIntro: `真实的软件开发往往由一系列相互关联的 PR 共同推进。SWE-Ark 从 ${format(snapshot.n_repos)} 个开源仓库的版本历史中追踪代码演化、符号引用与跨分支移植关系，构建了 ${format(snapshot.n_graphs)} 张有向开发图，覆盖同分支、跨分支与跨仓库三个层级、9 个场景组和 20 类典型开发场景。`,
    settingNotes: [
      '围绕同一目标分支开展能力扩展、前置重构、并行分解与多模块集成、接口渐进弃用及多轮缺陷修复。',
      '在代码结构或接口已分化的维护分支间完成特性与修复移植、前置依赖补齐、冲突合流与选择性同步。',
      '下游仓库对外部上游接口弃用与发版变更的兼容适配，以及横跨上下游仓库的接口扩展、多实现对齐与根因修复。',
    ],
    tierShareLabel: '占总量',
    scenariosCountUnit: '类场景',
    scopeNote: '注：上方规模对应已归属开发图快照（不同开发图可共享前置 PR，跨仓库图中可包含只读上游参考节点）。',

    verifyKicker: '第二部分 · 可靠验证与现有任务集优化',
    verifyTitle: '高保真测试验证与现有开源任务集修正（SWE-Rectify）',
    verifyBridge: '在构建上述开发图数据的过程中，我们对参考实现与测试补丁实施严格边界分离，并在隔离容器中完整校验补丁应用后的依赖构建与执行状态，使测试样例更加准确、评测结果不会失真。我们将同一套验证体系直接用于审视和优化现有的开源代码任务集，形成了 SWE-Rectify 系统性核验工作。',
    auditCardTitle: '现有开源任务集核验规模与失真分布',
    auditKpis: ['受影响开源任务集', '核验题目总数', '确认评测失真题目'],
    auditBarLabels: ['仅补丁拆分失真', '两类问题叠加', '仅评测流程判错'],
    auditLink: '查看任务集审计明细',
    pillarsHeading: 'Rectify 核心数据核验思路',
    pillars: [
      {
        tag: '思路一 · 测试样例边界核验',
        count: '定位 3,103 道问题题目',
        title: '参考实现与验收测试的纯净分离',
        body: '排查评测前注入的 test.patch 是否混入本应由智能体实现的产品代码（导致不写代码也能得分），或参考补丁是否扣留了测试运行必需的夹具、开关与计分断言（导致正确实现反而无法通过）。',
      },
      {
        tag: '思路二 · 容器判分流程核验',
        count: '定位 3,991 道问题题目',
        title: '补丁后构建完整性与判分准确性',
        body: '排查评测脚本在恢复测试文件时是否整文件覆盖抹掉模型的有效修改、应用补丁后是否遗漏依赖安装与重新编译步骤（导致标准答案自身跑不通），以及测试结果解析器是否存在误判。',
      },
    ],
    note: '开发图快照', close: '关闭',
  },
} as const;
