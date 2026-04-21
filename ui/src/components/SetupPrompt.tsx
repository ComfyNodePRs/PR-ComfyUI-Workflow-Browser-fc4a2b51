import { useState } from 'react'
import { FolderOpen, FolderSearch, Loader2 } from 'lucide-react'

import * as api from '../api/workflowApi'

import './SetupPrompt.css'

interface SetupPromptProps {
  onConfigured: () => void
}

export default function SetupPrompt({ onConfigured }: SetupPromptProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleBrowse = async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await api.browseFolder()
      if (result.path) {
        await api.updateSettings({ workflow_folder: result.path })
        await api.scanFolder()
        onConfigured()
      }
    } catch (err: any) {
      setError(err?.message ?? 'Failed to set folder')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="wb-setup">
      <FolderSearch size={48} strokeWidth={1.5} />
      <h2>Workflow Folder Not Set</h2>
      <p>
        Select a folder where shared workflows are stored.
        <br />
        The folder will be scanned for existing .json workflow files.
      </p>
      {error && <p className="wb-setup-error">{error}</p>}
      <button
        className="wb-btn wb-btn-primary wb-setup-btn"
        onClick={() => void handleBrowse()}
        disabled={loading}
      >
        {loading ? (
          <Loader2 size={16} className="wb-spin" />
        ) : (
          <FolderOpen size={16} />
        )}
        {loading ? 'Selecting…' : 'Browse Folder'}
      </button>
    </div>
  )
}
