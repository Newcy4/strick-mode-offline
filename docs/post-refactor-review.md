# Strick Mode 重构后代码审查与遗留问题报告

> **审查对象**：重构工作树分支 `refactor/frontend-foundation`（commit `bc6fea9`，工作区干净，共 23 个提交）  
> **对照基线**：`main`（commit `920bb67`）、[原始代码审查报告](./code-audit-report.md)、[前端重构方案](./refactoring-plan.md)  
> **审查日期**：`2026-12-25`

---

## 1. 执行摘要与总体结论

### 1.1 总体定性：**高质量、极度克制的「零回归结构重构」**

整体代码健康度从重构前的约 **4.4 / 10** 提升至 **7.4 / 10**。

本轮重构严格遵循 [refactoring-plan.md](./refactoring-plan.md) 的边界约束（保功能、保视觉、保数据格式，不混入性能优化、CSS 技术栈迁移和全局状态库引入），完成了从「根目录平铺单体」到「职责清晰分层 + 领域纯函数化 + 回归测试兜底」的架构跃迁。23 个提交粒度小、边界清，并配套了 55 个自动化领域测试与无头浏览器像素/存储快照对照验证。

**核心结论**：
- **是否可合并**：**建议合并回 `main`**。本轮重构收益扎实、回归风险极低，已显著降低后续维护与未来接入后端的成本。
- **是否已彻底完美**：**否**。本轮遗留了两类问题：
  1. **8 项明确的代码缺陷与健壮性隐患**（多为基线遗留，因追求 100% 行为等价未在本轮改动，其中包含 1 个已复现的跨标签数据一致性缺陷）；
  2. **5 项按方案刻意延后的中长期架构债**（`App.tsx` 编排厚度、CSS 全局级联与碎裂断点、拖拽热路径重渲染、主包体积与拆包、工程化门禁）。

### 1.2 重构前后核心量化指标对照

| 指标 | 重构前 (`main` @ `920bb67`) | 重构后 (`refactor/frontend-foundation` @ `bc6fea9`) | 变化评估 |
| :--- | :---: | :---: | :--- |
| 总源文件数 / 总行数 | 50 文件 / 7,366 行 | 109 文件 / 8,843 行（含新增 788 行测试） | 模块粒度显著细化 |
| `src/` 根目录平铺文件数 | 38 个 | **1 个**（仅 5 行的 `src/main.tsx`） | 彻底解决 |
| 领域层循环依赖链 | 3 条（`repeats ↔ goals ↔ trash`） | **0 条**（72 个 TS/TSX、270 条引用零环） | 彻底解决 |
| `src/domain/` 环境纯度 | 混杂 `localStorage` 与视图逻辑 | **0 React / 0 DOM / 0 localStorage** | 彻底解决 |
| 自动化测试覆盖 | 1 文件 / 14 用例 / 199 行 | **9 文件 / 55 用例 / 987 行** | 质的飞跃 |
| 最大单文件（TSX / CSS） | `main.tsx` 644 行 / `styles.css` 858 行 | `App.tsx` 445 行 / `day-view.css` 204 行 | 明显改善 |
| 顶层 `useState` / 扇出 | `main.tsx` 23 个 / 扇出 26 | `App.tsx` 20 个 / 扇出 33 | 逻辑已下沉，编排仍集中 |
| CSS `@media` / `:has()` | 31 种 `@media` | 31 种 `@media` / 46 处 `:has()` | 仅物理切片，未改级联 |
| `useMemo` / `Context` / `lazy` | 2 / 0 / 1 | 2 / 0 / 1 | 刻意留待下阶段 |
| 主包体积（JS / CSS） | 492.94 kB / 125.83 kB | ~494.26 kB / 125.83 kB（CSS 逐字节一致） | 行为保真，尚未拆包 |

### 1.3 多维度评分前后对比

| 审查维度 | 重构前 | 重构后 | 关键变化说明 |
| :--- | :---: | :---: | :--- |
| **文件组织结构** | 3.5 | **8.5** | `src/` 根目录清空，按 `app / domain / storage / board / editor / goals / tasks / settings / components / styles` 清晰归位 |
| **代码耦合度** | 4.0 | **7.5** | 零循环依赖、`domain` 100% 纯净、`drag.ts` 去除业务硬编码；仅 `App.tsx` 编排层仍较重 |
| **公共逻辑与组件抽离** | 4.0 | **7.5** | 排序、锚定弹窗、悬停预览、引用级联清理、草稿校验、色板、进度环、开关均已抽离 |
| **工程化与可测试性** | 3.5 | **7.0** | 55 个核心业务/存储回归测试 + 浏览器对照验收；缺 Lint/Formatter 与 `ErrorBoundary` |
| **后端接入就绪度** | 4.5 | **8.0** | 语义化领域写操作 + 独立 `storage/` 层 + 收窄面板写权限，后续替换 API 成本大幅下降 |
| **代码质量与健壮性** | 6.5 | **7.5** | 补齐写入失败保护与强约束面板接口；但基线遗留的 8 处具体缺陷仍待修复 |
| **代码整洁度与可读性** | 5.5 | **7.5** | 大文件拆散后单文件大多在 40~170 行，逻辑可读性大增；局部仍有引号/分号与路径别名混用 |
| **样式架构与 CSS 治理** | 3.0 | **5.5** | 858 行单文件拆为 28 份按域归档样式，易定位；但全局级联、31 断点、双轨制尚未重构 |
| **性能与包体积** | 5.0 | **5.0** | 按方案未动，结构理顺后现在已具备极低成本加缓存与懒加载的条件 |

---

## 2. 重构目标达成度验收（对照 `refactoring-plan.md`）

| 阶段 | 计划目标 | 实际落地情况 | 验收结论 |
| :--- | :--- | :--- | :---: |
| **阶段 0**：基线与回归测试 | 保留 `test:schedule`，新增 `pnpm test` 覆盖既有领域与存储规则 | 新增 `tests/run.ts`、`planner.test.ts`、`reorder.test.ts`、`management.test.ts`、`taskChanges.test.ts`、`storage.test.ts`、`boardData.test.ts`，总用例 14 → 55 | **完全达成** |
| **阶段 1**：集中业务规则 | 抽离 `model.ts`、`date.ts`、`limits.ts`，统一删目标/删分类/任务写操作 | `src/domain/` 共 13 个纯模块；新增 `references.ts` 统一跨集合级联清理；面板不再直接拼装整份 `Planner` | **完全达成** |
| **阶段 2**：分离存储与操作编排 | 区分 `stored` 与 `projected`，拆分持久化、撤销栈与任务落点 | 拆出 `storage/plannerStorage.ts`、`storage/preferences.ts`、`app/plannerState.ts`、`app/usePlanner.ts`、`board/boardData.ts`、`board/taskDrop.ts` | **完全达成** |
| **阶段 3**：拆分看板与编辑器 | 拆分挂载入口、侧栏、工具栏、设置、快捷键、任务卡、日期格、编辑器子区 | `src/main.tsx` 仅 5 行；拆出 `Sidebar`、`Toolbar`、`SettingsDialog`、`useBoardShortcuts`、`TaskCard`、`DayCell`、`taskDraft`、`TimeFields`、`CancellationRecord` | **完全达成** |
| **阶段 4**：复用交互与展示 | 统一三处排序、两处预览、锚定浮层、拖拽引擎解耦、公共展示控件独立 | `components/drag.ts` 去业务耦合，拆出 `useTaskDrag` 与 `useSortableList` + `reorder`；抽出 `anchor.ts`、`preview.ts`、`BoardSwitch`、`Swatches`、`ProgressRing`、`GoalForm`、`GoalMeter` | **完全达成** |
| **阶段 5**：样式归位与回归 | 集中样式入口、按域拆分 `styles.css`、不破坏现有视觉与行为 | 全部 CSS 移入 `src/styles/`，由 `styles/index.css` 按原层叠顺序引入 27 份样式表，构建产物 CSS 与原版逐字节一致 | **完全达成** |

### 值得肯定的 4 个架构亮点

1. **清晰的依赖方向（单向无环）**：`src/domain/` 零 React/浏览器依赖，仅 `autoSchedule.ts` 依赖纯函数 `src/lib/json.ts`。底层类型收敛在 `domain/model.ts`（扇入 45）和 `domain/date.ts`（扇入 28），不再出现业务域互相循环引用。
2. **数据写入边界收窄（面板最小权限原则）**：以 `GoalPanel` 为例，重构前直接接收 `commit(data: Planner, text: string)`，可以在组件里任意改写整个数据库；重构后只接收强类型 `actions: { save, remove, icon, advance, pin, reorder, link }`，大大降低意外破坏其他集合的风险，也天然对应未来后端 API 调用接口。
3. **通用的指针拖拽分层合理**：`components/drag.ts` 只负责指针捕获、长按阈值、触摸防滚、边缘自动滚动与 Esc 取消；`board/useTaskDrag.ts` 封装时间轴/待定区/任务卡命中；`components/useSortableList.ts` 封装排序列表与键盘上下键。职责边界非常干净。
4. **纯函数化的状态机与存储注入**：`app/plannerState.ts` 把撤销栈、过期清理、导入与清空回收站的原子写入失败回退做成纯函数，并通过 `storage/plannerStorage.ts` 支持传入 mock `Storage`，让原本很难手测的「localStorage 配额满/写入抛错不破坏现有状态与撤销栈」具备了自动化单测保护。

---

## 3. 重构后仍然存在的问题清单

为便于后续精准决策，下面将当前问题严格分为 **A 类（明确的代码缺陷与业务隐患）** 与 **B 类（结构性技术债与工程缺口）**。

---

### A 类：明确的代码缺陷与健壮性隐患（建议优先修复）

#### 问题 A1（高危 · 数据一致性）：跨标签页删除目标导致编辑草稿保存出坏数据
- **位置**：`src/app/App.tsx:66-76`（`onExternal`）、`src/editor/Editor.tsx:41-75`
- **现象**：已在 `docs/refactoring-progress.md` 中复现。标签页 A 正在编辑一条关联了目标 G 的任务，标签页 B 删除了目标 G；A 的 `onExternal` 仅校验了当前任务的 `previousId / date / cancellation`，并未清理或失效 A 草稿里的 `goalId`。A 点击保存后，该任务会重新携带已被删除的 `goalId`，导出的备份再次导入时会因「关联的目标不存在」校验失败。
- **建议修复**：
  - 在 `saveTask` 或 `Editor` 提交时对 `goalId` 做存在性校验（若 `data.goals` 中已无该目标则置为 `undefined`），或在 `onExternal` 收到外部快照时同步清理草稿中已失效的 `goalId` 并给出温和提示。

#### 问题 A2（中危 · 性能与事件泄漏风险）：`useBoardShortcuts` 的 `useEffect` 缺失依赖数组
- **位置**：`src/app/useBoardShortcuts.ts:12-27`
- **现象**：
  ```ts
  export function useBoardShortcuts({ disabled, undo, closeDrawer, add, today }: Shortcuts) {
    useEffect(() => {
      function handleKey(e: KeyboardEvent) { ... }
      window.addEventListener('keydown', handleKey)
      return () => window.removeEventListener('keydown', handleKey)
    }) // ← 缺少依赖数组
  }
  ```
  导致 `App` 每次重渲染（包括拖拽卡片时 60fps 的每一帧）都会注销并重新注册全局 `keydown` 监听器。
- **建议修复**：用 `useRef` 保存最新回调与 `disabled` 标志，给 `useEffect` 加上空依赖数组 `[]`，全生命周期只绑定一次 `window` 监听。

#### 问题 A3（中危 · React 状态错位 + 原地变更）：自动排程时段列表使用索引作 `key` 且原地 `sort`
- **位置**：`src/board/ScheduleButton.tsx:90, 105`
- **现象**：
  - 第 90 行 `next.sort(compareWindows)` 对数组做原地排序，且修改起止时间后会立即改变时段在数组中的顺序；
  - 第 105 行 `<div key={i} className="schedule-window">` 使用数组下标 `i` 作为 `key`。当某条时段因修改时间发生排序换位时，React 会把旧下标上的 `TimePicker` 内部 `Popover` / 焦点状态错误复用到另一条时段上。
- **建议修复**：
  - 改用 `[...next].sort(compareWindows)` 避免原地变更；
  - 为每条编辑中的时段赋予稳定局部标识（或使用组合键/内部 WeakMap 稳定 key），避免排序后状态错位。

#### 问题 A4（中危 · 运行时崩溃风险）：两处分类查找仍带非空断言 `!` 且缺少 `ErrorBoundary`
- **位置**：
  - `src/board/RecycleBin.tsx:46`：`const category = findCategory(categories, task.category)!`
  - `src/board/ScheduleButton.tsx:177`：`const ordered = rules.categories.map(id => findCategory(categories, id)!)`
- **现象**：虽然已经统一调用了 `findCategory`，但仍保留了非空断言 `!`。在任何数据异常、跨标签瞬态不一致或自定义规则扩展场景下，若返回 `undefined` 会直接抛出 `TypeError`；又因应用根节点无 React `ErrorBoundary`，会直接导致全页面白屏且无法打开设置导出备份。
- **建议修复**：
  - `RecycleBin.tsx` 改为 `findCategory(categories, task.category) ?? categories[0]`；
  - `ScheduleButton.tsx` 改为 `.map(id => findCategory(categories, id)).filter((c): c is CategoryOption => !!c)`；
  - 在 `src/main.tsx` 或 `App.tsx` 外层添加顶层 `ErrorBoundary`，并在兜底界面中提供「导出当前本地数据」逃生按钮。

#### 问题 A5（低中危 · 渲染性能）：设置弹窗在 Render 期间同步全量 JSON 序列化与 URI 编码
- **位置**：`src/settings/SettingsDialog.tsx:33`
- **现象**：每次渲染设置弹窗（包括切换主题、切换「优先显示未完成」开关、拖入备份文件）都会同步执行：
  ```tsx
  <a href={'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(stored, null, 2))} ...>
  ```
  当任务、推迟历史与回收站数据增长后，会造成每次交互都全量序列化并复制超大字符串到 DOM `href` 属性中。
- **建议修复**：改为普通 `<button>`，在 `onClick` 时按需创建 `Blob` + `URL.createObjectURL` 触发下载并在微任务/延时后 `revokeObjectURL`。

#### 问题 A6（低危 · 状态竞态）：完成退场动画定时器未清理且按对象引用过滤
- **位置**：`src/app/App.tsx`（`animateCompletion` 中的 `setFinishing` + `setTimeout(..., 420)`）
- **现象**：未记录 timer 并在卸载时清理，且使用 `items.filter(item => item !== task)` 按对象引用移除。如果在 420ms 内发生快速撤销或二次点击，容易残留过期项或触发非预期状态更新。
- **建议修复**：改为按 `task.id` 管理退场集合（`Set<string>`），并维护 `Map<string, number>` 在重复触发或卸载时清理定时器。

#### 问题 A7（低危 · 无障碍语义）：「推迟 / 取消」互斥切换使用 `checkbox` 冒充 `radio`
- **位置**：`src/tasks/Deferral.tsx:59-60`
- **现象**：两个互斥选项使用 `<input type="checkbox">` 配合 `checked={!cancel}` / `checked={cancel}`，屏幕阅读器会播报为复选框而非单选组。
- **建议修复**：改为 `<input type="radio" name="plan-change-kind">`（外层使用 `role="radiogroup"`），同时保留原有视觉样式。

#### 问题 A8（低危 · 表单反馈缺失）：编辑器预计用时非法时静默禁用保存按钮
- **位置**：`src/editor/taskDraft.ts:55-56`、`src/editor/Editor.tsx`
- **现象**：用户输入小数或超过 1440 的分钟数时，`validMinutes` 变为 `false` 直接禁用提交按钮，但界面上没有任何文字提示告知用户错误原因（而停止日期和无效日期都有 `role="alert"` 提示）。
- **建议修复**：在 `validateDraft` 返回 `invalidMinutes`，并在预计用时字段下方展示对应提示。

---

### B 类：按方案刻意延后的结构性债与工程缺口（中长期关注）

#### 问题 B1：`App.tsx` 编排层依然偏厚（445 行 / 20 个 `useState` / 扇出 33）
- **现状**：所有模态弹窗/浮层状态（`manager`、`draft`、`goalPanel`、`settings`、`binOpen`、`statistics`、`detail`、`editing`、`recording`、`deferring`、`notice`）及全部业务编排回调均集中在 `src/app/App.tsx` 中。拆分细粒度组件后，`App.tsx` 的 import 扇出由 26 升至 **33**。
- **影响**：后续每增加一个弹窗或顶层功能，仍需不断向 `App.tsx` 追加 `useState` 和 JSX 挂载分支。
- **演进建议**：
  - 将互斥的主弹窗状态收敛为联合类型 `activeModal`（例如 `{ kind: 'settings' } | { kind: 'statistics' } | { kind: 'bin' } | { kind: 'goals'; id?: string } | { kind: 'detail'; date: string } | ...`），既减少状态数量又从类型层面防止多弹窗非法叠加；
  - 将各弹窗的 JSX 渲染抽到独立的 `BoardModals.tsx`（或按需引入轻量 Context 消除多层 Prop Drilling）。

#### 问题 B2：CSS 仅完成文件归档，未解决全局级联、双轨制与碎裂断点
- **现状**：
  - 28 份 CSS（共 1,959 行）全部打入全局 `@layer board`，强依赖 `src/styles/index.css` 中 27 条 `@import` 的精确排列顺序；
  - 单张任务卡片样式仍横跨 `cards.css`、`card-marks.css`、`task-time.css`、`deferral.css`、`priority.css`、`themes.css` 6 个文件；
  - 全站保留 **31 种不同的 `@media` 条件**（21 个独立宽度像素值）和 **46 处 `:has()` 补丁**（如 `dialog:has(.statistics)`）；
  - 与 Tailwind CSS v4 + shadcn/ui 双轨并存，总 CSS 仍为 `125.83 kB`。
- **影响**：只要不做大规模视觉改版，当前结构比原先 858 行单文件已好维护很多；但一旦要做 UI 改版或新增响应式组件，仍容易踩中全局类名冲突和断点打架的坑。
- **演进建议**：
  - **轻量改善（推荐优先）**：为 `Dialog` 增加 `size?: 'sm' | 'md' | 'lg' | 'xl'` 与 `scrollable` props，逐步移除 `dialog:has(...)` 补丁；在 `src/styles/tokens.css` 抽离统一危险色、圆角、阴影和 `z-index` 层级变量；
  - **中长期路线**：若未来大改视觉，再决定向 CSS Modules 收敛或全面迁入 Tailwind + shadcn，避免长期双轨维护。

#### 问题 B3：拖拽热路径全树重渲染与首屏主包未拆包
- **现状**：
  - `useTaskDrag` 仍在 `App.tsx` 顶层运行，鼠标拖动每移动一帧都会触发整个 `App` 重渲染，并重复执行 `boardData()`（含 `project()`、`new Map`、`successors`、`stackPool`）与全看板 Diff；
  - `useJsonPreference`（`src/storage/preferences.ts:37`）每次渲染重复调用 `parseJson()` 未做 `useMemo` 缓存；
  - 全项目仅 `DatePanel` 一处 `React.lazy`，`Statistics`、`DayView`、`GoalPanel`、`CategorySettings`、`RecycleBin`、`BackupImport` 全部打入首屏主包（~494 kB，逼近 Vite 500 kB 警告线）。
- **演进建议**：
  - 对 `boardData(stored, ...)` 的核心派生结果（特别是 `projected`、`byId`、`nextById`、`pool`）及 `useJsonPreference` 的解析结果加上 `useMemo`，避免拖拽坐标更新触发领域数据重算；
  - 对非首屏弹窗和日视图实施 `React.lazy` + `Suspense` 懒加载，可将首屏 JS 轻松压降至 ~250–300 kB。

#### 问题 B4：工程化门禁与代码风格一致性仍有缺口
- **现状**：
  - 缺少 ESLint / Biome，导致代码风格与 Hooks 依赖问题（如问题 A2）无法在提交前自动拦截；
  - `src/editor/CategorySettings.tsx`（54 行分号）和 `src/components/Swatches.tsx`（4 行分号）仍与项目其余 60+ 个无分号单引号文件风格不一致；
  - 3 个选择器文件（`DatePanel.tsx`、`Picker.tsx`、`TimePicker.tsx`）使用 `@/` 路径别名，其余 54 个业务文件全部使用 `../` 相对路径；
  - `tsconfig.json` 的 `include` 仍只有 `["src"]`，编辑器对 `tests/` 的类型检查独立于主配置（目前依赖 `pnpm test` 的独立 `tsc` 命令覆盖）；
  - 未引入测试 runner（如 Vitest），新增测试文件需手动在 `tests/run.ts` 注册，容易漏跑。

#### 问题 B5：少量轻度重复保留（低优先级）
- 危险操作二次确认 UI 仍有 5 种分散写法（`GoalPanel`、`RepeatTasks`、`CategorySettings`、`RecycleBin`、`BackupImport`）；
- 分段切换器（`.view-switch` / `.schedule-tabs`）尚未抽公共组件；
- `shortDate` 在 `src/tasks/Deferral.tsx`（补零 `03/05`）和 `src/board/Statistics.tsx`（不补零 `3/5`）各自保留了一份局部定义（属有意保留显示差异，但可统一放入 `domain/date.ts` 命名为 `formatPaddedMonthDay` / `formatMonthDay`）。

---

## 4. 后续行动建议（按投入产出比排序）

| 优先级 | 建议批次 | 具体动作 | 预期收益 |
| :---: | :--- | :--- | :--- |
| **Step 1** | **先合并主干** | 人工抽测真机触控、六套主题和主要流程后，将 `refactor/frontend-foundation` 合并回 `main` | 锁定当前高质量的架构与 55 个测试基线，避免分支长期偏离 |
| **Step 2** | **小步缺陷收口（P1）** | 开一个独立 fix 分支一次性修复 **A1–A8**：跨标签失效 `goalId` 保护、`useBoardShortcuts` 依赖修复、`ScheduleButton` key 与不可变排序、移除两处 `!`、增加 `ErrorBoundary`、Blob 按需导出、Deferral 改 radio、预计用时错误提示 | 投入极小（约半天），直接消除全部已知隐性 Bug 与白屏风险 |
| **Step 3** | **门禁与性能补齐（P2）** | 引入 Biome（固化单引号/无分号 + `exhaustive-deps`）、统一 `@/` 或相对路径规范；给 `boardData` / `useJsonPreference` 加 `useMemo`，隔离拖拽重渲染；对 `Statistics` / `DayView` / `GoalPanel` / `BackupImport` 做 `React.lazy` | 主包显著瘦身、拖拽零冗余计算、防止新代码重新引入风格与 Hooks 缺陷 |
| **Step 4** | **按需推进结构与样式治理（P3）** | 仅在准备持续迭代新页面或视觉改版时进行：收拢 `App.tsx` 弹窗路由与 `BoardModals`、给 `Dialog` 增加 `size` prop 消灭 `:has()`、收敛样式 Token 与断点 | 避免过度工程化，把精力留在业务体验与未来的后端接入上 |
