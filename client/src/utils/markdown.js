import { marked } from 'marked'
import DOMPurify from 'dompurify'

marked.setOptions({ gfm: true, breaks: true })

let hooked = false
function ensureHooks() {
  if (hooked) return
  hooked = true
  // 外链新窗口打开并加 noopener；图片懒加载
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || ''
      if (/^https?:\/\//i.test(href)) {
        node.setAttribute('target', '_blank')
        node.setAttribute('rel', 'noopener noreferrer nofollow')
      }
    }
    if (node.tagName === 'IMG') {
      node.setAttribute('loading', 'lazy')
      node.setAttribute('decoding', 'async')
    }
  })
}

/**
 * Markdown → 安全 HTML + 目录提取（单次 DOMParser 遍历，避免详情页二次解析）。
 * 虽然文章只由管理员撰写，仍统一用 DOMPurify 消毒，
 * 避免账号泄露或误粘贴脚本时在前台被 XSS 执行。
 */
export function renderMarkdownWithToc(md) {
  ensureHooks()
  const html = marked.parse(String(md || ''), { async: false, gfm: true, breaks: true })
  const clean = DOMPurify.sanitize(html)
  if (typeof DOMParser === 'undefined') return { html: clean, toc: [] }
  const doc = new DOMParser().parseFromString(clean, 'text/html')
  let changed = false
  // 同一段落里并排写多张图片时，输出为一行多列网格（最多 4 列）
  doc.querySelectorAll('p').forEach((el) => {
    const nodes = Array.from(el.childNodes).filter((n) => !(n.nodeType === 3 && !n.textContent.trim()))
    if (nodes.length < 2 || !nodes.every((n) => n.nodeType === 1 && n.tagName === 'IMG')) return
    el.classList.add('img-row', `img-row-${Math.min(nodes.length, 4)}`)
    changed = true
  })
  // 同步提取 h1~h3 目录并补齐锚点 id
  const toc = []
  doc.querySelectorAll('h1, h2, h3').forEach((el, i) => {
    const text = (el.textContent || '').trim()
    if (!text) return
    const id = `article-heading-${i + 1}`
    el.id = id
    toc.push({ id, text, level: Number(el.tagName.slice(1)) })
    changed = true
  })
  return { html: changed ? doc.body.innerHTML : clean, toc }
}

export function renderMarkdown(md) {
  return renderMarkdownWithToc(md).html
}

/** 去掉 Markdown 标记取纯文本（列表摘要/字数展示用） */
export function stripMarkdown(md) {
  let text = String(md || '')
  text = text.replace(/```[\s\S]*?```/g, ' ')
  text = text.replace(/`[^`]*`/g, ' ')
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  text = text.replace(/<[^>]+>/g, ' ')
  text = text.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
  text = text.replace(/[*_~|]+/g, ' ')
  return text.replace(/\s+/g, ' ').trim()
}

/** 与后端一致的字数口径：中文按字、英文按词 */
export function countWords(md) {
  const text = stripMarkdown(md)
  const cjk = (text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length
  const rest = text.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ')
  const latin = (rest.match(/[A-Za-z0-9]+/g) || []).length
  return cjk + latin
}
