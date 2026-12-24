/**
 * Turns what the visual editor holds back into the Markdown the server stores.
 * Only what the server's renderer keeps is written; anything else comes through as its text.
 */
const BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'PRE', 'BLOCKQUOTE', 'HR', 'TABLE'])

const escape_text = (text: string) => text.replace(/\u00a0/g, ' ').replace(/[\\`*_[\]<]/g, '\\$&')
/** Characters that would start a list, heading or quote when they open a line. */
const escape_line = (line: string) => line.replace(/^(\s*)([#>+-])/, '$1\\$2').replace(/^(\s*\d+)([.)])/, '$1\\$2')

/** Emphasis markers must touch the words, so surrounding spaces move outside them. */
function mark(inner: string, marker: string): string {
  const [, before, text, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!
  return text ? `${before}${marker}${text}${marker}${after}` : inner
}

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escape_text(node.textContent ?? '')
  if (!(node instanceof HTMLElement)) return ''
  const inner = () => Array.from(node.childNodes, inline).join('')
  switch (node.tagName) {
    case 'BR': return '\n'
    case 'STRONG': case 'B': return mark(inner(), '**')
    case 'EM': case 'I': return mark(inner(), '*')
    case 'DEL': case 'S': case 'STRIKE': return mark(inner(), '~~')
    case 'CODE': return `\`${node.textContent ?? ''}\``
    case 'A': {
      const href = node.getAttribute('href')
      return href ? `[${inner()}](${href.replace(/[()\s]/g, encodeURIComponent)})` : inner()
    }
    case 'IMG': return `![${escape_text(node.getAttribute('alt') ?? '')}](${node.getAttribute('src') ?? ''})`
    default: return inner()
  }
}

const paragraph = (text: string) => text.replace(/^\n+|\n+$/g, '').split('\n').map((line) => escape_line(line.trim())).join('  \n').trim()

function list(node: HTMLElement): string {
  const ordered = node.tagName === 'OL'
  return Array.from(node.children).filter((item) => item.tagName === 'LI').map((item, index) => {
    const marker = ordered ? `${index + 1}. ` : '- '
    return marker + blocks(item).join('\n').replace(/\n/g, `\n${' '.repeat(marker.length)}`)
  }).join('\n')
}

function table(node: HTMLElement): string {
  const rows = Array.from(node.querySelectorAll('tr'), (row) => Array.from(row.children, (cell) => inline(cell).replace(/\n/g, ' ').replace(/\|/g, '\\|').trim()))
  if (rows.length === 0) return ''
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`
  return [line(rows[0]!), line(rows[0]!.map(() => '---')), ...rows.slice(1).map(line)].join('\n')
}

function block(node: HTMLElement): string[] {
  const tag = node.tagName
  if (tag === 'HR') return ['---']
  if (tag === 'UL' || tag === 'OL') return [list(node)]
  if (tag === 'TABLE') return [table(node)]
  if (tag === 'PRE') {
    // New lines typed in a code block arrive as <br> or as wrappers, not as characters.
    const copy = node.cloneNode(true) as HTMLElement
    copy.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
    copy.querySelectorAll('div, p').forEach((line) => line.prepend('\n'))
    return [`\`\`\`\n${(copy.textContent ?? '').replace(/^\n|\n$/g, '')}\n\`\`\``]
  }
  if (tag === 'BLOCKQUOTE') return [blocks(node).join('\n\n').replace(/^/gm, '> ')]
  if (/^H[1-6]$/.test(tag)) {
    const text = Array.from(node.childNodes, inline).join('').replace(/\n/g, ' ').trim()
    return text ? [`${'#'.repeat(Number(tag[1]))} ${text}`] : []
  }
  return blocks(node)
}

/** Loose text between block elements becomes a paragraph of its own. */
function blocks(parent: Element): string[] {
  const out: string[] = []
  let loose = ''
  const flush = () => { const text = paragraph(loose); if (text) out.push(text); loose = '' }
  for (const child of parent.childNodes) {
    if (child instanceof HTMLElement && BLOCKS.has(child.tagName)) { flush(); out.push(...block(child).filter(Boolean)) }
    else loose += inline(child)
  }
  flush()
  return out
}

export function html_to_markdown(root: Element): string {
  return blocks(root).join('\n\n')
}
