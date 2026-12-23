/**
 * 访问统计专用的时间工具（统一按统计时区计算）。
 *
 * 为什么要单独一套：Docker 容器和很多云主机的系统时区是 UTC，
 * 直接用 new Date().getHours() / getMonth() 会把「晚上 8 点以后的访问」算到第二天。
 * 这里所有「某天 / 某周 / 某月 / 几点」的判断都显式按 STATS_TZ 换算。
 */

const TZ = process.env.STATS_TZ || 'Asia/Shanghai';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

let formatter = null;
function getFormatter() {
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
      hourCycle: 'h23'
    });
  }
  return formatter;
}

const pad = (n) => String(n).padStart(2, '0');

/** 把一个时间点拆成统计时区下的 年/月/日/时/分/秒/星期 */
export function getZonedParts(date = new Date()) {
  const parts = {};
  for (const p of getFormatter().formatToParts(date)) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
    weekday: WEEKDAYS.indexOf(parts.weekday) // 0=周日 … 6=周六
  };
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDay(day) {
  if (typeof day !== 'string' || !DAY_RE.test(day)) return false;
  const [y, m, d] = day.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  return new Date(Date.UTC(y, m - 1, d)).getUTCMonth() === m - 1;
}

/** 某个时间点对应的日期键 YYYY-MM-DD */
export function dayKey(date = new Date()) {
  const p = getZonedParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** 某个时间点对应的小时（0-23） */
export function hourOf(date = new Date()) {
  return getZonedParts(date).hour;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayToUtc(day) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcToDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** day 加减 n 天 */
export function addDays(day, n) {
  return utcToDay(dayToUtc(day) + n * DAY_MS);
}

/** 该日期所在周的周一（一周从周一开始） */
export function weekStart(day) {
  const weekday = new Date(dayToUtc(day)).getUTCDay(); // 0=周日
  return addDays(day, weekday === 0 ? -6 : 1 - weekday);
}

/** 该日期所在月的一号 */
export function monthStart(day) {
  return `${day.slice(0, 7)}-01`;
}

/** 两个日期键之间连续的每一天（含首尾） */
export function eachDay(startDay, endDay) {
  const out = [];
  for (let ms = dayToUtc(startDay); ms <= dayToUtc(endDay); ms += DAY_MS) {
    out.push(utcToDay(ms));
  }
  return out;
}

/** 两个日期键相差的天数（含首尾） */
export function countDays(startDay, endDay) {
  return Math.round((dayToUtc(endDay) - dayToUtc(startDay)) / DAY_MS) + 1;
}

/**
 * 日期键对应「统计时区当天 00:00」的 UTC 时间戳。
 * ClickLog 这类只存了时间戳、没存日期键的表，按天筛选时要用它换算边界。
 */
export function dayStartUtc(day) {
  const asUtc = dayToUtc(day);
  const p = getZonedParts(new Date(asUtc));
  const wallClock = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offset = wallClock - asUtc; // 统计时区相对 UTC 的偏移（毫秒）
  return asUtc - offset;
}

/** 导出给配置页/接口展示用 */
export const STATS_TZ = TZ;
