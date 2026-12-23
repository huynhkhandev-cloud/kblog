import { useState } from 'react'
import { Link } from 'react-router'
import { ListShell, StatusTabs } from '../components/ListShell'
import { ReasonDialog } from '../components/ReasonDialog'
import { usePaged } from '../hooks/usePaged'
import { api } from '../lib/api.client'
import type { Page, Report } from '../lib/api.types'

const STATES = ['open', 'resolved', 'dismissed'] as const

export function ReportsPage() {
  const [status, set_status] = useState<(typeof STATES)[number]>('open')
  const list = usePaged((cursor, signal) => api.get<Page<Report>>('/console/reports', { status, cursor }, signal), [status])
  const [target, set_target] = useState<{ report: Report; outcome: 'resolved' | 'dismissed' }>()
  return (
    <div className="stack">
      <h1>Reports</h1>
      <StatusTabs label="Report state" value={status} options={STATES} on_change={set_status} />
      <ListShell {...list} key_of={(report) => report.id} empty={`No ${status} reports.`} row={(report) => (
        <>
          <span className="status">{report.target_type}</span>
          <span className="grow">
            <strong style={{ textTransform: 'capitalize' }}>{report.reason}</strong>
            <span className="hint" style={{ display: 'block' }}>{new Date(report.created_at).toLocaleString()} · reporter {report.reporter_id}</span>
            {report.detail && <span style={{ display: 'block', overflowWrap: 'anywhere' }}>{report.detail}</span>}
            {report.resolution && <span className="hint" style={{ display: 'block' }}>Disposition: {report.resolution}</span>}
          </span>
          {report.target_type === 'post' && <Link className="btn btn-ghost btn-small" to={`/posts/${report.target_id}`}>Inspect post</Link>}
          {report.target_type === 'comment' && <Link className="btn btn-ghost btn-small" to="/comments">Open comments</Link>}
          {report.status === 'open' && <>
            <button type="button" className="btn btn-primary btn-small" onClick={() => set_target({ report, outcome: 'resolved' })}>Resolve</button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => set_target({ report, outcome: 'dismissed' })}>Dismiss</button>
          </>}
        </>
      )} />
      <ReasonDialog open={target !== undefined} title={target?.outcome === 'resolved' ? 'Resolve report' : 'Dismiss report'} confirm_label={target?.outcome === 'resolved' ? 'Resolve' : 'Dismiss'}
        summary="Write what was decided and why. The reporter is not shown this text." on_cancel={() => set_target(undefined)}
        on_confirm={async (resolution) => {
          if (!target) return
          await api.post(`/console/reports/${target.report.id}/decision`, { status: target.outcome, resolution, version: target.report.version })
          list.remove((item) => item.id === target.report.id)
          set_target(undefined)
        }} />
    </div>
  )
}
