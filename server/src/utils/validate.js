/**
 * 通用参数校验小工具。
 */

/** 解析路径/查询参数里的正整数 id；非法值（空、非数字、<=0、小数）一律返回 null */
export function parseId(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}
