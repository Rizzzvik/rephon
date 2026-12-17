import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { parseWorkbook, REPAIR_COMPONENT_PRICE_COLUMNS } from "../src/lib/imports/workbooks.ts";

async function workbook(sheets: Record<string, unknown[][]>) {
  const book = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) { const sheet = book.addWorksheet(name); rows.forEach((row) => sheet.addRow(row)); }
  return Buffer.from(await book.xlsx.writeBuffer());
}

test("V2 unknown device placeholders are warnings, not sellable variant rows", async () => {
  const parsed = await parseWorkbook(await workbook({
    BRAND_REGISTRY: [["brand_code","brand_name","brand_slug","product_category","status"], ["15","Samsung","samsung","Smartphones",1]],
    PHONE_MODELS: [["brand_code","model_code","model_name","model_slug","device_type","status"], ["15","006","Galaxy A37","galaxy-a37","smartphone",1]],
    DEVICE_VARIANTS: [["device_code","brand_code","model_code","variant_code","storage_gb","colour","status"], ["1500600","15","006","00",null,"Unspecified",1]],
  }), "DEVICE_MASTER.xlsx");
  assert.equal(parsed.issues.filter((issue) => issue.severity === "error").length, 0);
  assert.ok(parsed.issues.some((issue) => issue.severity === "warning" && issue.message.includes("will not be imported")));
});

test("repair price master accepts repair rows and rejects unrelated worksheets", async () => {
  const headers = ["brand_code","brand_name","model_code","model_name",...REPAIR_COMPONENT_PRICE_COLUMNS.map((part) => part.column)];
  const repair = await parseWorkbook(await workbook({
    REPAIR_NET_PRICE_WIDE: [headers, ["14","Apple","013","iPhone 13",8500,...Array(17).fill(null)]],
  }), "REPAIR_PRICE_MASTER.xlsx");
  assert.equal(repair.rows.REPAIR_NET_PRICE_WIDE.length, 1);
  assert.equal(repair.issues.length, 0);

  const withResale = await parseWorkbook(await workbook({
    REPAIR_NET_PRICE_WIDE: [headers],
    SELL_PRICES: [["model_code","sell_price_inr"]],
  }), "REPAIR_PRICE_MASTER.xlsx");
  assert.ok(withResale.issues.some((issue) => issue.severity === "error" && issue.message.includes("Remove unrelated worksheets")));
});
