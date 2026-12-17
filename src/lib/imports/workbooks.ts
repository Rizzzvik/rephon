import ExcelJS from "exceljs";
import JSZip from "jszip";

export const REPAIR_PRICE_SOURCE_WORKBOOK = "REPHON_24X7_COMPLETE_MODEL_CATALOGUE_2019_2026.xlsx";
export const WORKBOOKS = ["DEVICE_MASTER.xlsx", "REPAIR_MASTER.xlsx", "SERVICE_PROVIDER_MASTER.xlsx", "REPAIR_PRICE_MASTER.xlsx"] as const;
export type ImportWorkbook = typeof WORKBOOKS[number];
type SheetSpec = { required: string[]; key: string[]; optional?: boolean };

export const REPAIR_COMPONENT_PRICE_COLUMNS = [
  { column: "Display / Screen (INR)", code: "DSP001", name: "Display / Screen" },
  { column: "Battery (INR)", code: "BAT001", name: "Battery" },
  { column: "Charging Port (INR)", code: "CHG001", name: "Charging Port" },
  { column: "Camera Module (INR)", code: "CAM001", name: "Camera Module" },
  { column: "Motherboard / Logic Board (INR)", code: "MB001", name: "Motherboard / Logic Board" },
  { column: "Loudspeaker (INR)", code: "SPK001", name: "Loudspeaker" },
  { column: "Microphone (INR)", code: "MIC001", name: "Microphone" },
  { column: "Earpiece (INR)", code: "EAR001", name: "Earpiece" },
  { column: "Back Panel / Glass (INR)", code: "BACK001", name: "Back Panel / Glass" },
  { column: "Frame / Housing (INR)", code: "FRAME001", name: "Frame / Housing" },
  { column: "Buttons (INR)", code: "BTN001", name: "Buttons" },
  { column: "Network / SIM (INR)", code: "NET001", name: "Network / SIM" },
  { column: "Software / OS (INR)", code: "SOFT001", name: "Software / OS" },
  { column: "Water / Liquid Damage Diagnosis (INR)", code: "WTR001", name: "Water / Liquid Damage Diagnosis" },
  { column: "Fingerprint / Face Unlock (INR)", code: "BIO001", name: "Fingerprint / Face Unlock" },
  { column: "Sensors (INR)", code: "SEN001", name: "Sensors" },
  { column: "Vibration Motor (INR)", code: "VIB001", name: "Vibration Motor" },
  { column: "Wireless Charging (INR)", code: "WLS001", name: "Wireless Charging" },
] as const;
const REPAIR_IDENTITY_COLUMNS = ["brand_code", "brand_name", "model_code", "model_name"];

const specs: Record<ImportWorkbook, Record<string, SheetSpec>> = {
  "DEVICE_MASTER.xlsx": {
    BRAND_REGISTRY: { required: ["brand_code","brand_name","brand_slug","product_category","status"], key: ["brand_code"] },
    PHONE_MODELS: { required: ["brand_code","model_code","model_name","model_slug","device_type","status"], key: ["brand_code","model_code"] },
    DEVICE_VARIANTS: { required: ["brand_code","model_code","variant_code","storage_gb","status"], key: ["brand_code","model_code","variant_code"] },
  },
  "REPAIR_MASTER.xlsx": {
    REPAIR_ISSUES: { required: ["issue_code","issue_name","status"], key: ["issue_code"] },
    REPAIR_PRICES: { required: ["device_code","issue_code","verified","status"], key: ["device_code","issue_code","part_grade","city","provider_code","valid_from"] },
    REPAIR_COMPONENTS: { required: ["component_code","component_name","status"], key: ["component_code"], optional: true },
    REPAIR_COMPONENT_PRICES: { required: ["device_code","component_code","verified","status"], key: ["device_code","component_code","part_grade","city","provider_code","valid_from"], optional: true },
  },
  "SERVICE_PROVIDER_MASTER.xlsx": { PROVIDERS: { required: ["provider_code","business_name","status"], key: ["provider_code"] } },
  "REPAIR_PRICE_MASTER.xlsx": {
    REPAIR_NET_PRICE_WIDE: { required: REPAIR_IDENTITY_COLUMNS, key: ["brand_code","model_code"] },
  },
};
const knownFields: Record<string, string[]> = {
  BRAND_REGISTRY: ["brand_code","brand_name","brand_slug","product_category","status","notes"],
  PHONE_MODELS: ["brand_code","model_code","brand_name","model_name","model_slug","launch_year","device_type","specifications_json","status","source_reference","verification_status","notes"],
  DEVICE_VARIANTS: ["device_code","brand_code","model_code","variant_code","brand_name","model_name","ram_gb","storage_gb","colour","region","sku","status","repair_enabled","original_price_inr","original_reference_price_inr","original_price_basis","launch_year","notes"],
  REPAIR_ISSUES: ["issue_code","issue_name","issue_category","description","status"],
  REPAIR_PRICES: ["device_code","brand_code","issue_code","part_type","part_grade","part_cost_inr","labour_cost_inr","logistics_cost_inr","margin_inr","customer_price_inr","warranty_days","city","provider_code","valid_from","valid_to","verified","status","notes"],
  REPAIR_COMPONENTS: ["component_code","component_name","related_issue_code","pricing_basis","notes","status"],
  REPAIR_COMPONENT_PRICES: ["device_code","brand_code","component_code","part_number_or_description","part_grade","part_cost_inr","labour_cost_inr","logistics_cost_inr","margin_inr","customer_price_inr","warranty_days","city","provider_code","valid_from","valid_to","verified","status","notes"],
  PROVIDERS: ["provider_code","business_name","provider_type","contact_person","phone_e164","email","city","area","full_address","services_offered","working_hours","status","notes"],
  REPAIR_NET_PRICE_WIDE: [...REPAIR_IDENTITY_COLUMNS, ...REPAIR_COMPONENT_PRICE_COLUMNS.map((part) => part.column)],
};

export type ImportIssue = { sheet: string; row: number; severity: "error" | "warning" | "duplicate"; field?: string; message: string; data?: Record<string, unknown> };
export type ParsedWorkbook = { workbook: ImportWorkbook; sheets: Array<{ name: string; headers: string[]; recognized: string[]; unknown: string[]; missing: string[]; rowCount: number; informationOnly?: boolean; dataNotStaged?: boolean }>; rows: Record<string, Array<Record<string, unknown>>>; documentation: Record<string, unknown[][]>; issues: ImportIssue[]; totalRows: number };

function cellValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value && typeof value === "object" && "result" in value) return cellValue((value as {result:unknown}).result);
  if (value && typeof value === "object" && ("formula" in value || "sharedFormula" in value)) return null;
  if (value && typeof value === "object" && "text" in value) return cellValue((value as {text:unknown}).text);
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return value ?? null;
}
function filled(row: Record<string, unknown>) { return Object.values(row).some((value) => value !== null && value !== ""); }
function canonical(value: unknown) { return String(value ?? "").trim(); }
function unknownPlaceholder(row: Record<string, unknown>) { return canonical(row.variant_code) === "00" && (row.storage_gb == null || row.storage_gb === ""); }
function codeForVariant(row: Record<string, unknown>) { return `${canonical(row.brand_code).padStart(2,"0")}${canonical(row.model_code).padStart(3,"0")}${canonical(row.variant_code).padStart(2,"0")}`; }

function rowValues(row:ExcelJS.Row){const values:unknown[]=[];row.eachCell({includeEmpty:true},(cell,col)=>{values[col-1]=cellValue(cell.value);});return values;}

// ExcelJS expects the standard OOXML comments paths. The supplied templates use
// absolute, nested comment/VML targets, which Excel accepts but ExcelJS 4.x does not.
async function normalizeWorkbookCommentPaths(buffer:Buffer):Promise<Buffer>{
  const archive=await JSZip.loadAsync(buffer as never);let changed=false;
  for(const [path,file] of Object.entries(archive.files)){
    if(file.dir)continue;
    const commentPath=path.match(/^xl\/comments\/comment(\d+)\.xml$/);
    const vmlPath=path.match(/^xl\/drawings\/commentsDrawing(\d+)\.vml$/);
    if(commentPath){archive.file(`xl/comments${commentPath[1]}.xml`,await file.async("nodebuffer"));changed=true;}
    if(vmlPath){archive.file(`xl/drawings/vmlDrawing${vmlPath[1]}.vml`,await file.async("nodebuffer"));changed=true;}
    if(path.startsWith("xl/worksheets/_rels/")&&path.endsWith(".rels")){
      const xml=await file.async("string");
      const normalized=xml.replace(/Target="\/xl\/comments\/comment(\d+)\.xml"/g,'Target="../comments$1.xml"').replace(/Target="\/xl\/drawings\/commentsDrawing(\d+)\.vml"/g,'Target="../drawings/vmlDrawing$1.vml"').replace(/Target="\/xl\/tables\/(table\d+\.xml)"/g,'Target="../tables/$1"');
      if(normalized!==xml){archive.file(path,normalized);changed=true;}
    }
  }
  return changed?await archive.generateAsync({type:"nodebuffer"}) as Buffer:buffer;
}

export async function parseWorkbook(buffer: Buffer, workbook: ImportWorkbook): Promise<ParsedWorkbook> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await normalizeWorkbookCommentPaths(buffer) as never);
  const workbookSpecs = specs[workbook];
  const sheets: ParsedWorkbook["sheets"] = [];
  const rows: ParsedWorkbook["rows"] = {};
  const documentation: ParsedWorkbook["documentation"] = {};
  const issues: ImportIssue[] = [];
  let totalRows = 0;
  for (const [sheetName, spec] of Object.entries(workbookSpecs)) {
    const sheet = book.getWorksheet(sheetName);
    if (!sheet) {
      if (!spec.optional) issues.push({ sheet: sheetName, row: 1, severity: "error", message: "Required worksheet is missing." });
      sheets.push({ name: sheetName, headers: [], recognized: [], unknown: [], missing: spec.optional ? [] : spec.required, rowCount: 0 });
      rows[sheetName] = [];
      continue;
    }
    const matrix:unknown[][]=[];
    for(let rowIndex=1;rowIndex<=sheet.rowCount;rowIndex++){const values=rowValues(sheet.getRow(rowIndex));matrix.push(values);}
    const headers = (matrix[0] ?? []).map((value) => canonical(value));
    const missing = spec.required.filter((key) => !headers.includes(key));
    if (sheetName === "REPAIR_NET_PRICE_WIDE") missing.push(...REPAIR_COMPONENT_PRICE_COLUMNS.map((part) => part.column).filter((column) => !headers.includes(column)));
    const recognized = headers.filter((header) => knownFields[sheetName]?.includes(header));
    const unknown = headers.filter((header) => header && !knownFields[sheetName]?.includes(header));
    if (missing.length) issues.push({ sheet: sheetName, row: 1, severity: "error", message: `Missing required columns: ${missing.join(", ")}.` });
    if (unknown.length) issues.push({ sheet: sheetName, row: 1, severity: "error", message: `Unmapped columns must be mapped before import: ${unknown.join(", ")}.` });
    const dataRows: Array<Record<string, unknown>> = [];
    for (let index = 1; index < matrix.length; index++) {
      const source = matrix[index] ?? [];
      const row: Record<string, unknown> = {};
      headers.forEach((header, col) => { if (header) row[header] = cellValue(source[col]); });
      for (const [field, value] of Object.entries(row)) if (typeof value === "string" && value.startsWith("#")) issues.push({ sheet: sheetName, row: index + 1, severity: "error", field, message: `Spreadsheet formula error in ${field}.`, data: row });
      // DEVICE_VARIANTS A-column contains a template formula; derive the identifier from its code components.
      if (sheetName === "DEVICE_VARIANTS" && !canonical(row.device_code) && row.brand_code && row.model_code && row.variant_code) row.device_code = codeForVariant(row);
      if (!filled(row)) continue;
      dataRows.push(row);
      const unknownVariantPlaceholder = sheetName === "DEVICE_VARIANTS" && unknownPlaceholder(row);
      for (const field of spec.required) if ((row[field] === null || row[field] === "") && !(unknownVariantPlaceholder && field === "storage_gb")) issues.push({ sheet: sheetName, row: index + 1, severity: "error", field, message: `Required value “${field}” is empty.`, data: row });
      if (unknownVariantPlaceholder) issues.push({ sheet: sheetName, row: index + 1, severity: "warning", field: "variant_code", message: "Unknown configuration placeholder retained for reference; it will not be imported as a sellable variant.", data: row });
    }
    const seen = new Set<string>();
    dataRows.forEach((row, index) => {
      const identity = spec.key.map((field) => canonical(row[field])).join("|").toLowerCase();
      if (identity.replaceAll("|", "")) {
        if (seen.has(identity)) issues.push({ sheet: sheetName, row: index + 2, severity: "duplicate", message: `Duplicate key: ${identity}.`, data: row });
        else seen.add(identity);
      }
    });
    if (sheetName === "DEVICE_VARIANTS") dataRows.forEach((row, index) => {
      const code = canonical(row.device_code);
      if (!/^\d{7}$/.test(code)) issues.push({ sheet: sheetName, row: index + 2, severity: "error", field: "device_code", message: "Device code must contain exactly seven digits (BBMMM VV, without spaces).", data: row });
      const expectedCode = codeForVariant(row);
      if (code && /^\d{2}$/.test(canonical(row.brand_code).padStart(2,"0")) && /^\d{3}$/.test(canonical(row.model_code).padStart(3,"0")) && /^\d{2}$/.test(canonical(row.variant_code).padStart(2,"0")) && code !== expectedCode) issues.push({ sheet: sheetName, row: index + 2, severity: "error", field: "device_code", message: `Device code must match brand/model/variant as ${expectedCode}.`, data: row });
      if (canonical(row.variant_code) === "00" && !unknownPlaceholder(row)) issues.push({ sheet: sheetName, row: index + 2, severity: "warning", field: "variant_code", message: "Variant 00 is reserved for unknown variants and should not describe a known configuration.", data: row });
      for (const field of ["ram_gb","storage_gb"]) if (row[field] != null && row[field] !== "" && (!Number.isFinite(Number(row[field])) || Number(row[field]) <= 0)) issues.push({ sheet: sheetName, row: index + 2, severity: "error", field, message: `${field} must be a positive number.`, data: row });
    });
    if (sheetName === "PHONE_MODELS") dataRows.forEach((row,index)=>{if(!["smartphone","feature_phone","tablet","laptop","other"].includes(canonical(row.device_type)))issues.push({sheet:sheetName,row:index+2,severity:"error",field:"device_type",message:"device_type must be smartphone, feature_phone, tablet, laptop, or other.",data:row});});
    if (["REPAIR_PRICES","REPAIR_COMPONENT_PRICES"].includes(sheetName)) dataRows.forEach((row,index) => {
      for (const field of ["verified","status"]) if (![0,1,"0","1",true,false].includes(row[field] as never)) issues.push({ sheet: sheetName, row: index + 2, severity: "error", field, message: `${field} must be 0 or 1.`, data: row });
      for (const field of ["customer_price_inr","part_cost_inr","labour_cost_inr","logistics_cost_inr","margin_inr"]) if (row[field] != null && row[field] !== "" && (!Number.isFinite(Number(row[field])) || Number(row[field]) < 0)) issues.push({ sheet: sheetName, row: index + 2, severity: "error", field, message: `${field} must be zero or a positive number.`, data: row });
      if ((canonical(row.status) === "1" || row.status === true) && (row.customer_price_inr == null || row.customer_price_inr === "")) issues.push({ sheet: sheetName, row: index + 2, severity: "error", field: "customer_price_inr", message: "An active repair row needs a customer price. Leave it inactive until a workbook price is available.", data: row });
      if (row.valid_from && row.valid_to && String(row.valid_to) < String(row.valid_from)) issues.push({ sheet: sheetName, row: index + 2, severity: "error", field: "valid_to", message: "valid_to cannot be earlier than valid_from.", data: row });
    });
    if (sheetName === "REPAIR_NET_PRICE_WIDE") dataRows.forEach((row, index) => {
      for (const { column } of REPAIR_COMPONENT_PRICE_COLUMNS) {
        const price = row[column];
        if (price !== null && price !== "" && (!Number.isFinite(Number(price)) || Number(price) < 0)) issues.push({ sheet: sheetName, row: index + 2, severity: "error", field: column, message: `${column} must be zero or a positive number.`, data: row });
      }
    });
    totalRows += dataRows.length;
    rows[sheetName] = dataRows;
    sheets.push({ name: sheetName, headers, recognized, unknown, missing, rowCount: dataRows.length });
  }
  for (const sheetName of book.worksheets.map((sheet)=>sheet.name).filter((name) => !Object.hasOwn(workbookSpecs, name))) {
    const sheet=book.getWorksheet(sheetName)!;const data:unknown[][]=[];
    if (workbook === "REPAIR_PRICE_MASTER.xlsx") {
      const headers = rowValues(sheet.getRow(1)).map(canonical);
      sheets.push({ name: sheetName, headers, recognized: [], unknown: [], missing: [], rowCount: Math.max(0, sheet.rowCount - 1), informationOnly: true, dataNotStaged: true });
      issues.push({ sheet: sheetName, row: 1, severity: "error", message: "Remove unrelated worksheets. This repair price workbook accepts only REPAIR_NET_PRICE_WIDE." });
      continue;
    }
    for(let rowIndex=1;rowIndex<=sheet.rowCount;rowIndex++)data.push(rowValues(sheet.getRow(rowIndex)));
    documentation[sheetName] = data;
    sheets.push({ name: sheetName, headers: (data[0] ?? []).map(canonical), recognized: [], unknown: [], missing: [], rowCount: Math.max(0, data.length - 1), informationOnly: true });
  }
  return { workbook, sheets, rows, documentation, issues, totalRows };
}

export function mapWorkbookRows(workbook: ImportWorkbook, sheet: string, sourceRows: Array<Record<string, unknown>>) {
  const status = (value: unknown) => value === true || value === "1" || Number(value) === 1;
  if (workbook === "REPAIR_PRICE_MASTER.xlsx" && sheet === "REPAIR_NET_PRICE_WIDE") return sourceRows.map((r) => ({
    ...r,
    brand_code: canonical(r.brand_code).padStart(2, "0"), brand_name: canonical(r.brand_name),
    model_code: canonical(r.model_code).padStart(3, "0"), model_name: canonical(r.model_name),
  }));
  if (workbook === "DEVICE_MASTER.xlsx" && sheet === "BRAND_REGISTRY") return sourceRows.map((r) => ({ brand_code: canonical(r.brand_code).padStart(2,"0"), name: canonical(r.brand_name), slug: canonical(r.brand_slug), product_category: canonical(r.product_category), status: status(r.status) ? 1 : 0, is_active: status(r.status), notes: r.notes ?? null }));
  if (workbook === "DEVICE_MASTER.xlsx" && sheet === "PHONE_MODELS") return sourceRows;
  if (workbook === "DEVICE_MASTER.xlsx" && sheet === "DEVICE_VARIANTS") return sourceRows;
  if (workbook === "REPAIR_MASTER.xlsx" && sheet === "REPAIR_ISSUES") return sourceRows.map((r) => ({ issue_code: canonical(r.issue_code), issue_name: canonical(r.issue_name), issue_category: r.issue_category ?? null, description: r.description ?? null, status: status(r.status) ? 1 : 0 }));
  if (workbook === "REPAIR_MASTER.xlsx" && sheet === "REPAIR_PRICES") return sourceRows;
  if (workbook === "REPAIR_MASTER.xlsx" && sheet === "REPAIR_COMPONENTS") return sourceRows;
  if (workbook === "REPAIR_MASTER.xlsx" && sheet === "REPAIR_COMPONENT_PRICES") return sourceRows;
  if (workbook === "SERVICE_PROVIDER_MASTER.xlsx" && sheet === "PROVIDERS") return sourceRows.map((r) => ({ provider_code: canonical(r.provider_code), business_name: canonical(r.business_name), provider_type: r.provider_type ?? null, contact_person: r.contact_person ?? null, phone_e164: r.phone_e164 ?? null, email: r.email ?? null, city: r.city ?? null, area: r.area ?? null, full_address: r.full_address ?? null, services_offered: r.services_offered ?? null, working_hours: r.working_hours ?? null, status: status(r.status) ? 1 : 0, notes: r.notes ?? null }));
  return sourceRows;
}
