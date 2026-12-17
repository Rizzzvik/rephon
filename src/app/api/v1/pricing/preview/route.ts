import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getRepairFees, getRepairPricesFromWorkbook } from "@/lib/pricing/repair-prices";

type Choice = { id?: string; label?: string };
type Answer = string | Choice | Array<string | Choice> | undefined;
type Answers = Record<string, Answer>;
const label = (value: Answer): string => typeof value === "string" ? value.trim() : value && typeof value === "object" && !Array.isArray(value) ? String(value.label ?? "").trim() : "";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { journey?: string; answers?: Answers };
    if (body.journey !== "repair") return NextResponse.json({ error: "Only repair price previews are available." }, { status: 410 });
    if (!body.answers) return NextResponse.json({ error: "Repair answers are required." }, { status: 400 });

    const answers = body.answers;
    const chosenIssues = (Array.isArray(answers.issues) ? answers.issues : [answers.issues]).map((value) => label(value as Answer)).filter(Boolean);
    if (!chosenIssues.length) return NextResponse.json({ data: { quoteRequired: true, amountInr: null, reason: "Choose the repair issues to check the workbook price." } });

    const selectedVariant = answers.variant && typeof answers.variant === "object" && !Array.isArray(answers.variant) ? answers.variant : null;
    const deviceCode = /^\d{7}$/.test(selectedVariant?.id ?? "") ? selectedVariant!.id! : "";
    if (!deviceCode) return NextResponse.json({ data: { quoteRequired: true, amountInr: null, reason: "Choose the exact phone variant. If the workbook has no matching price, the team will prepare a quote." } });

    const db = createSupabaseServerClient();
    const { data: knownIssues, error: issueError } = await db.from("repair_issues").select("issue_code,issue_name").eq("status", 1).in("issue_name", chosenIssues);
    if (issueError) throw issueError;
    const issueCodes = (knownIssues ?? []).map((issue) => issue.issue_code);
    if (issueCodes.length !== chosenIssues.length) return NextResponse.json({ data: { quoteRequired: true, amountInr: null, reason: "The workbook has no complete price match for these issues. The team will confirm the charge before repair." } });

    const city = label(answers.city).replace(/[^\p{L}\p{N} -]/gu, "").trim();
    const prices = await getRepairPricesFromWorkbook(db, { deviceCode, issueCodes, city: city || null });
    const referencePrices = (knownIssues ?? []).flatMap((issue) => {
      const rule = prices.get(issue.issue_code);
      return rule ? [{ label: issue.issue_name, amountInr: Number(rule.customer_price_inr) }] : [];
    });
    if (prices.size !== issueCodes.length) return NextResponse.json({ data: { quoteRequired: true, amountInr: null, reason: "A workbook price is not available for every selected repair. The team will confirm the missing charge before work begins.", referencePrices } });

    const fees = await getRepairFees(db);
    const addOns = [{ label: "Handling", amountInr: fees.handling_fee_inr }, { label: "Pickup", amountInr: fees.pickup_fee_inr }, { label: "Return delivery", amountInr: fees.return_fee_inr }].filter((item) => item.amountInr > 0);
    const amountInr = [...referencePrices, ...addOns].reduce((sum, item) => sum + item.amountInr, 0);
    return NextResponse.json({ data: { quoteRequired: false, amountInr, kind: "repair_workbook", note: "Final repair scope is confirmed after inspection.", referencePrices: [...referencePrices, ...addOns] } });
  } catch (error) {
    console.error("repair price preview failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Current workbook repair pricing could not be checked." }, { status: 503 });
  }
}
