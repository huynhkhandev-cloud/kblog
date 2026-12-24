import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { ReasonDialog } from '../components/ReasonDialog'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { cap, useI18n } from '../hooks/useI18n'
import { usePaged } from '../hooks/usePaged'
import { useSession } from '../hooks/useSession'
import { api, ApiError } from '../lib/api.client'
import type { Page, Report } from '../lib/api.types'
import '../styles/posts.css'
import '../styles/comments.css'

const STATES = ['open', 'resolved', 'dismissed'] as const
const VERDICTS = { valid: 'The report is right', invalid: 'The report is wrong', unsure: 'Cannot tell' } as const

interface Target { type: 'post' | 'comment'; id: string; text: string; author: { id: string; name: string }; visible: boolean; version: number }
interface Review { id: string; verdict: keyof typeof VERDICTS | null; confidence: 'high' | 'low'; reason: string; target: Target | null }
interface ReportSafety { name: string; reviews: Review[]; delegated: boolean }

export function ReportsPage() {
  const { t, lang, locale } = useI18n()
  const { profile } = useSession()
  const [status, set_status] = useState<(typeof STATES)[number]>('open')
  const list = usePaged((cursor, signal) => api.get<Page<Report>>('/console/reports', { status, cursor }, signal), [status])
  const safety = useAsync((signal) => api.get<ReportSafety>('/console/ai/safety/reports', { lang }, signal), [lang], true)
  const [target, set_target] = useState<{ report: Report; outcome: 'resolved' | 'dismissed'; reason: string }>()
  const [hiding, set_hiding] = useState<{ target: Target; reason: string }>()
  const [delegated, set_delegated] = useState<boolean>()
  const [problem, set_problem] = useState<string>()
  const reviews = new Map(safety.data?.reviews.map((review) => [review.id, review]))
  const name = safety.data?.name ?? 'Kati'
  const on = delegated ?? safety.data?.delegated ?? false
  const admin = profile?.role === 'admin'

  const delegate = async () => {
    set_problem(undefined)
    try { set_delegated((await api.patch<{ enabled: boolean }>('/console/ai/delegation', { enabled: !on })).enabled) } catch (failure) { set_problem(failure instanceof ApiError ? failure.message : 'Something went wrong.') }
  }

  return (
    <div className="posts">
      <header className="posts-head">
        <h1>{t('Reports')}</h1>
        <div className="states lg-track" role="group" aria-label={t('Report state')}>
          {STATES.map((option) => <button key={option} type="button" className={status === option ? 'lg-thumb' : undefined} aria-pressed={status === option} onClick={() => set_status(option)}>{cap(t(option))}</button>)}
        </div>
      </header>

      <section className="delegate lg lg-strong" data-on={on ? '' : undefined}>
        <span className="safety-face" aria-hidden="true">{name.charAt(0)}</span>
        <div>
          <h2>{t('Let {name} handle clear cases', { name })}</h2>
          <p>{t('Every few minutes {name} hides reported content that plainly breaks the rules, and mails you each time. It never closes a report or suspends anyone.', { name })}</p>
          {!admin && <p>{t('Only an admin can change this.')}</p>}
          {problem && <p role="alert">{t(problem)}</p>}
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label={t('Let {name} handle clear cases', { name })} disabled={!admin || (safety.loading && delegated === undefined)} onClick={() => void delegate()}><i /></button>
      </section>

      {safety.error && <ErrorNotice error={safety.error} retry={safety.reload} />}
      {list.items.length === 0 && list.loading && <Skeletons count={3} />}
      {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
      {!list.loading && !list.error && list.items.length === 0 && <Empty>{t('No {status} reports.', { status: t(status) })}</Empty>}
      <ul className="talk">
        {list.items.map((report, index) => {
          const review = reviews.get(report.id)
          const content = review?.target
          const open = report.status === 'open'
          const note = review?.verdict ? `${name}: ${review.reason}` : ''
          return (
            <li key={report.id} className="lg" data-level={open ? (review?.verdict === 'valid' ? (review.confidence === 'high' ? 'high' : 'watch') : 'watch') : undefined} style={{ '--n': index % 12 } as CSSProperties}>
              <header>
                <i aria-hidden="true"><Icon name="flag" size={18} /></i>
                <span>{cap(t(report.reason))} · {t(report.target_type)}<small>{new Date(report.created_at).toLocaleString(locale)} · {t('reporter {id}', { id: report.reporter_id.slice(-6) })}</small></span>
                <Link to={report.target_type === 'post' ? `/posts/${report.target_id}` : '/comments'}>{report.target_type === 'post' ? t('Inspect post') : t('Open comments')}</Link>
              </header>
              {report.detail && <p className="clean">“{report.detail}”</p>}
              {content && <blockquote>{content.text.slice(0, 280)}{content.text.length > 280 ? '…' : ''}<small>{content.author.name}{content.visible ? '' : ` · ${t('already off public view')}`}</small></blockquote>}
              {open && (
                <div className="verdict">
                  <p>
                    <b>{safety.loading ? t('{name} is reviewing…', { name }) : review?.verdict ? `${t(VERDICTS[review.verdict])}${review.confidence === 'low' ? ` · ${t('not certain')}` : ''}` : t('Not reviewed')}</b>
                    {review?.reason}
                  </p>
                  <div>
                    {review?.verdict === 'valid' && content?.visible && <button type="button" className="do do-main" onClick={() => set_hiding({ target: content, reason: note })}><Icon name="eye-off" size={15} />{content.type === 'post' ? t('Hide post') : t('Hide comment')}</button>}
                    {review?.verdict === 'valid' && content && admin && <Link className="do" to={`/users/${content.author.id}`}><Icon name="lock" size={15} />{t('Suspend {name}', { name: content.author.name })}</Link>}
                    <button type="button" className={review?.verdict === 'valid' && !content?.visible ? 'do do-main' : 'do'} onClick={() => set_target({ report, outcome: 'resolved', reason: note })}>{t('Resolve')}</button>
                    <button type="button" className={review?.verdict === 'invalid' ? 'do do-main' : 'do'} onClick={() => set_target({ report, outcome: 'dismissed', reason: note })}>{t('Dismiss')}</button>
                  </div>
                </div>
              )}
              {report.resolution && <p className="clean">{t('Disposition: {text}', { text: report.resolution })}</p>}
            </li>
          )
        })}
      </ul>
      {list.has_more && <button type="button" className="posts-more" onClick={list.load_more} disabled={list.loading}>{list.loading ? t('Loading…') : t('Load more')}</button>}

      <ReasonDialog open={target !== undefined} title={target?.outcome === 'resolved' ? t('Resolve report') : t('Dismiss report')} confirm_label={target?.outcome === 'resolved' ? t('Resolve') : t('Dismiss')}
        summary={t('Write what was decided and why. The reporter is not shown this text.')} suggested_reason={target?.reason.slice(0, 500)} on_cancel={() => set_target(undefined)}
        on_confirm={async (resolution) => {
          if (!target) return
          await api.post(`/console/reports/${target.report.id}/decision`, { status: target.outcome, resolution, version: target.report.version })
          list.remove((item) => item.id === target.report.id)
          set_target(undefined)
        }} />
      <ReasonDialog open={hiding !== undefined} title={hiding?.target.type === 'post' ? t('Hide this post') : t('Hide comment')} danger confirm_label={t('Hide')}
        summary={hiding ? `“${hiding.target.text.slice(0, 120)}”` : ''} suggested_reason={hiding?.reason.slice(0, 500)} on_cancel={() => set_hiding(undefined)}
        on_confirm={async (reason) => {
          if (!hiding) return
          const { type, id, version } = hiding.target
          await api.post(`/console/${type}s/${id}/decision`, { action: 'hide', version, reason })
          set_hiding(undefined)
          safety.reload()
        }} />
    </div>
  )
}
