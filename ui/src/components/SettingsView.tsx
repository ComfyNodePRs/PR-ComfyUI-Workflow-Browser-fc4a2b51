import { useEffect, useState } from 'react'
import { Check, FolderOpen, Loader2 } from 'lucide-react'

import * as api from '../api/workflowApi'

import './SettingsView.css'

type FieldStatus = 'idle' | 'loading' | 'saved'

function StatusSlot({ status }: { status: FieldStatus }) {
  return (
    <span
      className={`wb-settings-status${status !== 'idle' ? ' visible' : ''}`}
      aria-hidden={status === 'idle'}
    >
      {status === 'loading' ? (
        <Loader2 size={14} className="wb-spin" />
      ) : status === 'saved' ? (
        <Check size={14} />
      ) : null}
    </span>
  )
}

export default function SettingsView() {
  const [folderPath, setFolderPath] = useState<string>('')
  const [defaultAuthor, setDefaultAuthor] = useState<string>('')
  const [folderLocked, setFolderLocked] = useState(false)
  const [authorLocked, setAuthorLocked] = useState(false)
  const [folderStatus, setFolderStatus] = useState<FieldStatus>('idle')
  const [authorStatus, setAuthorStatus] = useState<FieldStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .getSettings()
      .then((s) => {
        setFolderPath(s.workflow_folder || '')
        setDefaultAuthor(s.default_author || '')
        setFolderLocked(!!s.folder_locked)
        setAuthorLocked(!!s.author_locked)
      })
      .catch((e) => setError(e?.message ?? 'Failed to load settings'))
  }, [])

  const flashSaved = (setter: (s: FieldStatus) => void) => {
    setter('saved')
    setTimeout(() => setter('idle'), 1200)
  }

  const persistFolder = async (path: string) => {
    if (!path.trim() || folderLocked) return
    setFolderStatus('loading')
    setError(null)
    try {
      await api.updateSettings({ workflow_folder: path.trim() })
      window.dispatchEvent(new CustomEvent('workflow-browser:settings-changed'))
      flashSaved(setFolderStatus)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to save folder')
      setFolderStatus('idle')
    }
  }

  const handleBrowse = async () => {
    if (folderLocked) return
    setFolderStatus('loading')
    setError(null)
    try {
      const res = await api.browseFolder()
      if (res.path) {
        setFolderPath(res.path)
        await api.updateSettings({ workflow_folder: res.path })
        window.dispatchEvent(new CustomEvent('workflow-browser:settings-changed'))
        flashSaved(setFolderStatus)
      } else {
        setFolderStatus('idle')
      }
    } catch (e: any) {
      setError(e?.message ?? 'Folder picker failed')
      setFolderStatus('idle')
    }
  }

  const handleAuthorBlur = async () => {
    if (authorLocked) return
    setAuthorStatus('loading')
    setError(null)
    try {
      await api.updateSettings({ default_author: defaultAuthor })
      flashSaved(setAuthorStatus)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to save author')
      setAuthorStatus('idle')
    }
  }

  return (
    <div className="wb-settings">
      <h3 className="wb-settings-title">Settings</h3>

      {error && <div className="wb-settings-error">{error}</div>}

      <div className="wb-settings-row">
        <label className="wb-settings-label" htmlFor="wb-setting-folder">
          Workflow Folder Path
        </label>
        <div className={`wb-settings-help${folderLocked ? ' wb-settings-help-locked' : ''}`}>
          {folderLocked
            ? 'Set by COMFY_BROWSER_PATH environment variable.'
            : 'Path to the shared workflow folder.'}
        </div>
        <div className="wb-settings-input-row">
          <input
            id="wb-setting-folder"
            type="text"
            className={folderLocked ? 'wb-readonly' : undefined}
            value={folderPath}
            placeholder="C:\\path\\to\\workflows"
            disabled={folderLocked}
            onChange={(e) => setFolderPath(e.target.value)}
            onBlur={() => void persistFolder(folderPath)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur()
              }
            }}
          />
          <button
            type="button"
            className="wb-btn wb-icon-btn"
            title={folderLocked ? 'Locked by COMFY_BROWSER_PATH' : 'Browse for folder'}
            onClick={() => void handleBrowse()}
            disabled={folderLocked || folderStatus === 'loading'}
          >
            <FolderOpen size={14} />
          </button>
          <StatusSlot status={folderStatus} />
        </div>
      </div>

      <div className="wb-settings-row">
        <label className="wb-settings-label" htmlFor="wb-setting-author">
          Default Author
        </label>
        <div className={`wb-settings-help${authorLocked ? ' wb-settings-help-locked' : ''}`}>
          {authorLocked
            ? 'Set by COMFY_BROWSER_AUTHOR environment variable.'
            : 'Default author name pre-filled in the Save form.'}
        </div>
        <div className="wb-settings-input-row">
          <input
            id="wb-setting-author"
            type="text"
            className={authorLocked ? 'wb-readonly' : undefined}
            value={defaultAuthor}
            placeholder="Your name"
            disabled={authorLocked}
            onChange={(e) => setDefaultAuthor(e.target.value)}
            onBlur={() => void handleAuthorBlur()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur()
              }
            }}
          />
          <StatusSlot status={authorStatus} />
        </div>
      </div>
    </div>
  )
}
