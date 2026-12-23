import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import App from './App'
import { seed_load, seed_reset } from './lib/seed'

/** Renders one URL to HTML with the data the server already fetched. Synchronous, so the seed cannot leak between requests. */
export function render(url: string, seed: Record<string, unknown>): string {
  seed_reset()
  seed_load(seed)
  try {
    return renderToString(
      <StaticRouter location={url}>
        <App />
      </StaticRouter>,
    )
  } finally {
    seed_reset()
  }
}
