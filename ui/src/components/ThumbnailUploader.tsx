import { useCallback, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'

import Lightbox from './Lightbox'

import './ThumbnailUploader.css'

const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp'

interface ThumbnailUploaderProps {
  /** Current thumbnail URL to preview (if any) */
  currentUrl: string | null
  /** Called when the user selects a new file */
  onUpload: (file: File) => void
  /** Called when the user removes the thumbnail */
  onRemove: () => void
}

export default function ThumbnailUploader({
  currentUrl,
  onUpload,
  onRemove,
}: ThumbnailUploaderProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentUrl)
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback(
    (file: File) => {
      const localUrl = URL.createObjectURL(file)
      setPreviewUrl(localUrl)
      onUpload(file)
    },
    [onUpload],
  )

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file) handleFile(file)
      e.target.value = ''
    },
    [handleFile],
  )

  const handleRemove = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      setPreviewUrl(null)
      onRemove()
    },
    [onRemove],
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)
      const file = e.dataTransfer.files?.[0]
      if (file && file.type.startsWith('image/')) {
        handleFile(file)
      }
    },
    [handleFile],
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback(() => {
    setIsDragOver(false)
  }, [])

  return (
    <div className="wb-thumb-section">
      <div
        className={`wb-thumb-preview${previewUrl ? '' : ' wb-thumb-empty'}${isDragOver ? ' wb-thumb-dragover' : ''}`}
        onClick={() => previewUrl && setLightboxSrc(previewUrl)}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {previewUrl ? (
          <img
            className="wb-thumb-img"
            src={previewUrl}
            alt="Thumbnail"
          />
        ) : (
          <span className="wb-thumb-placeholder">No thumbnail</span>
        )}

        <div className="wb-thumb-actions">
          <button
            className="wb-btn wb-thumb-btn"
            onClick={(e) => {
              e.stopPropagation()
              fileInputRef.current?.click()
            }}
            title="Upload thumbnail"
          >
            <ImagePlus size={14} />
            Upload
          </button>
          {previewUrl && (
            <button
              className="wb-btn wb-btn-danger wb-thumb-btn"
              onClick={handleRemove}
              title="Remove thumbnail"
            >
              <Trash2 size={14} />
              Remove
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT}
        style={{ display: 'none' }}
        onChange={handleFileInput}
      />

      {lightboxSrc && (
        <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
      )}
    </div>
  )
}
