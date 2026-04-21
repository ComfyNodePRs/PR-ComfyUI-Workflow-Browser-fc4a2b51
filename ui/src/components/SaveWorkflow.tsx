import { useCallback, useEffect, useState } from 'react'
import { Loader2, Save as SaveIcon } from 'lucide-react'

import * as api from '../api/workflowApi'
import { useAppContext } from '../contexts/AppContext'
import { useCategories } from '../hooks/useCategories'
import type { ThumbnailState, Workflow } from '../types'
import { parseTags } from '../utils/format'

import AlertDialog from './AlertDialog'
import Autocomplete from './Autocomplete'
import ConfirmDialog from './ConfirmDialog'
import ThumbnailUploader from './ThumbnailUploader'

import './SaveWorkflow.css'

const CATEGORY_RE = /^[^\\/*?"<>|:]+$/

interface SaveWorkflowProps {
  onSaved: () => void
}

export default function SaveWorkflow({ onSaved }: SaveWorkflowProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [author, setAuthor] = useState('')
  const [authorLocked, setAuthorLocked] = useState(false)
  const [tagsText, setTagsText] = useState('')
  const [category, setCategory] = useState('')
  const [thumbState, setThumbState] = useState<ThumbnailState>(null)
  const [existingWf, setExistingWf] = useState<Workflow | null>(null)
  const [saving, setSaving] = useState(false)
  const [alert, setAlert] = useState<string | null>(null)
  const [overwriteConfirm, setOverwriteConfirm] = useState<{
    dup: Workflow
    workflowData: Record<string, unknown>
  } | null>(null)
  const [newCategoryConfirm, setNewCategoryConfirm] = useState<{
    message: string
    workflowData: Record<string, unknown>
  } | null>(null)

  const { categoryNames, refresh: refreshCategories } =
    useCategories()
  const { registerRefresh } = useAppContext()

  // Initialize/reset form from current ComfyUI workflow
  const initFromCurrentWorkflow = useCallback(() => {
    let suggestedName = ''
    try {
      const title = document.title || ''
      const match = title
        .replace(/^\*\s*/, '')
        .replace(/\s*[-–—]\s*ComfyUI.*$/i, '')
        .trim()
      if (match && match !== 'ComfyUI') suggestedName = match
    } catch {
      /* ignore */
    }

    setName(suggestedName)
    setAuthor('')
    setDescription('')
    setTagsText('')
    setCategory('')
    setThumbState(null)
    setExistingWf(null)

    // Default author from backend settings (overrides reset above when available)
    api
      .getSettings()
      .then((s) => {
        setAuthorLocked(!!s.author_locked)
        if (s.default_author) {
          setAuthor(s.default_author)
        }
      })
      .catch(() => undefined)

    // Look up existing workflow by name
    if (suggestedName) {
      api
        .listWorkflows({ query: suggestedName })
        .then((result) => {
          const existing = result.workflows?.find(
            (w) =>
              (w.name || '').toLowerCase() === suggestedName.toLowerCase(),
          )
          if (existing) {
            setExistingWf(existing)
            setDescription(existing.description || '')
            setTagsText(parseTags(existing.tags).join(', '))
            setCategory(existing.category || '')
            if (existing.thumbnail) setThumbState('keep')
          }
        })
        .catch(() => {
          /* ignore */
        })
    }
  }, [])

  useEffect(() => {
    initFromCurrentWorkflow()
  }, [initFromCurrentWorkflow])

  // Register reset action for the toolbar refresh button
  useEffect(() => {
    registerRefresh(initFromCurrentWorkflow, false)
    return () => registerRefresh(null, false)
  }, [registerRefresh, initFromCurrentWorkflow])

  const handleCategoryChange = useCallback((val: string) => {
    setCategory(val)
  }, [])

  const handleThumbUpload = useCallback((file: File) => {
    setThumbState(file)
  }, [])

  const handleThumbRemove = useCallback(() => {
    setThumbState('removed')
  }, [])

  const handleSave = useCallback(async () => {
    const trimmedName = name.trim()
    if (!trimmedName) {
      setAlert('Please enter a workflow name.')
      return
    }

    const cat = category.trim()
    if (!cat) {
      setAlert('Category is required.')
      return
    }
    if (!CATEGORY_RE.test(cat)) {
      setAlert('Category: characters \\ / * ? " < > | : are not allowed.')
      return
    }

    // Extract current workflow from ComfyUI
    let workflowData: Record<string, unknown>
    try {
      const app = (window as any).app
      const prompt = await app.graphToPrompt()
      workflowData = prompt.workflow
    } catch (e: any) {
      setAlert(
        'Failed to extract current workflow: ' +
          (e?.message ?? 'unknown error'),
      )
      return
    }

    // Check for duplicate
    const filename = trimmedName.replace(/ /g, '_') + '.json'
    try {
      const dup = await api.checkDuplicate(cat, filename)
      if (dup) {
        setOverwriteConfirm({ dup, workflowData })
        return
      }
    } catch {
      /* duplicate check failed, proceed */
    }

    // Check for new category
    const isNewCat = cat && !categoryNames.includes(cat)
    if (isNewCat) {
      setNewCategoryConfirm({
        message: `Category "${cat}" will be newly created. Continue?`,
        workflowData,
      })
      return
    }

    await doSave(workflowData)
  }, [name, category, description, author, tagsText, thumbState, existingWf, categoryNames])

  const doSave = useCallback(
    async (
      workflowData: Record<string, unknown>,
      overwriteId?: number,
    ) => {
      setSaving(true)
      const tags = tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      try {
        let savedId: number

        if (overwriteId) {
          // Update existing — only update updated_by, preserve created_by
          const updated = await api.updateWorkflow(overwriteId, {
            name: name.trim(),
            description,
            updated_by: author,
            tags: JSON.stringify(tags),
            category: category.trim(),
            workflow_json: workflowData,
          })
          savedId = updated.id
        } else {
          // Create new — set both created_by and updated_by
          const saved = await api.saveCurrentWorkflow({
            name: name.trim(),
            category: category.trim(),
            description,
            created_by: author,
            updated_by: author,
            tags: JSON.stringify(tags),
            workflow_json: workflowData,
          })
          savedId = saved.id
        }

        // Handle thumbnail
        await handleThumbnailForSave(savedId)

        // Auto-save author preference (skip when locked by env var)
        if (!authorLocked && author.trim()) {
          try {
            await api.updateSettings({ default_author: author.trim() })
          } catch {
            /* ignore */
          }
        }

        await refreshCategories()
        onSaved()
      } catch (e: any) {
        setAlert('Save failed: ' + (e?.message ?? 'unknown error'))
      } finally {
        setSaving(false)
      }
    },
    [
      name,
      description,
      author,
      tagsText,
      category,
      thumbState,
      existingWf,
      refreshCategories,
      onSaved,
    ],
  )

  const handleThumbnailForSave = useCallback(
    async (workflowId: number) => {
      if (thumbState instanceof File) {
        try {
          await api.uploadThumbnail(workflowId, thumbState)
        } catch {
          /* ignore */
        }
      } else if (
        thumbState === 'keep' &&
        existingWf?.thumbnail
      ) {
        // Copy existing thumbnail to new workflow
        try {
          const thumbUrl = api.thumbnailUrl(existingWf.thumbnail)
          if (thumbUrl) {
            const resp = await fetch(thumbUrl)
            const blob = await resp.blob()
            const ext = existingWf.thumbnail.split('.').pop() || 'png'
            const file = new File([blob], 'thumbnail.' + ext, {
              type: blob.type,
            })
            await api.uploadThumbnail(workflowId, file)
          }
        } catch {
          /* ignore */
        }
      } else if (thumbState === 'removed') {
        try {
          await api.deleteThumbnail(workflowId)
        } catch {
          /* ignore */
        }
      }
    },
    [thumbState, existingWf],
  )

  return (
    <div className="wb-save-form">
      <div className="wb-form-row">
        <label className="wb-form-row-item wb-field">
          Name *
          <input
            type="text"
            placeholder="Workflow name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="wb-form-row-item wb-field">
          Author
          <input
            type="text"
            placeholder="Author"
            className={authorLocked ? 'wb-readonly' : undefined}
            value={author}
            disabled={authorLocked}
            title={authorLocked ? 'Locked by COMFY_BROWSER_AUTHOR' : undefined}
            onChange={(e) => setAuthor(e.target.value)}
          />
        </label>
      </div>

      <div className="wb-form-row">
        <label className="wb-form-row-item wb-field">
          Category *
          <Autocomplete
            items={categoryNames}
            value={category}
            onChange={handleCategoryChange}
          />
        </label>
        <label className="wb-form-row-item wb-field">
          Tags (comma-separated)
          <input
            type="text"
            placeholder="tag1, tag2, ..."
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
          />
        </label>
      </div>

      <div className="wb-form-row wb-thumb-desc-row">
        <div className="wb-form-row-item">
          <span className="wb-field-label">Thumbnail</span>
          <ThumbnailUploader
            currentUrl={
              existingWf ? api.thumbnailUrl(existingWf.thumbnail) : null
            }
            onUpload={handleThumbUpload}
            onRemove={handleThumbRemove}
          />
        </div>
        <label className="wb-form-row-item wb-desc-field wb-field">
          Description
          <textarea
            rows={3}
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
      </div>

      <div className="wb-save-hint">
        The workflow JSON file will be saved under &#123;Category&#125;/ folder.
      </div>

      <div className="wb-detail-actions">
        <button
          className="wb-btn wb-btn-primary"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? (
            <Loader2 size={14} className="wb-spin" />
          ) : (
            <SaveIcon size={14} />
          )}
          {saving ? 'Saving…' : 'Save Workflow'}
        </button>
      </div>

      {/* Overwrite confirm */}
      {overwriteConfirm && (
        <ConfirmDialog
          title="Overwrite?"
          message={`A workflow "${overwriteConfirm.dup.name}" already exists at: ${overwriteConfirm.dup.filepath}. Overwrite it?`}
          warn
          onConfirm={() => {
            const { dup, workflowData } = overwriteConfirm
            setOverwriteConfirm(null)
            void doSave(workflowData, dup.id)
          }}
          onCancel={() => setOverwriteConfirm(null)}
        />
      )}

      {/* New category confirm */}
      {newCategoryConfirm && (
        <ConfirmDialog
          title="Create New Category"
          message={newCategoryConfirm.message}
          onConfirm={() => {
            const { workflowData } = newCategoryConfirm
            setNewCategoryConfirm(null)
            void doSave(workflowData)
          }}
          onCancel={() => setNewCategoryConfirm(null)}
        />
      )}

      {alert && <AlertDialog message={alert} onClose={() => setAlert(null)} />}
    </div>
  )
}
