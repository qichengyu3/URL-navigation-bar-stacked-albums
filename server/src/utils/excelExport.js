import ExcelJS from 'exceljs';

/**
 * 防止 Excel / CSV 公式注入（DDE / Formula Injection）：
 * 单元格文本若以 =, +, -, @, \t, \r 开头，前置单引号 ' 使其按纯文本展示。
 */
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeExcelCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const str = String(value);
  if (!str) return '';
  return FORMULA_PREFIX_RE.test(str) ? `'${str}` : str;
}

/**
 * 将多个工作表定义生成 .xlsx Buffer。
 * @param {Array<{ name: string, rows: Array<Record<string, any>>, colWidths?: number[], emptyMessage?: string }>} sheets
 * @returns {Promise<Buffer>}
 */
export async function buildWorkbookBuffer(sheets) {
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();

  for (const def of sheets) {
    const safeName = String(def.name || 'Sheet').slice(0, 31);
    const worksheet = workbook.addWorksheet(safeName);
    const rawRows =
      Array.isArray(def.rows) && def.rows.length > 0
        ? def.rows
        : [{ 提示: def.emptyMessage || '没有数据' }];

    const keys = Object.keys(rawRows[0]);
    worksheet.columns = keys.map((key, idx) => ({
      header: sanitizeExcelCell(key),
      key,
      width: (def.colWidths && def.colWidths[idx]) || 20
    }));

    for (const row of rawRows) {
      const sanitized = {};
      for (const key of keys) {
        sanitized[key] = sanitizeExcelCell(row[key]);
      }
      worksheet.addRow(sanitized);
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
