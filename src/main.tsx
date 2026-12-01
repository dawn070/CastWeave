import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from '@/app/App'
import { startPersistence } from '@/database/autosave'

import './index.css'

/**
 * 先读取本地数据再挂载界面：避免先渲染示例数据、再被恢复的数据替换造成闪动。
 * 存储不可用时 startPersistence 内部会提示并继续，界面照常以示例数据启动。
 */
async function bootstrap() {
  await startPersistence()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void bootstrap()
