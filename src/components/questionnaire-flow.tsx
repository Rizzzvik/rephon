"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { whatsAppHref } from "@/components/whatsapp-link";

type Journey = "repair";
type FilePreview = { id: string; name: string; type: string; url: string; file: File };
type ChoiceAnswer = { id: string; label: string };
type Answer = string | ChoiceAnswer | ChoiceAnswer[] | FilePreview[] | undefined;
type Field = {
  id: string;
  label: string;
  type: "single" | "multi" | "search" | "text" | "tel" | "textarea" | "file";
  options?: string[];
  required?: boolean;
  hint?: string;
  placeholder?: string;
  when?: [string, string];
  accept?: string;
  visual?: "screen" | "body";
};
type Screen = { id: string; group: string; title: string; description?: string; fields: Field[]; special?: "review" };
type CatalogueBrand = { id: string; slug: string; name: string; brand_code?: string };
type CatalogueModel = { id: string; brand_id: string; model_code: string | null; name: string; slug: string; release_year: number | null; launch_date?: string | null; device_type: string };
type CatalogueVariant = { id: string; model_id: string; device_code: string | null; variant_code: string | null; ram_gb: number | null; storage_gb: number; color: string; region: string | null };
type PricePreview = { amountInr: number | null; quoteRequired: boolean; reason?: string; note?: string; kind?: string; referencePrices?: Array<{label:string;amountInr:number}> };

const symptomChoices: Record<string, string[]> = {
  "Display / Screen": ["Minor display issue", "Cracked glass", "Lines or black spots", "Touch not working", "Screen completely black"],
  Battery: ["Drains quickly", "Phone switches off unexpectedly", "Heats up", "Battery swollen", "Not charging"],
  Charging: ["Not charging", "Slow charging", "Intermittent charging", "Charging port damaged"],
  Camera: ["Front camera issue", "Rear camera issue", "Blurry images", "Camera not opening", "Camera lens damaged"],
  "Speaker / Microphone": ["Speaker not working", "Microphone not working", "Earpiece issue", "Distorted sound"],
  Motherboard: ["Phone does not switch on", "Stuck on logo", "Restarts repeatedly", "Suspected motherboard problem", "Not sure"],
  "Back Panel / Body": ["Cracked back panel", "Damaged frame", "Broken buttons", "Other body damage"],
  Buttons: ["Power button", "Volume button", "Other button"],
  "Network / SIM": ["SIM not detected", "No network signal", "Network disconnects", "Mobile data issue"],
  Software: ["Stuck on boot logo", "Frequent restarting", "Slow performance", "Software update issue", "Applications crashing"],
  "Water Damage": ["Recently exposed to water", "Previously exposed to water", "Not working after exposure", "Not sure"],
};

const deviceFields = (): Field[] => [
  { id: "brand", label: "Which brand is your phone?", type: "search", options: [], required: true, placeholder: "Search brands" },
  { id: "model", label: "Which model?", type: "search", options: [], required: true, placeholder: "Search models" },
  { id: "variant", label: "RAM and storage", type: "search", options: [], placeholder: "Search variants" },
];

const contactFields = (): Field[] => [
  { id: "fullName", label: "Your name", type: "text", required: true, placeholder: "Name" },
  { id: "mobile", label: "Mobile number", type: "tel", required: true, placeholder: "10-digit mobile number" },
  { id: "pinCode", label: "PIN code", type: "text", required: true, placeholder: "6-digit PIN code" },
  { id: "address", label: "Pickup and return address", type: "text", required: true, placeholder: "House, street and area" },
  { id: "landmark", label: "Nearby landmark (optional)", type: "text", placeholder: "A nearby shop, road or building" },
  { id: "city", label: "City", type: "text", required: true, placeholder: "City" },
  { id: "appointmentDate", label: "Preferred pickup date (optional)", type: "text", placeholder: "DD / MM / YYYY" },
];

function makeScreens(selectedIssues: string[] = [], issueOptions: string[] = []): Screen[] {
  return [
    ...deviceFields().map((field) => ({ id: field.id, group: "Device", title: field.label, fields: [field] })),
    { id: "powersOn", group: "Device", title: "Does your phone switch on?", description: "This helps our team understand the issue before collection.", fields: [{ id: "powersOn", label: "Does it switch on?", type: "single", options: ["Yes", "No", "Sometimes"], required: true }] },
    { id: "repairIssues", group: "Problem", title: "What needs attention?", description: "Select every issue that applies.", fields: [{ id: "issues", label: "Repair issues", type: "multi", options: issueOptions, required: true }] },
    ...selectedIssues.filter((issue) => issue !== "Other").map((issue) => ({ id: "symptom-" + issue, group: "Symptoms", title: "What happens with " + issue.toLowerCase() + "?", fields: [{ id: "symptoms-" + issue, label: issue + " symptoms", type: "multi" as const, options: symptomChoices[issue] || [] }] })),
    { id: "additional", group: "Additional Details", title: "Anything else about the problem?", description: "Optional. When did it start? Is there anything else our team should know?", fields: [{ id: "additionalDetails", label: "Additional details", type: "textarea", placeholder: "Add any details that may help our team..." }, { id: "media", label: "Optional photos or video", type: "file", accept: "image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime", hint: "A photo can help us understand the issue before collection." }] },
    { id: "contact", group: "Pickup", title: "Where should we collect your phone?", description: "We’ll use this address for collection and return after the repair.", fields: contactFields() },
    { id: "review", group: "Review", title: "Review your repair request", fields: [], special: "review" },
  ];
}

const hi: Record<string, string> = {
  "Which brand do you want?": "आप कौन-सा ब्रांड चाहते हैं?", "Which model?": "कौन-सा मॉडल चाहिए?", "RAM and storage": "रैम और स्टोरेज", "Preferred colour": "पसंदीदा रंग",
  "What is your budget?": "आपका बजट क्या है?", "What condition do you prefer?": "आपको कौन-सी स्थिति पसंद है?", "What battery health do you prefer?": "आप बैटरी की कितनी सेहत चाहते हैं?", "Do you require a warranty?": "क्या आपको वारंटी चाहिए?", "What matters most to you?": "आपके लिए सबसे ज़रूरी क्या है?",
  "Anything else about the phone you want?": "आपके पसंदीदा फ़ोन के बारे में कुछ और?", "Where can we reach you?": "हम आपसे कहाँ संपर्क कर सकते हैं?", "Review your preferences": "अपनी पसंद की जाँच करें",
  "How old is the phone?": "फ़ोन कितना पुराना है?", "How is your phone’s screen?": "आपके फ़ोन की स्क्रीन कैसी है?", "How is your phone’s body?": "फ़ोन की बाहरी स्थिति कैसी है?", "Is your phone fully functional?": "क्या आपका फ़ोन पूरी तरह काम करता है?", "How is the battery?": "बैटरी कैसी है?", "Has your phone had any of these issues?": "क्या फ़ोन में इनमें से कोई समस्या आई है?", "Has your phone ever been repaired?": "क्या फ़ोन की कभी मरम्मत हुई है?", "Has your phone experienced water damage?": "क्या फ़ोन को पानी से नुकसान हुआ है?", "Do you have the original bill and box?": "क्या आपके पास असली बिल और बॉक्स है?", "Anything else about your device?": "आपके डिवाइस के बारे में कुछ और?", "How should we contact you?": "हम आपसे कैसे संपर्क करें?", "Review your device details": "अपने डिवाइस की जानकारी जाँचें",
  "Does your phone switch on?": "क्या आपका फ़ोन चालू होता है?", "What needs attention?": "किस चीज़ की मरम्मत चाहिए?", "Anything else about the problem?": "समस्या के बारे में कुछ और?", "Choose how to get your phone repaired": "आप फ़ोन की मरम्मत कैसे करवाना चाहेंगे?", "Review your repair request": "मरम्मत अनुरोध की जाँच करें",
  "Apple": "ऐप्पल", "Samsung": "सैमसंग", "OnePlus": "वनप्लस", "Xiaomi": "शाओमी", "Redmi": "रेडमी", "POCO": "पोको", "Vivo": "वीवो", "OPPO": "ओप्पो", "Realme": "रियलमी", "Motorola": "मोटोरोला", "Google": "गूगल", "Nothing": "नथिंग", "iQOO": "आईक्यू", "Other / not listed": "अन्य / सूची में नहीं",
  "Like new": "नए जैसा", "Very good": "बहुत अच्छी स्थिति", "No preference": "कोई पसंद नहीं", "Yes": "हाँ", "No": "नहीं", "Not sure": "पता नहीं", "Preferred": "पसंदीदा",
  "Perfect": "बिल्कुल सही", "Minor Scratches": "हल्की खरोंचें", "Noticeable Scratches": "दिखने वाली खरोंचें", "Cracked Glass": "काँच टूटा हुआ", "Display Defects": "स्क्रीन में लाइन या धब्बे", "Touchscreen issue": "टचस्क्रीन में समस्या", "Display not working": "स्क्रीन काम नहीं कर रही", "Unknown": "पता नहीं",
  "Like New": "नए जैसा", "Minor Wear": "हल्का इस्तेमाल", "Noticeable Wear": "दिखने वाला इस्तेमाल", "Dents": "डेंट या कोने टूटे हुए", "Back Panel Damage": "पीछे का पैनल टूटा", "Frame Damage": "फ्रेम मुड़ा या टूटा", "Severe Damage": "ज़्यादा नुकसान",
  "Fully functional": "पूरी तरह काम करता है", "Minor issues": "छोटी समस्याएँ", "Major issues": "बड़ी समस्याएँ", "Not functional": "काम नहीं करता", "Excellent": "बहुत अच्छी", "Good": "अच्छी", "Poor": "कमज़ोर", "Swollen": "बैटरी फूल गई है", "Battery not charging": "बैटरी चार्ज नहीं होती",
  "Home pickup": "घर से पिकअप", "Store visit": "स्टोर पर आएँ", "Visit the store": "स्टोर पर आएँ", "Contact me first": "पहले मुझसे संपर्क करें", "Drop off at a service partner": "सर्विस पार्टनर के यहाँ जमा करें",
  "Back": "वापस", "Continue": "आगे", "Review": "जाँच", "Listen": "सुनें", "English": "अंग्रेज़ी", "Hindi": "हिन्दी",
};

Object.assign(hi, {
  "Which brand is your phone?": "आपके फ़ोन का ब्रांड क्या है?", "Question": "प्रश्न", "Buy a phone": "फ़ोन खरीदें", "Sell your phone": "फ़ोन बेचें", "Repair a phone": "फ़ोन की मरम्मत",
  "Camera": "कैमरा", "Battery": "बैटरी", "Performance": "परफ़ॉर्मेंस", "Display": "डिस्प्ले", "Gaming": "गेमिंग", "Storage": "स्टोरेज", "Battery life": "बैटरी लाइफ़",
  "Under 6 months": "6 महीने से कम", "6–12 months": "6–12 महीने", "1–2 years": "1–2 साल", "2–3 years": "2–3 साल", "Above 3 years": "3 साल से अधिक", "Minor scratches": "हल्की खरोंचें", "Noticeable scratches": "दिखने वाली खरोंचें", "Cracked glass": "काँच टूटा हुआ", "Lines, spots or display defects": "लाइन, धब्बे या डिस्प्ले की समस्या", "Touchscreen not working": "टचस्क्रीन काम नहीं करती", "Display completely not working": "डिस्प्ले बिल्कुल काम नहीं करता", "Dents or damaged corners": "डेंट या कोने टूटे हुए", "Bent frame or severe damage": "फ्रेम मुड़ा या ज़्यादा नुकसान",
  "F1 · Fully functional": "F1 · पूरी तरह काम करता है", "F2 · Minor issues": "F2 · छोटी समस्याएँ", "F3 · Major issues": "F3 · बड़ी समस्याएँ", "F4 · Not functional": "F4 · काम नहीं करता", "F5 · Not sure": "F5 · पता नहीं", "BAT1 · Excellent": "BAT1 · बहुत अच्छी", "BAT2 · Good": "BAT2 · अच्छी", "BAT3 · Poor": "BAT3 · कमज़ोर", "BAT4 · Swollen": "BAT4 · बैटरी फूल गई है", "BAT5 · Unknown": "BAT5 · पता नहीं",
  "Display / Screen": "डिस्प्ले / स्क्रीन", "Charging": "चार्जिंग", "Speaker / Microphone": "स्पीकर / माइक्रोफ़ोन", "Motherboard": "मदरबोर्ड", "Back Panel / Body": "पीछे का पैनल / बॉडी", "Buttons": "बटन", "Network / SIM": "नेटवर्क / सिम", "Software": "सॉफ़्टवेयर", "Water Damage": "पानी से नुकसान", "Other": "अन्य",
  "Minor display issue": "डिस्प्ले की छोटी समस्या", "Lines or black spots": "लाइन या काले धब्बे", "Touch not working": "टच काम नहीं करता", "Screen completely black": "स्क्रीन पूरी काली है", "Drains quickly": "बैटरी जल्दी खत्म होती है", "Phone switches off unexpectedly": "फ़ोन अचानक बंद होता है", "Heats up": "फ़ोन गर्म होता है", "Battery swollen": "बैटरी फूल गई है", "Not charging": "चार्ज नहीं होता", "Slow charging": "धीमी चार्जिंग", "Intermittent charging": "कभी चार्ज, कभी नहीं", "Charging port damaged": "चार्जिंग पोर्ट खराब है", "Front camera issue": "फ़्रंट कैमरा समस्या", "Rear camera issue": "रियर कैमरा समस्या", "Blurry images": "धुंधली तस्वीरें", "Camera not opening": "कैमरा खुलता नहीं", "Camera lens damaged": "कैमरा लेंस खराब है", "Phone does not switch on": "फ़ोन चालू नहीं होता", "Stuck on logo": "लोगो पर अटकता है", "Restarts repeatedly": "बार-बार रीस्टार्ट होता है", "Suspected motherboard problem": "मदरबोर्ड की समस्या हो सकती है",
  "Home pickup": "घर से पिकअप", "Store visit": "स्टोर पर आएँ", "Visit the store": "स्टोर पर आएँ", "Contact me first": "पहले मुझसे संपर्क करें", "Drop off at a service partner": "सर्विस पार्टनर के यहाँ जमा करें",
  "Find a renewed phone that suits you.": "अपने लिए सही रिन्यूड फ़ोन चुनें।", "Tell us about your phone in a few quick choices.": "कुछ आसान विकल्प चुनकर अपने फ़ोन के बारे में बताएँ।", "Tell us what is wrong and how you would like service.": "समस्या बताएँ और सेवा का तरीका चुनें।", "Choose an answer before continuing.": "आगे बढ़ने से पहले एक विकल्प चुनें।", "Choose up to two priorities.": "दो तक प्राथमिकताएँ चुनें।", "Enter a 10-digit mobile number.": "10 अंकों का मोबाइल नंबर डालें।", "Enter a 6-digit PIN code.": "6 अंकों का पिन कोड डालें।", "Your name": "आपका नाम", "Mobile number": "मोबाइल नंबर", "PIN code": "पिन कोड", "Pickup address": "पिकअप का पता", "Add photos": "तस्वीरें जोड़ें", "Remove": "हटाएँ",
});

function slug(value: string) { return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function optionId(fieldId: string, label: string) {
  const code = label.match(/^(S\d|B\d|BAT\d|F\d)/)?.[0];
  return code ? fieldId + ":" + code.toLowerCase() : fieldId + ":" + slug(label);
}
function isChoice(value: Answer): value is ChoiceAnswer { return !!value && typeof value === "object" && !Array.isArray(value) && "id" in value && "label" in value; }
function choiceLabel(value: Answer) {
  if (isChoice(value)) return value.label;
  if (Array.isArray(value)) return (value as ChoiceAnswer[]).map((item) => item.label).join(", ");
  return typeof value === "string" ? value : "";
}
function translate(value: string, language: "en" | "hi") { return language === "hi" ? hi[value] || value : value; }

function buildCollectiveStatement(data: Record<string, Answer>, pricePreview: PricePreview | null) {
  const lines: string[] = [
    "Hi REPHON 24X7, I would like to submit a phone repair request.",
    "",
    "Customer Details:",
    `• Name: ${choiceLabel(data.fullName) || "Not provided"}`,
    `• Mobile: ${choiceLabel(data.mobile) || "Not provided"}`,
  ];

  if (choiceLabel(data.pinCode)) lines.push(`• PIN Code: ${choiceLabel(data.pinCode)}`);
  lines.push(`• Service: Door-to-door pickup, workshop repair, and return`);
  if (choiceLabel(data.address)) lines.push(`• Pickup and Return Address: ${choiceLabel(data.address)}`);
  if (choiceLabel(data.landmark)) lines.push(`• Landmark: ${choiceLabel(data.landmark)}`);
  if (choiceLabel(data.city)) lines.push(`• City: ${choiceLabel(data.city)}`);
  if (choiceLabel(data.appointmentDate)) lines.push(`• Preferred Date: ${choiceLabel(data.appointmentDate)}`);

  lines.push("", "Device & Request Details:");

  const brand = choiceLabel(data.brand);
  const model = choiceLabel(data.model);
  const variant = choiceLabel(data.variant);

  if (brand) lines.push(`• Brand: ${brand}`);
  if (model) lines.push(`• Model: ${model}`);
  if (variant) lines.push(`• Variant: ${variant}`);
  if (choiceLabel(data.powersOn)) lines.push(`• Powers On: ${choiceLabel(data.powersOn)}`);
  if (choiceLabel(data.issues)) lines.push(`• Selected Issues: ${choiceLabel(data.issues)}`);
  Object.entries(data).forEach(([key, val]) => {
    if (key.startsWith("symptoms-")) {
      const issueName = key.replace("symptoms-", "");
      const symptomVal = choiceLabel(val as Answer);
      if (symptomVal) lines.push(`• ${issueName} Symptoms: ${symptomVal}`);
    }
  });
  if (pricePreview?.amountInr !== null && pricePreview?.amountInr !== undefined) {
    lines.push(`• Workbook repair charge: ₹${new Intl.NumberFormat("en-IN").format(pricePreview.amountInr)}`);
  } else {
    lines.push("• Repair charge: To be quoted from the repair workbook or confirmed after inspection");
  }

  if (choiceLabel(data.additionalDetails)) {
    lines.push(`• Additional Notes: ${choiceLabel(data.additionalDetails)}`);
  }

  lines.push("", "Please assist me with the next steps.");
  return lines.filter(Boolean).join("\n").slice(0, 3600);
}

export function QuestionnaireFlow({ journey }: { journey: Journey }) {
  const [data, setData] = useState<Record<string, Answer>>({});
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState<"en" | "hi">("en");
  const [speechMessage, setSpeechMessage] = useState("");
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [customerStatement, setCustomerStatement] = useState("");
  const [submissionQuote, setSubmissionQuote] = useState<{quoteRequired:boolean;totalPriceInr:number|null;serviceFees:{handling_fee_inr:number;pickup_fee_inr:number;return_fee_inr:number}|null;repairPrices:Array<{issueCode:string;priceInr:number;warrantyDays:number|null}>}|null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadNotice, setUploadNotice] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [locating, setLocating] = useState(false);
  const idempotencyKey = useRef<string | null>(null);
  const [catalogueBrands, setCatalogueBrands] = useState<CatalogueBrand[]>([]);
  const [catalogueModels, setCatalogueModels] = useState<CatalogueModel[]>([]);
  const [catalogueVariants, setCatalogueVariants] = useState<CatalogueVariant[]>([]);
  const [catalogueLoaded, setCatalogueLoaded] = useState(false);
  const [repairIssues, setRepairIssues] = useState<Array<{ issue_code: string; issue_name: string }>>([]);
  const [repairIssuesLoaded, setRepairIssuesLoaded] = useState(false);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [pricePreview, setPricePreview] = useState<PricePreview | null>(null);
  const [pricePreviewLoading, setPricePreviewLoading] = useState(false);
  const selectedIssues = Array.isArray(data.issues) ? (data.issues as ChoiceAnswer[]).map((item) => item.label) : [];
  const screens = makeScreens(selectedIssues, repairIssues.map((issue) => issue.issue_name));
  const current = screens[Math.min(step, screens.length - 1)];
  const currentFields = current.fields.filter((field) => !field.when || choiceLabel(data[field.when[0]]) === field.when[1]);
  useEffect(() => {
    if(current.special!=="review")return;
    const controller=new AbortController();setPricePreview(null);setPricePreviewLoading(true);
    const answers=Object.fromEntries(Object.entries(data).filter(([key])=>["model","variant","issues","city"].includes(key)));
    void fetch("/api/v1/pricing/preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({journey,answers}),signal:controller.signal}).then(async(response)=>{const result=await response.json() as {data?:PricePreview};if(!response.ok)throw new Error("Price preview unavailable");setPricePreview(result.data??{quoteRequired:true,amountInr:null});}).catch((error:unknown)=>{if(!(error instanceof DOMException&&error.name==="AbortError"))setPricePreview({quoteRequired:true,amountInr:null,reason:"We’ll confirm the price with you."});}).finally(()=>{if(!controller.signal.aborted)setPricePreviewLoading(false);});
    return()=>controller.abort();
  },[current.special,journey,data]);
  const selectedBrand = choiceLabel(data.brand);
  const selectedBrandId = isChoice(data.brand) ? data.brand.id : "";
  const selectedModelId = isChoice(data.model) ? data.model.id : "";
  const matchingRows = catalogueVariants;
  const brandOptions = [...catalogueBrands, { id: "other", slug: "other", name: "Other / not listed" }];
  const modelChoiceLabel = (model: CatalogueModel) => `${model.name}${model.model_code ? ` · ${model.model_code}` : ""}`;
  const modelChoices = catalogueModels.map(modelChoiceLabel);
  const setValue = (field: string, value: Answer) => setData((previous) => ({ ...previous, [field]: value }));
  const detectPickupLocation = () => {
    setLocationMessage("");
    if (!navigator.geolocation) { setLocationMessage("Location detection is not available in this browser."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setData((previous) => ({ ...previous, locationLatitude: String(coords.latitude), locationLongitude: String(coords.longitude) }));
      setLocationMessage("Pickup location captured for nearest-shop matching.");
      setLocating(false);
    }, () => {
      setLocationMessage("Location was not shared. You can still submit; our team can assign the request.");
      setLocating(false);
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  };

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/v1/brands", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Device brands unavailable.");
      const body = await response.json() as { data?: CatalogueBrand[] };
      if (!cancelled) setCatalogueBrands(body.data ?? []);
    }).catch(() => {
      if (!cancelled) setCatalogueBrands([]);
    }).finally(() => { if (!cancelled) setCatalogueLoaded(true); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/v1/repair/issues", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Repair options unavailable.");
      const body = await response.json() as { data?: Array<{ issue_code: string; issue_name: string }> };
      if (!cancelled) setRepairIssues(body.data ?? []);
    }).catch(() => { if (!cancelled) setRepairIssues([]); }).finally(() => { if (!cancelled) setRepairIssuesLoaded(true); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!selectedBrandId || !/^[0-9a-f-]{36}$/i.test(selectedBrandId)) {
      setCatalogueModels([]); setCatalogueVariants([]); return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setCatalogueLoading(true);
      const params = new URLSearchParams({ service: "repair", limit: "50" });
      if (modelSearch.trim()) params.set("q", modelSearch.trim());
      void fetch(`/api/v1/brands/${selectedBrandId}/models?${params}`, { cache: "no-store", signal: controller.signal }).then(async (response) => {
        if (!response.ok) throw new Error("Models unavailable.");
        const body = await response.json() as { data?: CatalogueModel[] };
        setCatalogueModels(body.data ?? []);
      }).catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setCatalogueModels([]);
      }).finally(() => setCatalogueLoading(false));
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [selectedBrandId, modelSearch]);

  useEffect(() => {
    if (!selectedModelId || !/^[0-9a-f-]{36}$/i.test(selectedModelId)) { setCatalogueVariants([]); return; }
    const controller = new AbortController();
    void fetch(`/api/v1/models/${selectedModelId}/variants?service=repair`, { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Device variants unavailable.");
      const body = await response.json() as { data?: CatalogueVariant[] };
      setCatalogueVariants(body.data ?? []);
    }).catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) setCatalogueVariants([]);
    });
    return () => controller.abort();
  }, [selectedModelId]);

  const setChoice = (field: Field, label: string) => {
    const id = field.id === "brand" ? catalogueBrands.find((brand) => brand.name === label)?.id ?? optionId(field.id, label)
      : field.id === "model" ? catalogueModels.find((model) => modelChoiceLabel(model) === label)?.id ?? optionId(field.id, label)
      : field.id === "variant" ? catalogueVariants.find((variant) => `${variant.ram_gb ? `${variant.ram_gb} GB RAM · ` : ""}${variant.storage_gb} GB · ${variant.color}` === label)?.device_code ?? (label === "Not sure" ? "unknown" : optionId(field.id, label))
      : optionId(field.id, label);
    setData((previous) => {
      const existing = previous[field.id];
      const unchanged = isChoice(existing) && existing.id === id;
      const next: Record<string, Answer> = { ...previous, [field.id]: { id, label } };
      if (!unchanged && field.id === "brand") { delete next.model; delete next.variant; delete next.colour; }
      if (!unchanged && field.id === "model") { delete next.variant; delete next.colour; }
      return next;
    });
  };
  const toggleChoice = (field: Field, label: string) => {
    const old = Array.isArray(data[field.id]) ? data[field.id] as ChoiceAnswer[] : [];
    const id = field.id === "issues" ? repairIssues.find((issue) => issue.issue_name === label)?.issue_code ?? optionId(field.id, label) : optionId(field.id, label);
    if (field.id === "issues") {
      const currentlySelected = old.some((item) => item.id === id);
      setData((previous) => {
        const updated = currentlySelected ? old.filter((item) => item.id !== id) : [...old, { id, label }];
        const next: Record<string, Answer> = { ...previous, issues: updated };
        if (currentlySelected) {
          const clone = { ...next };
          Object.keys(clone).filter((key) => key.startsWith("symptoms-" + label)).forEach((key) => delete clone[key]);
          return clone;
        }
        return next;
      });
    } else {
      setValue(field.id, old.some((item) => item.id === id) ? old.filter((item) => item.id !== id) : [...old, { id, label }]);
    }
    setError("");
  };
  const optionsFor = (field: Field) => {
    if (field.id === "issues") return repairIssues.map((issue) => issue.issue_name);
    if (field.id === "brand") return brandOptions.map((brand) => brand.name);
    if (field.id === "model") return [...modelChoices,"Other / not listed"];
    if (field.id === "variant" && matchingRows.length) return ["Not sure", ...new Set(matchingRows.map((row) => `${row.ram_gb ? `${row.ram_gb} GB RAM · ` : ""}${row.storage_gb} GB · ${row.color}`))];
    if (field.id === "colour" && matchingRows.length) return [...new Set(matchingRows.map((row) => row.color)), "No preference"];
    if (field.id === "colour") return ["No preference"];
    if (field.id === "variant") return ["Not sure"];
    return field.options || [];
  };
  const requiredComplete = currentFields.filter((field) => field.required).every((field) => {
    const answer = data[field.id];
    if (field.type === "multi") return Array.isArray(answer) && answer.length > 0;
    if (field.type === "search") return isChoice(answer) && optionsFor(field).includes(answer.label) || field.id === "model" && typeof answer === "string" && answer.trim().length > 0;
    if (field.type === "single") return isChoice(answer) && optionsFor(field).includes(answer.label);
    return typeof answer === "string" ? answer.trim().length > 0 : isChoice(answer);
  });
  const next = async () => {
    setError("");
    if (!requiredComplete) { setError("Choose an answer before continuing."); return; }
    if (current.id === "contact") {
      if (!/^[0-9]{10}$/.test(choiceLabel(data.mobile))) { setError("Enter a 10-digit mobile number."); return; }
      if (!/^[0-9]{6}$/.test(choiceLabel(data.pinCode))) { setError("Enter a 6-digit PIN code."); return; }
    }
    if (step < screens.length - 1) {
      setStep((value) => value + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  const speak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) { setSpeechMessage("Speech playback is not available in this browser."); return; }
    window.speechSynthesis.cancel();
    const question = translate(current.title, language);
    const choices = currentFields.flatMap((field) => optionsFor(field).map((item) => translate(item.replace(/^(S|B|BAT|F)\d+ · /, ""), language)));
    const details = [question, current.description ? translate(current.description, language) : "", ...choices].filter(Boolean).join(". ");
    const utterance = new SpeechSynthesisUtterance(details);
    utterance.lang = language === "hi" ? "hi-IN" : "en-IN";
    utterance.onstart = () => setSpeechMessage(language === "hi" ? "हिन्दी में पढ़ा जा रहा है" : "Reading in English");
    utterance.onend = () => setSpeechMessage("");
    utterance.onerror = () => setSpeechMessage(language === "hi" ? "आवाज़ उपलब्ध नहीं है" : "Voice playback could not start.");
    window.speechSynthesis.speak(utterance);
  };
  const submit = async () => {
    if (submitting) return;
    setSubmitting(true); setError(""); setUploadNotice("");
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    const localStatement = buildCollectiveStatement(data, pricePreview);
    try {
      const answerData = Object.fromEntries(Object.entries(data).filter(([key]) => !["photos","media"].includes(key)));
      const uploads = ["photos","media"].flatMap((key) => Array.isArray(data[key]) ? (data[key] as FilePreview[]).map((file) => file.file) : []);
      const form = new FormData();
      form.set("submission", JSON.stringify({ answers: answerData, idempotencyKey: idempotencyKey.current }));
      uploads.forEach((file) => form.append("files", file, file.name));
      const response = await fetch("/api/v1/repair/requests", { method: "POST", body: form });
      const result = await response.json() as { data?: { reference: string; requestCode?: string; customerStatement?: string; uploads?: { failed: number };quoteRequired?:boolean;totalPriceInr?:number|null;serviceFees?:{handling_fee_inr:number;pickup_fee_inr:number;return_fee_inr:number}|null;repairPrices?:Array<{issueCode:string;priceInr:number;warrantyDays:number|null}> }; error?: string };
      if (!response.ok || !result.data) {
        throw new Error(result.error || "Unable to save your request to the portal.");
      }
      if (result.data.uploads?.failed) setUploadNotice("Your request was saved, but some attachments could not be uploaded. Contact our team to share them.");
      setReference(result.data.requestCode || result.data.reference);
      setCustomerStatement(result.data.customerStatement || localStatement);
      setSubmissionQuote({quoteRequired:result.data.quoteRequired??false,totalPriceInr:result.data.totalPriceInr??null,serviceFees:result.data.serviceFees??null,repairPrices:result.data.repairPrices??[]});
      window.speechSynthesis?.cancel();
      window.location.assign(whatsAppHref(result.data.customerStatement || localStatement));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn’t save your repair request. Please try again.");
      window.speechSynthesis?.cancel();
    } finally { setSubmitting(false); }
  };
  const updateFiles = (field: Field, event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []).map((file) => ({ id: crypto.randomUUID(), name: file.name, type: file.type, url: URL.createObjectURL(file), file }));
    const previous = Array.isArray(data[field.id]) ? data[field.id] as FilePreview[] : [];
    setValue(field.id, [...previous, ...files]);
    event.target.value = "";
  };
  useEffect(() => () => { if (typeof window !== "undefined") window.speechSynthesis?.cancel(); }, []);

  if (reference) {
    const deviceSummary = [choiceLabel(data.brand), choiceLabel(data.model), choiceLabel(data.variant)].filter(Boolean).join(" ");
    const whatsappMessage = customerStatement || `Hi REPHON 24X7, I would like help with my repair request${deviceSummary ? ` for ${deviceSummary}` : ""}.`;
    return <main className="questionnaire-page"><section className="flow-success"><span aria-hidden="true">✓</span><p className="eyebrow">Request saved</p><h1>Your repair request is ready.</h1><p>Request ID <strong>{reference}</strong></p>{submissionQuote?.repairPrices.map((price)=><p className="flow-quote-note" key={price.issueCode}>Repair charge: ₹{new Intl.NumberFormat("en-IN").format(price.priceInr)}{price.warrantyDays?` · ${price.warrantyDays}-day warranty`:""}</p>)}{submissionQuote?.serviceFees&&Object.entries(submissionQuote.serviceFees).filter(([,value])=>value>0).map(([key,value])=><p className="flow-quote-note" key={key}>{key==="handling_fee_inr"?"Handling":key==="pickup_fee_inr"?"Pickup":"Return delivery"}: ₹{new Intl.NumberFormat("en-IN").format(value)}</p>)}{submissionQuote?.totalPriceInr!==null&&submissionQuote?.totalPriceInr!==undefined&&<p className="flow-quote-note"><strong>Estimated total: ₹{new Intl.NumberFormat("en-IN").format(submissionQuote.totalPriceInr)}</strong></p>}{submissionQuote?.quoteRequired&&<p className="flow-quote-note">We’ll confirm the repair charge before work begins.</p>}{uploadNotice&&<p className="flow-quote-note">{uploadNotice}</p>}<a className="hero-cta" href={whatsAppHref(whatsappMessage)} target="_blank" rel="noreferrer">Open your WhatsApp message</a><Link className="flow-home-link" href="/">Back to home</Link></section></main>;
  }

  const pageTitle = "Repair your phone";
  const percent = Math.round(((step + 1) / screens.length) * 100);
  const isReview = current.special === "review";
  const isRequiredComplete = isReview || requiredComplete;
  const stepSummary = Object.entries(data).filter(([key, value]) => value !== "" && value != null && !(Array.isArray(value) && !value.length) && !["photos", "media", "locationLatitude", "locationLongitude"].includes(key));
  const localized = (value: string) => translate(value, language);

  return <main className="questionnaire-page">
    <header className="questionnaire-heading"><h1>{pageTitle}</h1><p>Tell us what needs fixing. We’ll collect your phone, repair it at our workshop, and return it to you.</p></header>
    <section className="questionnaire-progress" aria-label="Questionnaire progress">
      <div className="progress-meta"><span>{localized(current.group)} <small>· {language === "hi" ? "चरण" : "Step"} {step + 1} {language === "hi" ? "में से" : "of"} {screens.length}</small></span><strong>{percent}%</strong></div>
      <div className="progress-rail"><i style={{ width: percent + "%" }} /></div>
    </section>
    <section className="voice-tools" aria-label="Voice guide">
      <span>{language === "hi" ? "आवाज़ गाइड" : "Voice guide"}</span>
      <div className="voice-language" role="group" aria-label="Voice language">
        <button type="button" aria-pressed={language === "en"} onClick={() => { window.speechSynthesis?.cancel(); setSpeechMessage(""); setLanguage("en"); }}>English</button>
        <button type="button" aria-pressed={language === "hi"} onClick={() => { window.speechSynthesis?.cancel(); setSpeechMessage(""); setLanguage("hi"); }}>हिन्दी</button>
      </div>
      <button type="button" className="voice-play" aria-label={language === "hi" ? "वर्तमान प्रश्न हिन्दी में सुनें" : "Listen to this question in English"} onClick={speak}><span aria-hidden="true">◖))</span> {language === "hi" ? "सुनें" : "Listen"}</button>
      <span className="voice-status" role="status" aria-live="polite">{speechMessage}</span>
    </section>
    <div className="questionnaire-layout">
      <section className="questionnaire-card" aria-labelledby="active-question">
        <div className="questionnaire-step-title"><h2 id="active-question">{localized(current.title)}</h2>{current.description && <p>{localized(current.description)}</p>}</div>
        {current.special === "review" && <>
          <dl className="questionnaire-review">{stepSummary.map(([key, value]) => <div key={key}><dt>{key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}</dt><dd>{choiceLabel(value as Answer)}</dd></div>)}</dl>
          <section className="questionnaire-price-preview" aria-live="polite">
            <span>Price preview</span>
            {pricePreviewLoading ? <strong>Checking repair workbook charges…</strong> : pricePreview?.amountInr !== null && pricePreview?.amountInr !== undefined ? <>
              <strong>₹{new Intl.NumberFormat("en-IN").format(pricePreview.amountInr)}</strong>
              <p>{pricePreview.reason || pricePreview.note || "Price for selected issue(s)."}</p>
            </> : <><strong>Quote required</strong><p>{pricePreview?.reason || "There’s no matching catalogue price for this selection. Our team will confirm a quote with you before proceeding."}</p></>}
            {pricePreview?.referencePrices?.length ? <ul className="questionnaire-reference-prices">{pricePreview.referencePrices.map((reference) => <li key={reference.label}><span>{reference.label}</span><strong>₹{new Intl.NumberFormat("en-IN").format(reference.amountInr)}</strong></li>)}</ul> : null}
          </section>
          <p className="flow-quote-note">Charges are shown only when the selected device and repair match an imported repair workbook row. Otherwise, we’ll confirm the quote before starting work.</p>
        </>}
        {currentFields.map((field) => {
          const choices = optionsFor(field);
          const selected = data[field.id];
          const selectedIds = Array.isArray(selected) ? (selected as ChoiceAnswer[]).map((item) => item.id) : [];
          const selectedId = isChoice(selected) ? selected.id : "";
          return <div className="questionnaire-field" key={field.id}>
            {(field.type === "text" || field.type === "tel" || field.type === "textarea" || field.type === "search") && <label className="field-label" htmlFor={field.id}>{localized(field.label)}{field.required && <em>{language === "hi" ? "ज़रूरी" : "Required"}</em>}</label>}
            {field.hint && <small className="field-hint">{localized(field.hint)}</small>}
            {field.id === "issues" && choices.length === 0 && <small className="catalogue-source-note">{repairIssuesLoaded ? "Repair options are not available yet. Please contact our team." : "Loading repair options…"}</small>}
            {field.type === "single" || field.type === "multi" ? <div role="group" aria-label={localized(field.label)} className={"questionnaire-options " + (field.type === "multi" ? "multi-options" : "")}>{choices.map((label) => {
              const id = field.id === "issues" ? repairIssues.find((issue) => issue.issue_name === label)?.issue_code ?? optionId(field.id, label) : optionId(field.id, label);
              const chosen = field.type === "multi" ? selectedIds.includes(id) : selectedId === id;
              return <button key={id} type="button" aria-pressed={chosen} className={"questionnaire-option " + (chosen ? "selected" : "")} onClick={() => field.type === "multi" ? toggleChoice(field, label) : setChoice(field, label)}>
                <span>{localized(label)}</span>{chosen && <b aria-hidden="true">✓</b>}
              </button>;
            })}</div> : null}
            {field.type === "search" && <>
              {field.id === "model" && selectedBrandId && selectedBrand !== "Other / not listed" && <input className="catalogue-model-search" type="search" value={modelSearch} placeholder="Search models" aria-label="Search phone models" onChange={(event) => setModelSearch(event.target.value)} />}
              {!(field.id === "model" && (selectedBrand === "Other / not listed" || typeof selected === "string" || (isChoice(selected) && selected.label === "Other / not listed"))) && <select id={field.id} className="catalogue-select" value={isChoice(selected) ? selected.label : ""} disabled={field.id === "model" && !choices.length} onChange={(event) => { if (event.target.value) setChoice(field, event.target.value); }}>
                <option value="">{field.id === "brand" ? "Choose a brand" : field.id === "model" ? choices.length ? "Choose a model" : "Select a brand first" : field.id === "variant" ? "Choose RAM and storage" : "Choose an option"}</option>
                {choices.map((choice) => <option key={optionId(field.id, choice)} value={choice}>{choice}</option>)}
              </select>}
            {field.id === "model" && (selectedBrand === "Other / not listed" || typeof selected === "string" || (isChoice(selected) && selected.label === "Other / not listed")) && <input id={field.id} aria-label={localized(field.label)} type="text" value={typeof selected === "string" ? selected : ""} placeholder="Enter your phone model" onChange={(event) => setValue(field.id, event.target.value)} />}
              {field.id === "brand" && <small className="catalogue-source-note">{catalogueBrands.length ? "Brand choices come from the shared catalogue data." : catalogueLoaded ? "No brand records are available yet. Choose ‘Other / not listed’ and our team can confirm your device." : "Loading device catalogue…"}</small>}
              {field.id === "model" && catalogueLoading && <small className="catalogue-source-note">Loading models…</small>}
            </>}
            {field.type === "text" || field.type === "tel" ? <input id={field.id} type={field.type} inputMode={field.id === "pinCode" || field.id === "mobile" ? "numeric" : undefined} maxLength={field.id === "mobile" ? 10 : field.id === "pinCode" ? 6 : undefined} value={typeof selected === "string" ? selected : ""} placeholder={field.placeholder} onChange={(event) => setValue(field.id, event.target.value)} /> : null}
            {field.id === "address" && <div className="pickup-location-tools"><button type="button" className="admin-button admin-button-subtle" onClick={detectPickupLocation} disabled={locating}>{locating ? "Detecting location…" : data.locationLatitude ? "Location captured" : "Use current location"}</button><small>Share your location to route this repair to the nearest covered shop. Your typed address is still required.</small>{locationMessage && <small role="status">{locationMessage}</small>}</div>}
            {field.type === "textarea" && <textarea id={field.id} rows={3} value={typeof selected === "string" ? selected : ""} placeholder={field.placeholder} onChange={(event) => setValue(field.id, event.target.value)} />}
            {field.type === "file" && <><label className="file-drop" htmlFor={field.id}><span>＋</span><strong>{localized("Add photos")}</strong><small>{localized(field.hint || "")}</small></label><input className="file-input" id={field.id} type="file" accept={field.accept} multiple onChange={(event) => updateFiles(field, event)} /><div className="file-previews">{(Array.isArray(selected) ? selected as FilePreview[] : []).map((file) => <div key={file.id}>{file.type.startsWith("video/") ? <video src={file.url} controls /> : <Image src={file.url} alt={file.name} width={92} height={68} unoptimized />}<span>{file.name}</span><button type="button" onClick={() => { URL.revokeObjectURL(file.url); setValue(field.id, (Array.isArray(data[field.id]) ? data[field.id] as FilePreview[] : []).filter((item) => item.id !== file.id)); }}>{localized("Remove")}</button></div>)}</div></>}
          </div>;
        })}
        {error && <p className="questionnaire-error" role="alert">{localized(error)}</p>}
        <div className="questionnaire-actions"><button className="questionnaire-back" type="button" disabled={step === 0||submitting} onClick={() => { setError(""); setStep((value) => Math.max(0, value - 1)); window.speechSynthesis?.cancel(); }}>{localized("Back")}</button>{isReview ? <button className="hero-cta questionnaire-next" type="button" disabled={submitting} onClick={submit}>{submitting?(language === "hi"?"कृपया प्रतीक्षा करें…":"Please wait…"):(language === "hi" ? "आगे" : "Next")}</button> : <button className="hero-cta questionnaire-next" type="button" disabled={!isRequiredComplete} onClick={() => void next()}>{localized("Continue")}</button>}</div>
      </section>
    </div>
  </main>;
}

