import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // 三个引擎互相独立，分开统计体积
        manualChunks(id) {
          if (id.includes('@xyflow') || id.includes('reactflow')) return 'xyflow'
          if (id.includes('cytoscape')) return 'cytoscape'
          if (id.includes('@antv') || id.includes('d3')) return 'g6'
          if (id.includes('elkjs')) return 'elk'
        },
      },
    },
  },
})
