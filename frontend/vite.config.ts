import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // Include Neo4j NVL dependencies and their CommonJS deps for proper pre-bundling
    include: [
      '@neo4j-nvl/base',
      '@neo4j-nvl/react',
      '@neo4j-nvl/interaction-handlers',
      '@neo4j-nvl/layout-workers',
      'cytoscape',
      'cytoscape-cose-bilkent',
      'bin-pack',
      'dagre',
    ],
  },
  build: {
    commonjsOptions: {
      // Handle CommonJS modules properly
      include: [/cytoscape/, /node_modules/],
      transformMixedEsModules: true,
    },
  },
})
