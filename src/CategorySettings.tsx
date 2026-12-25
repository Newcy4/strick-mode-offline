import { useState } from "react";
import { Check, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { categoryOptions, findCategory, type CategoryOption } from "./categories";
import { useDrag } from "./drag";
import { Dialog } from "./Dialog";
import { tones, type Category, type CustomCategory, type Planner, type Tone } from "./domain/model";
import { limits } from "./domain/limits";

export function Swatches({
  tone,
  change,
}: {
  tone: Tone;
  change: (tone: Tone) => void;
}) {
  return (
    <div className="swatches">
      {(Object.keys(tones) as Tone[]).map((t) => (
        <button
          type="button"
          key={t}
          className={t}
          aria-pressed={t === tone}
          title={tones[t]}
          aria-label={tones[t]}
          onClick={() => change(t)}
        />
      ))}
    </div>
  );
}

type Props = {
  mode: "create" | "manage";
  data: Planner;
  selected: Category;
  close: () => void;
  reorder: (order: Category[]) => void;
  save: (next: Planner, selected: Category) => void;
};

function CategorySort({ categories, reorder }: {
  categories: CategoryOption[];
  reorder: Props["reorder"];
}) {
  function move(item: CategoryOption, index: number) {
    if (index < 0 || index >= categories.length || categories[index].id === item.id) return;
    const ids = categories.map((c) => c.id).filter((id) => id !== item.id);
    ids.splice(index, 0, item.id);
    reorder(ids);
  }
  const { drag, start } = useDrag<CategoryOption>((item, { before }) => {
    const rest = categories.filter((c) => c.id !== item.id);
    move(item, before ? rest.findIndex((c) => c.id === before) : rest.length);
  });
  return <>
    <p className="sort-hint">拖动左侧手柄，同步调整看板和任务编辑器中的分类顺序。</p>
    <div className="category-list category-sort" data-zone="categories" data-date="" data-scroll
      data-end={drag?.target && !drag.target.before || undefined}>
      {categories.map((c, index) => (
        <div key={c.id} data-sort-id={c.id}
          className={[c.tone, drag?.task.id === c.id && "source", drag?.target?.before === c.id && "insert-before"].filter(Boolean).join(" ")}>
          <button className="sort-handle" aria-label={"移动分类 " + c.label}
            onPointerDown={(e) => start(e, c)} onKeyDown={(e) => {
              if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
              e.preventDefault();
              move(c, index + (e.key === "ArrowUp" ? -1 : 1));
            }}><GripVertical /></button>
          <i />{c.label}
          {!c.id.startsWith("custom-") && <small>预设</small>}
        </div>
      ))}
    </div>
    {drag && <div className={"ghost " + drag.task.tone} style={{ left: drag.x, top: drag.y }}>{drag.task.label}</div>}
  </>;
}

export function CategorySettings({ mode, data, selected, close, save, reorder }: Props) {
  const custom = data.customCategories ?? [];
  const [action, setAction] = useState<"create" | "manage" | "edit" | "delete">(
    mode,
  );
  const [id, setId] = useState<CustomCategory["id"]>();
  const current = custom.find((c) => c.id === id);
  const [name, setName] = useState("");
  const [tone, setTone] = useState<Tone>("teal");
  const [destination, setDestination] = useState("");
  const categories = categoryOptions(data);
  const options = categories.filter((c) => c.id !== current?.id);
  const [sorting, setSorting] = useState(false);
  const label = name.trim();
  const duplicate =
    label === "全部" ||
    options.some((c) => c.label.toLowerCase() === label.toLowerCase());

  function open(
    action: "create" | "edit" | "delete",
    category?: CustomCategory,
  ) {
    setAction(action);
    setId(category?.id);
    setName(category?.label ?? "");
    setTone(category?.tone ?? "teal");
    setDestination("");
  }
  const back = () => setAction("manage");
  if (action === "manage" || (action !== "create" && !current)) {
    return (
      <Dialog title={sorting ? "分类排序" : "管理自定义分类"} close={close}
        action={<button className="sort-toggle" aria-pressed={sorting} onClick={() => setSorting(!sorting)}>
          {sorting ? <Check /> : <GripVertical />}{sorting ? "完成排序" : "排序"}
        </button>}>
        {sorting ? <CategorySort categories={categories} reorder={reorder} /> : <>
          <div className="category-list">
            {categories.filter((c): c is CustomCategory => c.id.startsWith("custom-")).map((c) => (
              <div key={c.id} className={c.tone}>
                <button
                  aria-label={"编辑分类 " + c.label}
                  onClick={() => open("edit", c)}
                >
                  <i />
                  {c.label}
                  <Pencil />
                </button>
                <button
                  className="icon danger"
                  aria-label={"删除分类 " + c.label}
                  title="删除分类"
                  onClick={() => open("delete", c)}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            {!custom.length && <p className="empty">还没有自定义分类</p>}
          </div>
          <button className="category-add" onClick={() => open("create")}>
            <Plus />
            新建分类
          </button>
        </>}
      </Dialog>
    );
  }

  if (action === "delete" && current) {
    const used =
      data.tasks.some((t) => t.category === current.id) ||
      data.trash?.some((item) => item.task.category === current.id) ||
      data.rules.some((r) => r.template.category === current.id);
    const target = findCategory(options, destination);
    function remove(category: CustomCategory) {
      if (used && !target) return;
      const next = target?.id ?? "work";
      save(
        {
          ...data,
          categoryOrder: options.map((option) => option.id),
          customCategories: custom.filter((c) => c.id !== category.id),
          tasks: data.tasks.map((t) =>
            t.category === category.id ? { ...t, category: next } : t,
          ),
          trash: data.trash?.map((item) =>
            item.task.category === category.id ? { ...item, task: { ...item.task, category: next } } : item,
          ),
          rules: data.rules.map((r) =>
            r.template.category === category.id
              ? { ...r, template: { ...r.template, category: next } }
              : r,
          ),
        },
        selected === category.id ? next : selected,
      );
    }
    return (
      <Dialog title="删除分类" close={close}>
        <p>确定删除「{current.label}」吗？</p>
        {used && (
          <>
            <p className="goal-hint">
              相关任务和重复规则会保留，请为它们选择新分类。
            </p>
            <select
              className="category-destination"
              aria-label="转移到分类"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            >
              <option value="">选择要转移到的分类</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </>
        )}
        <footer>
          <button className="quiet" onClick={back}>
            取消
          </button>
          <button
            className="primary delete-category"
            disabled={used && !target}
            onClick={() => remove(current)}
          >
            {used ? "转移并删除" : "确认删除"}
          </button>
        </footer>
      </Dialog>
    );
  }

  return (
    <Dialog title={current ? "编辑分类" : "自定义分类"} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!label || duplicate) return;
          if (current) {
            save(
              {
                ...data,
                customCategories: custom.map((c) =>
                  c.id === current.id ? { ...c, tone, label } : c,
                ),
              },
              selected,
            );
          } else {
            const created: CustomCategory = {
              id: `custom-${crypto.randomUUID()}`,
              tone,
              label,
            };
            save(
              { ...data, customCategories: [...custom, created] },
              created.id,
            );
          }
        }}
      >
        <input
          className="task-input"
          autoFocus
          placeholder="输入分类名称"
          aria-label="分类名称"
          required
          maxLength={limits.categoryName}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Swatches tone={tone} change={setTone} />
        <p className="goal-hint" aria-live="polite">
          {duplicate
            ? "已有同名分类"
            : current
              ? "分类名称和颜色会同步更新。"
              : "创建后自动选中，可在其他任务中使用。"}
        </p>
        <footer>
          <button
            type="button"
            className="quiet"
            onClick={mode === "manage" ? back : close}
          >
            取消
          </button>
          <button className="primary" disabled={!label || duplicate}>
            {current ? (
              <>
                <Check />
                保存分类
              </>
            ) : (
              <>
                <Plus />
                创建并选中
              </>
            )}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
