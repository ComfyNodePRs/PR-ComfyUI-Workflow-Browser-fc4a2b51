import { ComfyApp } from '@comfyorg/comfyui-frontend-types'
import React, { Suspense } from 'react'
import ReactDOM from 'react-dom/client'

import { AppProvider } from './contexts/AppContext'

import './index.css'

declare global {
  interface Window {
    app?: ComfyApp
  }
}

const App = React.lazy(() => import('./App'))

function waitForInit(): Promise<void> {
  return new Promise((resolve) => {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', checkApp)
    } else {
      checkApp()
    }

    function checkApp() {
      if (window.app) {
        resolve()
      } else {
        const interval = setInterval(() => {
          if (window.app) {
            clearInterval(interval)
            resolve()
          }
        }, 50)

        setTimeout(() => {
          clearInterval(interval)
          console.error('[Workflow Browser] Timeout waiting for app')
          resolve()
        }, 5000)
      }
    }
  })
}

function renderApp(container: HTMLElement) {
  const root = ReactDOM.createRoot(container)
  root.render(
    <React.StrictMode>
      <Suspense fallback={<div className="wb-loading">Loading...</div>}>
        <AppProvider>
          <App />
        </AppProvider>
      </Suspense>
    </React.StrictMode>,
  )
}

async function initializeExtension(): Promise<void> {
  try {
    await waitForInit()

    if (!window.app) {
      console.error('[Workflow Browser] ComfyUI app not available')
      return
    }

    // --- Sidebar Tab ---
    window.app.extensionManager.registerSidebarTab({
      id: 'workflow-browser',
      icon: 'pi pi-folder-open',
      title: 'Browser',
      tooltip: 'Browse and manage shared workflows',
      type: 'custom' as const,
      render: (element: HTMLElement) => {
        const container = document.createElement('div')
        container.id = 'comfyui-workflow-browser-root'
        container.style.height = '100%'
        element.appendChild(container)
        renderApp(container)
      },
    })

    console.log('[Workflow Browser] Extension registered.')
  } catch (err) {
    console.error('[Workflow Browser] Failed to initialize:', err)
  }
}

void initializeExtension()
