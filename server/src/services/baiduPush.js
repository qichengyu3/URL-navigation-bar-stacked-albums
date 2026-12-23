import axios from 'axios';
import { config } from '../config.js';

/**
 * 百度搜索资源平台「普通收录」API 主动推送。
 * 文档：https://ziyuan.baidu.com/college/documentinfo?id=1954
 *
 * - 未配置 BAIDU_PUSH_TOKEN 时直接跳过，不影响正常发文章
 * - 单次最多 100 条，每天有配额（看账号），返回结果里 remain 为当天剩余额度
 * - 永不抛异常，调用方 fire-and-forget 即可
 *
 * @param {string[]} urls 完整 URL 列表
 * @returns {Promise<object>} 推送结果（ok/skipped/error + 百度原始返回）
 */
export async function pushBaiduUrls(urls) {
  const token = config.baiduPushToken;
  if (!token) return { ok: false, skipped: true, reason: 'BAIDU_PUSH_TOKEN 未配置' };

  const list = Array.from(
    new Set((urls || []).filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u)))
  ).slice(0, 100);
  if (!list.length) return { ok: false, skipped: true, reason: '没有可推送的 URL' };

  // 百度接口的 site 参数只要主机名（如 nav.example.com），带 https:// 协议会返回 400 site init fail
  let siteHost = config.siteUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  try {
    siteHost = new URL(config.siteUrl).host;
  } catch {
    /* 保留上面正则兜底结果 */
  }
  const endpoint =
    `http://data.zz.baidu.com/urls?site=${encodeURIComponent(siteHost)}` +
    `&token=${encodeURIComponent(token)}`;

  try {
    const { data } = await axios.post(endpoint, list.join('\n'), {
      headers: { 'Content-Type': 'text/plain' },
      // 发布接口会等推送结果，超时压短一点，百度超时也不拖慢保存
      timeout: 5000
    });
    return { ok: true, sent: list.length, result: data };
  } catch (err) {
    const data = err?.response?.data;
    return {
      ok: false,
      sent: 0,
      error: data?.message || err?.message || '推送失败',
      result: data || null
    };
  }
}
