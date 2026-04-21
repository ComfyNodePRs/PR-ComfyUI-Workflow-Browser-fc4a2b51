import { Download, ImageOff } from 'lucide-react'

import { thumbnailUrl } from '../api/workflowApi'
import type { Workflow } from '../types'
import { formatDate, parseTags } from '../utils/format'

import './WorkflowGrid.css'

interface WorkflowGridProps {
  workflows: Workflow[]
  onSelect: (id: number) => void
  onLoad: (wf: Workflow) => void
  onThumbnailClick: (src: string) => void
}

export default function WorkflowGrid({
  workflows,
  onSelect,
  onLoad,
  onThumbnailClick,
}: WorkflowGridProps) {
  return (
    <div className="wb-grid">
      {workflows.map((wf) => {
        const tags = parseTags(wf.tags)
        const catLabel = wf.category || ''
        const thumbSrc = thumbnailUrl(wf.thumbnail)
        const metaParts = [
          wf.updated_by,
          formatDate(wf.updated_at),
        ]
          .filter(Boolean)
          .join(' \u00B7 ')

        return (
          <div
            key={wf.id}
            className="wb-card"
            onClick={() => onSelect(wf.id)}
          >
            {thumbSrc ? (
              <img
                className="wb-card-thumb"
                src={thumbSrc}
                alt=""
                onClick={(e) => {
                  e.stopPropagation()
                  onThumbnailClick(thumbSrc)
                }}
              />
            ) : (
              <div className="wb-card-thumb wb-card-thumb-placeholder">
                <ImageOff size={32} />
              </div>
            )}

            <div className="wb-card-header">
              <div className="wb-card-name">
                {wf.name || wf.filename}
              </div>
              {catLabel && (
                <span className="wb-category-badge">{catLabel}</span>
              )}
            </div>

            {metaParts && (
              <div className="wb-card-meta">{metaParts}</div>
            )}

            <div className={`wb-card-desc${!wf.description ? ' wb-card-desc-empty' : ''}`}>
              {wf.description || 'No Description'}
            </div>

            {tags.length > 0 && (
              <div className="wb-card-tags">
                {tags.map((t) => (
                  <span key={t} className="wb-tag">
                    {t}
                  </span>
                ))}
              </div>
            )}

            <button
              className="wb-btn wb-card-load"
              title="Load Workflow"
              onClick={(e) => {
                e.stopPropagation()
                onLoad(wf)
              }}
            >
              <Download size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
