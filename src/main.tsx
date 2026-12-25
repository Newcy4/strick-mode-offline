import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { BoardErrorBoundary } from './app/BoardErrorBoundary'
import './styles/index.css'

createRoot(document.getElementById('root')!).render(
  <BoardErrorBoundary><App /></BoardErrorBoundary>,
)
