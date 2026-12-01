import { useState } from 'react'
import { scenarioChecklist } from './data'
import CytoscapeView from './engines/CytoscapeView'
import G6View from './engines/G6View'
import ReactFlowView from './engines/ReactFlowView'

const engines = [
  { id: 'reactflow', label: 'React Flow + ELK', render: () => <ReactFlowView /> },
  { id: 'cytoscape', label: 'Cytoscape.js + fcose', render: () => <CytoscapeView /> },
  { id: 'g6', label: 'AntV G6 + combo', render: () => <G6View /> },
] as const

type EngineId = (typeof engines)[number]['id']

export default function App() {
  const [active, setActive] = useState<EngineId>('reactflow')
  const current = engines.find((engine) => engine.id === active) ?? engines[0]

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <strong>NovelMap · 图引擎验证原型</strong>
          <span>阶段 0 · 同一套测试数据，三种实现</span>
        </div>
        <div className="tabs" role="tablist">
          {engines.map((engine) => (
            <button
              key={engine.id}
              className="tab"
              role="tab"
              aria-selected={engine.id === active}
              onClick={() => setActive(engine.id)}
            >
              {engine.label}
            </button>
          ))}
        </div>
      </header>
      {current.render()}
      <footer className="scenario">
        {scenarioChecklist.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </footer>
    </div>
  )
}
