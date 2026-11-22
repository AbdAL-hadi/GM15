import { zipSync, strToU8 } from 'fflate'
import type { ReportData } from './reportCalculations'
import { productValue } from './reportCalculations'
import { paymentLabel, statusLabel } from './orderUi'

export type SheetCell = string | null | { value: number; format?: 'money' }
export interface SheetData { name: string; rows: SheetCell[][] }
const amount = (minor: number | null): SheetCell => minor === null ? null : { value: minor / 100, format: 'money' }
const int = (value: number): SheetCell => ({ value })
export function buildReportSheets(report: ReportData, en: boolean): SheetData[] {
  const locale = en ? 1 : 0
  const periodText = report.period.start === null ? en ? 'All time' : 'كل الوقت' : `${new Date(report.period.start).toISOString().slice(0, 10)} — ${new Date(report.period.end! - 1).toISOString().slice(0, 10)} UTC`
  const summary: SheetCell[][] = [
    [en ? 'THETIA local demo report' : 'تقرير THETIA التجريبي المحلي'],
    [en ? 'Demo data, not actual company sales' : 'بيانات تجريبية، وليست مبيعات فعلية للشركة'],
    [en ? 'Exported at (UTC)' : 'وقت التصدير (UTC)', report.asOf],
    [en ? 'Timezone' : 'المنطقة الزمنية', 'UTC'],
    [en ? 'Order creation period' : 'فترة إنشاء الطلب', periodText],
    [en ? 'All orders' : 'إجمالي الطلبات', int(report.summary.totalOrders)],
    [en ? 'Eligible orders' : 'الطلبات المؤهلة', int(report.summary.eligibleOrders)],
    [en ? 'Pending orders' : 'طلبات قيد الانتظار', int(report.summary.pendingOrders)],
    [en ? 'Cancelled orders' : 'طلبات ملغاة', int(report.summary.cancelledOrders)],
    [en ? 'Eligible statuses' : 'الحالات المؤهلة', 'Confirmed, Shipped, Delivered'],
    [en ? 'Product value definition' : 'تعريف قيمة المنتجات', en ? 'Historical line subtotal less order discount; excludes shipping. Not collected revenue or profit.' : 'مجموع البنود التاريخية ناقص خصم الطلب، دون الشحن. ليست إيرادًا محصلًا أو ربحًا.'],
    [en ? 'Average definition' : 'تعريف المتوسط', en ? 'Eligible product value divided by eligible orders with calculable amounts.' : 'قيمة المنتجات المؤهلة ÷ الطلبات المؤهلة ذات المبالغ القابلة للحساب.'],
    [en ? 'Product performance definition' : 'تعريف أداء المنتجات', en ? 'Line values before order discount differ from product value after discount; discounts are not allocated to products.' : 'قيمة البنود قبل خصم الطلب تختلف عن قيمة المنتجات بعد الخصم؛ لا يُوزع الخصم على المنتجات.'],
    [en ? 'Inventory definition' : 'تعريف المخزون', en ? 'Current snapshot at export time, independent of order period.' : 'لقطة حالية وقت التصدير، مستقلة عن فترة الطلبات.'],
    [en ? 'Status caveat' : 'تنبيه الحالة', en ? 'Current status can change results for a past creation period. This is not a fixed accounting ledger.' : 'تغيير الحالة الحالية قد يغير نتائج فترة إنشاء سابقة؛ ليس سجلًا محاسبيًا ثابتًا.'],
    [en ? 'Currency' : 'العملة', report.summary.currencies.map(x => x.currency).join(', ') || 'ILS'],
    [en ? 'Currency' : 'العملة', en ? 'Eligible product value' : 'قيمة المنتجات المؤهلة', en ? 'Average' : 'المتوسط', en ? 'Included orders' : 'الطلبات المحتسبة', en ? 'Excluded orders' : 'الطلبات المستبعدة'],
    ...(report.summary.currencies.length ? report.summary.currencies : [{ currency: 'ILS', productMinor: 0, averageMinor: null, includedOrders: 0, excludedOrders: 0 }]).map(x => [x.currency, amount(x.productMinor), amount(x.averageMinor), int(x.includedOrders), int(x.excludedOrders)] as SheetCell[]),
    [en ? 'Excluded reason' : 'سبب الاستبعاد', en ? 'Orders' : 'الطلبات'],
    ...Object.entries(report.summary.excludedReasons).map(([reason, count]) => [reason, int(count)] as SheetCell[]),
  ]
  const orders: SheetCell[][] = [[en ? 'Order number' : 'رقم الطلب', en ? 'Created UTC' : 'الإنشاء UTC', en ? 'Current status' : 'الحالة الحالية', en ? 'Payment status (demo)' : 'حالة الدفع التجريبية', en ? 'Currency' : 'العملة', en ? 'Units' : 'الوحدات', en ? 'Items subtotal' : 'مجموع المنتجات', en ? 'Discount' : 'الخصم', en ? 'Shipping' : 'الشحن', en ? 'Final total' : 'الإجمالي النهائي', en ? 'Product value after discount' : 'قيمة المنتجات بعد الخصم', en ? 'Financial note' : 'ملاحظة مالية']]
  for (const order of report.orders) { const value = productValue(order); orders.push([order.displayNumber, order.createdAt, statusLabel[order.status][locale], paymentLabel[order.paymentStatus][locale], order.currency, int(order.lines.reduce((sum, line) => sum + line.quantity, 0)), amount(order.subtotalMinor), amount(order.discountMinor), amount(order.shippingMinor), amount(order.totalMinor), amount(value.value), value.reason ?? (order.shippingMinor === null ? en ? 'Shipping unknown; total not final' : 'الشحن غير معروف؛ الإجمالي غير نهائي' : '')]) }
  const products: SheetCell[][] = [[en ? 'Historical product name' : 'اسم المنتج التاريخي', en ? 'Options' : 'الخيارات', en ? 'Product ID' : 'معرّف المنتج', en ? 'Option IDs' : 'معرّفات الخيارات', en ? 'Currency' : 'العملة', en ? 'Distinct orders' : 'طلبات مختلفة', en ? 'Units' : 'وحدات', en ? 'Line value before order discount' : 'قيمة البنود قبل خصم الطلب']]
  for (const row of report.products) products.push([en ? row.nameEn || row.nameAr : row.nameAr || row.nameEn, row.optionLabel, row.productId, row.variantId, row.currency, int(row.orders), int(row.units), amount(row.lineValueMinor)])
  const inventory: SheetCell[][] = [[en ? 'Current inventory snapshot (UTC)' : 'لقطة المخزون الحالية (UTC)', report.asOf], [en ? 'Product' : 'المنتج', en ? 'Option' : 'الخيار', en ? 'Product ID' : 'معرّف المنتج', en ? 'Option ID' : 'معرّف الخيار', en ? 'Quantity (selling units)' : 'الكمية (وحدات بيع)', en ? 'Low threshold' : 'حد الانخفاض', en ? 'State' : 'الحالة', en ? 'Archived' : 'مؤرشف', en ? 'Disabled option' : 'خيار غير مفعّل']]
  for (const row of report.inventory) inventory.push([en ? row.productEn : row.productAr, row.optionLabel, row.productId, row.variantId, row.quantity === null ? en ? 'Undefined' : 'غير محدد' : int(row.quantity), row.threshold === null ? en ? 'Undefined' : 'غير محدد' : int(row.threshold), row.state, row.archived ? en ? 'Yes' : 'نعم' : en ? 'No' : 'لا', row.disabled ? en ? 'Yes' : 'نعم' : en ? 'No' : 'لا'])
  return [{ name: 'Summary', rows: summary }, { name: 'Orders', rows: orders }, { name: 'Products', rows: products }, { name: 'Inventory', rows: inventory }]
}
const xmlEscape = (value: string) => [...value].filter(char => { const code = char.charCodeAt(0); return code >= 32 || code === 9 || code === 10 || code === 13 }).join('').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
const column = (index: number) => { let text = ''; for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) text = String.fromCharCode(65 + (n - 1) % 26) + text; return text }
const cellXml = (cell: SheetCell, row: number, col: number, heading: boolean) => {
  if (cell === null) return ''
  const address = `${column(col)}${row}`
  if (typeof cell === 'string') return `<c r="${address}" t="inlineStr"${heading ? ' s="2"' : ''}><is><t xml:space="preserve">${xmlEscape(cell)}</t></is></c>`
  if (!Number.isFinite(cell.value)) throw Error('Non-finite spreadsheet value')
  return `<c r="${address}"${cell.format === 'money' ? ' s="1"' : ''}><v>${cell.value}</v></c>`
}
const worksheet = (sheet: SheetData) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="12" width="23" customWidth="1"/></cols><sheetData>${sheet.rows.map((row, i) => `<row r="${i + 1}">${row.map((cell, j) => cellXml(cell, i + 1, j, i === 0)).join('')}</row>`).join('')}</sheetData></worksheet>`
export function buildReportXlsx(report: ReportData, en: boolean): Uint8Array {
  if (report.period.error) throw Error('Invalid period')
  const sheets = buildReportSheets(report, en)
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, i) => `<sheet name="${sheet.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Aptos"/></font><font><b/><sz val="11"/><name val="Aptos"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`
  const files: Record<string, Uint8Array> = { '[Content_Types].xml': strToU8(types), '_rels/.rels': strToU8(rels), 'xl/workbook.xml': strToU8(workbook), 'xl/_rels/workbook.xml.rels': strToU8(workbookRels), 'xl/styles.xml': strToU8(styles) }
  sheets.forEach((sheet, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(worksheet(sheet)) })
  return zipSync(files, { level: 6 })
}
