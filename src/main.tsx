import ReactDOM from 'react-dom/client'
import './main.css'
import App from './App'
import { registerRijiMcpTools } from './services/mcpTools'

const rootEl = document.getElementById('root')
if (!rootEl) {
  throw new Error('Root element #root not found')
}

registerRijiMcpTools()
ReactDOM.createRoot(rootEl).render(<App />)
