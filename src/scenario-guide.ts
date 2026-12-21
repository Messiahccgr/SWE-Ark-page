// Scenario register shown at the top of each tier hub: what a scenario is, what learning a code agent
// can only get from it by working the whole graph, and what it asks memory to write and recall.
//
// Definitions and the memory pair follow scenarios/docs/dev2task_overview_methods.md (the 20-row
// scenario tables and the per-tier "common premise" paragraphs). The `horizon` lines are written here
// rather than copied, and they are deliberately concrete: a line that only says the task is hard, or
// that the agent must "understand the context", says nothing a reader could not have guessed. Each
// one names the actual step sequence of the graph, what has to survive from which step to which, and
// what goes wrong or is gained at a named step — several of them turn on information that exists in
// the trajectory and nowhere in the final code, which is the whole argument for training on graphs
// rather than on isolated pull requests.
import type { ScopeKey } from './types.ts';

export type GuideText = {
  /** What the scenario is, in terms of the pull requests it links. */
  def: string;
  /**
   * The long-horizon learning value: the graph's step sequence, what carries across those steps, and
   * the concrete gain or failure at a named step. Not a restatement of how difficult the task is.
   */
  horizon: string;
  /** What is worth recording when a node is solved. */
  write: string;
  /** What a later node retrieves, and what it must decide before using it. */
  recall: string;
};

export const SCENARIO_GUIDE: Record<string, { zh: GuideText; en: GuideText }> = {
  A1: {
    zh: {
      def: '前序 PR 落地一项基础能力，后续 PR 在其上继续扩展，或把它应用到别的模块；扩展点是前序 PR 造出来的。',
      horizon: '链／扇出：① 一个 PR 实现基础能力 → ② 之后的 PR 在它之上扩展，或把它用到别的模块。② 面对的接口是 Agent 在 ① 亲手写下的；扇出时同一项能力还要在多个模块上各接一次——① 记录一次、后面复用多次，是最直接的长程收益。带不走，② 就会另起一套实现。',
      write: '新增能力的接口形态、代码位置与依赖关系。',
      recall: '据历史实现定位扩展点，复用而非重写，并确认前置条件已满足。',
    },
    en: {
      def: 'An earlier pull request lands a base capability; later ones extend it or apply it to further modules, at an extension point the earlier work created.',
      horizon: 'Chain / fan-out: (1) one pull request lands a base capability, (2) later ones extend it or apply it to other modules. The interface at step 2 is the one the agent wrote at step 1, and a fan-out applies that capability once per module: recorded once, reused many times, which is the most direct long-horizon payoff available. Lose it and step 2 builds a second implementation beside the first.',
      write: 'The shape of the new interface, where it lives, and what it depends on.',
      recall: 'Locate the extension point from the earlier implementation, reuse instead of rewriting, and confirm the prerequisites hold.',
    },
  },
  A2: {
    zh: {
      def: '前序 PR 只调整代码结构——抽取公共函数、拆分模块——并保持对外行为不变；后续 PR 在新结构上实现功能或修复问题。',
      horizon: '链：① 只搬动结构、对外行为完全不变 → ② 在新结构上继续开发。正因为 ① 不留下任何可观察痕迹，② 拿到的代码快照里看不出“这段刚搬过家”——只有走过 ① 的轨迹才知道旧位置已经作废。这是少数只能从过程恢复、无法从结果恢复的信息。',
      write: '重构前后的结构映射、接口变化及重构动机。',
      recall: '按当前结构定位修改位置，不沿用重构前的路径与写法。',
    },
    en: {
      def: 'An earlier pull request only rearranges structure — extracting shared helpers, splitting modules — while preserving external behaviour; later work builds or repairs on top of the new structure.',
      horizon: 'Chain: (1) structure is rearranged with external behaviour untouched, (2) later work continues on the new structure. Precisely because step 1 leaves no observable trace, the snapshot at step 2 cannot show that the code has just moved; only having been through step 1 tells the agent that the old location is void. This is information recoverable from the process and not from its result.',
      write: 'The mapping from old structure to new, the interface changes, and the motive for the refactor.',
      recall: 'Locate edits by the current structure, without falling back on pre-refactor paths and idioms.',
    },
  },
  B1: {
    zh: {
      def: '同一需求被拆成几项可独立完成的任务，分别由不同 PR 实现；它们共享需求背景，但互不以对方的核心成果为前提。',
      horizon: '并列／扇出：同一需求拆成若干互不依赖的 PR。后做的任务能从先做的那里拿到的只有需求背景与模块边界，拿不到实现。长程训练在这里要学的恰恰是“不迁移”——把兄弟任务的改法搬过来，是这类图上最容易犯、也最该被罚的错。',
      write: '共享的需求背景、各模块职责与每项任务的实现边界。',
      recall: '复用共同约束，辨别适用范围，拒绝来自兄弟任务的无关方案。',
    },
    en: {
      def: 'One requirement is split into independently completable tasks, each landing in its own pull request; they share the requirement, but none depends on another\'s core result.',
      horizon: 'Parallel / fan-out: one requirement split into pull requests that do not depend on each other. All a later task inherits from an earlier one is the requirement and the module boundary, never the implementation. What long-horizon training has to learn here is not to transfer: carrying a sibling\'s edit across is the easiest mistake to make on these graphs, and the one that most deserves to be penalised.',
      write: 'The shared requirement, the responsibility of each module, and the boundary of each task.',
      recall: 'Reuse the common constraint, test its scope, and decline solutions that belong to a sibling task.',
    },
  },
  B2: {
    zh: {
      def: '多个 PR 各自完成不同模块或前置功能，随后一个 PR 同时依赖这些成果，把它们集成为完整功能。',
      horizon: '扇入／菱形：若干条支链各自交付一个模块 → 末节点把它们装成完整功能。这一步要求 Agent 同时持有多条支链的结论，也是唯一能暴露“各支链的接口约定互相对不上”的位置。支链越多，前面越必须把上下文压缩成约定，而不是留着全文。',
      write: '各模块的功能、接口约定与相互依赖。',
      recall: '汇总多条历史完成集成，并发现彼此不一致的约定。',
    },
    en: {
      def: 'Several pull requests each deliver a module or a prerequisite; a later one depends on all of them at once and assembles them into a working feature.',
      horizon: 'Fan-in / diamond: several side chains each deliver a module, and the final node assembles them into a working feature. That node is where the agent has to hold the conclusions of every side chain at once, and the only place where contracts agreed independently can be caught disagreeing. The more side chains, the more the earlier steps must compress context into contracts rather than keep the full text.',
      write: 'What each module does, the contracts it exposes, and how they depend on one another.',
      recall: 'Combine several histories to integrate, and detect contracts that do not agree.',
    },
  },
  C1: {
    zh: {
      def: '一个 PR 修改函数、类或模块的接口（改名、改参数或改行为），后续 PR 把散落在其他模块中的调用改为适配新接口。',
      horizon: '扇出：① 改掉一个接口 → ②③… 分头迁移散落在别处的调用。后续每一步都是“同一件事在另一个地方再做一遍”，① 的一次记录能摊销到整个扇面上；而这里衡量的是迁移是否穷尽——扇面上漏掉一条分支，这张图就没有做完。',
      write: '接口变更前后的定义、受影响的调用位置与迁移要求。',
      recall: '据这次接口变化穷举尚未迁移的调用，并按同一方式改对。',
    },
    en: {
      def: 'One pull request changes the interface of a function, class, or module — its name, its parameters, or its behaviour — and later ones update the calls scattered through other modules.',
      horizon: 'Fan-out: (1) an interface changes, (2, 3, ...) the calls scattered elsewhere are migrated one group at a time. Every later step is the same work done somewhere else, so one record from step 1 amortises across the whole fan. What is measured is whether the migration is exhaustive: miss one branch of the fan and the graph is not finished.',
      write: 'The interface before and after, the call sites affected, and what the migration requires.',
      recall: 'Enumerate the call sites still unmigrated and update each the same way.',
    },
  },
  C2: {
    zh: {
      def: '升级第三方库、runtime 或构建工具后，代码、配置与测试需要随之调整；升级与适配由多个 PR 逐步完成，也可能先改代码支持新版本，再正式升级。',
      horizon: '链：升级与适配由多个 PR 逐步完成，顺序本身可能是“先改代码支持新版本、再正式升版”。每一步正确与否都挂在具体的版本区间上，所以带到下一步的经验必须连版本条件一起带；只带结论不带条件，换一个区间就会用错。',
      write: '依赖版本的变化、暴露出的兼容性问题及对应的适配写法。',
      recall: '按当前依赖环境挑选仍然成立的升级经验，定位不兼容的代码。',
    },
    en: {
      def: 'After a library, runtime, or build tool is upgraded, code, configuration, and tests have to follow; the upgrade and its adaptations arrive over several pull requests, sometimes preparing the code before the version is raised.',
      horizon: 'Chain: the upgrade and its adaptations arrive over several pull requests, and the order itself may be to prepare the code first and raise the version afterwards. Each step is correct only within a particular range of versions, so experience has to travel to the next step with that condition attached; carry the conclusion without the condition and it will be applied to the wrong range.',
      write: 'How the dependency version moved, the incompatibilities it exposed, and the adaptation each one required.',
      recall: 'Select the upgrade experience that still holds for the current environment, and find the code it does not fit.',
    },
  },
  D1: {
    zh: {
      def: '项目先引入新接口并把旧接口标记为弃用，后续 PR 逐步迁移各模块的调用，全部迁完之后才移除旧接口。',
      horizon: '扇出—扇入三段：① 加新接口并把旧接口标为弃用 → ② 各模块分头迁移调用 → ③ 移除旧接口。③ 能不能做，取决于 ② 是否已经覆盖全部调用方；而“还剩谁在用”这个状态只存在于 Agent 自己走过的 ②，代码里读不出来。把三段压成一段，③ 必然删早。',
      write: '弃用的原因、迁移的进展，以及安全移除旧接口的前置条件。',
      recall: '判断迁移阶段，只做该阶段允许的改动。',
    },
    en: {
      def: 'A new interface is introduced and the old one marked deprecated; later pull requests migrate callers module by module, and only once they have all moved is the old interface removed.',
      horizon: 'Fan-out then fan-in, in three stages: (1) add the new interface and mark the old one deprecated, (2) migrate callers module by module, (3) remove the old interface. Whether stage 3 may happen depends on whether stage 2 covered every caller, and who is still calling it is a state that exists only in the step the agent itself worked through, not in the code. Collapse the three stages into one and the removal comes too early.',
      write: 'Why the interface was deprecated, how far migration has reached, and what must hold before removal is safe.',
      recall: 'Determine the current stage and make only the change that stage permits.',
    },
  },
  D2: {
    zh: {
      def: '新实现引入后与旧实现并存，后续 PR 通过配置或功能开关把功能逐项切到新实现，确认稳定后再移除旧实现。',
      horizon: '扇出—扇入：① 引入新实现与开关 → ② 逐项翻开关 → ③ 确认稳定后删除旧实现。中间每一步，仓库里都同时存在两套可用实现，正确写法取决于开关当前翻到哪里。Agent 要维护的是一份随步骤推进的状态，而不是一条静态结论。',
      write: '新旧实现的差异、切换条件与每项功能当前的迁移状态。',
      recall: '按当前开关状态选择实现路径，不混用新旧两套。',
    },
    en: {
      def: 'A new implementation is introduced alongside the old one; later pull requests move features across by configuration or feature flag, and the old path goes once the new one is trusted.',
      horizon: 'Fan-out then fan-in: (1) introduce the new implementation behind a flag, (2) flip features across one at a time, (3) delete the old implementation once the new one holds. At every intermediate step the repository contains two usable implementations and the correct code depends on where the flag currently stands. What the agent maintains is a state that advances with the steps, not a fixed conclusion.',
      write: 'How the implementations differ, what governs the cutover, and where each feature currently stands.',
      recall: 'Take the path the current flag state selects, without mixing old and new.',
    },
  },
  E1: {
    zh: {
      def: '一个 PR 引入了原本不存在的问题，后续一个或多个 PR 将其修复，使受影响的功能恢复正常。',
      horizon: '链：① 一个 PR 引入了原本不存在的缺陷 → ② 后续 PR 把它修好。这条边是因果的：② 之所以存在，正是因为 ① 做坏了。长程训练在这里给出的是负向信号——“我上一步这样改，下一步就坏了”——而这种信号只有在同一条轨迹里把两步连着做完才拿得到。',
      write: '引入回归的那次改动、根因、修复方式与相关测试。',
      recall: '据历史失败识别同类风险，复用可用的修复方式，不再次引入同一缺陷。',
    },
    en: {
      def: 'One pull request introduces a problem that was not there before, and later ones repair it until the affected behaviour is restored.',
      horizon: 'Chain: (1) a pull request introduces a defect that was not there before, (2) later ones repair it. The edge is causal: step 2 exists because step 1 broke something. What long-horizon training gets here is a negative signal, that this edit at one step broke the next, and that signal only exists if both steps are worked through in the same trajectory.',
      write: 'The change that introduced the regression, its root cause, the repair, and the tests that cover it.',
      recall: 'Recognise the same class of hazard from past failures, reuse the repair that applies, and avoid reintroducing the defect.',
    },
  },
  E2: {
    zh: {
      def: '第一次修复没有彻底解决问题——遗漏了边界情况，或没有触及根因——后续 PR 在已有修复之上继续修改，直到同一缺陷真正消失。',
      horizon: '链：① 修了但没修干净 → ② 在已有修复之上接着修。① 是 Agent 自己做过的一次失败尝试，所以 ② 要判断的是“我上次的修法够不够”，而不是“有没有人修过”。这是少见的、以自身不完整成果为前提的任务：轨迹里带着一个错误答案，照抄就再错一次。',
      write: '早期修复的不足、被遗漏的边界条件与后续的改进。',
      recall: '判断已有修复的完整性，避开已知无效的思路。',
    },
    en: {
      def: 'A first repair falls short — an edge case is missed, or the root cause is left untouched — and later pull requests carry on from it until the same defect is actually resolved.',
      horizon: 'Chain: (1) a repair lands but does not finish the job, (2) later work continues from it. Step 1 is the agent\'s own failed attempt, so what step 2 must judge is whether its previous repair was enough, not whether anyone repaired it at all. Few tasks take an incomplete result of one\'s own as their premise: the trajectory carries a wrong answer, and copying it repeats the mistake.',
      write: 'Where the early repair fell short, which edge case it missed, and what the later work added.',
      recall: 'Judge how complete an existing repair is, and avoid an approach already known to fail.',
    },
  },
  F1: {
    zh: {
      def: '一条分支上完成的功能、接口修改、实现切换、重构或依赖升级，需要引入另一条长期分支；因目标分支的结构、接口迁移阶段或依赖环境不同，实现、迁移范围与升级步骤都要相应改写，并保留必要的兼容行为。',
      horizon: '扇出：① 在一条分支上完成变更 → ②③… 把同一个变更引入其他长期分支。每条目标分支的代码状态都不同，所以能从 ① 带走的只有意图与前置条件，那份 diff 带不走。同一份记录要在多条分支上各自改写一次——考的是“抽象到什么粒度才可迁移”。',
      write: '变更的设计目的、核心实现、迁移或升级步骤，以及它依赖的代码与环境条件。',
      recall: '比对目标分支的结构与依赖状态，据此调整实现与迁移范围。',
    },
    en: {
      def: 'A feature, interface change, implementation cutover, refactor, or dependency upgrade completed on one branch has to reach another long-lived branch; because structure, migration stage, and dependency environment differ there, the implementation, the scope of the port, and the upgrade steps all have to be rewritten while the necessary compatibility is kept.',
      horizon: 'Fan-out: (1) a change is completed on one branch, (2, 3, ...) the same change is brought to the other long-lived branches. Every target branch is in a different state, so all that travels from step 1 is the intent and the preconditions; the diff does not. One record has to be rewritten once per branch, which tests the level of abstraction at which experience becomes portable at all.',
      write: 'The purpose of the change, its core implementation, the porting or upgrade steps, and the code and environment it assumes.',
      recall: 'Compare against the target branch\'s structure and dependencies, then adjust the implementation and the scope.',
    },
  },
  F2: {
    zh: {
      def: '一条分支修复缺陷后，同一问题的修复需要应用到其他受影响分支；目标分支的结构或实现不同时须改写方案并验证，目标分支本就不受影响时应判断为无需移植。',
      horizon: '扇出：① 修好一条分支 → ②③… 逐条判断其他分支。每条分支上的第一步都是诊断，而且答案可能是“这条不受影响、无需移植”。长程训练在这里要学会在某些分支上不产出——数据里真实存在被判定为无需移植的节点。',
      write: '问题根因、触发条件、修复思路、相关测试与修复所依赖的代码条件。',
      recall: '以触发条件检验目标分支是否受影响，识别原始补丁中不适用的部分。',
    },
    en: {
      def: 'Once a defect is repaired on one branch, the same repair has to reach the other affected branches; where structure or implementation differ it must be rewritten and re-verified, and where a branch was never affected the right conclusion is that no backport is needed.',
      horizon: 'Fan-out: (1) a defect is repaired on one branch, (2, 3, ...) each remaining branch is judged in turn. The first step on every branch is a diagnosis, and the answer may be that this branch is unaffected and needs no backport. Long-horizon training here has to learn to produce nothing on some branches: nodes judged not to need the port genuinely occur in the data.',
      write: 'The root cause, the conditions that trigger it, the approach taken, the tests, and the code the repair assumes.',
      recall: 'Test the trigger conditions against the target branch, and identify the parts of the original patch that do not apply.',
    },
  },
  F3: {
    zh: {
      def: '目标分支上要完成的任务依赖若干前置 PR，而这些必要修改尚未进入该分支；须据目标分支的代码状态识别缺哪些前置、挑出必要的部分，并按依赖顺序移植。',
      horizon: 'DAG：目标任务卡在若干尚未进入该分支的前置 PR 之后。Agent 必须自己把这条依赖链倒推出来、裁掉不必要的部分、再按序移植——整张图的拓扑不是给定的，而是任务的一部分。这是这套场景里最接近“先规划、再执行”的一类。',
      write: 'PR 之间的依赖关系、每项前置修改的作用及其必要性。',
      recall: '与目标分支比对找出缺失的前置，确定最小集合与移植次序。',
    },
    en: {
      def: 'A task on the target branch depends on several earlier pull requests whose changes have not reached that branch; the agent works out which prerequisites are missing, selects the ones actually needed, and ports them in dependency order.',
      horizon: 'DAG: the target task sits behind several prerequisite pull requests that have not reached the branch. The agent has to reconstruct that dependency chain itself, trim what is not required, and port the rest in order; the topology of the graph is not given but is part of the task. This is the closest thing in the set to planning before execution.',
      write: 'How the pull requests depend on one another, what each prerequisite contributes, and why it is needed.',
      recall: 'Diff against the target branch to find what is missing, then settle the minimal set and its order.',
    },
  },
  G1: {
    zh: {
      def: '两条长期演化的分支各自引入了不同修改，合并时产生代码冲突或行为不兼容；须结合双方的历史变更调整代码，使两边的开发成果正确协同。',
      horizon: '菱形：两条分支从同一点分开、各自演化，最后在一个节点上汇合。解法要同时用到两侧的演化史，任何单侧轨迹都推不出来。更难的是语义冲突：文本能自动合并、没有冲突标记，只有两边都亲自做过，才知道行为已经对不上。',
      write: '双方的代码变化、冲突的成因、解决方案与兼容性要求。',
      recall: '综合两侧历史定位冲突，判断哪些修改需要保留、哪些需要改写。',
    },
    en: {
      def: 'Two long-lived branches each introduce their own changes, and merging produces textual conflicts or incompatible behaviour; the code has to be adjusted from both histories so that the two lines of work function together.',
      horizon: 'Diamond: two branches separate at one point, evolve on their own, and meet again at a single node. The resolution needs both evolution paths at once and cannot be derived from either alone. Harder still is the semantic conflict: the text merges cleanly and no marker appears, and only having worked both sides reveals that the behaviour no longer agrees.',
      write: 'The changes on both sides, why they conflict, the resolution, and what compatibility requires.',
      recall: 'Locate the conflict from both histories, and decide what to keep and what to rewrite.',
    },
  },
  G2: {
    zh: {
      def: '以 cherry-pick 把另一条长期分支上一段范围的改动同步过来，其中部分改动已以原样或改写后的形式存在于目标分支；须逐项判断带哪些、跳哪些，避免重复应用、重复定义或带进多余改动。',
      horizon: '扇入：把另一条分支上一段范围的改动逐项同步过来，其中一部分此前已被单独移植过，可能还被改写成了另一副样子。Agent 要查的是自己的移植账本——“这一条我是不是已经带过了”。正确动作里有大量是跳过，长程训练在这里学的是克制。',
      write: '各分支的代码状态、历史上的移植与同步关系，以及同一改动在各分支上的对应版本。',
      recall: '据移植记录认出目标分支已有的改动，决定同步还是跳过。',
    },
    en: {
      def: 'A range of changes from another long-lived branch is cherry-picked across, and some are already present on the target — verbatim or rewritten; each has to be judged on its own so that no fix is applied twice, nothing is defined twice, and nothing unnecessary is dragged along.',
      horizon: 'Fan-in: a range of changes from another branch is synced across item by item, and some were already ported on their own earlier, possibly in rewritten form. What the agent consults is its own record of ports: whether this particular change has already been carried over. A large share of the correct actions are skips, and what long-horizon training learns here is restraint.',
      write: 'The state of each branch, the porting and sync relations in its history, and which version of a change exists where.',
      recall: 'Recognise from the porting record what the target already has, and decide to sync or to skip.',
    },
  },
  H1: {
    zh: {
      def: '上游有计划地弃用、改名或替换接口，并说明新的用法；下游在旧接口被删除之前把自身的旧用法改过来，同时兼容仍需支持的上游旧版本。',
      horizon: '扇出：上游一次弃用 → 下游在多处分头改掉旧用法。变化不是 Agent 做的，但有预告、也有删除期限。第一处迁移时定下的兼容写法，要在之后每一处原样沿用——这套兼容写法本身就是可复用资产，扇面越宽，复用收益越大。',
      write: '上游接口的变化内容、生效版本，以及下游采用的兼容写法。',
      recall: '沿用已有的兼容写法，并据先前的迁移找齐剩下的同类用法。',
    },
    en: {
      def: 'The upstream deprecates, renames, or replaces an interface on a published schedule and documents the replacement; the downstream moves its own usages across before the old interface goes, while staying compatible with the upstream versions it still supports.',
      horizon: 'Fan-out: one upstream deprecation, then the downstream rewrites its old usages in several places. The change is not the agent\'s own, but it is announced and it has a deadline. The compatibility idiom settled on at the first site has to be reused unchanged at every later one, which makes that idiom the reusable asset, and the wider the fan the larger the return on it.',
      write: 'What changed upstream, the version it takes effect in, and the compatibility idiom the downstream adopted.',
      recall: 'Reuse that idiom, and from the earlier migration find the usages that remain.',
    },
  },
  H2: {
    zh: {
      def: '上游新版本或开发版的行为变化或新缺陷，导致下游测试失败、功能出错，而下游事先毫无准备；须从报错出发查明是上游哪项改动造成的，再修改下游代码，上游缺陷尚未修复时可以先临时绕过。',
      horizon: '森林：同一个上游反复变化，在下游留下一批彼此不相连的故障。每次的入口都只有一条报错，而成因在一个 Agent 不会修改的仓库里。跨多张图真正积累下来的是“报错现象 → 上游成因”的对照表，回报也很直接：下次少在上游仓库里翻一遍。',
      write: '报错现象与上游改动的对应关系、受影响的版本范围，以及修复或绕过的方式及其适用范围。',
      recall: '判断新报错是否属于同类上游改动，据此直接定位成因。',
    },
    en: {
      def: 'A behavioural change or a new defect in an upstream release or development build breaks downstream tests or behaviour with no warning; starting from the error, the downstream establishes which upstream change caused it and adjusts its own code, falling back to a temporary workaround while the upstream defect is unfixed.',
      horizon: 'Forest: one upstream keeps changing and leaves a set of unconnected failures downstream. Each entry point is a single error, and the cause sits in a repository the agent will not modify. What actually accumulates across many graphs is a table from symptom to upstream cause, and the return on it is concrete: one less sweep through the upstream repository next time.',
      write: 'How the symptom maps to the upstream change, the version range affected, and the fix or workaround with its scope.',
      recall: 'Decide whether a new failure belongs to a known class of upstream change, and go straight to the cause.',
    },
  },
  J1: {
    zh: {
      def: '下游要实现的功能需要上游提供一项新能力——新增接口，或扩展已有接口（增加参数、增加重载、把内部实现公开、新增字段或枚举值）；先在上游实现并发版，再在下游用上它。',
      horizon: '链跨两个仓库和一次发版：① 在上游加上这项能力 → 发版 → ② 在下游用上它，并把依赖下限设到它的首发版本。② 的前提正是 Agent 自己在 ① 留下的接口。跨仓库又跨发版，是这套场景里因果距离最长的一条链——中间任何一环断掉，② 就无从做起。',
      write: '上游这项能力的设计目的、用法与首发版本，以及下游需要它的原因。',
      recall: '跨仓库检索该能力的用法与设计约定，正确使用并设置最低依赖版本。',
    },
    en: {
      def: 'A downstream feature needs a capability the upstream does not yet provide — a new interface, or an existing one extended by a parameter, an overload, a newly public implementation, a field, or an enum value; it is built and released upstream first, then taken up downstream.',
      horizon: 'A chain across two repositories and a release: (1) the capability is added upstream, it ships, (2) the downstream takes it up and raises its dependency floor to the version that first carried it. The premise of step 2 is the interface the agent itself left at step 1. Crossing both a repository boundary and a release makes this the longest causal distance in the set, and if any link is lost step 2 cannot begin.',
      write: 'Why the capability was designed, how it is meant to be used, the version that first shipped it, and what the downstream needed it for.',
      recall: 'Retrieve its usage and its design contract across repositories, use it correctly, and set the minimum version.',
    },
  },
  J2: {
    zh: {
      def: '同一项目维护一份规范和多个实现（通常使用不同语言）。规范新增或修改某项要求后，各实现分别跟进；实现之间没有代码依赖，但都必须符合同一份规范。',
      horizon: '扇出／并列：规范改一次 → 各语言实现分头跟进。实现之间没有代码依赖，能传递的只有对这项要求的理解，以及先做的那个实现踩过的边界情况。长程收益体现在跨语言复用上：第一个实现花掉的排查，后面几个应当省掉。',
      write: '规范的变化内容、其中的边界情况，以及先完成的实现遇到的问题与解法。',
      recall: '在另一套实现中复用对规范的理解，并按该语言的惯例重新表达。',
    },
    en: {
      def: 'A project maintains one specification and several implementations, usually in different languages. When a requirement is added or changed, each implementation follows on its own; they share no code, yet all must satisfy the same specification.',
      horizon: 'Fan-out / parallel: the specification changes once, and each language implementation follows on its own. No code dependency connects them, so all that passes between them is the understanding of the requirement and the edge cases whichever went first ran into. The long-horizon return is cross-language reuse: the investigation the first implementation paid for is what the rest should be spared.',
      write: 'What the specification changed, the edge cases it implies, and the problems the first implementation met.',
      recall: 'Reuse that understanding in another implementation, and re-express it in the idiom of its language.',
    },
  },
  J3: {
    zh: {
      def: '下游出现问题，排查后根因位于上游；Agent 直接修改上游代码修复根因，并以下游的复现用例验证。',
      horizon: '三节点链跨两个仓库：① 下游先加绕过 → ② 到上游修根因 → ③ 回下游删掉绕过。③ 的触发条件是上游的发版版本号，必须隔着 ② 才能确定。这条链只要截取其中一步，“把下游线索带到上游”和“事后清理技术债”这两种能力就都看不见了。',
      write: '问题在下游的表现、在上游的根因、修复方式与验证方式（含下游的复现用例）。',
      recall: '遇到相关问题直接定位上游成因，并判断下游绕过代码自哪个上游版本起可以移除。',
    },
    en: {
      def: 'A problem shows up downstream and investigation places its root cause upstream; the agent changes the upstream code to fix it and verifies the fix with the downstream reproducer.',
      horizon: 'A three-node chain across two repositories: (1) the downstream adds a workaround, (2) the root cause is fixed upstream, (3) the downstream deletes the workaround. What licenses step 3 is the upstream release version, which can only be known through step 2. Take any single step of this chain in isolation and both abilities it is built to show, carrying downstream findings upstream and retiring the debt afterwards, disappear.',
      write: 'How the problem appears downstream, its root cause upstream, the fix, and how it was verified, including the downstream reproducer.',
      recall: 'Go straight to the upstream cause for related problems, and determine from which upstream version the workaround can go.',
    },
  },
};

export type ScenarioGroup = {
  key: string;
  codes: string[];
  zh: { name: string; note: string };
  en: { name: string; note: string };
};

// Groups follow the 场景组 column of the source tables. The note states what the group's edges mean,
// which is what separates one group from another inside the same tier.
export const SCENARIO_GROUPS: Record<ScopeKey, ScenarioGroup[]> = {
  same_branch: [
    {
      key: 'A',
      codes: ['A1', 'A2'],
      zh: { name: '功能的逐步扩展', note: '后续 PR 以前序 PR 留下的代码与结构为基底继续开发。' },
      en: { name: 'Incremental Feature Growth', note: 'Later pull requests build on the code and the structure the earlier ones left behind.' },
    },
    {
      key: 'B',
      codes: ['B1', 'B2'],
      zh: { name: '并行任务拆分与集成', note: '一个需求被拆成多个 PR；边表示"共享需求"或"汇总成果"，而非前后依赖。' },
      en: { name: 'Task Decomposition and Integration', note: 'One requirement split across pull requests; the edges express a shared requirement or a final assembly, not a prerequisite.' },
    },
    {
      key: 'C',
      codes: ['C1', 'C2'],
      zh: { name: '接口变更与依赖兼容性适配', note: '一处变化牵动多处适配，正确与否取决于接口定义或依赖版本。' },
      en: { name: 'Interface and Dependency Adaptation', note: 'One change forces adaptation in many places, and correctness depends on the interface or the dependency version in effect.' },
    },
    {
      key: 'D',
      codes: ['D1', 'D2'],
      zh: { name: '接口弃用与渐进式实现迁移', note: '新旧两套在一段时间内并存，正确动作取决于迁移进行到哪一步。' },
      en: { name: 'Deprecation and Staged Migration', note: 'Old and new coexist for a while, so the correct action depends on how far the migration has progressed.' },
    },
    {
      key: 'E',
      codes: ['E1', 'E2'],
      zh: { name: 'Bug 修复与迭代', note: '历史里不只有成功经验，还有引入缺陷的改动与没能修好的尝试。' },
      en: { name: 'Defect Repair and Iteration', note: 'History holds more than successes: also the change that introduced a defect, and the attempt that failed to repair it.' },
    },
  ],
  cross_branch: [
    {
      key: 'F',
      codes: ['F1', 'F2', 'F3'],
      zh: { name: '跨分支变更移植与适配', note: '同一个变更要在代码状态不同的分支上重新实现，而不是照搬补丁。' },
      en: { name: 'Cross-Branch Porting', note: 'The same change has to be realised again against a different code state, rather than applied verbatim.' },
    },
    {
      key: 'G',
      codes: ['G1', 'G2'],
      zh: { name: '分支同步与合流', note: '两条长期分支各自演化后重新汇合，取舍只能从双方历史推出。' },
      en: { name: 'Branch Convergence', note: 'Two long-lived branches come back together, and what to keep can only be derived from both histories.' },
    },
  ],
  cross_repo: [
    {
      key: 'H',
      codes: ['H1', 'H2'],
      zh: { name: '适配上游改动', note: '上游变化由他人完成、不受下游控制；Agent 只修改下游仓库。' },
      en: { name: 'Tracking Upstream Change', note: 'Upstream changes are made by others and arrive on their own schedule; the agent edits only the downstream repository.' },
    },
    {
      key: 'J',
      codes: ['J1', 'J2', 'J3'],
      zh: { name: '跨仓库协同开发', note: '上下游两侧的 PR 都由 Agent 完成，前一个仓库的产出是后一个任务的前提。' },
      en: { name: 'Joint Upstream–Downstream Development', note: 'The agent authors pull requests on both sides, so output in one repository is the precondition for the next task.' },
    },
  ],
};

// The premise each tier shares, condensed from the "common premise" paragraph that closes each
// section of the source document. This is the one claim that holds across every scenario in the tier.
export const SCOPE_PREMISE: Record<ScopeKey, { zh: string; en: string }> = {
  same_branch: {
    zh: '后续任务建立在同一分支已经落地的历史修改之上，历史与当前代码状态一致。Agent 可以直接复用历史经验理解代码现状，并在已有成果上继续开发——难点不在于经验是否适用，而在于能否找到、用对。',
    en: 'Later tasks build on changes already landed on the same branch, so recorded history and the present state of the code agree. Past work can be reused directly to understand where the code stands and to carry on from it; the difficulty is not whether experience applies, but whether it is found and used correctly.',
  },
  cross_branch: {
    zh: '历史经验与目标分支的实际代码状态可能并不一致：结构、接口迁移阶段与依赖环境都可能不同。Agent 必须先判断经验是否适用，再决定复用、改写还是拒绝——正确答案有时就是"不动手"。',
    en: 'What history records and what the target branch actually contains may disagree: structure, migration stage, and dependency environment can all differ. The agent must first judge whether experience applies, then reuse it, adapt it, or decline it — and sometimes the correct action is to do nothing.',
  },
  cross_repo: {
    zh: '决定任务的改动发生在当前仓库之外。H 组中上游由他人维护、变化持续到来，Agent 只改下游，须长期积累"哪类上游改动会对下游造成何种影响"；J 组中链上的上游 PR 同样由 Agent 完成，一个仓库里的产出经由发版成为下一个任务的前提。',
    en: 'The change that defines the task happens outside the repository being edited. In group H the upstream is maintained by others and its changes keep arriving: the agent edits only the downstream repository and has to accumulate a durable sense of which kinds of upstream change affect it how. In group J the agent authors the upstream pull request too, so output in one repository becomes, by way of a release, the precondition for the next task.',
  },
};
