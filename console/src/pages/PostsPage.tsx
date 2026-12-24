import { useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { KatiSafety, type Level } from '../components/KatiSafety'
import { ReasonDialog } from '../components/ReasonDialog'
import { Empty, ErrorNotice, Skeletons } from '../components/State'
import { useAsync } from '../hooks/useAsync'
import { usePaged } from '../hooks/usePaged'
import { api } from '../lib/api.client'
import type { Page, StaffPost, StaffPostRow } from '../lib/api.types'
import { cap, useI18n } from '../hooks/useI18n'
import '../styles/posts.css'

const STATES = ['published', 'hidden', 'archived'] as const

interface PostFinding { id: string; title: string; level: 'high' | 'watch'; category: string; reason: string; reports: number }
interface PostSafety { name: string; level: Level; summary: string | null; reviewed: number; findings: PostFinding[] }
const CATEGORY: Record<string, string> = { spam: 'Spam', scam: 'Scam', abuse: 'Abuse', personal_data: 'Personal data', unsafe: 'Unsafe content', illegal: 'Illegal', reported: 'Reported' }

export function PostsPage() {
  const { t, lang, locale } = useI18n()
  const [status, set_status] = useState<(typeof STATES)[number]>('published')
  const [query, set_query] = useState('')
  const list = usePaged((cursor, signal) => api.get<Page<StaffPostRow>>('/console/posts', { status, cursor }, signal), [status])
  const safety = useAsync((signal) => api.get<PostSafety>('/console/ai/safety/posts', { lang }, signal), [lang], true)
  const flags = new Map(safety.data?.findings.map((finding) => [finding.id, finding]))
  const needle = query.trim().toLocaleLowerCase()
  const shown = needle ? list.items.filter((row) => `${row.card.title} ${row.card.author.display_name} ${row.card.author.handle}`.toLocaleLowerCase().includes(needle)) : list.items
  const day = (value: string) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="posts">
      <header className="posts-head">
        <h1>{t('Released posts')}</h1>
        <div className="states lg-track" role="group" aria-label={t('Post state')}>
          {STATES.map((option) => <button key={option} type="button" className={status === option ? 'lg-thumb' : undefined} aria-pressed={status === option} onClick={() => set_status(option)}>{cap(t(option))}</button>)}
        </div>
        <input type="search" className="posts-find" value={query} onChange={(event) => set_query(event.target.value)} placeholder={t('Filter loaded posts')} aria-label={t('Filter loaded posts')} />
      </header>

      <KatiSafety name={safety.data?.name ?? 'Kati'} level={safety.data?.level} summary={safety.data?.summary} loading={safety.loading} error={safety.error?.message} reload={safety.reload}
        note={safety.data?.reviewed ? t('{n} newest published posts read', { n: safety.data.reviewed }) : undefined}>
        {safety.data && safety.data.findings.length > 0 && (
          <ul className="warnings">
            {safety.data.findings.map((finding) => (
              <li key={finding.id} data-level={finding.level}>
                <Link to={`/posts/${finding.id}`}><i aria-hidden="true" /><span>{finding.title}<small>{t(CATEGORY[finding.category] ?? 'Reported')}{finding.reports > 0 ? ` · ${t('{n} open reports', { n: finding.reports })}` : ''}{finding.reason ? ` · ${finding.reason}` : ''}</small></span></Link>
              </li>
            ))}
          </ul>
        )}
      </KatiSafety>

      {list.items.length === 0 && list.loading && <Skeletons count={3} />}
      {list.error && <ErrorNotice error={list.error} retry={list.retry} />}
      {!list.loading && !list.error && shown.length === 0 && <Empty>{needle ? t('Nothing matches.') : t('No {status} posts.', { status: t(status) })}</Empty>}
      <ul className="cards">
        {shown.map((row, index) => {
          const flag = flags.get(row.card.id)
          return (
            <li key={row.card.id} style={{ '--n': index % 12 } as CSSProperties}>
              <Link to={`/posts/${row.card.id}`} className="lg">
                <span className="chips"><span>{t(row.status)}</span>{flag && <span className="flag" data-level={flag.level}>{t(CATEGORY[flag.category] ?? 'Reported')}</span>}</span>
                <strong>{row.card.title}</strong>
                <span className="by"><i aria-hidden="true">{row.card.author.display_name.charAt(0).toUpperCase()}</i><span>{row.card.author.display_name}<small>@{row.card.author.handle} · {day(row.card.published_at)}</small></span></span>
              </Link>
            </li>
          )
        })}
      </ul>
      {list.items.length > 0 && <p className="posts-count" aria-live="polite">{t('{n} loaded', { n: list.items.length })}</p>}
      {list.has_more && <button type="button" className="posts-more" onClick={list.load_more} disabled={list.loading}>{list.loading ? t('Loading…') : t('Load more')}</button>}
    </div>
  )
}

export function PostDetailPage() {
  const { t, lang, locale } = useI18n()
  const { id = '' } = useParams()
  const post = useAsync((signal) => api.get<StaffPost>(`/console/posts/${id}`, undefined, signal), [id])
  const safety = useAsync((signal) => api.get<PostSafety>(`/console/ai/safety/posts/${id}`, { lang }, signal), [id, lang], true)
  const [action, set_action] = useState<'hide' | 'clear'>()
  const [current, set_current] = useState<StaffPost>()
  const shown = current ?? post.data

  if (post.loading && !shown) return <Skeletons count={2} />
  if (post.error) return <div className="stack"><ErrorNotice error={post.error} retry={post.reload} /><Link to="/posts">{t('Back to posts')}</Link></div>
  const data = shown!
  const finding = safety.data?.findings[0]
  const words = data.article.html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length

  return (
    <div className="post">
      <header className="post-head">
        <Link to="/posts" className="post-back"><Icon name="arrow" size={15} />{t('Released posts')}</Link>
        <h1>{data.article.title}</h1>
        <p className="post-by">
          <i aria-hidden="true">{data.article.author.display_name.charAt(0).toUpperCase()}</i>
          <span>{data.article.author.display_name}<small>@{data.article.author.handle} · {new Date(data.article.published_at).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })} · {t('{n} min read', { n: Math.max(1, Math.round(words / 200)) })}</small></span>
        </p>
      </header>

      <aside className="post-rail">
        <section className="decide lg lg-strong" aria-label={t('Post state')}>
          <dl>
            <div><dt>{t('Post state')}</dt><dd><span className="state" data-state={data.status}>{t(data.status)}</span></dd></div>
            <div><dt>{t('Address')}</dt><dd>/{data.article.slug}</dd></div>
          </dl>
          {data.status === 'published' && <button type="button" className="decide-hide" onClick={() => set_action('hide')}><Icon name="eye-off" size={17} />{t('Hide post')}</button>}
          {data.status === 'hidden' && <button type="button" className="decide-clear" onClick={() => set_action('clear')}><Icon name="check" size={17} />{t('Clear (returns to archived)')}</button>}
          {data.status === 'archived' && <p>{t('Archived posts are read-only.')}</p>}
        </section>

        <KatiSafety name={safety.data?.name ?? 'Kati'} level={safety.data?.level} summary={safety.data?.summary} loading={safety.loading} error={safety.error?.message} reload={safety.reload}>
          {finding && (
            <ul className="warnings">
              <li data-level={finding.level}>
                <Link to={finding.reports > 0 ? '/reports' : `/posts/${id}`}><i aria-hidden="true" /><span>{t(CATEGORY[finding.category] ?? 'Reported')}<small>{finding.reports > 0 ? `${t('{n} open reports', { n: finding.reports })}${finding.reason ? ' · ' : ''}` : ''}{finding.reason}</small></span></Link>
              </li>
            </ul>
          )}
        </KatiSafety>
      </aside>

      {/* Server-sanitized HTML, the last released body. */}
      <article className="post-body prose lg lg-strong" dangerouslySetInnerHTML={{ __html: data.article.html }} />

      <ReasonDialog open={action !== undefined} title={action === 'hide' ? t('Hide this post') : t('Clear this post')} danger={action === 'hide'} confirm_label={action === 'hide' ? t('Hide post') : t('Clear post')}
        summary={action === 'hide' ? t('Readers will no longer see it. The author is told it was hidden.') : t('The post returns to the author as archived. They can publish it again.')}
        on_cancel={() => set_action(undefined)}
        on_confirm={async (reason) => { set_current(await api.post<StaffPost>(`/console/posts/${id}/decision`, { action, version: data.version, reason })); set_action(undefined) }} />
    </div>
  )
}
