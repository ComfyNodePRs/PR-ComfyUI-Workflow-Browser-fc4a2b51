import { createContext, useCallback, useContext, useRef, useState } from 'react'

import type { AppView, ViewMode, Workflow } from '../types'

interface AppContextType {
  /* View routing */
  currentView: AppView
  selectedWorkflowId: number | null
  showBrowse: () => void
  showDetail: (id: number) => void
  showSave: () => void
  showSettings: () => void

  /* View mode */
  viewMode: ViewMode
  setViewMode: (mode: ViewMode) => void

  /* Workflow loading */
  loadWorkflow: (wf: Workflow) => void

  /* Refresh */
  registerRefresh: (fn: (() => void) | null, hasChanges: boolean) => void
  triggerRefresh: () => void
  hasChanges: boolean

  /* Filters (persisted across tab switches) */
  categoryFilters: string[]
  setCategoryFilters: (f: string[]) => void
  updatedByFilters: string[]
  setUpdatedByFilters: (f: string[]) => void
  tagFilters: string[]
  setTagFilters: (f: string[]) => void
  activeFilterCount: number
  clearAllFilters: () => void
}

const AppContext = createContext<AppContextType>(null!)

export function useAppContext() {
  return useContext(AppContext)
}

interface AppProviderProps {
  children: React.ReactNode
}

export function AppProvider({ children }: AppProviderProps) {
  const [currentView, setCurrentView] = useState<AppView>('browse')
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<number | null>(
    null,
  )
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [hasChanges, setHasChanges] = useState(false)
  const refreshRef = useRef<(() => void) | null>(null)
  const [categoryFilters, setCategoryFilters] = useState<string[]>([])
  const [updatedByFilters, setUpdatedByFilters] = useState<string[]>([])
  const [tagFilters, setTagFilters] = useState<string[]>([])

  const activeFilterCount =
    (categoryFilters.length > 0 ? 1 : 0) +
    (updatedByFilters.length > 0 ? 1 : 0) +
    (tagFilters.length > 0 ? 1 : 0)

  const clearAllFilters = useCallback(() => {
    setCategoryFilters([])
    setUpdatedByFilters([])
    setTagFilters([])
  }, [])

  const registerRefresh = useCallback(
    (fn: (() => void) | null, changes: boolean) => {
      refreshRef.current = fn
      setHasChanges(changes)
    },
    [],
  )

  const triggerRefresh = useCallback(() => {
    refreshRef.current?.()
  }, [])

  const showBrowse = useCallback(() => {
    setCurrentView('browse')
    setSelectedWorkflowId(null)
  }, [])

  const showDetail = useCallback((id: number) => {
    setSelectedWorkflowId(id)
    setCurrentView('detail')
  }, [])

  const showSave = useCallback(() => {
    setCurrentView('save')
  }, [])

  const showSettings = useCallback(() => {
    setCurrentView('settings')
  }, [])

  const loadWorkflow = useCallback(
    async (wf: Workflow) => {
      try {
        let data = wf.workflow_json
        if (typeof data === 'string') data = JSON.parse(data)
        const app = (window as any).app
        const wfName =
          wf.name || wf.filename?.replace(/\.json$/i, '') || ''
        await app.loadGraphData(data, true, true, wfName || null)
        showBrowse()
      } catch (e: any) {
        console.error('[Workflow Browser] Failed to load workflow:', e)
      }
    },
    [showBrowse],
  )

  return (
    <AppContext.Provider
      value={{
        currentView,
        selectedWorkflowId,
        showBrowse,
        showDetail,
        showSave,
        showSettings,
        viewMode,
        setViewMode,
        loadWorkflow,
        registerRefresh,
        triggerRefresh,
        hasChanges,
        categoryFilters,
        setCategoryFilters,
        updatedByFilters,
        setUpdatedByFilters,
        tagFilters,
        setTagFilters,
        activeFilterCount,
        clearAllFilters,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export { AppContext }
