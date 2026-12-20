// The printable maintenance agreement (Arabic + English) of one contract.
// Almost everything comes from the contract record itself; only what the
// record does not know (Arabic names, the date on the paper, the parts lists)
// is stored in contract.document. The fixed wording lives in this file: change
// a clause here and it changes for every contract printed from now on.

import * as z from "zod/v4";
import { DASHBOARD_LOGO } from "./dashboard-logo.ts";
import type { Actor, Contract, ContractDocument, ContractPart } from "./model.ts";
import { getRecord, isoDate, updateRecord, withLock, type FilesLike } from "./store.ts";
import { audit, nowIso } from "./workflow.ts";

const text = z.string().trim().max(500);
const part = z.object({ en: text, ar: text, on: z.boolean(), custom: z.boolean().default(false) });

export const documentInputSchema = z
  .object({
    date: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
    title: z.enum(["mr", "mrs", "company"]),
    clientNameAr: text,
    clientAddressAr: text,
    buildingNameAr: text,
    locationAr: text,
    vat: z.enum(["included", "add"]),
    parts: z.object({ inc: z.array(part).max(500), exc: z.array(part).max(500) }),
  })
  .partial();
export type DocumentInput = z.input<typeof documentInputSchema>;

const list = (pairs: [string, string][]): ContractPart[] => pairs.map(([en, ar]) => ({ en, ar, on: true, custom: false }));

export function defaultParts(): ContractDocument["parts"] {
  return {
    inc: list([
      ["Landing door shoes", "أحذية باب الطابق"], ["Landing door rollers", "بكرات باب الطابق"], ["Landing door ropes", "حبال باب الطابق"],
      ["Landing door electrical contact", "التوصيلة الكهربائية لباب الطابق"], ["Car door shoes", "أحذية باب الكابينة"], ["Car door rollers", "بكرات باب الكابينة"],
      ["Car door ropes", "حبال باب الكابينة"], ["Car door electrical contact", "التوصيلة الكهربائية لباب الكابينة"], ["Landing push buttons", "أزرار الطوابق"],
      ["Car panel operating buttons", "أزرار لوحة تشغيل الكابينة"], ["Alarm", "جهاز الإنذار"], ["Intercom", "الاتصال الداخلي"],
      ["Emergency stop switches", "مفاتيح إيقاف الطوارئ"], ["Terminal limit switches", "مفاتيح حد النهاية"], ["Electric relay modules", "وحدات الريليه الكهربائية"],
      ["Electrical contactors", "الكونتاكتورات الكهربائية"], ["Car door belts", "أحزمة باب الكابينة"], ["Cabin lights", "أضواء الكابينة"],
      ["Door sensor", "حساس الباب"], ["Governor safety switch", "مفتاح أمان منظم السرعة"], ["Motor brake safety switch", "مفتاح أمان فرامل المحرك"],
      ["Emergency door safety switch", "مفتاح أمان باب الطوارئ"], ["Pit buffer safety switch", "مفتاح أمان مخمد الحفرة"], ["Magnets", "المغناطيسات"],
      ["Fuses", "الفيوزات"], ["Breakers inside elevator controller", "قواطع لوحة تحكم المصعد"], ["Control panel lights", "أضواء لوحة التحكم"],
      ["Hoistway lights", "أضواء بئر المصعد"], ["Governor", "منظم السرعة"], ["Tension pulley", "بكرة الشد"], ["Transformers", "المحولات"],
      ["Landing sensors", "حساسات الطوابق"], ["Key switches", "مفاتيح التشغيل بالمفتاح"], ["Toggle switches", "مفاتيح التبديل"], ["Cabin panels", "ألواح الكابينة"],
    ]),
    exc: list([
      ["Controller drive", "درايف لوحة التحكم"], ["Door drive", "درايف الباب"], ["ARD batteries", "بطاريات جهاز الإنقاذ (ARD)"],
      ["Hoist motor", "محرك الرفع"], ["The motor", "المحرك"], ["All PCBs", "جميع اللوحات الإلكترونية"],
    ]),
  };
}

export function documentOf(c: Contract, today: string = isoDate()): ContractDocument {
  const d = c.document ?? {};
  return {
    date: d.date || today,
    title: d.title ?? "mr",
    clientNameAr: d.clientNameAr ?? "",
    clientAddressAr: d.clientAddressAr ?? "",
    buildingNameAr: d.buildingNameAr ?? "",
    locationAr: d.locationAr ?? "",
    vat: d.vat ?? "included",
    parts: d.parts ?? defaultParts(),
  };
}

// --- amounts in words ------------------------------------------------------------

const EN_ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function english(n: number): string {
  if (n === 0) return "zero";
  const under1000 = (x: number): string => {
    const out: string[] = [];
    if (x >= 100) out.push(`${EN_ONES[Math.floor(x / 100)]} hundred`);
    const r = x % 100;
    if (r >= 20) out.push(EN_TENS[Math.floor(r / 10)] + (r % 10 ? `-${EN_ONES[r % 10]}` : ""));
    else if (r) out.push(EN_ONES[r]!);
    return out.join(" ");
  };
  const out: string[] = [];
  for (const [size, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"], [1, ""]] as const) {
    const group = Math.floor(n / size) % 1000;
    if (group) out.push(under1000(group) + (name ? ` ${name}` : ""));
  }
  return out.join(" ");
}

const AR_ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
const AR_TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const AR_HUNDREDS = ["", "مئة", "مئتان", "ثلاثمئة", "أربعمئة", "خمسمئة", "ستمئة", "سبعمئة", "ثمانمئة", "تسعمئة"];
/** singular, dual, plural (3–10), singular after 11–99 */
const AR_SCALES = [
  [1e9, "مليار", "ملياران", "مليارات", "مليار"],
  [1e6, "مليون", "مليونان", "ملايين", "مليون"],
  [1e3, "ألف", "ألفان", "آلاف", "ألف"],
] as const;

function arabic(n: number): string {
  if (n === 0) return "صفر";
  const under1000 = (x: number): string => {
    const out: string[] = [];
    if (x >= 100) out.push(AR_HUNDREDS[Math.floor(x / 100)]!);
    const r = x % 100;
    if (r >= 20) out.push((r % 10 ? `${AR_ONES[r % 10]} و` : "") + AR_TENS[Math.floor(r / 10)]);
    else if (r) out.push(AR_ONES[r]!);
    return out.join(" و");
  };
  const out: string[] = [];
  for (const [size, one, two, few, many] of AR_SCALES) {
    const g = Math.floor(n / size) % 1000;
    if (!g) continue;
    const r = g % 100;
    if (g === 1) out.push(one);
    else if (g === 2) out.push(two);
    else if (g <= 10) out.push(`${under1000(g)} ${few}`);
    else out.push(`${under1000(g)} ${r >= 3 && r <= 10 ? few : many}`);
  }
  if (n % 1000) out.push(under1000(n % 1000));
  // The dual loses its ن directly before the counted noun: ألفا درهم، مئتا درهم.
  return out.join(" و").replace(/(ألف|مليون|مليار|مئت)ان$/, "$1ا");
}

export function amountInWords(amount: number): { en: string; ar: string } {
  const cents = Math.round(amount * 100);
  const dirhams = Math.floor(cents / 100), fils = cents % 100;
  const en = english(dirhams);
  return {
    en: `${en.charAt(0).toUpperCase()}${en.slice(1)} Dirhams${fils ? ` and ${english(fils)} fils` : ""} only`,
    ar: `${arabic(dirhams)} درهم${fils ? ` و${arabic(fils)} فلساً` : ""} فقط`,
  };
}

// --- what the paper says ---------------------------------------------------------

export function contractTotals(c: Contract, vat: ContractDocument["vat"]) {
  const priced = c.lifts.filter((l) => l.price && Number.isFinite(Number(l.price)));
  const entered = priced.reduce((n, l) => n + Math.round(Number(l.price) * 100), 0);
  const cents = vat === "add" ? Math.round(entered * 1.05) : entered;
  return { total: priced.length ? cents / 100 : null, missing: c.lifts.length - priced.length };
}

/** Things staff should look at before printing. None of them blocks printing. */
export function documentWarnings(c: Contract, d: ContractDocument): string[] {
  const out: string[] = [];
  if (!d.clientNameAr) out.push("Type the client name in Arabic.");
  if (c.clientAddress && !d.clientAddressAr) out.push("Type the client address in Arabic.");
  if (!d.buildingNameAr) out.push("Type the building name in Arabic.");
  if ((c.area || c.city) && !d.locationAr) out.push("Type the area and city in Arabic.");
  const { total, missing } = contractTotals(c, d.vat);
  if (total === null) out.push("This contract has no price. Add the price under Edit contract.");
  else if (missing) out.push(`${missing} order number${missing === 1 ? " has" : "s have"} no price, so the total may be too low.`);
  if (!c.startDate || !c.endDate) out.push("This contract has no start or end date.");
  return out;
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
/** A value from the record; a blank to write on when it is empty. */
const v = (x: unknown) => `<b class="v">${esc(x) || "________"}</b>`;
const date = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("-") : "");
const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

const row = (en: string, ar: string) => `<div class="row"><div class="en">${en}</div><div class="ar" dir="rtl">${ar}</div></div>`;
const head = (en: string, ar: string) => `<div class="row head"><div class="en">${en}</div><div class="ar" dir="rtl">${ar}</div></div>`;
const items = (pairs: [string, string][]) =>
  pairs.map(([en, ar], i) => `<div class="row item"><div class="en"><i>${i + 1}</i><span>${en}</span></div><div class="ar" dir="rtl"><i>${i + 1}</i><span>${ar}</span></div></div>`).join("");
const sign = `<div class="sign"><div><span>First Party · الطرف الأول</span><u></u><small>Name, signature &amp; date · الاسم والتوقيع والتاريخ</small></div>
<div><span>Second Party · الطرف الثاني</span><u></u><small>Signature &amp; stamp · التوقيع والختم</small></div></div>`;

const TITLES = { mr: ["Mr.", "السيد/"], mrs: ["Mrs.", "السيدة/"], company: ["M/S", "السادة/"] } as const;

/** The pages of the agreement as HTML. Every value from the record is escaped. The parts lists are filled in by the page. */
export function contractPagesHtml(c: Contract, d: ContractDocument): string {
  const comprehensive = c.contractType === "paid comprehensive";
  const page = (body: string) => `<section class="page">
<header><img src="${DASHBOARD_LOGO}" alt="GITECH"><div class="meta"><span>Contract No. / رقم العقد</span>${v(c.contractId)}<span>Project / المشروع</span>${v(c.projectNumber)}</div></header>
<div class="body">${body}</div>
<footer><span>GITECH LIFTS &amp; ESCALATORS LLC · Hamdan Center, Block B, Office 205, Abu Dhabi · Tel 02 6229771</span><span class="pn"></span></footer>
</section>`;

  const units = c.lifts.reduce((n, l) => n + (Number(l.units) || 1), 0);
  const location = [c.area, c.city].filter(Boolean).join(", ");
  const { total } = contractTotals(c, d.vat);
  const [titleEn, titleAr] = TITLES[d.title];
  const withUnit = (value: string, unit: string) => (value ? `${value} ${unit}` : "");

  const liftRows = c.lifts
    .map((l) => `<tr>${[l.orderNumber, l.description || "Lift", l.units, l.brand, withUnit(l.capacity, "kg"), l.stops, withUnit(l.speed, "m/s"), l.price ? money(Number(l.price)) : ""].map((x) => `<td>${v(x)}</td>`).join("")}</tr>`)
    .join("");
  const vatLabel = d.vat === "add" ? "Total after adding 5% VAT · الإجمالي بعد إضافة ضريبة القيمة المضافة 5٪" : "Total including 5% VAT · الإجمالي شامل ضريبة القيمة المضافة 5٪";

  const p1 = `<div class="hero">
  <div><div class="eyebrow">MAINTENANCE AGREEMENT</div><h1>Elevators ${comprehensive ? "Comprehensive" : "Regular"}<br>Maintenance Agreement</h1></div>
  <div dir="rtl"><div class="eyebrow">اتفاقية صيانة</div><h1>${comprehensive ? "اتفاقية صيانة مصاعد<br>شاملة مع قطع الغيار" : "اتفاقية صيانة<br>مصاعد عادية"}</h1></div>
  <div class="date">Date · التاريخ ${v(date(d.date))}</div>
</div>
${row("The following agreement is established between:", "أُبرِمَت الاتفاقية التالية بين كل من:")}
<div class="parties">
 <div class="party"><div class="eyebrow">FIRST PARTY · الطرف الأول</div>
  <p>${titleEn} ${v(c.clientName)}<br>Telephone: ${v(c.clientPhone)}<br>${v(c.clientAddress)}, UAE</p>
  <p dir="rtl">${titleAr} ${v(d.clientNameAr)}<br>هاتف: <span dir="ltr">${v(c.clientPhone)}</span><br>${v(d.clientAddressAr)}، الإمارات العربية المتحدة</p></div>
 <div class="party"><div class="eyebrow">SECOND PARTY · الطرف الثاني</div>
  <p>M/S GITECH LIFTS &amp; ESCALATORS LLC<br>Represented by Mr. FADY SOKHON, General Manager<br>Hamdan Street, Hamdan Center, Block B, Office #205<br>P.O. Box 34586 · Tel 02 6229771 · Fax 02 6229773</p>
  <p dir="rtl">السادة/ جيتك للمصاعد والسلالم ذ.م.م<br>ويمثلها السيد/ فادي سخن بصفته المدير العام<br>شارع حمدان، مركز حمدان، القاطع ب، المكتب رقم 205<br>ص.ب 34586 · هاتف <span dir="ltr">02 6229771</span> · فاكس <span dir="ltr">02 6229773</span></p></div>
</div>
${row(`The Second Party proposes the necessary maintenance works for ${v(units)} elevator${units === 1 ? "" : "s"} installed at ${v(c.buildingName)}${location ? `, ${v(location)}` : ""}, as per the conditions and terms herewith:`,
      `يعرض الطرف الثاني تنفيذ أعمال الصيانة اللازمة لعدد (${v(units)}) مصعد في ${v(d.buildingNameAr)}${location ? `، ${v(d.locationAr)}` : ""}، وذلك وفقاً للشروط والأحكام التالية:`)}
<table><thead><tr><th>Order no.<br>رقم الطلب</th><th>Type<br>النوع</th><th>Units<br>العدد</th><th>Brand<br>الماركة</th><th>Capacity<br>الحمولة</th><th>Stops<br>الوقفات</th><th>Speed<br>السرعة</th><th>Price (AED)<br>السعر</th></tr></thead>
<tbody>${liftRows}</tbody>
<tfoot><tr><td colspan="7">${vatLabel}</td><td>${v(total === null ? "" : money(total))}</td></tr></tfoot></table>
${row("Under this contract the elevator equipment will be maintained by trained personnel directly employed and supervised by us, on the following terms and conditions.",
      "تتم بموجب هذا العقد صيانة معدات المصاعد على يد أفراد مدرّبين موظفين مباشرة لدينا وتحت إشرافنا المباشر، وفق البنود والشروط التالية.")}
${sign}`;

  const n = c.totalVisits ?? "";
  const whole = c.countMode === "whole";
  const p2 = head("A. Scope of work", "أ- نطاق العمل") + items([
    [`Planned preventive maintenance visits (${v(n)} visits ${whole ? "in total" : "per order number"}) for ${v(units)} elevator${units === 1 ? "" : "s"}, with provision of a standby technician.`, `زيارات صيانة وقائية مجدولة (${v(n)} زيارة ${whole ? "في المجموع" : "لكل رقم طلب"}) لعدد (${v(units)}) مصعد، مع توفير فني مناوب.`],
    ["Call-out service 24/7 for uninterrupted service, in addition to preventive and curative maintenance.", "خدمة استدعاء على مدار الساعة طوال أيام الأسبوع، بالإضافة إلى أعمال الصيانة الوقائية والعلاجية."],
    ["Provide the technicians with tools and consumables, e.g. cleaning materials, duster cloth and the necessary lubricants, including washing out of gear boxes and recharging with oil as necessary.", "تزويد الفنيين بالأدوات والمواد الاستهلاكية، مثل مواد التنظيف وقطع القماش ومواد التشحيم اللازمة، بما في ذلك غسل صناديق التروس وإعادة تعبئتها بالزيت عند الحاجة."],
    ["Send technical reports stating the faults or services attended and the overall condition of the equipment, in the mutually agreed format, to the concerned authority.", "إرسال تقارير فنية توضح الأعطال أو الخدمات المنفذة والحالة العامة للمعدات، بالصيغة المتفق عليها، إلى الجهة المعنية."],
    ["Attend, adjust or repair as necessary the lift mechanism in case of stoppage, malfunction or irregular running.", "الحضور وضبط أو إصلاح آلية المصعد عند الحاجة في حالة التوقف أو العطل أو التشغيل غير المنتظم."],
    ["Carry out any relevant requirements of local and federal UAE laws, in addition to the Quality Audit and Statutory Test by a Licensed Inspection Authority.", "تنفيذ أي متطلبات ذات صلة تفرضها القوانين الإماراتية المحلية والاتحادية، بالإضافة إلى تدقيق الجودة والفحص القانوني من جهة تفتيش مرخصة."],
  ]) + head("B. Terms &amp; notes", "ب- الشروط والملاحظات") + items([
    ["The consumables, lubricants and other minor spare parts are under GI-Tech scope.", "المواد الاستهلاكية ومواد التشحيم وقطع الغيار الصغيرة الأخرى ضمن نطاق جيتك للمصاعد."],
    ...(comprehensive
      ? ([["Spare parts are covered as set out in the lists of parts included and not included, attached to this contract. For a part that is not included, a quotation shall be submitted and the part replaced upon authorized approval.", "تكون تغطية قطع الغيار وفق قائمتي الأجزاء المشمولة وغير المشمولة المرفقتين بهذا العقد. بالنسبة للقطع غير المشمولة، يُقدَّم عرض سعر ويتم الاستبدال بعد الموافقة المعتمدة."]] as [string, string][])
      : ([
          ["The cabin lights, door shoes, emergency stop switches, limit switches and minor hardware are included in this AMC charge.", "تشمل رسوم عقد الصيانة أضواء الكابينة، وأحذية الأبواب، ومفاتيح إيقاف الطوارئ، ومفاتيح الحد، والقطع الصغيرة."],
          ["Critical and major spare parts such as all PCBs, door sensors, terminal sensors, hoist and door motors, encoder and major structural items like doors are not covered. If required, a quotation shall be submitted and the parts replaced upon authorized approval.", "لا تشمل التغطية قطع الغيار الأساسية والكبيرة مثل جميع اللوحات الإلكترونية، وحساسات الأبواب، وحساسات النهاية، ومحرك الرفع ومحرك الباب، والإنكودر، والعناصر الإنشائية الرئيسية مثل الأبواب. عند الحاجة يُقدَّم عرض سعر ويتم الاستبدال بعد الموافقة المعتمدة."],
        ] as [string, string][])),
  ]);

  const words = total === null ? { en: "", ar: "" } : amountInWords(total);
  const fee = `The service shall commence on ${v(date(c.startDate))} to ${v(date(c.endDate))}, for a fee of ${v(total === null ? "" : `AED ${money(total)}`)} (${v(words.en)}, including 5% VAT).`;
  const feeAr = `تبدأ الخدمة من ${v(date(c.startDate))} إلى ${v(date(c.endDate))}، مقابل أتعاب قدرها ${v(total === null ? "" : money(total))} درهم (${v(words.ar)}، شاملة ضريبة القيمة المضافة بنسبة 5٪).`;
  const renew = "This contract will be automatically renewed for one year, and shall continue permanently. It can only be cancelled by giving the other party ninety (90) days prior notice in writing before the anniversary.";
  const renewAr = "يتجدد هذا العقد تلقائياً لسنة واحدة ويستمر العمل به بشكل دائم، ولا يجوز إلغاؤه إلا بإشعار خطي إلى الطرف الآخر قبل تسعين (90) يوماً من تاريخ انتهاء السنة.";

  const p3 = head("C. Contract duration and fees", "ج- مدة العقد والأتعاب") +
    (comprehensive
      ? row(`The Second Party provides comprehensive maintenance on the equipment during regular working hours. Parts listed as included will be replaced at no extra charge; all other parts will be charged independently. ${fee} ${renew}`,
            `يقدم الطرف الثاني الصيانة الشاملة على المعدات خلال ساعات العمل النظامية. تُستبدل القطع المدرجة ضمن العقد دون رسوم إضافية، وتُحتسب القطع الأخرى بشكل مستقل. ${feeAr} ${renewAr}`)
      : row(`The Second Party provides normal maintenance on the equipment as per the procedures set out in this specification, during regular working hours. All parts changed will be charged independently. ${fee} ${renew}`,
            `يقدم الطرف الثاني الصيانة الاعتيادية على المعدات وفق الإجراءات المبينة في هذه المواصفات خلال ساعات العمل النظامية، ويتم احتساب كافة القطع المستبدلة بشكل مستقل. ${feeAr} ${renewAr}`)) +
    row("The First Party shall pay, in addition to the above price, any tax imposed upon them by any existing or future law, and the amount of any tax imposed on us, our suppliers or them under any statute, court decision, rule or proposal becoming effective after the date of signature, which is based upon or incident to the transfer, use, ownership or possession of the materials or equipment involved in the performance hereof or the service rendered above.",
        "بالإضافة إلى السعر المذكور أعلاه، يدفع الطرف الأول أي ضريبة تُفرض عليه بموجب أي قانون حالي أو مستقبلي، وقيمة أي ضريبة تُفرض علينا أو على مورّدينا أو عليه بموجب أي قانون أو قرار محكمة أو قاعدة أو مقترح يسري بعد تاريخ التوقيع، بناءً على أو بما له صلة بنقل أو استخدام أو ملكية أو حيازة المواد أو المعدات المشمولة في أداء هذه الاتفاقية أو الخدمة المقدمة بموجبها.") +
    row("The Second Party reserves the right to suspend breakdown service and/or discontinue any other work under this contract or another contract with us until all outstanding payments have been made as agreed and we are assured that subsequent payments will be made as they fall due. Any payment not made at due date shall bear interest at full legal rate from such date.",
        "يحتفظ الطرف الثاني بالحق في إيقاف خدمة تصليح الأعطال و/أو أي أعمال أخرى بموجب هذا العقد أو أي عقد آخر معنا حتى تُسدد كافة الدفعات المستحقة كما هو متفق عليه، وحتى نضمن سداد الدفعات اللاحقة في مواعيدها. تترتب على أي دفعة لا تُسدد في تاريخ استحقاقها فائدة بكامل النسبة القانونية اعتباراً من ذلك التاريخ.") +
    row("This proposal, when accepted by the First Party and approved by the Second Party’s authorized representative, shall constitute the contract between the two parties. All prior representations or agreements not incorporated herein are superseded.",
        "يشكّل هذا العرض، عند قبوله من الطرف الأول والموافقة عليه من الممثل المفوّض للطرف الثاني، العقدَ المبرم بين الطرفين، ويلغي كافة التعهدات أو الاتفاقات السابقة غير المنصوص عليها فيه.") +
    sign;

  const partsList = (key: "inc" | "exc") => `<div class="parts" data-list="${key}"></div>
<form class="addpart" data-add="${key}"><input name="en" maxlength="500" placeholder="Part name in English"><input name="ar" maxlength="500" dir="rtl" placeholder="اسم القطعة بالعربي"><button>+ Add part</button></form>`;
  const p4 = comprehensive
    ? head("Parts included", "الأجزاء المشمولة على شركة جيتك") + partsList("inc") + head("Parts not included", "الأجزاء غير المشمولة، على المالك") + partsList("exc") + sign
    : "";

  return page(p1) + page(p2) + page(p3) + (p4 ? page(p4) : "");
}

// --- reading and saving ----------------------------------------------------------

type DocumentResult =
  | { ok: true; document: ContractDocument; html: string; warnings: string[] }
  | { ok: false; error: string };

function answer(c: Contract): DocumentResult {
  const document = documentOf(c);
  return { ok: true, document, html: contractPagesHtml(c, document), warnings: documentWarnings(c, document) };
}

export async function getContractDocument(files: FilesLike, contractId: string): Promise<DocumentResult> {
  const c = await getRecord<Contract>(files, "contracts", contractId);
  if (!c || c.deletedAt) return { ok: false, error: "Contract not found" };
  return answer(c);
}

export async function saveContractDocument(files: FilesLike, contractId: string, input: DocumentInput, actor: Actor): Promise<DocumentResult> {
  const data = documentInputSchema.parse(input);
  // The same lock as the contract form and the schedule, so no save overwrites another.
  return withLock("contracts:save", async () => {
    const result = await updateRecord<Contract, DocumentResult>(files, "contracts", contractId, (c) => {
      if (c.deletedAt) return { result: { ok: false, error: "Contract not found" } };
      // The date is stored from the first save on, so a reprint next month shows the same date.
      c.document = { ...c.document, date: c.document?.date || isoDate(), ...data };
      c.updatedAt = nowIso();
      // The page saves while staff type: one history line per person, not one per keystroke.
      const last = c.audit.at(-1);
      if (last?.action !== "contract_document_edited" || last.actor.name !== actor.name) audit(c, { actor, action: "contract_document_edited" });
      return { value: c, result: answer(c) };
    });
    return result ?? { ok: false, error: "Contract not found" };
  });
}
