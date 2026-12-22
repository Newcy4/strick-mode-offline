import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'

const themes = {
  forest: '松林绿',
  ink: '纸墨黑白',
  sunshine: '向日黄',
  ocean: '海湾蓝',
  iris: '鸢尾紫',
  rose: '蔷薇粉',
}
type Theme = keyof typeof themes
const key = 'strick-mode.theme'

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(key)
    if (saved && Object.hasOwn(themes, saved)) return saved as Theme
  } catch { /* Keep the default when browser storage is unavailable. */ }
  return 'forest'
}

export function useTheme() {
  const [theme, setTheme] = useState(readTheme)
  const [unsaved, setUnsaved] = useState(false)
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return
      setTheme(readTheme())
      setUnsaved(false)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function choose(next: Theme) {
    setTheme(next)
    try {
      localStorage.setItem(key, next)
      setUnsaved(false)
    } catch { setUnsaved(true) }
  }
  return { theme, choose, unsaved }
}

export function ThemePicker({ theme, choose, unsaved }: ReturnType<typeof useTheme>) {
  return <section className="theme-picker" aria-label="主题色">
    <h3>主题色</h3>
    <div className="theme-options">
      {(Object.keys(themes) as Theme[]).map(id =>
        <button key={id} data-theme={id} aria-pressed={id === theme} onClick={() => choose(id)}>
          <span className="theme-preview" aria-hidden="true"><i /><i /><i /></span>
          <span>{themes[id]}{id === theme && <Check />}</span>
        </button>)}
    </div>
    {unsaved && <p role="alert">浏览器未能保存主题，本次页面仍可使用。</p>}
  </section>
}
