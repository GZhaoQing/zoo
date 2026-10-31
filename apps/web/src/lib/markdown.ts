import DOMPurify from 'dompurify'
import { marked } from 'marked'

marked.setOptions({ gfm: true, breaks: true })

export function renderMarkdown(source: string): string {
  const html = marked.parse(source, { async: false }) as string
  return DOMPurify.sanitize(html)
}

export function isMarkdownBlob(contentType: string, language?: string): boolean {
  return (
    language === 'markdown' ||
    contentType.includes('markdown') ||
    contentType === 'text/markdown'
  )
}
