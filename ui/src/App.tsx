import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw, Settings as SettingsIcon } from 'lucide-react'

import BrowseView from './components/BrowseView'
import SaveWorkflow from './components/SaveWorkflow'
import SettingsView from './components/SettingsView'
import SetupPrompt from './components/SetupPrompt'
import WorkflowDetail from './components/WorkflowDetail'
import { useAppContext } from './contexts/AppContext'
import { DialogStackProvider } from './contexts/DialogStackContext'
import * as api from './api/workflowApi'

import './App.css'

export default function App() {
  const {
    currentView,
    selectedWorkflowId,
    showBrowse,
    showDetail,
    showSave,
    showSettings,
    loadWorkflow,
    triggerRefresh,
    hasChanges,
  } = useAppContext()

  const [configured, setConfigured] = useState<boolean | null>(null)
  const [refreshSpinning, setRefreshSpinning] = useState(false)

  // Track the last "real" tab (browse/save) so the indicator stays in place
  // while on the Settings view, instead of sliding back to Browse.
  const lastTabRef = useRef<'browse' | 'save'>(
    currentView === 'save' ? 'save' : 'browse',
  )
  if (currentView === 'browse' || currentView === 'detail') {
    lastTabRef.current = 'browse'
  } else if (currentView === 'save') {
    lastTabRef.current = 'save'
  }

  // When transitioning out of Settings, suppress the transform animation for
  // one paint so the indicator appears in place rather than sliding from
  // its previous position to the new tab.
  const prevViewRef = useRef(currentView)
  const skipIndicatorSlide =
    prevViewRef.current === 'settings' && currentView !== 'settings'
  useEffect(() => {
    prevViewRef.current = currentView
  }, [currentView])

  const handleRefreshClick = useCallback(() => {
    triggerRefresh()
    setRefreshSpinning(false)
    // Re-trigger animation on next frame so consecutive clicks still spin
    requestAnimationFrame(() => setRefreshSpinning(true))
  }, [triggerRefresh])

  const refreshSettings = useCallback(() => {
    return api
      .getSettings()
      .then((s) => {
        setConfigured(s.configured)
      })
      .catch(() => setConfigured(false))
  }, [])

  // Check if configured on mount
  useEffect(() => {
    void refreshSettings()
  }, [refreshSettings])

  // Re-read settings on window focus so changes from the settings panel are picked up
  useEffect(() => {
    const onFocus = () => void refreshSettings()
    const onSettingsChanged = () => void refreshSettings()
    window.addEventListener('focus', onFocus)
    window.addEventListener('workflow-browser:settings-changed', onSettingsChanged)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('workflow-browser:settings-changed', onSettingsChanged)
    }
  }, [refreshSettings])

  const handleConfigured = useCallback(() => {
    void refreshSettings()
  }, [refreshSettings])

  return (
    <DialogStackProvider>
      <div className="wb-inline">
        <div className="wb-header">
          <div className="wb-brand">
            <span className="wb-brand-name">Workflow Browser <span className="wb-brand-ver">v{__APP_VERSION__}</span></span>
            <span className="wb-brand-meta">by <a href={__APP_AUTHOR_URL__} target="_blank" rel="noopener noreferrer" className="wb-brand-link">{__APP_AUTHOR_NAME__}</a></span>
          </div>
          <div className="wb-tabs">
            <div
              className={`wb-tab-indicator wb-tab-indicator-${lastTabRef.current}${skipIndicatorSlide ? ' wb-no-slide' : ''}`}
              style={{
                transform:
                  lastTabRef.current === 'save' ? 'translateX(100%)' : 'translateX(0)',
                opacity: currentView === 'settings' ? 0 : 1,
              }}
            />
            <button
              className={`wb-tab${currentView === 'browse' || currentView === 'detail' ? ' active' : ''}`}
              onClick={showBrowse}
            >
              Browser
            </button>
            <button
              className={`wb-tab${currentView === 'save' ? ' active' : ''}`}
              onClick={showSave}
            >
              Save
            </button>
          </div>
          <button
            className={`wb-btn wb-icon-btn wb-refresh-btn${hasChanges ? ' wb-has-changes' : ''}${refreshSpinning ? ' wb-spinning' : ''}`}
            title={
              currentView === 'save'
                ? 'Reset form to current workflow'
                : hasChanges
                  ? 'New changes detected — click to refresh'
                  : 'Refresh list'
            }
            onClick={handleRefreshClick}
            onAnimationEnd={(e) => {
              if (e.animationName === 'wb-refresh-rotate') setRefreshSpinning(false)
            }}
          >
            <RefreshCw size={16} />
          </button>
          <button
            className={`wb-btn wb-icon-btn${currentView === 'settings' ? ' active' : ''}`}
            title="Settings"
            onClick={showSettings}
          >
            <SettingsIcon size={16} />
          </button>
        </div>
        <div className="wb-body">
          {configured === null ? (
            <div className="wb-loading">Loading...</div>
          ) : currentView === 'settings' ? (
            <SettingsView />
          ) : !configured ? (
            <SetupPrompt onConfigured={handleConfigured} />
          ) : currentView === 'detail' && selectedWorkflowId != null ? (
            <WorkflowDetail
              workflowId={selectedWorkflowId}
              onBack={showBrowse}
              onLoadWorkflow={loadWorkflow}
            />
          ) : currentView === 'save' ? (
            <SaveWorkflow onSaved={showBrowse} />
          ) : (
            <BrowseView
              onSelectWorkflow={showDetail}
              onLoadWorkflow={loadWorkflow}
            />
          )}
        </div>
      </div>
    </DialogStackProvider>
  )
}
