import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import './pos-ui.css'
import { installInputFocusBehavior } from './components/common/inputFocusBehavior'

installInputFocusBehavior()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
