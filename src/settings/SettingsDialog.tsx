import { BackupExport } from './BackupExport'
import { BackupImport } from './BackupImport'
import { BoardSwitch } from '../components/BoardSwitch'
import { Dialog } from '../components/Dialog'
import type { Planner } from '../domain/model'
import type { useTaskOrder } from '../storage/preferences'
import { ThemePicker, type useTheme } from './Theme'

type Props = {
  appearance: ReturnType<typeof useTheme>
  order: ReturnType<typeof useTaskOrder>
  stored: Planner
  unreadable: boolean
  today: string
  restore: (data: Planner) => boolean
  clearExamples?: () => void
  close: () => void
}

export function SettingsDialog({ appearance, order, stored, unreadable, today, restore, clearExamples, close }: Props) {
  return <Dialog className="settings-dialog" title="看板设置" close={close}>
    <div className="settings-body">
      <ThemePicker {...appearance} />
      <BoardSwitch checked={order.pendingFirst} label="优先显示未完成" toggle={order.toggle}>
        <span><strong>优先显示未完成</strong><small>每天的已完成任务自动排到下方，关闭后恢复手动顺序。</small></span>
        <i aria-hidden="true" />
      </BoardSwitch>
      {order.unsaved && <p role="alert">浏览器未能保存排序偏好，本次页面仍可使用。</p>}
      <div className="options">
        <h3>本地数据</h3>
        <p>数据保存在当前浏览器。导出的备份包含回收站中的任务，导入前建议先备份。</p>
      </div>
      <BackupImport restore={restore} />
      <div className="options">
        <BackupExport stored={stored} today={today} />
        {unreadable && <BackupExport today={today} recovery />}
        {clearExamples && <button onClick={clearExamples}>清除示例数据</button>}
        <h3>快捷操作</h3><p>拖动任务可以排序、改期或放回任务池，也可以直接拖到小日历。拖到顶部任一目标上即可关联，任务日期保持不变。</p>
        <p>日视图里，把任务拖到时间轴安排开始时间，拉伸底边调整用时。点空白处或拖出一段时间可新建任务。触屏先长按半秒。</p>
        <p>打开未完成任务，点「计划有变」可提前推迟或取消，并记录原因。点灰色卡片删除取消记录即可恢复。</p>
        <p>拖动未过期的任务只调整日期。过期后改到今天、未来或任务池，会新增推迟记录。删除最新安排可恢复上一步。</p>
        <p>长按完成圆圈或聚焦后按 Shift + Enter，记录实际时间。已完成的任务也能点击分类旁的秒表补记。</p>
        <p className="mobile">长按卡片分类或任务池的六点手柄约半秒，看到卡片浮起后再拖动。拖到左上角可放回任务池。直接滑动卡片可以滚动看板。</p>
        <p>N 新建任务　 T 回到今天　 ⌘ / Ctrl + Z 撤销</p>
      </div>
    </div>
  </Dialog>
}
