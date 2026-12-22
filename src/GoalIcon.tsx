import { useEffect, useRef, useState } from 'react'
import { Check, Search, Target, X } from 'lucide-react'
import { Swatches } from './CategorySettings'
import type { GoalIcon } from './goals'

const sections = {
  常用: '🎯目标 ⭐星星 🔥坚持 🏆奖杯 🚀出发 💡灵感 📚阅读 💪力量 💰存钱 🌱成长 ❤️爱好 ✅完成 🏠家园 🎁奖励 🌈彩虹',
  运动: '🏃跑步 🏊游泳 🚴骑行 🏋️举重 🧘瑜伽 🏸羽毛球 🏀篮球 ⚽足球 🎾网球 🏓乒乓球 🥊拳击 🥾徒步 ⛷️滑雪 🧗攀岩 🥇金牌',
  学习: '📖读书 ✍️写作 🎓毕业 📝笔记 📐数学 🌏语言 🎧听力 🧠思考 🔬科学 🧪实验 💻编程 📕课本 📓日记 ✏️练习 🏫学校',
  工作: '💼项目 📊报表 📈增长 💵收入 🧑‍💻开发 🎨设计 ✨创意 📋清单 📅计划 ⏰时间 🗂️整理 🔧工具 🎤演讲 🤝合作 🏢公司',
  生活: '🥗饮食 💧喝水 🛌睡眠 ☕咖啡 🥑健康 🍎水果 🍳做饭 🛒购物 🪴养花 🧹清洁 🐶小狗 🐱小猫 🐰兔子 ☀️早起 🌙早睡',
  娱乐: '🎮游戏 🎬电影 🎵音乐 📷摄影 🎸吉他 🎹钢琴 🎤唱歌 🎭演出 🎲桌游 🧩拼图 🎪游玩 🎻小提琴 🎧播客 🖌️画画 🎳保龄球',
  旅行: '✈️飞机 🚗自驾 🚆火车 🗺️地图 🧳行李 ⛺露营 🏝️海岛 ⛰️爬山 🌊海浪 🚢轮船 🌅日出 🌲森林 🏖️沙滩 🏰城堡 🗼城市',
}
const tabs = Object.keys(sections) as (keyof typeof sections)[]
const choices = tabs.flatMap(tab => sections[tab].split(' ').map(pair => {
  const name = pair.match(/[一-龥]+$/)![0]
  return { tab, name, emoji: pair.slice(0, -name.length) }
}))

// Accept one emoji, including flags, skin tones and joined sequences.
const emojiPattern = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u

export function GoalSymbol({ icon, complete }: { icon?: GoalIcon; complete?: boolean }) {
  const symbol = icon?.emoji || (complete ? <Check /> : <Target />)
  return icon ? <span aria-hidden="true" className={'goal-symbol ' + icon.tone}>{symbol}</span> : symbol
}

type IconProps = {
  value?: GoalIcon
  complete?: boolean
  title: string
  change: (icon?: GoalIcon) => void
}

export function IconButton({ title, complete, value, change }: IconProps) {
  const [anchor, setAnchor] = useState<HTMLButtonElement>()
  return <>
    <button type="button" className="goal-icon" title="更换目标图标" aria-label={'更换图标 ' + title}
      aria-haspopup="dialog" aria-expanded={!!anchor} onClick={e => setAnchor(e.currentTarget)}>
      <GoalSymbol icon={value} complete={complete} />
    </button>
    {anchor && <Picker anchor={anchor} value={value} title={title} complete={complete} close={() => setAnchor(undefined)}
      change={icon => { change(icon); setAnchor(undefined) }} />}
  </>
}

function Picker({ anchor, value, complete, title, change, close }: IconProps & { anchor: HTMLElement; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(value)
  const [section, setSection] = useState(choices.find(item => item.emoji === value?.emoji)?.tab ?? tabs[0])
  const [query, setQuery] = useState('')
  const term = query.trim()
  const custom = emojiPattern.test(term)
  const options = custom ? [{ name: '使用表情', emoji: term }] : choices.filter(item =>
    term ? (item.tab + item.name).includes(term) : item.tab === section)
  const tone = draft?.tone ?? 'health'
  const preview = custom ? { tone, emoji: term } : draft

  useEffect(() => {
    const dialog = ref.current!
    // The native top layer keeps the picker outside the scrollable goal list.
    function position() {
      const box = anchor.getBoundingClientRect()
      const viewport = window.visualViewport
      const w = viewport?.width ?? window.innerWidth
      const h = viewport?.height ?? window.innerHeight
      dialog.style.maxHeight = Math.max(0, h - 20) + 'px'
      const { width, height } = dialog.getBoundingClientRect()
      const beside = box.right + 10 + width <= w - 10
      const x = beside ? box.right + 10 : box.left
      const below = h - box.bottom > box.top
      const y = beside ? box.top - 12 : below ? box.bottom + 8 : box.top - height - 8
      dialog.style.left = Math.max(10, Math.min(x, w - width - 10)) + 'px'
      dialog.style.top = (viewport?.offsetTop ?? 0) + Math.max(10, Math.min(y, h - height - 10)) + 'px'
    }
    dialog.showModal()
    position()
    window.addEventListener('resize', position)
    window.visualViewport?.addEventListener('resize', position)
    return () => {
      window.removeEventListener('resize', position)
      window.visualViewport?.removeEventListener('resize', position)
      dialog.close()
    }
  }, [anchor])

  return <dialog ref={ref} className="icon-picker" aria-label="选择目标图标"
    onCancel={e => { e.stopPropagation(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div>
      <div className="picker-title">
        <span className="goal-icon"><GoalSymbol icon={preview} complete={complete} /></span>
        <strong>{title || '目标图标'}</strong>
        <button type="button" className="icon" onClick={close} aria-label="取消更换图标"><X /></button>
      </div>
      <Swatches tone={tone} change={tone => setDraft({ ...draft, tone })} />
      <label className="picker-search"><Search />
        <input type="search" value={query} aria-label="搜索或粘贴 Emoji" placeholder="搜索关键词或粘贴 Emoji"
          onChange={e => setQuery(e.target.value)} onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (!e.nativeEvent.isComposing && options.length === 1) {
                setDraft({ tone, emoji: options[0].emoji })
                setQuery('')
              }
            }
          }} />
      </label>
      <div className="picker-body">
        <div className="picker-tabs">{tabs.map(tab => <button key={tab} type="button" aria-pressed={!term && section === tab}
          onClick={() => { setQuery(''); setSection(tab) }}>{tab}</button>)}</div>
        <div className="picker-grid" key={section + term}>
          {options.map(({ name, emoji }) => <button type="button" key={name} aria-label={name} title={name}
            aria-pressed={draft?.emoji === emoji} onClick={() => { setDraft({ tone, emoji }); if (custom) setQuery('') }}>
            <span>{emoji}</span>{name}</button>)}
          {!options.length && <p>没有找到匹配的表情，试试粘贴一个 Emoji</p>}
        </div>
      </div>
      <div className="picker-actions">
        <button type="button" className="quiet" onClick={() => { setDraft(undefined); setQuery('') }}>恢复默认</button>
        <button type="button" className="primary" onClick={() => change(preview)}><Check />完成</button>
      </div>
    </div>
  </dialog>
}
