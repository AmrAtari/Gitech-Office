// "Remind me tomorrow at 3 to call the client" (English or Arabic) read into what, date and time.
// It is plain browser JavaScript, put into the task page as it is, so that "today" and
// "3 o'clock" are those of the phone or laptop the person is typing on.

export const REMINDER_WORDS_JS = String.raw`
function readReminder(said, now) {
  var s = " " + String(said).replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 1632); }).replace(/\s+/g, " ") + " ";
  var date = null, time = null, exact = null, part = "";
  function pad(n) { return String(n).padStart(2, "0"); }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function plus(days) { var d = new Date(now.getTime()); d.setDate(d.getDate() + days); return d; }
  /* Take the first match out of the sentence. A match must stand as its own word. */
  function take(pattern) {
    var m = new RegExp("(\\s)(?:" + pattern + ")(?=[\\s,.!؟])", "i").exec(s);
    if (m) s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
    return m;
  }
  var m;
  if ((m = take("in (\\d+|an|a|half an) (minutes?|mins?|hours?|days?)"))) {
    var n = /half/i.test(m[2]) ? 0.5 : /^an?$/i.test(m[2]) ? 1 : Number(m[2]);
    if (/^d/i.test(m[3])) date = plus(n); else exact = new Date(now.getTime() + n * (/^h/i.test(m[3]) ? 3600000 : 60000));
  } else if ((m = take("بعد (نصف ساعة|ربع ساعة|ساعتين|ساعة|يومين)"))) {
    if (m[2] === "يومين") date = plus(2); else exact = new Date(now.getTime() + { "نصف ساعة": 30, "ربع ساعة": 15, "ساعتين": 120, "ساعة": 60 }[m[2]] * 60000);
  } else if ((m = take("بعد (\\d+) (دقيقة|دقائق|ساعة|ساعات|يوم|أيام|ايام)"))) {
    if (/يوم|يام/.test(m[3])) date = plus(Number(m[2])); else exact = new Date(now.getTime() + Number(m[2]) * (/ساع/.test(m[3]) ? 3600000 : 60000));
  }
  if (take("day after tomorrow|بعد غد|بعد بكرة|بعد بكره")) date = plus(2);
  else if (take("tomorrow|غدا|غداً|غدًا|بكرة|بكره|باجر")) date = plus(1);
  else if (take("tonight|الليلة")) { date = plus(0); part = "night"; }
  else if (take("today|اليوم")) date = plus(0);
  var days = [["sunday", "الأحد|الاحد"], ["monday", "الإثنين|الاثنين"], ["tuesday", "الثلاثاء"], ["wednesday", "الأربعاء|الاربعاء"], ["thursday", "الخميس"], ["friday", "الجمعة"], ["saturday", "السبت"]];
  for (var i = 0; i < 7 && !date; i++) {
    if (take("(?:on |next )?" + days[i][0] + "|(?:يوم )?(?:" + days[i][1] + ")")) date = plus((i - now.getDay() + 7) % 7 || 7);
  }
  if (!date && (m = take("(?:on |يوم |بتاريخ )?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}))?"))) {
    var year = m[4] ? Number(m[4]) : now.getFullYear(), d = new Date(year, Number(m[3]) - 1, Number(m[2]), 12);
    if (d.getDate() === Number(m[2])) { if (!m[4] && ymd(d) < ymd(now)) d.setFullYear(year + 1); date = d; }
  }
  var half = "a\\.?m\\.?|p\\.?m\\.?|صباحا|صباحاً|الصبح|ص|مساء|مساءً|المساء|م|ظهرا|ظهراً|الظهر|عصرا|عصراً|العصر|ليلا|ليلاً|بالليل";
  m = take("(?:at |(?:على )?(?:الساعة|الساعه) )(\\d{1,2})(?:[:.](\\d{2}))?(?: ?(" + half + "))?") ||
    take("(\\d{1,2}):(\\d{2})(?: ?(" + half + "))?") || take("(\\d{1,2})()(?: ?(a\\.?m\\.?|p\\.?m\\.?))");
  if (take("(?:in the )?morning|صباحا|صباحاً|الصبح")) part = "morning";
  else if (take("(?:in the )?afternoon|العصر|عصرا")) part = "afternoon";
  else if (take("(?:in the )?evening|المساء|مساء|مساءً")) part = "evening";
  else if (take("at night|بالليل|ليلا")) part = "night";
  if (m) {
    var h = Number(m[2]), min = Number(m[3] || 0), mark = (m[4] || "").toLowerCase();
    var pm = /^p|مساء|المساء|^م$|عصر|ظهر|ليل/.test(mark) || (!mark && /afternoon|evening|night/.test(part));
    var am = /^a|صباح|الصبح|^ص$/.test(mark) || (!mark && part === "morning");
    if (pm && h < 12) h += 12; else if (am && h === 12) h = 0; else if (!am && !pm && h >= 1 && h <= 6) h += 12;
    if (h < 24 && min < 60) time = pad(h) + ":" + pad(min);
  } else if (take("at noon|noon|الظهر")) time = "12:00";
  else if (part) time = { morning: "09:00", afternoon: "15:00", evening: "18:00", night: "20:00" }[part];
  if (exact) { date = exact; time = pad(exact.getHours()) + ":" + pad(exact.getMinutes()); }
  if (date && !time) time = "09:00";
  if (time && !date) date = time > pad(now.getHours()) + ":" + pad(now.getMinutes()) ? plus(0) : plus(1);
  var text = s.replace(/^[\s,]*(?:please )?remind me(?: to| about| that)?(?=\s)/i, " ").replace(/^[\s,]*(?:ذكرني|ذكّرني|فكرني)(?: أن| ان| ب)?(?=\s)/, " ")
    .replace(/\s+/g, " ").trim().replace(/^(?:to|about|أن|ان) /i, "").replace(/ (?:on|at|في)$/i, "").trim();
  return { text: text, date: date ? ymd(date) : "", time: time || "" };
}
`;
