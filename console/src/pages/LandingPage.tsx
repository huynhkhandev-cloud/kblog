import { Link } from 'react-router'
import { LangSwitch } from '../components/LangSwitch'
import { Icon, type IconName } from '../components/Icon'
import { Wallpaper } from '../components/Wallpaper'
import { is_staff, useSession } from '../hooks/useSession'
import { useTheme } from '../hooks/useTheme'
import '../styles/landing.css'
import { useI18n } from '../hooks/useI18n'

const HEADLINE = ['Keep', 'the', 'stories', 'good.']

const FEATURES: readonly { icon: IconName; title: string; text: string; tone: string }[] = [
  { icon: 'flag', title: 'Reports, one queue', text: 'Every complaint about a post or a comment lands in one place. Resolve or dismiss it, and write down why.', tone: '#ff4b0b' },
  { icon: 'comment', title: 'Comment review', text: 'Show or hide what is waiting.', tone: '#0f9d8a' },
  { icon: 'posts', title: 'Posts', text: 'Hide what breaks the rules, restore it later.', tone: '#2f7cf6' },
  { icon: 'users', title: 'People and roles', text: 'Find an account, change its role or suspend it. Every change asks for a reason.', tone: '#e5a00d' },
  { icon: 'chart', title: 'The week at a glance', text: 'Signups, first publications, comments and reports, day by day.', tone: '#d63a00' },
  { icon: 'clock', title: 'A record of every decision', text: 'Who did what, to which item and for what reason, kept in the audit log.', tone: '#1b2340' },
]

const STEPS = [
  ['Something is flagged', 'A reader reports it, or it waits in the comment queue.'],
  ['An editor decides', 'Read it in context, act, and note the reason.'],
  ['The trail stays', 'The decision is written to the audit log.'],
] as const

/** The public front of the console. It shows no data, so it needs no sign-in. */
export function LandingPage() {
  const { t } = useI18n()
  const { profile } = useSession()
  const { theme, toggle } = useTheme()
  const staff = is_staff(profile)
  const enter = (
    <Link className="btn btn-primary landing-cta" to={staff ? '/dashboard' : '/login'}>{staff ? t('Open dashboard') : t('Sign in')}<Icon name="arrow" size={18} /></Link>
  )

  return (
    <div className="glass-scope shell landing">
      <Wallpaper />
      <header className="landing-bar lg lg-strong">
        <span className="brand">kbog <b>console</b></span>
        <nav aria-label={t('Page')}>
          <a href="#features">{t('Features')}</a>
          <a href="#how">{t('How it works')}</a>
        </nav>
        <button type="button" className="round" onClick={toggle} aria-label={t(theme === 'dark' ? 'Use light theme' : 'Use dark theme')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /></button>
        <LangSwitch />
        {enter}
      </header>

      <main>
        <section className="landing-hero">
          <p className="landing-badge lg">{t('For editors and admins of kbog')}</p>
          <h1 aria-label={t('Keep the stories good.')}>
            {HEADLINE.map((word, index) => <span key={word} aria-hidden="true" style={{ animationDelay: `${index * 80}ms` }}>{t(word)} </span>)}
          </h1>
          <p>{t('One calm place to review what readers report, look after posts and people, and see how the week is going.')}</p>
          <div className="landing-actions">{enter}<a className="btn btn-ghost" href="#features">{t('See what it does')}</a></div>
          <ul className="landing-orbit" aria-hidden="true">
            {FEATURES.slice(0, 5).map((feature) => <li key={feature.icon} style={{ background: feature.tone }}><Icon name={feature.icon} size={26} /></li>)}
          </ul>
        </section>

        <section id="features" className="landing-features" aria-labelledby="features-title">
          <h2 id="features-title">{t('Everything the team needs')}</h2>
          <div>
            {FEATURES.map((feature) => (
              <article key={feature.title} className="lg lg-strong" style={{ '--tone': feature.tone } as React.CSSProperties}>
                <span><Icon name={feature.icon} size={22} /></span>
                <h3>{t(feature.title)}</h3>
                <p>{t(feature.text)}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how" className="landing-how lg lg-strong" aria-labelledby="how-title">
          <h2 id="how-title">{t('From flag to decision')}</h2>
          <ol>{STEPS.map(([title, text]) => <li key={title}><strong>{t(title)}</strong><span>{t(text)}</span></li>)}</ol>
        </section>

        <section className="landing-end">
          <h2>{t('Ready when the queue is.')}</h2>
          {enter}
        </section>
      </main>
      <footer className="shell-footer muted">{t('kbog console · staff only beyond this page')}</footer>
    </div>
  )
}
