import { useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { SourceDetailDrawer } from '../components/archive/SourceDetailDrawer'
import { ArchivePage } from './ArchivePage'

export function ArchiveSourceRecordPage() {
  const { sourceId } = useParams()
  const navigate = useNavigate()
  const closeDrawer = useCallback(
    () => navigate('/archive', { replace: true }),
    [navigate],
  )

  return (
    <>
      <ArchivePage />
      <SourceDetailDrawer sourceId={sourceId} onClose={closeDrawer} />
    </>
  )
}
