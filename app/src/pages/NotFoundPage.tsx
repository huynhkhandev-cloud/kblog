import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <section className="panel lg lg-strong" style={{ maxWidth: 560, margin: '0 auto', textAlign: 'center' }}>
      <h1>Page not found</h1>
      <p className="muted">The page you are looking for does not exist or has moved.</p>
      <Link className="btn btn-primary" to="/">Back to latest</Link>
    </section>
  )
}
