import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

// 原型关闭 StrictMode：React 19 的 StrictMode 会双挂载组件，
// 三个画布库（React Flow / Cytoscape / G6）都会各自初始化两次，
// 首个实例销毁后仍可能有未完成的异步 render，导致画布叠加或报错。
// 正式项目需要按各库的销毁语义处理，而不是简单关闭 StrictMode。
createRoot(document.getElementById('root')!).render(<App />)
