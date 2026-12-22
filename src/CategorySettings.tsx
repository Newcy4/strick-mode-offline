import { useState } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import {
  categoryOptions,
  tones,
  type Category,
  type CustomCategory,
  type Tone,
} from "./categories";
import type { Planner } from "./goals";
import { Dialog } from "./Dialog";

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
  save: (next: Planner, selected: Category) => void;
};

export function CategorySettings({ mode, data, selected, close, save }: Props) {
  const custom = data.customCategories ?? [];
  const [action, setAction] = useState<"create" | "manage" | "edit" | "delete">(
    mode,
  );
  const [id, setId] = useState<CustomCategory["id"]>();
  const current = custom.find((c) => c.id === id);
  const [name, setName] = useState("");
  const [tone, setTone] = useState<Tone>("teal");
  const [destination, setDestination] = useState("");
  const options = categoryOptions(custom).filter((c) => c.id !== current?.id);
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
      <Dialog title="管理自定义分类" close={close}>
        <div className="category-list">
          {custom.map((c) => (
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
      </Dialog>
    );
  }

  if (action === "delete" && current) {
    const used =
      data.tasks.some((t) => t.category === current.id) ||
      data.rules.some((r) => r.template.category === current.id);
    const target = options.find((c) => c.id === destination);
    function remove(category: CustomCategory) {
      if (used && !target) return;
      const next = target?.id ?? "work";
      save(
        {
          ...data,
          customCategories: custom.filter((c) => c.id !== category.id),
          tasks: data.tasks.map((t) =>
            t.category === category.id ? { ...t, category: next } : t,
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
          maxLength={8}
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
