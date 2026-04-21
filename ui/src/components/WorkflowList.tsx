import { useCallback, useEffect, useRef } from 'react'
import { ArrowDown, ArrowUp, Download } from 'lucide-react'

import { thumbnailUrl } from '../api/workflowApi'
import type { SortField, SortOrder, Workflow } from '../types'
import { formatDate, parseTags } from '../utils/format'

import './WorkflowList.css'

interface WorkflowListProps {
  workflows: Workflow[]
  onSelect: (id: number) => void
  onLoad: (wf: Workflow) => void
  onThumbnailClick: (src: string) => void
  sortBy: SortField
  sortOrder: SortOrder
  onSortByChange: (field: SortField) => void
  onSortOrderChange: (order: SortOrder) => void
}

const HIDE_STEPS = [
  'wb-hide-tags',
  'wb-hide-created',
  'wb-hide-updated-by',
  'wb-hide-updated',
  'wb-hide-category',
] as const

export default function WorkflowList({
  workflows,
  onSelect,
  onLoad,
  onThumbnailClick,
  sortBy,
  sortOrder,
  onSortByChange,
  onSortOrderChange,
}: WorkflowListProps) {
  const listRef = useRef<HTMLDivElement>(null)

  // Responsive column-hiding system
  const applyColumnPolicy = useCallback(() => {
    const listEl = listRef.current
    if (!listEl) return

    // Remove all hide classes
    HIDE_STEPS.forEach((cls) => listEl.classList.remove(cls))

    const container = listEl.parentElement
    const availableWidth = container?.clientWidth || listEl.clientWidth
    if (availableWidth <= 0) return

    // Temporarily hide desc (flexible column) to measure fixed columns only
    listEl.classList.add('wb-measure-no-desc')
    listEl.style.width = 'max-content'
    let fixedWidth = listEl.scrollWidth
    listEl.style.width = ''
    listEl.classList.remove('wb-measure-no-desc')

    if (fixedWidth <= availableWidth) return

    // Progressively hide fixed columns until they fit
    for (const stepClass of HIDE_STEPS) {
      listEl.classList.add(stepClass)
      listEl.classList.add('wb-measure-no-desc')
      listEl.style.width = 'max-content'
      fixedWidth = listEl.scrollWidth
      listEl.style.width = ''
      listEl.classList.remove('wb-measure-no-desc')
      if (fixedWidth <= availableWidth) break
    }
  }, [])

  // ResizeObserver for responsive column hiding
  useEffect(() => {
    const listEl = listRef.current
    if (!listEl) return

    const container = listEl.parentElement
    if (!container) return

    const observer = new ResizeObserver(() => {
      requestAnimationFrame(applyColumnPolicy)
    })
    observer.observe(container)

    // Initial layout
    requestAnimationFrame(applyColumnPolicy)

    return () => observer.disconnect()
  }, [applyColumnPolicy, workflows])

  const handleHeaderClick = useCallback(
    (field: SortField) => {
      if (sortBy === field) {
        onSortOrderChange(sortOrder === 'asc' ? 'desc' : 'asc')
      } else {
        onSortByChange(field)
        onSortOrderChange('asc')
      }
    },
    [sortBy, sortOrder, onSortByChange, onSortOrderChange],
  )

  const renderSortIcon = (field: SortField) => {
    if (sortBy !== field) return null
    return sortOrder === 'asc' ? (
      <ArrowUp size={10} className="wb-sort-arrow" />
    ) : (
      <ArrowDown size={10} className="wb-sort-arrow" />
    )
  }

  return (
    <div className="wb-list" ref={listRef}>
      {/* Column headers */}
      <div className="wb-list-header">
        <div className="wb-col-thumb">Thumbnail</div>
        <div
          className={`wb-col-name wb-sortable-header${sortBy === 'name' ? ' wb-sorted' : ''}`}
          onClick={() => handleHeaderClick('name')}
        >
          Name {renderSortIcon('name')}
        </div>
        <div
          className={`wb-col-category wb-sortable-header${sortBy === 'category' ? ' wb-sorted' : ''}`}
          onClick={() => handleHeaderClick('category')}
        >
          Category {renderSortIcon('category')}
        </div>
        <div
          className={`wb-col-desc wb-sortable-header${sortBy === 'description' ? ' wb-sorted' : ''}`}
          onClick={() => handleHeaderClick('description')}
        >
          Description {renderSortIcon('description')}
        </div>
        <div
          className={`wb-col-tags wb-sortable-header${sortBy === 'tags' ? ' wb-sorted' : ''}`}
          onClick={() => handleHeaderClick('tags')}
        >
          Tags {renderSortIcon('tags')}
        </div>
        <div
          className={`wb-col-updated-by wb-sortable-header${sortBy === 'updated_by' ? ' wb-sorted' : ''}`}
          onClick={() => handleHeaderClick('updated_by')}
        >
          Updated By {renderSortIcon('updated_by')}
        </div>
        <div
          className={`wb-col-updated wb-sortable-header${sortBy === 'updated_at' ? ' wb-sorted' : ''}`}
          onClick={() => handleHeaderClick('updated_at')}
        >
          Updated {renderSortIcon('updated_at')}
        </div>
        <div
          className={`wb-col-created wb-sortable-header${sortBy === 'created_at' ? ' wb-sorted' : ''}`}
          onClick={() => handleHeaderClick('created_at')}
        >
          Created {renderSortIcon('created_at')}
        </div>
        <div className="wb-col-load" />
      </div>

      {workflows.map((wf) => {
        const tags = parseTags(wf.tags)
        const thumbSrc = thumbnailUrl(wf.thumbnail)

        return (
          <div
            key={wf.id}
            className="wb-list-row"
            onClick={() => onSelect(wf.id)}
          >
            {thumbSrc ? (
              <img
                className="wb-list-thumb wb-col-thumb"
                src={thumbSrc}
                alt=""
                onClick={(e) => {
                  e.stopPropagation()
                  onThumbnailClick(thumbSrc)
                }}
              />
            ) : (
              <div className="wb-list-thumb wb-list-thumb-placeholder wb-col-thumb" />
            )}

            <div className="wb-list-name wb-col-name">
              {wf.name || wf.filename}
            </div>

            <span className="wb-col-category">
              {wf.category ? (
                <span className="wb-cat-label">{wf.category}</span>
              ) : '\u00A0'}
            </span>

            <span className="wb-list-desc wb-col-desc">
              {wf.description || ''}
            </span>

            {tags.length > 0 ? (
              <div className="wb-card-tags wb-col-tags">
                {tags.map((t) => (
                  <span key={t} className="wb-tag">
                    {t}
                  </span>
                ))}
              </div>
            ) : (
              <div className="wb-col-tags" />
            )}

            <div className="wb-list-meta wb-col-meta">
              <span className="wb-list-author wb-col-updated-by">
                {wf.updated_by || ''}
              </span>
              <span className="wb-list-date wb-col-updated">
                {formatDate(wf.updated_at)}
              </span>
              <span className="wb-list-date wb-col-created">
                {formatDate(wf.created_at)}
              </span>
            </div>

            <button
              className="wb-btn wb-list-load wb-col-load"
              title="Load Workflow"
              onClick={(e) => {
                e.stopPropagation()
                onLoad(wf)
              }}
            >
              <Download size={16} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
