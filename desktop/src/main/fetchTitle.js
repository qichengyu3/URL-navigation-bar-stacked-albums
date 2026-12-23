import { request as httpsRequest } from 'https'
import { request as httpRequest } from 'http'
import { gunzipSync, inflateSync, brotliDecompressSync } from 'zlib'

const MAX_BYTES = 512 * 1024

/**
 * 抓取网页元信息：<title> 与描述（meta description / og:description）。
 * 只在主进程使用（Node 环境，无 CORS 限制），带超时、最多 5 跳重定向、512KB 截断。
 */
export function fetchPageMeta(url, timeout = 6000, redirects = 0) {
  return new Promise((resolve, reject) => {
    let u
    try {
      u = new URL(url)
    } catch {
      return reject(new Error('invalid url'))
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return reject(new Error('unsupported protocol'))
    }

    const mod = u.protocol === 'https:' ? httpsRequest : httpRequest
    let settled = false
    const done = (fn, val) => {
      if (settled) return
      settled = true
      fn(val)
    }

    const req = mod(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === 'https:' ? 443 : 80),
        path: u.pathname + u.search,
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          'Accept-Encoding': 'gzip, deflate, br'
        }
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume()
          if (redirects >= 5) return done(reject, new Error('too many redirects'))
          let next
          try {
            next = new URL(res.headers.location, u.href).toString()
          } catch {
            return done(reject, new Error('bad redirect'))
          }
          return fetchPageMeta(next, timeout, redirects + 1).then(
            (v) => done(resolve, v),
            (e) => done(reject, e)
          )
        }
        if (res.statusCode >= 400) {
          res.resume()
          return done(reject, new Error('http ' + res.statusCode))
        }

        const chunks = []
        let size = 0
        const finish = () => {
          if (settled) return
          settled = true
          req.destroy()
          try {
            const html = decodeBody(
              Buffer.concat(chunks),
              res.headers['content-encoding'],
              res.headers['content-type']
            )
            resolve(extractMeta(html))
          } catch (e) {
            reject(e)
          }
        }
        res.on('data', (chunk) => {
          if (settled) return
          chunks.push(chunk)
          size += chunk.length
          if (size >= MAX_BYTES) finish()
        })
        res.on('end', finish)
        res.on('error', (e) => done(reject, e))
      }
    )

    req.setTimeout(timeout, () => {
      req.destroy()
      done(reject, new Error('timeout'))
    })
    req.on('error', (e) => done(reject, e))
    req.end()
  })
}

function decodeBody(buf, encodingHeader, contentType) {
  let out = buf
  const enc = String(encodingHeader || '').toLowerCase()
  try {
    if (enc.includes('br')) out = brotliDecompressSync(buf)
    else if (enc.includes('gzip')) out = gunzipSync(buf)
    else if (enc.includes('deflate')) out = inflateSync(buf)
  } catch {
    out = buf
  }

  let charset = ''
  const m = /charset\s*=\s*["']?([\w-]+)/i.exec(String(contentType || ''))
  if (m) charset = m[1].toLowerCase()
  if (!charset) {
    const head = out.subarray(0, 4096).toString('latin1')
    const m2 = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(head)
    if (m2) charset = m2[1].toLowerCase()
  }
  if (charset === 'gb2312') charset = 'gbk'
  try {
    return new TextDecoder(charset || 'utf-8').decode(out)
  } catch {
    return new TextDecoder('utf-8').decode(out)
  }
}

function extractMeta(html) {
  let title = ''
  const tm = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  if (tm) title = cleanText(decodeHtml(tm[1]))

  // 收集所有 <meta>，按 property / name / itemprop 归类 content
  const metaMap = {}
  const tagRe = /<meta\b[^>]*>/gi
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g
  let tag
  while ((tag = tagRe.exec(html))) {
    const attrs = {}
    let am
    attrRe.lastIndex = 0
    while ((am = attrRe.exec(tag[0]))) {
      attrs[am[1].toLowerCase()] = am[2] ?? am[3] ?? am[4] ?? ''
    }
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase()
    if (!key || !attrs.content || key in metaMap) continue
    metaMap[key] = attrs.content
  }

  if (!title) {
    const og =
      metaMap['og:title'] ||
      metaMap['twitter:title'] ||
      metaMap['application-name'] ||
      metaMap['apple-mobile-web-app-title'] ||
      ''
    if (og) title = cleanText(decodeHtml(og))
  }

  const rawDesc = metaMap['description'] || metaMap['og:description'] || metaMap['twitter:description'] || ''
  const description = cleanText(decodeHtml(rawDesc))

  return {
    title: title.slice(0, 120).trim(),
    description: description.slice(0, 200).trim()
  }
}

function cleanText(s) {
  return String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      try {
        return String.fromCodePoint(parseInt(h, 16))
      } catch {
        return ''
      }
    })
    .replace(/&#(\d+);/g, (_, d) => {
      try {
        return String.fromCodePoint(parseInt(d, 10))
      } catch {
        return ''
      }
    })
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
      switch (e.toLowerCase()) {
        case 'amp': return '&'
        case 'lt': return '<'
        case 'gt': return '>'
        case 'quot': return '"'
        case 'apos': return "'"
        case 'nbsp': return ' '
        default: return m
      }
    })
}
