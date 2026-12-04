/* =====================================================================
   Web Mastery Academy - index.js
   1) الإعدادات والتخزين   2) أدوات مساعدة   3) محتوى المنهج (الدروس/المشاريع)
   4) المحرر والمعاينة     5) المدرس الذكي   6) الصفحات (Views)   7) التشغيل
   ===================================================================== */
'use strict';

/* ---------- 1) التخزين المحلي (LocalStorage) ---------- */
const STORE_KEY = 'wma.v1';
const defaultState = () => ({
  theme: 'dark',
  xp: 0,
  done: {},          // lessonId -> {score, at}
  quiz: {},          // lessonId -> {best, last, wrong:[idx]}
  projects: {},      // projectId -> {best, done}
  badges: {},        // badgeId -> date
  streak: { last: '', count: 0 },
  daily: {},         // 'YYYY-MM-DD' -> {runs, quizzes, asks, claimed:{}}
  last: { lesson: null, route: 'dashboard' },
  code: { html: '', css: '', js: '' },
  task: {},          // lessonId -> true (تمرين منجز)
  tcode: {},         // كود كل تمرين
  sandboxLS: {},     // تخزين المعاينة
  notes: {},         // lessonId -> text
  stats: { runs: 0, asks: 0, perfect: 0 }
});
let S = defaultState();
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) S = Object.assign(defaultState(), JSON.parse(raw));
  } catch (e) { S = defaultState(); }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* التخزين ممتلئ أو ممنوع */ }
}

/* ---------- 2) أدوات مساعدة ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3800);
}
const LEVELS = ['مبتدئ مستكشف', 'متعلم نشيط', 'مبرمج صاعد', 'بنّاء مواقع', 'مطوّر واعد', 'مطوّر محترف', 'خبير الويب', 'أسطورة الكود'];
const XP_PER_LEVEL = 250;
const levelInfo = () => {
  const lv = Math.floor(S.xp / XP_PER_LEVEL);
  return { n: lv + 1, name: LEVELS[Math.min(lv, LEVELS.length - 1)], into: S.xp % XP_PER_LEVEL, need: XP_PER_LEVEL };
};
function addXP(n, why) {
  const before = levelInfo().n;
  S.xp += n; save();
  toast('⭐ +' + n + ' XP' + (why ? ' — ' + why : ''));
  const after = levelInfo();
  if (after.n > before) toast('🎉 ارتقيت إلى المستوى ' + after.n + ': ' + after.name);
  checkBadges(); refreshChrome();
}
function touchStreak() {
  const t = todayKey();
  if (S.streak.last === t) return;
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yk = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
  S.streak.count = S.streak.last === yk ? S.streak.count + 1 : 1;
  S.streak.last = t; save();
}
const dayData = () => { const k = todayKey(); if (!S.daily[k]) S.daily[k] = { runs: 0, quizzes: 0, asks: 0, lessons: 0, claimed: {} }; return S.daily[k]; };

/* ---------- تلوين الأكواد (Syntax Highlighting) ---------- */
function tokenize(code, re, cls) {
  let out = '', last = 0, m;
  re.lastIndex = 0;
  while ((m = re.exec(code))) {
    if (m[0] === '') { re.lastIndex++; continue; }
    out += esc(code.slice(last, m.index));
    let k = 0;
    for (let i = 1; i < m.length; i++) if (m[i] !== undefined) { k = i; break; }
    out += '<span class="' + cls[k - 1] + '">' + esc(m[0]) + '</span>';
    last = m.index + m[0].length;
  }
  return out + esc(code.slice(last));
}
const JS_KW = 'const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|this|class|true|false|null|undefined|typeof|of|in|try|catch|throw|async|await|default';
const HL = {
  html: c => tokenize(c, /(<!--[\s\S]*?-->)|(<\/?[a-zA-Z][\w-]*)|("[^"]*"|'[^']*')|(\/?>)|([\w:-]+(?==))/g, ['tk-cm', 'tk-tag', 'tk-str', 'tk-tag', 'tk-attr']),
  css: c => tokenize(c, /(\/\*[\s\S]*?\*\/)|("[^"]*"|'[^']*')|(#[0-9a-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|rem|em|%|vh|vw|s|fr|deg)?\b)|([\w-]+(?=\s*:))|([.#]?[a-zA-Z][\w-]*(?=[^{}]*\{))|([{}:;,])/g, ['tk-cm', 'tk-str', 'tk-num', 'tk-prop', 'tk-sel', 'tk-pun']),
  js: c => tokenize(c, new RegExp('(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)|("(?:[^"\\\\\\n]|\\\\.)*"|\'(?:[^\'\\\\\\n]|\\\\.)*\')|\\b(' + JS_KW + ')\\b|(\\b\\d+\\.?\\d*\\b)|([a-zA-Z_$][\\w$]*(?=\\())|([{}()\\[\\];,.=+\\-*/<>!&|?:])', 'g'), ['tk-cm', 'tk-str', 'tk-kw', 'tk-num', 'tk-fn', 'tk-pun'])
};
const hl = (code, lang) => (HL[lang] || esc)(code);
const codeBlock = (code, lang) => '<pre class="codebox"><code style="background:none;padding:0;color:inherit">' + hl(code, lang || 'html') + '</code></pre>';

/* ---------- فاحص الأكواد البسيط (يحدد مكان الخطأ) ---------- */
const VOID = new Set(['meta', 'link', 'img', 'br', 'hr', 'input', 'area', 'base', 'col', 'embed', 'source', 'track', 'wbr']);
function lintHTML(src) {
  const issues = [], stack = [];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g; let m;
  const lineOf = i => src.slice(0, i).split('\n').length;
  if (src.trim() && !/<!doctype html>/i.test(src) && /<html/i.test(src)) issues.push({ line: 1, msg: 'لم تكتب <!DOCTYPE html> في أول الملف. المتصفح سيعمل لكن الأفضل كتابته لتفعيل الوضع الحديث.', level: 'warn' });
  while ((m = re.exec(src))) {
    if (m[0].startsWith('<!--')) continue;
    const closing = m[1] === '/', name = m[2].toLowerCase(), line = lineOf(m.index);
    if (!closing) {
      if (name === 'img' && !/\balt\s*=/.test(m[3])) issues.push({ line, msg: 'الوسم <img> يحتاج خاصية alt لوصف الصورة (تفيد المكفوفين وتظهر لو فشل تحميل الصورة).', level: 'warn' });
      if (name === 'a' && !/\bhref\s*=/.test(m[3])) issues.push({ line, msg: 'الوسم <a> بدون href لن يعمل كرابط.', level: 'warn' });
      if ((m[3].match(/"/g) || []).length % 2) issues.push({ line, msg: 'علامات التنصيص " داخل الوسم <' + name + '> عددها فردي. أغلق كل قيمة بعلامة تنصيص.', level: 'error' });
      if (!VOID.has(name) && !/\/\s*$/.test(m[3])) stack.push({ name, line });
    } else {
      if (VOID.has(name)) continue;
      const top = stack[stack.length - 1];
      if (top && top.name === name) stack.pop();
      else if (stack.some(x => x.name === name)) {
        while (stack.length && stack[stack.length - 1].name !== name) { const u = stack.pop(); issues.push({ line: u.line, msg: 'الوسم <' + u.name + '> لم يُغلق قبل </' + name + '>. أضف </' + u.name + '>.', level: 'error' }); }
        stack.pop();
      } else issues.push({ line, msg: 'وسم الإغلاق </' + name + '> لا يوجد له وسم فتح.', level: 'error' });
    }
  }
  stack.forEach(u => issues.push({ line: u.line, msg: 'الوسم <' + u.name + '> مفتوح ولم تغلقه. أضف </' + u.name + '> في المكان المناسب.', level: 'error' }));
  return issues;
}
function lintCSS(src) {
  const issues = []; const lines = src.split('\n'); let depth = 0;
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  clean.split('\n').forEach((raw, i) => {
    const t = raw.trim(); const line = i + 1;
    if (!t) return;
    const opens = (t.match(/\{/g) || []).length, closes = (t.match(/\}/g) || []).length;
    if (depth > 0 && opens === 0 && closes === 0) {
      if (!/:/.test(t)) issues.push({ line, msg: 'السطر "' + t + '" داخل قاعدة CSS لكن ليس فيه نقطتان (:) بين الخاصية والقيمة.', level: 'error' });
      else if (!/[;]$/.test(t) && !/,$/.test(t)) {
        const next = (clean.split('\n').slice(i + 1).find(x => x.trim()) || '').trim();
        if (!next.startsWith('}')) issues.push({ line, msg: 'ينقص فاصلة منقوطة (;) في نهاية السطر "' + t + '".', level: 'error' });
      }
    }
    depth += opens - closes;
    if (depth < 0) { issues.push({ line, msg: 'يوجد قوس إغلاق } زائد.', level: 'error' }); depth = 0; }
  });
  if (depth > 0) issues.push({ line: lines.length, msg: 'ينقص ' + depth + ' قوس إغلاق } في نهاية الكود.', level: 'error' });
  return issues;
}
function lintJS(src) {
  if (!src.trim()) return [];
  try { new Function(src); return []; }
  catch (e) { return [{ line: 0, msg: 'خطأ في كتابة الكود (' + e.name + '): ' + e.message + '. ' + jsErrorHelp(e.message), level: 'error' }]; }
}
function jsErrorHelp(msg) {
  const M = [
    [/is not defined/, 'معناه أنك استخدمت اسمًا لم تعرّفه. تأكد من كتابة اسم المتغير أو الدالة بنفس الحروف تمامًا (JavaScript حساسة لحالة الأحرف) وأنك عرّفته بـ let أو const قبل استخدامه.'],
    [/is not a function/, 'معناه أنك حاولت تشغيل شيء ليس دالة. راجع الاسم، وتأكد أنك لم تكتب خطأ مثل document.getElementByID بدل getElementById.'],
    [/Cannot read propert(y|ies) of (null|undefined)/, 'معناه أنك تحاول استخدام عنصر غير موجود. غالبًا document.querySelector لم يجد العنصر: راجع الاسم أو id في HTML، وتأكد أن سكربتك يعمل بعد ظهور العنصر.'],
    [/Cannot set propert/, 'معناه أنك تحاول تعديل خاصية لعنصر غير موجود (null). تأكد أن المحدد صحيح.'],
    [/Assignment to constant/, 'عرّفت المتغير بـ const فلا يمكن تغيير قيمته. استخدم let إذا كنت تريد تغييره.'],
    [/already been declared/, 'عرّفت نفس الاسم مرتين بـ let أو const. غيّر أحد الاسمين أو احذف كلمة let من التعريف الثاني.'],
    [/Unexpected end of input/, 'الكود انتهى قبل أن يكتمل: غالبًا نسيت إغلاق قوس } أو ) .'],
    [/Unexpected token|Invalid or unexpected token|missing \)|Unexpected identifier|Unexpected string/, 'يوجد رمز في غير مكانه: راجع السطر المذكور وما قبله، وابحث عن فاصلة أو قوس أو علامة تنصيص ناقصة أو زائدة.'],
    [/Unexpected strict mode|Unexpected reserved/, 'استخدمت كلمة محجوزة في اللغة كاسم متغير. اختر اسمًا آخر.']
  ];
  for (const [re, t] of M) if (re.test(msg)) return t;
  return 'اقرأ رسالة الخطأ بهدوء: تذكر مكان الخطأ والاسم المذكور فيها ثم راجع السطر.';
}
function lintAll(c) {
  return [].concat(
    lintHTML(c.html).map(i => Object.assign(i, { lang: 'HTML' })),
    lintCSS(c.css).map(i => Object.assign(i, { lang: 'CSS' })),
    lintJS(c.js).map(i => Object.assign(i, { lang: 'JS' }))
  );
}

/* ---------- 3) محتوى المنهج ---------- */
// دوال بناء الأسئلة
const mc = (q, opts, ans, why) => ({ t: 'mc', q, opts, ans, why });
const tf = (q, ans, why) => ({ t: 'tf', q, ans, why });
const bug = (code, q, opts, ans, why, lang) => ({ t: 'bug', code, q, opts, ans, why, lang: lang || 'html' });
const fill = (q, answers, why, code, lang) => ({ t: 'fill', q, answers, why, code, lang: lang || 'html' });
const wr = (q, res, why, lang) => ({ t: 'wr', q, res, why, lang: lang || 'html' });
// دوال فحص التمارين (تعمل على كود المحرر)
const H = re => (h) => re.test(h), C = re => (h, c) => re.test(c), J = re => (h, c, j) => re.test(j);
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\/\/[^\n]*/g, '');

const STAGES = [
  { id: 0, name: 'مرحلة الصفر', icon: '🌱', desc: 'فهم الإنترنت والمواقع والمتصفح والبرمجة' },
  { id: 1, name: 'مرحلة HTML', icon: '🧱', desc: 'بناء هيكل الصفحات' },
  { id: 2, name: 'مرحلة CSS', icon: '🎨', desc: 'التصميم والتنسيق' },
  { id: 3, name: 'مرحلة JavaScript', icon: '⚡', desc: 'التفاعل والبرمجة' },
  { id: 4, name: 'مرحلة الدمج', icon: '🔗', desc: 'ربط اللغات الثلاث معًا' },
  { id: 5, name: 'مرحلة الاحتراف', icon: '🏅', desc: 'كود نظيف وتصحيح الأخطاء' }
];

const LESSONS = [
{
  id: 'l1', stage: 0, tags: ['html', 'css', 'js'], title: 'كيف يعمل الإنترنت والموقع والمتصفح؟',
  goal: 'أن تفهم ماذا يحدث بالضبط عندما تفتح موقعًا، وما دور كل لغة من اللغات الثلاث، وأن تكتب أول صفحة لك.',
  idea: `<p><b>الإنترنت</b> هو شبكة ضخمة تربط ملايين الحواسيب ببعضها. بعض هذه الحواسيب تسمى <b>خوادم (Servers)</b>: وظيفتها تخزين ملفات المواقع وإرسالها لمن يطلبها.</p>
<p>حاسوبك أو هاتفك يسمى <b>العميل (Client)</b>. عندما تكتب عنوان موقع في المتصفح يحدث الآتي:</p>
<ol><li>المتصفح يسأل: أين الخادم الذي يملك هذا العنوان؟ (يستخدم نظام أسماء المواقع DNS مثل دفتر هاتف).</li><li>المتصفح يرسل <b>طلبًا (Request)</b> إلى الخادم: «أعطني الصفحة».</li><li>الخادم يرد بـ <b>ملفات</b>: ملف HTML وملف CSS وملف JavaScript وربما صور.</li><li>المتصفح يقرأ الملفات ويرسم الصفحة أمامك.</li></ol>
<p><b>المتصفح (Browser)</b> مثل Chrome هو برنامج يفهم هذه الملفات الثلاثة فقط، ولذلك نتعلمها:</p>
<ul><li><b>HTML</b>: هيكل الصفحة وعظامها (عنوان، فقرة، صورة، زر).</li><li><b>CSS</b>: الشكل: الألوان والأحجام والأماكن (مثل الملابس والديكور).</li><li><b>JavaScript</b>: الحركة والتفاعل (مثل العضلات والعقل).</li></ul>
<p>مثال: بيت. HTML هو الجدران والأبواب، CSS هو الدهان والأثاث، وJavaScript هو الكهرباء التي تجعل الأضواء تعمل عند الضغط على المفتاح.</p>`,
  terms: [['Server', 'سيرفر', 'حاسوب يخزن المواقع ويرسلها'], ['Client', 'كلاينت', 'جهازك الذي يطلب الموقع'], ['Browser', 'براوزر', 'برنامج يعرض المواقع (Chrome)'], ['Request', 'ريكويست', 'طلب الصفحة من الخادم'], ['Response', 'ريسبونس', 'رد الخادم بالملفات'], ['URL', 'يو آر إل', 'عنوان الموقع مثل example.com']],
  example: { html: '<h1>مرحبًا بالعالم</h1>\n<p id="msg">هذه أول صفحة لي.</p>', css: 'h1 {\n  color: royalblue;\n}', js: "document.getElementById('msg').textContent = 'تم تغيير النص بواسطة JavaScript!';" },
  lines: [['<h1>مرحبًا بالعالم</h1>', 'عنوان رئيسي. هذا من HTML: يحدد أن هذا النص هو أكبر عنوان.'], ['<p id="msg">...</p>', 'فقرة نصية (p) ولها اسم خاص id="msg" لنستطيع الوصول إليها من JavaScript.'], ['h1 { color: royalblue; }', 'هذا CSS: اختر كل عنوان h1 واجعل لونه أزرق ملكي.'], ["document.getElementById('msg')", 'هذا JavaScript: ابحث في الصفحة (document) عن العنصر الذي اسمه msg.'], ['.textContent = \'...\'', 'غيّر النص داخل هذا العنصر إلى نص جديد.']],
  why: 'استخدمنا الثلاثة معًا من أول درس لترى أن كل لغة لها وظيفة: HTML يضع المحتوى، CSS يلوّنه، JavaScript يغيّره. هذا هو أساس كل موقع في العالم.',
  words: [['h1', 'اسم الوسم: heading 1، أكبر عنوان'], ['id', 'خاصية تعطي العنصر اسمًا فريدًا'], ['color', 'خاصية CSS للون النص'], ['document', 'كائن يمثل الصفحة كلها في JavaScript'], ['textContent', 'خاصية تقرأ/تغيّر النص داخل عنصر'], ['{ }', 'أقواس تحيط بتعليمات CSS'], [';', 'تنتهي به كل تعليمة']],
  alts: 'يمكن تغيير لون العنوان بـ JavaScript أيضًا، لكن الأفضل دائمًا أن يتولى CSS الشكل وJavaScript السلوك: فصل المسؤوليات يجعل الكود أسهل للتعديل.',
  mistakes: ['نسيان إغلاق الوسم: كتابة <code>&lt;h1&gt;</code> بدون <code>&lt;/h1&gt;</code>.', 'نسيان الفاصلة المنقوطة في CSS.', 'كتابة اسم id بحروف مختلفة (msg و Msg ليسا نفس الشيء).'],
  ex: 'جرّب تغيير الكلمة royalblue إلى tomato أو seagreen ثم اضغط تشغيل ولاحظ الفرق.',
  task: { desc: 'اكتب صفحتك الأولى: عنوان h1 فيه اسمك، وفقرة p، ثم لوّن العنوان بـ CSS، ثم اطبع رسالة في الـ Console باستخدام console.log.', starter: { html: '<!-- اكتب هنا -->', css: '/* اكتب هنا */', js: '// اكتب هنا' },
    checks: [['وسم h1 مع نص بداخله', H(/<h1[^>]*>\s*[^<\s][^<]*<\/h1>/i)], ['وسم p مع نص بداخله', H(/<p[^>]*>\s*[^<\s][^<]*<\/p>/i)], ['قاعدة CSS تغيّر color للعنوان', C(/h1\s*\{[^}]*color\s*:/i)], ['استخدمت console.log في JavaScript', J(/console\.log\s*\(/)]],
    hints: ['ابدأ بـ HTML: افتح وسم h1 واكتب اسمك ثم أغلقه بـ </h1>.', 'في CSS اكتب اسم الوسم ثم قوسين: h1 { } وبداخلهما color: red;', 'في JavaScript الصيغة: console.log("نص");'], solution: { html: '<h1>أحمد</h1>\n<p>أتعلم الويب.</p>', css: 'h1 { color: red; }', js: 'console.log("مرحبًا!");' } },
  quiz: [
    mc('ما وظيفة CSS؟', ['بناء هيكل الصفحة', 'تنسيق الصفحة وتصميمها', 'إضافة التفاعل البرمجي', 'تخزين البيانات في الخادم'], 1, 'CSS مسؤول عن الشكل: الألوان والأحجام والمواضع. الهيكل مهمة HTML والتفاعل مهمة JavaScript.'),
    tf('الخادم (Server) هو الجهاز الذي يطلب الموقع من الإنترنت.', false, 'الجهاز الذي يطلب الموقع هو العميل (Client). الخادم هو من يخزن الملفات ويرسلها.'),
    mc('أي ملف يقرؤه المتصفح ليعرف هيكل الصفحة؟', ['index.css', 'index.html', 'index.js', 'image.png'], 1, 'ملف HTML هو الذي يحتوي على الهيكل.'),
    fill('أكمل: الكلمة التي تطبع رسالة في الـ Console هي console.____("hi")', ['log'], 'console.log هي أمر الطباعة في JavaScript.', '', 'js')
  ]
},
{
  id: 'l2', stage: 0, tags: ['html', 'css', 'js'], title: 'ما هي البرمجة؟ وكيف تعمل اللغات الثلاث معًا؟',
  goal: 'أن تفهم معنى «برمجة» و«كود» و«خطأ»، وأن تبني زرًا يتغير عند الضغط عليه باستخدام اللغات الثلاث.',
  idea: `<p><b>البرمجة</b> هي كتابة تعليمات دقيقة للحاسوب بلغة يفهمها. الحاسوب سريع جدًا لكنه <b>لا يفهم إلا ما تكتبه حرفيًا</b>: لو أخطأت في حرف واحد لن ينفذ كما تريد.</p>
<p>تخيل أنك تشرح لشخص كيف يصنع الشاي: «ضع الماء، سخنه، أضف الشاي». هذه تعليمات مرتبة. الحاسوب مثله لكن بدقة أكبر.</p>
<p><b>الخطأ (Bug)</b> ليس عيبًا فيك: هو جزء طبيعي من البرمجة، والمبرمجون المحترفون يخطئون كل يوم. المهارة هي أن تقرأ رسالة الخطأ وتجد السبب. وعملية البحث عن الخطأ وإصلاحه تسمى <b>التنقيح (Debugging)</b>.</p>
<p><b>الربط بين اللغات الثلاث:</b> نضع زرًا بـ HTML، نعطيه شكلًا بـ CSS، وبـ JavaScript نقول له: «عند الضغط عليك افعل كذا». هذا ما سنفعله الآن.</p>`,
  terms: [['Code', 'كود', 'التعليمات التي تكتبها'], ['Bug', 'باج', 'خطأ في الكود'], ['Debugging', 'ديباجينج', 'البحث عن الأخطاء وإصلاحها'], ['Syntax', 'سينتاكس', 'قواعد كتابة اللغة (مثل النحو)'], ['Event', 'إيفنت', 'حدث مثل ضغطة زر'], ['Function', 'فنكشن', 'مجموعة تعليمات لها اسم']],
  example: { html: '<button id="btn">اضغط عليّ</button>\n<p id="out"></p>', css: 'button {\n  background: #7c3aed;\n  color: white;\n  padding: 10px 20px;\n  border: none;\n  border-radius: 8px;\n  cursor: pointer;\n}', js: "const btn = document.getElementById('btn');\nconst out = document.getElementById('out');\nbtn.addEventListener('click', function () {\n  out.textContent = 'أحسنت! ضغطت الزر 🎉';\n});" },
  lines: [['<button id="btn">', 'وسم زر. أعطيناه id لنصل إليه.'], ['background: #7c3aed;', 'لون خلفية بنفسجي. الكود #7c3aed طريقة لكتابة اللون بالأرقام (Hex).'], ["const btn = document.getElementById('btn');", 'نخزن الزر في «صندوق» اسمه btn لنستعمله لاحقًا. const تعني أن الصندوق لن يُستبدل.'], ["btn.addEventListener('click', ...)", 'قل للزر: انتظر حدث الضغط (click) وعندما يحدث نفّذ الدالة التالية.'], ["out.textContent = '...';", 'غيّر النص داخل الفقرة out.']],
  why: 'نستخدم addEventListener لأنه الطريقة الحديثة والأوضح لربط حدث بعنصر، ويسمح بعدة أحداث على نفس العنصر. استخدمنا id لأنه يعطي طريقة مباشرة وسريعة للوصول للعنصر.',
  words: [['button', 'وسم الزر'], ['padding', 'مسافة داخل الزر حول النص'], ['border-radius', 'تدوير الحواف'], ['cursor: pointer', 'يجعل المؤشر على شكل يد'], ['const', 'تعريف متغير ثابت'], ['addEventListener', 'إضافة مستمع لحدث'], ['function () { }', 'دالة بلا اسم تُنفذ عند وقوع الحدث']],
  alts: 'بديل: كتابة onclick مباشرة في HTML. يعمل، لكنه يخلط HTML مع JavaScript ويصعب تطويره، لذلك نفضّل addEventListener.',
  mistakes: ['نسيان الأقواس ) أو } في نهاية الدالة.', 'كتابة id في HTML مختلفًا عن المستخدم في JavaScript.', 'وضع السكربت قبل العناصر في بعض الحالات فلا يجد العنصر (سنتعلم الحل لاحقًا).'],
  ex: 'غيّر النص داخل الرسالة، وغيّر لون الزر إلى اللون الذي تحبه.',
  task: { desc: 'ابنِ زرًا (button) له id، وفقرة p لها id، لوّن الزر بـ CSS (background)، واجعل الضغط على الزر يغيّر نص الفقرة باستخدام addEventListener و textContent.', starter: { html: '', css: '', js: '' },
    checks: [['زر button له id', H(/<button[^>]*\bid\s*=\s*["'][^"']+["']/i)], ['فقرة p لها id', H(/<p[^>]*\bid\s*=\s*["'][^"']+["']/i)], ['CSS يلوّن الزر بـ background', C(/button\s*\{[^}]*background/i)], ['JavaScript يستخدم addEventListener', J(/addEventListener\s*\(\s*['"]click['"]/)], ['JavaScript يغيّر textContent', J(/\.textContent\s*=/)]],
    hints: ['اكتب في HTML: <button id="b">اضغط</button> ثم <p id="p"></p>', 'في JS: const b = document.getElementById("b"); لتخزين الزر.', 'ثم: b.addEventListener("click", function(){ ... }); وبداخل الدالة غيّر p.textContent.'], solution: { html: '<button id="b">اضغط</button>\n<p id="p"></p>', css: 'button { background: teal; color: white; }', js: 'const b = document.getElementById("b");\nconst p = document.getElementById("p");\nb.addEventListener("click", function () {\n  p.textContent = "تم الضغط!";\n});' } },
  quiz: [
    tf('الخطأ في الكود (Bug) يعني أنك لا تصلح للبرمجة.', false, 'الأخطاء طبيعية جدًا ويقع فيها المحترفون يوميًا. المهم أن تتعلم قراءة الخطأ وإصلاحه.'),
    mc('ماذا يفعل الأمر addEventListener؟', ['يغيّر لون العنصر', 'ينتظر حدثًا على عنصر وينفذ كودًا عند حدوثه', 'يحذف العنصر', 'يحفظ الصفحة'], 1, 'يضيف مستمعًا ينتظر حدثًا (مثل click) ثم ينفذ دالة.'),
    bug('const b = document.getElementById("b")\nb.textContent = "Hi";\nb.textcontent = "Hi";', 'أي سطر فيه خطأ في الكتابة؟', ['السطر 1', 'السطر 2', 'السطر 3'], 2, 'الخاصية اسمها textContent بحرف C كبير. JavaScript حساسة لحالة الأحرف.', 'js'),
    fill('أكمل: الحدث الذي يقع عند الضغط على عنصر اسمه ____', ['click'], 'اسم الحدث click.', '', 'js')
  ]
},
{
  id: 'l3', stage: 1, tags: ['html', 'css', 'js'], title: 'هيكل صفحة HTML: الوسوم والعناصر والخصائص',
  goal: 'أن تكتب هيكل صفحة HTML كاملة وصحيحة وتفهم كل سطر فيها.',
  idea: `<p><b>HTML</b> اختصار HyperText Markup Language: لغة <b>وسوم</b> وليست لغة برمجة. نضع حول النص وسومًا تخبر المتصفح ما هذا النص.</p>
<p><b>الوسم (Tag)</b> يكتب بين قوسين زاويّين: <code>&lt;p&gt;</code>. أغلب الوسوم لها فتح وإغلاق: <code>&lt;p&gt;</code> نص <code>&lt;/p&gt;</code>. الفتح + المحتوى + الإغلاق = <b>عنصر (Element)</b>.</p>
<p><b>الخاصية (Attribute)</b> معلومة إضافية داخل وسم الفتح بصيغة <code>الاسم="القيمة"</code> مثل <code>lang="ar"</code>.</p>
<p>الصفحة الكاملة لها شكل ثابت: <code>html</code> يحوي <code>head</code> (معلومات غير ظاهرة) و<code>body</code> (المحتوى الظاهر).</p>`,
  terms: [['Tag', 'تاج', 'الوسم مثل <p>'], ['Element', 'إلمنت', 'وسم فتح + محتوى + وسم إغلاق'], ['Attribute', 'أتريبيوت', 'خاصية داخل الوسم'], ['Head', 'هيد', 'رأس الصفحة (معلومات)'], ['Body', 'بودي', 'جسم الصفحة (ما يظهر)'], ['Doctype', 'دوكتايب', 'يخبر المتصفح أن الصفحة HTML5']],
  example: { html: '<!DOCTYPE html>\n<html lang="ar" dir="rtl">\n<head>\n  <meta charset="UTF-8">\n  <title>صفحتي</title>\n</head>\n<body>\n  <h1 id="title">أهلاً بك</h1>\n</body>\n</html>', css: 'body {\n  background: #f0f4ff;\n  font-family: sans-serif;\n}', js: "console.log(document.title);\ndocument.getElementById('title').style.color = 'crimson';" },
  lines: [['<!DOCTYPE html>', 'يخبر المتصفح أن هذه صفحة HTML5 الحديثة.'], ['<html lang="ar" dir="rtl">', 'الجذر. lang لغة الصفحة، dir اتجاه الكتابة من اليمين لليسار.'], ['<meta charset="UTF-8">', 'ترميز الحروف ليعرض العربية صحيحًا بدل رموز غريبة.'], ['<title>صفحتي</title>', 'عنوان التبويب في المتصفح.'], ['<body>', 'كل ما بداخله يظهر في الصفحة.'], ['body { background: #f0f4ff; }', 'CSS يلوّن خلفية الصفحة كلها.'], ['document.title', 'JavaScript يقرأ عنوان الصفحة المكتوب في title.']],
  why: 'هذا الشكل ثابت لأن المتصفح يتوقعه. بدون DOCTYPE قد يعرض الصفحة بطريقة قديمة، وبدون charset قد تنكسر الحروف العربية، وبدون lang يتعثر قارئ الشاشة.',
  words: [['html', 'الجذر الذي يحتوي كل شيء'], ['head', 'معلومات عن الصفحة غير مرئية'], ['meta', 'وسم معلومات، بلا إغلاق (Void)'], ['title', 'عنوان الصفحة في التبويب'], ['body', 'المحتوى المرئي'], ['lang / dir', 'خصائص اللغة والاتجاه']],
  alts: 'يمكنك حذف head أو body في بعض المتصفحات وستعمل، لكن تركهما ممارسة سيئة. اكتب الهيكل الكامل دائمًا.',
  mistakes: ['وضع المحتوى المرئي داخل head.', 'نسيان </body> أو </html>.', 'عدم كتابة charset فتظهر العربية مكسورة.', 'تداخل الوسوم بطريقة خاطئة: <b><i>نص</b></i>.'],
  ex: 'غيّر عنوان الصفحة داخل title ثم شغّل ولاحظ أنه لا يظهر في المعاينة (يظهر في التبويب فقط).',
  task: { desc: 'اكتب هيكل صفحة HTML كاملًا: DOCTYPE و html (مع lang="ar") و head (فيه meta charset و title) و body (فيه h1). ثم لوّن خلفية body بـ CSS.', starter: { html: '', css: '', js: '' },
    checks: [['DOCTYPE', H(/<!DOCTYPE html>/i)], ['وسم html مع lang', H(/<html[^>]*\blang\s*=/i)], ['meta charset داخل head', H(/<head>[\s\S]*<meta[^>]*charset/i)], ['title فيه نص', H(/<title>\s*[^<\s][^<]*<\/title>/i)], ['h1 داخل body', H(/<body[^>]*>[\s\S]*<h1[\s\S]*<\/h1>[\s\S]*<\/body>/i)], ['CSS يلوّن خلفية body', C(/body\s*\{[^}]*background/i)]],
    hints: ['ابدأ بالسطر <!DOCTYPE html> ثم <html lang="ar">.', 'داخل html ضع head ثم body. داخل head ضع meta و title.', 'تذكر أن تغلق كل وسم بعكس ترتيب الفتح: </body> ثم </html>.'], solution: { html: '<!DOCTYPE html>\n<html lang="ar">\n<head>\n<meta charset="UTF-8">\n<title>صفحتي</title>\n</head>\n<body>\n<h1>مرحبًا</h1>\n</body>\n</html>', css: 'body { background: #eef; }', js: '' } },
  quiz: [
    mc('أين نضع المحتوى الذي يراه الزائر؟', ['داخل head', 'داخل body', 'داخل title', 'داخل meta'], 1, 'body هو جسم الصفحة المرئي.'),
    tf('الوسم <meta charset="UTF-8"> يحتاج وسم إغلاق منفصل.', false, 'هو وسم فارغ (Void) لا يحتوي نصًا فلا يحتاج إغلاقًا.'),
    bug('<html>\n<body>\n  <p>مرحبًا\n</body>\n</html>', 'ما الخطأ في هذا الكود؟', ['لم نغلق وسم p', 'لا يوجد head', 'لا يوجد h1'], 0, 'الوسم p مفتوح ولم يُغلق بـ </p>. (غياب head لا يكسر الصفحة، لكن إغلاق الوسوم مهم).'),
    fill('أكمل: الخاصية التي تحدد لغة الصفحة هي ____="ar"', ['lang'], 'خاصية lang.', '<html ____="ar">')
  ]
},
{
  id: 'l4', stage: 1, tags: ['html', 'css', 'js'], title: 'العناوين والفقرات وتنسيق النصوص',
  goal: 'أن تكتب محتوى نصيًا منظمًا، وتلوّنه وتتحكم فيه بـ CSS وJavaScript.',
  idea: `<p>النصوص هي قلب أي موقع. HTML يعطيك وسومًا لمعنى النص:</p>
<ul><li><code>h1</code> إلى <code>h6</code>: عناوين من الأهم إلى الأقل. استخدم h1 مرة واحدة للعنوان الرئيسي.</li><li><code>p</code>: فقرة.</li><li><code>strong</code>: نص مهم (يظهر غامقًا). <code>em</code>: نص مؤكَّد (يظهر مائلًا).</li><li><code>br</code>: سطر جديد. <code>hr</code>: خط أفقي.</li><li><code>div</code>: صندوق عام للتجميع. <code>span</code>: تجميع داخل السطر.</li></ul>
<p>مهم: HTML يختار الوسم <b>لمعناه</b> لا لشكله. الشكل شغل CSS.</p>`,
  terms: [['Heading', 'هيدينج', 'عنوان'], ['Paragraph', 'باراجراف', 'فقرة'], ['Strong', 'سترونج', 'نص مهم'], ['Emphasis', 'إمفاسس', 'تأكيد'], ['Block', 'بلوك', 'عنصر يأخذ سطرًا كاملًا'], ['Inline', 'إن لاين', 'عنصر يبقى داخل السطر']],
  example: { html: '<h1>مدونتي</h1>\n<h2>عن البرمجة</h2>\n<p class="intro">البرمجة <strong>مهارة</strong> يمكن <em>تعلمها</em> بالتدريب.</p>\n<button id="big">كبّر الخط</button>', css: '.intro {\n  color: #0a7cff;\n  font-size: 20px;\n  line-height: 1.8;\n}\nh1 {\n  text-align: center;\n}', js: "const p = document.querySelector('.intro');\ndocument.getElementById('big').addEventListener('click', () => {\n  p.style.fontSize = '30px';\n});" },
  lines: [['<h2>عن البرمجة</h2>', 'عنوان فرعي أقل أهمية من h1.'], ['<p class="intro">', 'فقرة وأعطيناها class لنستهدفها في CSS (الاسم يمكن تكراره لعدة عناصر).'], ['<strong>مهارة</strong>', 'نص مهم داخل الفقرة.'], ['.intro { color: #0a7cff; }', 'النقطة قبل الاسم تعني: اختر كل عنصر class الخاص به intro.'], ['line-height: 1.8;', 'ارتفاع السطر. يجعل القراءة مريحة.'], ["document.querySelector('.intro')", 'ابحث بنفس طريقة CSS عن أول عنصر class الخاص به intro.'], ["p.style.fontSize = '30px';", 'غيّر حجم الخط مباشرة من JavaScript. لاحظ أن font-size صارت fontSize.']],
  why: 'استخدمنا class لأنه يمكن تطبيقه على عناصر كثيرة، أما id فللعنصر الفريد. وquerySelector يستخدم نفس مُحدِّدات CSS فنتعلم صيغة واحدة نستخدمها في مكانين.',
  words: [['class', 'اسم مجموعة تنسيق'], ['.intro', 'محدد CSS لعناصر class=intro'], ['font-size', 'حجم الخط'], ['text-align', 'محاذاة النص'], ['querySelector', 'يجد أول عنصر يطابق المحدد'], ['=>', 'دالة سهمية (طريقة مختصرة لكتابة دالة)']],
  alts: 'يمكن تكبير الخط بإضافة class جديد بـ classList.add بدل style مباشرة، وهذا أفضل لأن التنسيق يبقى في CSS. سنتعلمه لاحقًا.',
  mistakes: ['استخدام h1 عدة مرات في الصفحة.', 'استخدام h3 فقط لأن شكله أصغر (الشكل يحدده CSS).', 'نسيان النقطة قبل اسم الـ class في CSS.', 'كتابة font-size بـ JavaScript بدل fontSize.'],
  ex: 'أضف فقرة ثانية بنفس الـ class ولاحظ أن CSS يطبق عليها تلقائيًا.',
  task: { desc: 'اكتب h1 و h2 وفقرتين p، واستخدم strong في إحداهما. أعطِ الفقرة class، ونسّقها بـ CSS (لون وحجم خط). ثم اكتب كودًا يغيّر شيئًا في الفقرة باستخدام querySelector.', starter: { html: '', css: '', js: '' },
    checks: [['h1 و h2', H(/<h1[\s\S]*<h2/i)], ['فقرتان p على الأقل', h => (h.match(/<p[\s>]/gi) || []).length >= 2], ['استخدمت strong', H(/<strong>[^<]+<\/strong>/i)], ['فقرة لها class', H(/<p[^>]*\bclass\s*=/i)], ['CSS بمحدد class (نقطة) يغيّر color و font-size', C(/\.[\w-]+\s*\{[^}]*color[^}]*font-size|\.[\w-]+\s*\{[^}]*font-size[^}]*color/is)], ['JavaScript يستخدم querySelector', J(/querySelector\s*\(/)]],
    hints: ['اكتب <p class="note">نص</p> مرتين.', 'في CSS: .note { color: green; font-size: 18px; }', 'في JS: const p = document.querySelector(".note"); ثم p.style.color = "red";'], solution: { html: '<h1>عنوان</h1>\n<h2>فرعي</h2>\n<p class="note">فقرة <strong>مهمة</strong></p>\n<p class="note">فقرة ثانية</p>', css: '.note { color: green; font-size: 18px; }', js: 'const p = document.querySelector(".note");\np.style.color = "red";' } },
  quiz: [
    mc('كم مرة يُفضّل استخدام h1 في الصفحة؟', ['مرة واحدة', 'عشر مرات', 'لا يهم', 'بدون استخدامه'], 0, 'h1 هو العنوان الرئيسي ويكفي واحد.'),
    mc('كيف تستهدف في CSS كل العناصر التي class الخاص بها card؟', ['#card', '.card', 'card', '*card'], 1, 'النقطة للـ class والـ # للـ id.'),
    tf('الوسم strong يُستخدم فقط لجعل النص غامقًا بغض النظر عن المعنى.', false, 'strong معناه «مهم». الغامق مجرد شكل افتراضي ويمكن تغييره بـ CSS.'),
    wr('اكتب وسم فقرة (p) بداخلها كلمة «مرحبا».', [/<p[^>]*>\s*مرحبا\s*<\/p>/], 'الصيغة: <p>مرحبا</p>')
  ]
},
{
  id: 'l5', stage: 1, tags: ['html', 'css', 'js'], title: 'الروابط والصور',
  goal: 'أن تضيف روابط وصورًا إلى صفحتك وتتحكم في شكلها وسلوكها.',
  idea: `<p><b>الرابط</b> يربط صفحة بأخرى بالوسم <code>a</code> (anchor) والخاصية <code>href</code> التي تحمل الوجهة:</p>
<p><code>&lt;a href="https://example.com"&gt;زر الموقع&lt;/a&gt;</code></p>
<p><b>الصورة</b> بالوسم <code>img</code> وهو فارغ (بدون إغلاق) ويحتاج: <code>src</code> (مكان الصورة) و<code>alt</code> (وصف نصي).</p>
<p>نوعا العناوين: <b>مطلق</b> مثل https://site.com/a.png و<b>نسبي</b> مثل images/a.png (داخل مجلد مشروعك).</p>
<p>الخاصية <code>target="_blank"</code> تفتح الرابط في تبويب جديد، ومعها نضيف <code>rel="noopener"</code> للأمان.</p>`,
  terms: [['Anchor', 'أنكر', 'وسم الرابط a'], ['href', 'إتش ريف', 'Hypertext REFerence: وجهة الرابط'], ['src', 'إس آر سي', 'SouRCe: مصدر الصورة'], ['alt', 'ألت', 'ALTernative text: النص البديل للصورة'], ['Absolute path', 'أبسليوت باث', 'عنوان كامل'], ['Relative path', 'ريلاتيف باث', 'عنوان نسبي لمكان ملفك']],
  example: { html: '<a id="lnk" href="https://developer.mozilla.org" target="_blank" rel="noopener">موقع MDN للمطورين</a>\n<br>\n<img id="pic" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'160\' height=\'100\'%3E%3Crect width=\'160\' height=\'100\' fill=\'%2338bdf8\'/%3E%3Ctext x=\'80\' y=\'58\' font-size=\'22\' text-anchor=\'middle\' fill=\'white\'%3EWeb%3C/text%3E%3C/svg%3E" alt="مستطيل أزرق مكتوب عليه Web">', css: 'a {\n  color: tomato;\n  text-decoration: none;\n}\na:hover {\n  text-decoration: underline;\n}\nimg {\n  width: 160px;\n  border-radius: 12px;\n}', js: "document.getElementById('pic').addEventListener('click', function () {\n  this.style.width = '260px';\n});" },
  lines: [['<a href="...">', 'الرابط ووجهته في href.'], ['target="_blank"', 'يفتح الرابط في تبويب جديد.'], ['rel="noopener"', 'يمنع الصفحة الجديدة من التحكم في صفحتك (أمان).'], ['<img src="..." alt="...">', 'الصورة. لا يوجد وسم إغلاق.'], ['a:hover { ... }', 'حالة خاصة: تنطبق عندما يمر المؤشر فوق الرابط.'], ['this.style.width', 'this هنا تعني العنصر الذي ضغطنا عليه (الصورة).']],
  why: 'alt مهم لأن المكفوفين يسمعونه، وتظهر الصورة بدونه لو لم تُحمّل. استخدمنا :hover لنعطي المستخدم إشارة بصرية أن النص رابط.',
  words: [['text-decoration', 'يضيف أو يزيل الخط تحت الرابط'], [':hover', 'حالة مرور المؤشر'], ['width', 'العرض'], ['this', 'العنصر الحالي داخل الدالة'], ['data:image/svg+xml', 'صورة مدمجة داخل النص (لا تحتاج ملفًا)']],
  alts: 'للصور يمكن استخدام background-image في CSS للزينة فقط. لكن الصور ذات المعنى يجب أن تكون img مع alt.',
  mistakes: ['نسيان alt.', 'كتابة href بدون http:// فيصبح رابطًا نسبيًا ويفشل.', 'كتابة مسار صورة خطأ (حروف كبيرة/صغيرة).', 'نسيان علامات التنصيص حول القيمة.'],
  ex: 'غيّر نص الرابط ولون hover وشاهد الفرق.',
  task: { desc: 'أضف رابطًا a بوجهة https وبه target="_blank"، وصورة img بها src و alt. نسّق الرابط بـ CSS (color) ونسّق الصورة (width). ثم اجعل الضغط على الصورة يغيّر شيئًا بـ JavaScript.', starter: { html: '', css: '', js: '' },
    checks: [['رابط a بـ href يبدأ بـ http', H(/<a[^>]*href\s*=\s*["']https?:\/\//i)], ['target="_blank"', H(/target\s*=\s*["']_blank["']/i)], ['صورة img بها src', H(/<img[^>]*\bsrc\s*=\s*["'][^"']+["']/i)], ['الصورة بها alt غير فارغ', H(/<img[^>]*\balt\s*=\s*["'][^"']+["']/i)], ['CSS للرابط a فيه color', C(/\ba\s*\{[^}]*color/i)], ['CSS للصورة img فيه width', C(/img\s*\{[^}]*width/i)], ['JavaScript مع click', J(/['"]click['"]/)]],
    hints: ['الرابط: <a href="https://example.com" target="_blank">اضغط</a>', 'الصورة: <img src="https://picsum.photos/200" alt="وصف">', 'في JS: document.querySelector("img").addEventListener("click", function(){ ... });'], solution: { html: '<a href="https://example.com" target="_blank">موقع</a>\n<img src="https://picsum.photos/200" alt="صورة عشوائية">', css: 'a { color: red; }\nimg { width: 150px; }', js: 'document.querySelector("img").addEventListener("click", function () {\n  this.style.width = "250px";\n});' } },
  quiz: [
    mc('ما الخاصية التي تحدد وجهة الرابط؟', ['src', 'href', 'alt', 'link'], 1, 'href.'),
    tf('وسم img يحتاج وسم إغلاق </img>.', false, 'img وسم فارغ لا يُغلق.'),
    mc('لماذا نكتب alt للصورة؟', ['لتغيير حجمها', 'لوصفها لمن لا يراها وعند فشل التحميل', 'لتسريع الموقع', 'لتلوينها'], 1, 'alt نص بديل يقرؤه قارئ الشاشة ويظهر لو فشلت الصورة.'),
    bug('<a src="https://example.com">زر</a>', 'ما الخطأ؟', ['يجب كتابة href بدل src', 'نسيان وسم الإغلاق', 'الرابط قصير'], 0, 'وجهة الرابط تُكتب في href. src للصور والسكربتات.')
  ]
},
{
  id: 'l6', stage: 1, tags: ['html', 'css', 'js'], title: 'القوائم والجداول',
  goal: 'أن تنظم المعلومات في قوائم وجداول، وتنسقها وتضيف عليها عناصر بـ JavaScript.',
  idea: `<p><b>القوائم:</b> <code>ul</code> قائمة غير مرتبة (نقاط)، <code>ol</code> قائمة مرتبة (أرقام)، وكل عنصر فيها داخل <code>li</code>.</p>
<p><b>الجدول:</b> <code>table</code> يحوي صفوفًا <code>tr</code>، وكل صف يحوي خلايا <code>td</code> أو خلايا عناوين <code>th</code>. ونستعمل <code>thead</code> للرأس و<code>tbody</code> للجسم.</p>
<p>الجداول للبيانات فقط (أرقام، مقارنات) وليست لترتيب شكل الصفحة.</p>`,
  terms: [['Unordered list', 'أن أوردرد ليست', 'قائمة نقطية ul'], ['Ordered list', 'أوردرد ليست', 'قائمة رقمية ol'], ['List item', 'ليست آيتم', 'عنصر في القائمة li'], ['Table row', 'تيبل رو', 'صف tr'], ['Table data', 'تيبل داتا', 'خلية td'], ['Table header', 'تيبل هيدر', 'خلية عنوان th']],
  example: { html: '<h2>مهاراتي</h2>\n<ul id="skills">\n  <li>HTML</li>\n  <li>CSS</li>\n</ul>\n<button id="add">أضف JavaScript</button>\n<table>\n  <thead><tr><th>اللغة</th><th>الدور</th></tr></thead>\n  <tbody>\n    <tr><td>HTML</td><td>الهيكل</td></tr>\n    <tr><td>CSS</td><td>الشكل</td></tr>\n  </tbody>\n</table>', css: 'table { border-collapse: collapse; margin-top: 12px; }\nth, td { border: 1px solid #888; padding: 6px 14px; }\nth { background: #ddd; color: #111; }\nli { margin: 4px 0; }', js: "document.getElementById('add').addEventListener('click', function () {\n  const li = document.createElement('li');\n  li.textContent = 'JavaScript';\n  document.getElementById('skills').appendChild(li);\n});" },
  lines: [['<ul id="skills">', 'قائمة نقطية ولها id لنضيف إليها لاحقًا.'], ['<li>HTML</li>', 'عنصر في القائمة.'], ['<tr>', 'صف جديد في الجدول.'], ['<th> / <td>', 'خلية عنوان / خلية بيانات.'], ['border-collapse: collapse;', 'يدمج حدود الخلايا المتجاورة في خط واحد.'], ["document.createElement('li')", 'ينشئ عنصر li جديدًا في الذاكرة.'], ['.appendChild(li)', 'يضيف العنصر الجديد داخل القائمة فيظهر في الصفحة.']],
  why: 'القوائم تعطي معنى للمحتوى (هذه عناصر مجموعة واحدة) فتفهمها المحركات وقارئات الشاشة. والبيانات المتشابهة بأعمدة تُعرض في جدول لأنه الأنسب لها.',
  words: [['ul / ol / li', 'القائمة وعناصرها'], ['table / tr / th / td', 'عناصر الجدول'], ['border', 'الحد حول العنصر'], ['createElement', 'ينشئ عنصرًا جديدًا'], ['appendChild', 'يضيف عنصرًا داخل عنصر آخر']],
  alts: 'بدل appendChild يمكن استخدام innerHTML += "<li>..</li>" لكنه أبطأ ويعيد بناء كل العناصر وفيه مخاطر أمان، لذلك نفضّل createElement.',
  mistakes: ['وضع td خارج tr.', 'وضع نص مباشرة داخل ul بدون li.', 'نسيان border-collapse فتظهر حدود مزدوجة.'],
  ex: 'أضف صفًا ثالثًا للجدول بلغة JavaScript.',
  task: { desc: 'اكتب قائمة ul فيها 3 عناصر li، وجدولًا فيه صف عناوين th وصفان td على الأقل. أعطِ الجدول حدودًا بـ CSS (border). ثم أنشئ عنصر li جديدًا بـ createElement وأضفه للقائمة.', starter: { html: '', css: '', js: '' },
    checks: [['قائمة ul بها 3 li على الأقل', h => /<ul[\s\S]*<\/ul>/i.test(h) && (h.match(/<li[\s>]/gi) || []).length >= 3], ['جدول table', H(/<table[\s\S]*<\/table>/i)], ['صف عناوين th', H(/<th[\s>]/i)], ['خليتان td على الأقل', h => (h.match(/<td[\s>]/gi) || []).length >= 2], ['CSS: border للجدول أو الخلايا', C(/(table|th|td)[^{]*\{[^}]*border/i)], ['JavaScript: createElement', J(/createElement\s*\(/)], ['JavaScript: appendChild', J(/appendChild\s*\(/)]],
    hints: ['القائمة: <ul><li>1</li><li>2</li><li>3</li></ul>', 'الجدول: <table><tr><th>اسم</th></tr><tr><td>علي</td></tr></table>', 'في JS: const li = document.createElement("li"); li.textContent = "جديد"; ثم ul.appendChild(li);'], solution: { html: '<ul id="u"><li>1</li><li>2</li><li>3</li></ul>\n<table><tr><th>الاسم</th><th>العمر</th></tr><tr><td>علي</td><td>20</td></tr><tr><td>سارة</td><td>22</td></tr></table>', css: 'th, td { border: 1px solid black; }', js: 'const li = document.createElement("li");\nli.textContent = "جديد";\ndocument.getElementById("u").appendChild(li);' } },
  quiz: [
    mc('أي وسم يُستخدم لعنصر داخل قائمة؟', ['li', 'ul', 'tr', 'td'], 0, 'li هو عنصر القائمة (list item).'),
    tf('الوسم td يوضع مباشرة داخل table بدون tr.', false, 'td يجب أن يكون داخل tr.'),
    mc('أي وسم لقائمة مرقمة؟', ['ul', 'ol', 'li', 'nl'], 1, 'ol هي Ordered List.'),
    fill('أكمل: الأمر الذي ينشئ عنصرًا جديدًا في JavaScript هو document.____("li")', ['createElement'], 'createElement ينشئ عنصرًا.', '', 'js')
  ]
},
{
  id: 'l7', stage: 1, tags: ['html', 'css', 'js'], title: 'النماذج: الإدخال من المستخدم',
  goal: 'أن تبني نموذجًا (Form) يأخذ بيانات من المستخدم، وتقرأها بـ JavaScript.',
  idea: `<p>النموذج <code>form</code> يجمع حقول الإدخال. أهم عناصره:</p>
<ul><li><code>input</code>: حقل إدخال، ونوعه بخاصية <code>type</code>: text, email, password, number, checkbox...</li><li><code>label</code>: نص يصف الحقل. نربطه بالحقل بـ <code>for</code> = id الحقل.</li><li><code>textarea</code>: نص طويل. <code>select</code> + <code>option</code>: قائمة اختيار.</li><li><code>button type="submit"</code>: زر الإرسال.</li></ul>
<p>الخاصية <code>placeholder</code> نص مساعد يختفي عند الكتابة، و<code>required</code> تجعل الحقل إجباريًا.</p>
<p>في JavaScript نقرأ قيمة الحقل من <code>input.value</code>.</p>`,
  terms: [['Form', 'فورم', 'نموذج'], ['Input', 'إنبوت', 'حقل إدخال'], ['Label', 'ليبل', 'تسمية الحقل'], ['Placeholder', 'بليس هولدر', 'نص إرشادي داخل الحقل'], ['Submit', 'سبميت', 'إرسال'], ['Value', 'فاليو', 'القيمة المكتوبة']],
  example: { html: '<form id="f">\n  <label for="name">اسمك:</label>\n  <input id="name" type="text" placeholder="اكتب اسمك" required>\n  <button type="submit">أرسل</button>\n</form>\n<p id="hello"></p>', css: 'form { display: flex; gap: 8px; align-items: center; }\ninput {\n  padding: 8px;\n  border: 2px solid #38bdf8;\n  border-radius: 8px;\n}\ninput:focus { outline: none; border-color: tomato; }', js: "document.getElementById('f').addEventListener('submit', function (e) {\n  e.preventDefault();\n  const name = document.getElementById('name').value;\n  document.getElementById('hello').textContent = 'أهلاً يا ' + name;\n});" },
  lines: [['<label for="name">', 'نص الحقل. for يربطه بالحقل الذي id الخاص به name فيمكن الضغط على النص للتركيز على الحقل.'], ['<input type="text" required>', 'حقل نص، وrequired تمنع الإرسال وهو فارغ.'], ['input:focus', 'حالة وجود المؤشر داخل الحقل.'], ["addEventListener('submit', ...)", 'ينتظر إرسال النموذج.'], ['e.preventDefault();', 'يمنع إعادة تحميل الصفحة (السلوك الافتراضي للنموذج).'], ["....value", 'قراءة ما كتبه المستخدم.'], ["'أهلاً يا ' + name", 'ندمج نصين بعلامة + .']],
  why: 'نستخدم preventDefault لأن النموذج بشكل افتراضي يرسل البيانات ويعيد تحميل الصفحة، ونحن نريد معالجة البيانات داخل الصفحة نفسها بدون تحميل جديد.',
  words: [['form', 'وسم النموذج'], ['type', 'نوع الحقل'], ['required', 'إجباري'], ['placeholder', 'نص إرشادي'], ['e', 'كائن الحدث (Event object)'], ['preventDefault()', 'منع السلوك الافتراضي'], ['+', 'جمع الأرقام أو دمج النصوص']],
  alts: 'يمكن قراءة القيمة عند كل حرف بالحدث input بدل submit لعرض نتيجة فورية.',
  mistakes: ['نسيان preventDefault فتختفي النتيجة بسرعة.', 'نسيان type الصحيح.', 'قراءة قيمة الحقل خارج الدالة فتكون فارغة.', 'نسيان id في الحقل فلا يستطيع label ولا JS الوصول له.'],
  ex: 'أضف حقل عمر type="number" واقرأه وأظهره.',
  task: { desc: 'اصنع نموذجًا فيه label مربوط بـ input (for و id)، وحقل بـ placeholder، وزر submit. نسّق الحقل بـ CSS (border). عند الإرسال امنع إعادة التحميل واعرض القيمة المكتوبة في فقرة.', starter: { html: '', css: '', js: '' },
    checks: [['وسم form', H(/<form[\s\S]*<\/form>/i)], ['label مع for', H(/<label[^>]*\bfor\s*=/i)], ['input مع id و placeholder', H(/<input(?=[^>]*\bid\s*=)(?=[^>]*placeholder\s*=)[^>]*>/i)], ['زر submit أو button', H(/<button|type\s*=\s*["']submit/i)], ['CSS: input مع border', C(/input[^{]*\{[^}]*border/i)], ['JS: حدث submit و preventDefault', J(/submit[\s\S]*preventDefault\s*\(/)], ['JS: قراءة .value', J(/\.value/)]],
    hints: ['<form id="f"><label for="n">الاسم</label><input id="n" placeholder="..."><button>أرسل</button></form>', 'في JS: form.addEventListener("submit", function(e){ e.preventDefault(); ... });', 'اقرأ القيمة: document.getElementById("n").value'], solution: { html: '<form id="f"><label for="n">الاسم</label>\n<input id="n" placeholder="اسمك"><button>أرسل</button></form>\n<p id="o"></p>', css: 'input { border: 2px solid blue; }', js: 'document.getElementById("f").addEventListener("submit", function (e) {\n  e.preventDefault();\n  document.getElementById("o").textContent = document.getElementById("n").value;\n});' } },
  quiz: [
    mc('كيف تقرأ ما كتبه المستخدم في حقل input؟', ['input.text', 'input.value', 'input.content', 'input.get()'], 1, 'الخاصية value.'),
    tf('الخاصية for في label يجب أن تساوي id الحقل.', true, 'هكذا يرتبط label بالحقل.'),
    mc('ماذا تفعل required؟', ['تجعل الحقل مخفيًا', 'تمنع الإرسال إذا كان الحقل فارغًا', 'تلوّن الحقل', 'تحذف الحقل'], 1, 'تجعل الحقل إجباريًا.'),
    mc('لماذا نكتب e.preventDefault() في submit؟', ['لإيقاف إعادة تحميل الصفحة', 'لتسريع الصفحة', 'لحفظ النموذج', 'لحذف الحقول'], 0, 'لمنع السلوك الافتراضي.')
  ]
},
{
  id: 'l8', stage: 2, tags: ['css', 'html', 'js'], title: 'CSS: الألوان والخطوط والخلفيات',
  goal: 'أن تفهم كيف يعمل CSS (محدد + خاصية + قيمة) وتتحكم في الألوان والخطوط والخلفيات وتبدّلها بـ JavaScript.',
  idea: `<p>قاعدة CSS تتكون من: <b>المحدد (Selector)</b> يقول لمن، و<b>الخصائص (Properties)</b> تقول ماذا نغيّر، و<b>القيم (Values)</b> تقول إلى ماذا.</p>
<pre class="codebox">selector {\n  property: value;\n}</pre>
<p><b>طرق كتابة اللون:</b> اسم (<code>red</code>)، Hex (<code>#ff0000</code>)، RGB (<code>rgb(255,0,0)</code>)، HSL (<code>hsl(0,100%,50%)</code>).</p>
<p><b>الخطوط:</b> <code>font-family</code> (النوع)، <code>font-size</code> (الحجم)، <code>font-weight</code> (السماكة).</p>
<p><b>الخلفية:</b> <code>background-color</code>، و<code>linear-gradient</code> للتدرج. <code>color</code> للنص نفسه.</p>
<p>الفكرة الذكية: نجهز في CSS صنفين (مثل <code>.dark</code>) ونبدل بينهما من JavaScript بـ <code>classList.toggle</code>.</p>`,
  terms: [['Selector', 'سيليكتور', 'المحدد'], ['Property', 'بروبرتي', 'الخاصية'], ['Value', 'فاليو', 'القيمة'], ['Gradient', 'جريدينت', 'تدرج لوني'], ['Hex', 'هيكس', 'لون بنظام ست خانات'], ['Class', 'كلاس', 'اسم تنسيق']],
  example: { html: '<div class="box" id="box">\n  <h2>بطاقة ملونة</h2>\n  <p>بدّل بين الوضعين</p>\n</div>\n<button id="toggle">بدّل الوضع</button>', css: '.box {\n  padding: 20px;\n  border-radius: 14px;\n  background: linear-gradient(135deg, #38bdf8, #8b5cf6);\n  color: white;\n  font-family: Tahoma, sans-serif;\n  font-size: 18px;\n}\n.box.dark {\n  background: #111827;\n  color: #facc15;\n}', js: "const box = document.getElementById('box');\ndocument.getElementById('toggle').onclick = () => {\n  box.classList.toggle('dark');\n};" },
  lines: [['.box { ... }', 'محدد class: يستهدف كل العناصر التي class الخاص بها box.'], ['padding: 20px;', 'مسافة داخلية حول المحتوى (سنشرحها بالتفصيل في الدرس التالي).'], ['linear-gradient(135deg, #38bdf8, #8b5cf6)', 'تدرج من لون إلى لون بزاوية 135 درجة.'], ['font-family: Tahoma, sans-serif;', 'قائمة أولويات: جرّب Tahoma وإن لم تتوفر استخدم أي خط sans-serif.'], ['.box.dark', 'بدون مسافة بينهما: العنصر الذي له الصنفان معًا.'], ["classList.toggle('dark')", 'إن لم يكن الصنف موجودًا أضفه، وإن كان موجودًا احذفه.']],
  why: 'التبديل بالـ class أفضل من تغيير الألوان من JavaScript لأن كل التنسيق يبقى في ملف CSS، وJavaScript فقط يقرر أي صنف يُستخدم. هذا ما يجعل الكود منظمًا.',
  words: [['background', 'خلفية'], ['linear-gradient', 'تدرج خطي'], ['color', 'لون النص'], ['font-family', 'نوع الخط'], ['.box.dark', 'عنصر له الصنفان'], ['classList.toggle', 'إضافة/إزالة صنف'], ['onclick', 'خاصية لتعيين دالة عند الضغط']],
  alts: 'يمكن استعمال متغيرات CSS (--main-color) لتبديل الألوان كلها بسهولة، وهي الطريقة التي يعمل بها الوضع الداكن في هذا الموقع.',
  mistakes: ['نسيان ; بين الخصائص.', 'الخلط بين color و background-color.', 'كتابة اللون Hex بدون #.', 'وضع مسافة في .box.dark فتتغير دلالتها.'],
  ex: 'غيّر الألوان في .dark ثم جرّب.',
  task: { desc: 'أنشئ عنصر div بصنف (class) اسمه card، ونسّقه بخلفية، ولون نص، ونوع وحجم خط. أضف صنف dark بخلفية مختلفة. اصنع زرًا يبدل الصنف dark بـ classList.toggle.', starter: { html: '', css: '', js: '' },
    checks: [['div له class', H(/<div[^>]*\bclass\s*=/i)], ['CSS: .card فيه background', C(/\.card\s*\{[^}]*background/i)], ['CSS: color و font-size', (h, c) => /\bcolor\s*:/i.test(c) && /font-size\s*:/i.test(c)], ['CSS: font-family', C(/font-family\s*:/i)], ['CSS: .dark مُعرّف', C(/\.dark/i)], ['JS: classList.toggle', J(/classList\.toggle\s*\(/)], ['زر button', H(/<button/i)]],
    hints: ['<div class="card" id="c">نص</div> و <button id="b">بدّل</button>', 'CSS: .card { background: #fff; color: #333; font-size: 20px; font-family: Arial; } و .card.dark { background: #222; color: #fff; }', 'JS: document.getElementById("b").onclick = () => { document.getElementById("c").classList.toggle("dark"); };'], solution: { html: '<div class="card" id="c">بطاقتي</div>\n<button id="b">بدّل</button>', css: '.card { background: #fff; color: #333; font-size: 20px; font-family: Arial; padding: 12px; }\n.card.dark { background: #222; color: #fff; }', js: 'document.getElementById("b").onclick = () => {\n  document.getElementById("c").classList.toggle("dark");\n};' } },
  quiz: [
    mc('ما الخاصية التي تغيّر لون النص؟', ['background', 'color', 'font-color', 'text-style'], 1, 'color للنص و background للخلفية.'),
    mc('ما الصيغة الصحيحة لقاعدة CSS؟', ['h1 (color: red)', 'h1 { color: red; }', 'h1 = color: red', '<h1 color="red">'], 1, 'المحدد ثم قوسان { } ثم خاصية: قيمة;'),
    bug('p {\n  color: red\n  font-size: 20px;\n}', 'أين الخطأ؟', ['نسيان ; بعد red', 'نسيان قوس', 'اسم الخاصية خاطئ'], 0, 'ينقص فاصلة منقوطة بعد red فتفسد القاعدة التي بعدها.', 'css'),
    tf('الأمر classList.toggle("a") يضيف الصنف a إذا كان غير موجود ويحذفه إذا كان موجودًا.', true, 'هذا هو معنى toggle (تبديل).')
  ]
},
{
  id: 'l9', stage: 2, tags: ['css', 'html', 'js'], title: 'نموذج الصندوق: margin و padding و border',
  goal: 'أن تفهم أن كل عنصر صندوق، وتتحكم في المسافات والحدود والأحجام.',
  idea: `<p>في CSS كل عنصر في الصفحة هو <b>صندوق (Box)</b>. للصندوق أربع طبقات من الداخل للخارج:</p>
<ol><li><b>Content</b>: المحتوى نفسه.</li><li><b>Padding</b>: مسافة بين المحتوى والحد (داخل الصندوق).</li><li><b>Border</b>: الحد.</li><li><b>Margin</b>: مسافة خارج الحد تفصله عن العناصر الأخرى.</li></ol>
<p>مثال: صورة في إطار على الحائط. الصورة = content، الورق الأبيض حولها = padding، الإطار = border، والمسافة بين الإطار والحائط = margin.</p>
<p>الخاصية <code>box-sizing: border-box</code> مهمة جدًا: تجعل الـ width يشمل الـ padding والـ border، فيصبح حساب الأحجام سهلًا. نضعها عادة لكل العناصر: <code>* { box-sizing: border-box; }</code>.</p>
<p>الاختصار: <code>margin: 10px 20px;</code> (أعلى/أسفل 10 ويمين/يسار 20)، و<code>padding: 5px 10px 15px 20px</code> (أعلى، يمين، أسفل، يسار: عكس عقارب الساعة بدءًا من الأعلى).</p>`,
  terms: [['Box model', 'بوكس مودل', 'نموذج الصندوق'], ['Margin', 'مارجن', 'مسافة خارجية'], ['Padding', 'باديج', 'مسافة داخلية'], ['Border', 'بوردر', 'الحد'], ['Width / Height', 'ويدث / هايت', 'العرض / الارتفاع'], ['box-sizing', 'بوكس سايزنج', 'طريقة حساب الحجم']],
  example: { html: '<div class="card a">البطاقة الأولى</div>\n<div class="card b">البطاقة الثانية</div>\n<button id="grow">زِد الـ padding</button>', css: '* { box-sizing: border-box; }\n.card {\n  width: 220px;\n  padding: 16px;\n  border: 3px solid #38bdf8;\n  margin: 14px 0;\n  border-radius: 10px;\n  background: rgba(56,189,248,.12);\n}\n.b { border-color: tomato; }', js: "let pad = 16;\ndocument.getElementById('grow').onclick = () => {\n  pad += 8;\n  document.querySelector('.a').style.padding = pad + 'px';\n};" },
  lines: [['* { box-sizing: border-box; }', 'النجمة تعني كل العناصر. نجعل الحجم يشمل الحدود والمسافة الداخلية.'], ['width: 220px;', 'عرض الصندوق كله 220 بكسل (بفضل border-box).'], ['padding: 16px;', 'مسافة 16 بكسل داخل الصندوق من كل الجهات.'], ['border: 3px solid #38bdf8;', 'حد: السماكة، النوع (solid)، اللون.'], ['margin: 14px 0;', 'أعلى/أسفل 14 ويمين/يسار صفر.'], ['let pad = 16;', 'متغير يمكن تغيير قيمته (let).'], ["pad += 8;", 'زد 8 على القيمة الحالية. مثل pad = pad + 8.'], ["pad + 'px'", 'ندمج الرقم مع نص px لأن CSS يحتاج الوحدة.']],
  why: 'نستخدم box-sizing: border-box لأن بدونها: width 220 + padding 32 + border 6 = 258 بكسل فعليًا، وهذا يربك المصممين المبتدئين.',
  words: [['margin', 'خارج الحد'], ['padding', 'داخل الحد'], ['border', 'الحد (سماكة نوع لون)'], ['px', 'بكسل: وحدة قياس'], ['*', 'محدد كل العناصر'], ['let', 'متغير قابل للتغيير'], ['+=', 'إضافة قيمة للمتغير']],
  alts: 'يمكن استخدام وحدات نسبية مثل rem و % بدل px لتتكيف مع الشاشات المختلفة، وسنستخدمها في الدروس القادمة.',
  mistakes: ['الخلط بين margin و padding.', 'نسيان الوحدة px (ما عدا الصفر).', 'نسيان box-sizing فيكبر العنصر عن المتوقع.', 'نسيان أن margin بين عنصرين متجاورين رأسيًا تندمج.'],
  ex: 'اجعل margin كبيرًا وقارن مع padding كبير.',
  task: { desc: 'أنشئ صندوقين div بنفس الصنف card. حدد لهما width و padding و border و margin، واستخدم box-sizing: border-box. ثم أضف زرًا يغيّر padding أحدهما من JavaScript.', starter: { html: '', css: '', js: '' },
    checks: [['عنصرا div على الأقل', h => (h.match(/<div[\s>]/gi) || []).length >= 2], ['CSS: box-sizing', C(/box-sizing\s*:\s*border-box/i)], ['CSS: width', C(/width\s*:/i)], ['CSS: padding', C(/padding\s*:/i)], ['CSS: border', C(/border\s*:/i)], ['CSS: margin', C(/margin\s*:/i)], ['JS: style.padding', J(/style\.padding/)]],
    hints: ['اكتب <div class="card">1</div><div class="card">2</div>', 'CSS: * { box-sizing: border-box; } .card { width: 200px; padding: 10px; border: 2px solid red; margin: 10px; }', 'JS: document.querySelector(".card").style.padding = "30px";'], solution: { html: '<div class="card">1</div><div class="card">2</div><button id="b">زد</button>', css: '* { box-sizing: border-box; }\n.card { width: 200px; padding: 10px; border: 2px solid red; margin: 10px; }', js: 'document.getElementById("b").onclick = () => {\n  document.querySelector(".card").style.padding = "30px";\n};' } },
  quiz: [
    mc('ما الذي يفصل الحد (border) عن العناصر المجاورة؟', ['padding', 'margin', 'content', 'width'], 1, 'margin مسافة خارجية.'),
    mc('إذا كتبنا margin: 10px 20px; فكم يكون الهامش على اليمين؟', ['10px', '20px', '30px', '0'], 1, 'القيمة الأولى للأعلى/الأسفل والثانية لليمين/اليسار.'),
    tf('padding هو مسافة بين الحد والعناصر الأخرى خارجه.', false, 'هذا هو margin. padding مسافة داخل الحد.'),
    fill('أكمل: لجعل width يشمل padding و border نكتب box-sizing: ____;', ['border-box'], 'border-box.', '', 'css')
  ]
},
{
  id: 'l10', stage: 2, tags: ['css', 'html', 'js'], title: 'التخطيط بـ Flexbox',
  goal: 'أن ترتب العناصر في صف أو عمود وتتحكم في محاذاتها وتوزيعها.',
  idea: `<p>Flexbox نظام لترتيب العناصر على <b>محور واحد</b> (صف أو عمود). نكتب <code>display: flex;</code> على <b>الحاوية (Container)</b> فتصبح أبناؤها <b>عناصر مرنة (Items)</b>.</p>
<ul><li><code>flex-direction</code>: اتجاه المحور: row (صف) أو column (عمود).</li><li><code>justify-content</code>: توزيع العناصر على المحور الرئيسي: center, space-between, space-around, flex-start, flex-end.</li><li><code>align-items</code>: المحاذاة على المحور العمودي: center, stretch...</li><li><code>gap</code>: مسافة بين العناصر.</li><li><code>flex-wrap: wrap</code>: ينزل العنصر للسطر التالي إذا ضاق المكان.</li></ul>
<p>تذكر: في صفحة RTL يبدأ الصف من اليمين.</p>`,
  terms: [['Flexbox', 'فليكس بوكس', 'نظام تخطيط مرن'], ['Container', 'كونتينر', 'الحاوية'], ['Item', 'آيتم', 'عنصر داخل الحاوية'], ['Main axis', 'مين أكسس', 'المحور الرئيسي'], ['Cross axis', 'كروس أكسس', 'المحور المتقاطع'], ['Gap', 'جاب', 'فراغ بين العناصر']],
  example: { html: '<div class="row" id="row">\n  <div class="item">1</div>\n  <div class="item">2</div>\n  <div class="item">3</div>\n</div>\n<button id="dir">غيّر الاتجاه</button>', css: '.row {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  gap: 10px;\n  padding: 10px;\n  border: 2px dashed #888;\n  height: 140px;\n}\n.item {\n  background: #8b5cf6;\n  color: white;\n  padding: 20px;\n  border-radius: 10px;\n}', js: "const row = document.getElementById('row');\ndocument.getElementById('dir').onclick = () => {\n  const isRow = row.style.flexDirection !== 'column';\n  row.style.flexDirection = isRow ? 'column' : 'row';\n};" },
  lines: [['display: flex;', 'اجعل هذا العنصر حاوية مرنة.'], ['justify-content: space-between;', 'وزّع العناصر بحيث تكون المسافات بينها متساوية، والأول والأخير على الأطراف.'], ['align-items: center;', 'ضع العناصر في منتصف الارتفاع.'], ['gap: 10px;', 'فراغ 10 بكسل بين العناصر.'], ["row.style.flexDirection !== 'column'", 'هل الاتجاه الحالي ليس عمودًا؟ (!== تعني لا يساوي).'], ["isRow ? 'column' : 'row'", 'الشرط المختصر: إن كان صحيحًا اختر column وإلا اختر row.']],
  why: 'Flexbox حل مشكلة قديمة: توسيط عنصر ورص عناصر بجانب بعضها كان صعبًا. الآن سطر واحد يكفي. واخترنا gap بدل margin لأنه لا يترك مسافة زائدة في الأطراف.',
  words: [['display: flex', 'تفعيل Flexbox'], ['justify-content', 'التوزيع على المحور الرئيسي'], ['align-items', 'المحاذاة على المحور المتقاطع'], ['gap', 'فراغ بين العناصر'], ['flex-direction', 'اتجاه الصف/العمود'], ['? :', 'عامل شرطي مختصر']],
  alts: 'للتخطيط ثنائي الأبعاد (صفوف وأعمدة معًا) نستعمل Grid وهو الدرس التالي. أما Flexbox فالأنسب لشريط التنقل والأزرار والبطاقات الصغيرة.',
  mistakes: ['كتابة justify-content على العنصر الابن بدل الحاوية.', 'نسيان أن align-items يعمل مع ارتفاع للحاوية.', 'الخلط بين justify-content و align-items عند column (ينعكس دورهما).'],
  ex: 'جرّب justify-content: center ثم flex-end ثم space-around.',
  task: { desc: 'أنشئ حاوية بداخلها 3 عناصر. فعّل display:flex واستخدم justify-content و align-items و gap. أضف زرًا يغيّر flex-direction من JavaScript.', starter: { html: '', css: '', js: '' },
    checks: [['حاوية وبداخلها 3 عناصر على الأقل', h => (h.match(/<div[\s>]/gi) || []).length >= 4], ['CSS: display: flex', C(/display\s*:\s*flex/i)], ['CSS: justify-content', C(/justify-content\s*:/i)], ['CSS: align-items', C(/align-items\s*:/i)], ['CSS: gap', C(/gap\s*:/i)], ['JS: flexDirection', J(/flexDirection/)]],
    hints: ['<div class="box"><div>1</div><div>2</div><div>3</div></div>', '.box { display: flex; justify-content: center; align-items: center; gap: 10px; }', 'JS: box.style.flexDirection = "column";'], solution: { html: '<div class="box" id="b"><div>1</div><div>2</div><div>3</div></div>\n<button id="d">اتجاه</button>', css: '.box { display: flex; justify-content: center; align-items: center; gap: 10px; height: 150px; }', js: 'document.getElementById("d").onclick = () => {\n  document.getElementById("b").style.flexDirection = "column";\n};' } },
  quiz: [
    mc('أين نكتب display:flex؟', ['على العناصر الأبناء', 'على الحاوية', 'على body فقط', 'في JavaScript فقط'], 1, 'على الحاوية.'),
    mc('أي خاصية تضع العناصر في منتصف الارتفاع (في صف)؟', ['justify-content', 'align-items', 'gap', 'flex-wrap'], 1, 'align-items على المحور المتقاطع.'),
    tf('gap تضيف مسافة بين العناصر داخل حاوية Flex.', true, 'نعم.'),
    fill('أكمل: لترتيب العناصر في عمود نكتب flex-direction: ____;', ['column'], 'column.', '', 'css')
  ]
},
{
  id: 'l11', stage: 2, tags: ['css', 'html', 'js'], title: 'Grid والتصميم المتجاوب (Responsive)',
  goal: 'أن تبني شبكة بطاقات تتكيف مع الهاتف والجهاز اللوحي والحاسوب.',
  idea: `<p><b>Grid</b> نظام تخطيط ثنائي الأبعاد: صفوف وأعمدة معًا.</p>
<p><code>display: grid;</code> ثم <code>grid-template-columns: repeat(3, 1fr);</code> أي 3 أعمدة متساوية. الوحدة <code>fr</code> معناها «جزء من المساحة المتاحة».</p>
<p><b>التصميم المتجاوب:</b> الموقع يتكيف مع حجم الشاشة. نستخدم:</p>
<ul><li>وسم viewport في head: <code>&lt;meta name="viewport" content="width=device-width, initial-scale=1"&gt;</code></li><li><b>Media query</b>: <code>@media (max-width: 600px) { ... }</code> أي: إذا عرض الشاشة 600 بكسل أو أقل طبّق هذه القواعد.</li><li>وحدات مرنة: %, rem, fr.</li></ul>
<p>طريقة التفكير: صمم للهاتف أولًا (Mobile First) ثم وسّع للشاشات الكبيرة.</p>`,
  terms: [['Grid', 'جريد', 'شبكة'], ['Column', 'كولم', 'عمود'], ['fr', 'إف آر', 'جزء من المساحة المتاحة'], ['Responsive', 'ريسبونسيف', 'متجاوب'], ['Media query', 'ميديا كويري', 'شرط على حجم الشاشة'], ['Viewport', 'فيو بورت', 'منطقة العرض']],
  example: { html: '<div class="grid" id="grid">\n  <div class="c">1</div><div class="c">2</div>\n  <div class="c">3</div><div class="c">4</div>\n  <div class="c">5</div><div class="c">6</div>\n</div>\n<button id="more">أضف بطاقة</button>', css: '.grid {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n  gap: 12px;\n}\n.c {\n  background: #22d3a0;\n  color: #022;\n  padding: 24px;\n  text-align: center;\n  border-radius: 12px;\n}\n@media (max-width: 600px) {\n  .grid { grid-template-columns: 1fr; }\n}', js: "let n = 6;\ndocument.getElementById('more').onclick = () => {\n  n++;\n  const d = document.createElement('div');\n  d.className = 'c';\n  d.textContent = n;\n  document.getElementById('grid').appendChild(d);\n};" },
  lines: [['display: grid;', 'فعّل الشبكة.'], ['repeat(3, 1fr)', 'كرر عمودًا بعرض جزء واحد ثلاث مرات.'], ['@media (max-width: 600px)', 'إذا كان عرض الشاشة 600 بكسل أو أقل.'], ['.grid { grid-template-columns: 1fr; }', 'على الشاشة الصغيرة اجعلها عمودًا واحدًا.'], ['n++;', 'زيادة 1 على المتغير.'], ["d.className = 'c';", 'تعيين صنف للعنصر الجديد ليأخذ التنسيق.']],
  why: 'نستخدم fr لأنها تقسم المساحة تلقائيًا، وmedia query لأن ثلاثة أعمدة على هاتف تجعل كل بطاقة ضيقة جدًا. بهذا يعمل الموقع على كل الأجهزة بدون ملفات مختلفة.',
  words: [['grid-template-columns', 'تعريف الأعمدة'], ['repeat()', 'دالة تكرار'], ['fr', 'وحدة جزء'], ['@media', 'شرط الشاشة'], ['max-width', 'أقصى عرض للشرط'], ['n++', 'زيادة بمقدار 1'], ['className', 'اسم الصنف للعنصر']],
  alts: 'يمكن أن نجعلها متجاوبة بدون media query باستخدام repeat(auto-fit, minmax(160px, 1fr)) وهي حيلة قوية: جربها بنفسك.',
  mistakes: ['نسيان وسم viewport فلا تعمل media query على الهاتف.', 'كتابة @media بدون أقواس صحيحة.', 'كتابة القواعد داخل media بدون محدد.', 'حذف القوس } الأخير.'],
  ex: 'غيّر عدد الأعمدة إلى 4 وعرض الشاشة في media إلى 800px.',
  task: { desc: 'ابنِ شبكة grid بثلاثة أعمدة (repeat و fr) فيها 6 بطاقات على الأقل، ثم اكتب @media يجعلها عمودًا واحدًا على الشاشات الصغيرة. أضف زرًا يضيف بطاقة بـ JavaScript.', starter: { html: '', css: '', js: '' },
    checks: [['6 عناصر على الأقل داخل الشبكة', h => (h.match(/<div[\s>]/gi) || []).length >= 7], ['CSS: display: grid', C(/display\s*:\s*grid/i)], ['CSS: grid-template-columns مع fr', C(/grid-template-columns\s*:[^;]*fr/i)], ['CSS: @media مع max-width', C(/@media[^{]*max-width/i)], ['JS: createElement و appendChild', (h, c, j) => /createElement/.test(j) && /appendChild/.test(j)]],
    hints: ['اكتب div حاوية فيها 6 div.', '.g { display:grid; grid-template-columns: repeat(3,1fr); gap:10px }', '@media (max-width: 600px) { .g { grid-template-columns: 1fr; } }'], solution: { html: '<div class="g" id="g"><div>1</div><div>2</div><div>3</div><div>4</div><div>5</div><div>6</div></div><button id="b">أضف</button>', css: '.g { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }\n@media (max-width: 600px) { .g { grid-template-columns: 1fr; } }', js: 'document.getElementById("b").onclick = () => {\n  const d = document.createElement("div");\n  d.textContent = "جديد";\n  document.getElementById("g").appendChild(d);\n};' } },
  quiz: [
    mc('ماذا تعني 1fr؟', ['بكسل واحد', 'جزء واحد من المساحة المتاحة', 'عمود واحد ثابت', 'نسبة 1%'], 1, 'fr جزء من المساحة.'),
    mc('أي شرط يطبق القواعد على الشاشات التي عرضها 600 بكسل أو أقل؟', ['@media (min-width: 600px)', '@media (max-width: 600px)', '@screen 600', '@mobile'], 1, 'max-width أقصى عرض.'),
    tf('وسم viewport مهم لعمل التصميم المتجاوب على الهواتف.', true, 'بدونه تعرض الهواتف الصفحة بعرض مكتب مصغّر.'),
    fill('أكمل: grid-template-columns: ____(3, 1fr);', ['repeat'], 'repeat تكرر العمود.', '', 'css')
  ]
},
{
  id: 'l12', stage: 3, tags: ['js', 'html', 'css'], title: 'JavaScript: المتغيرات وأنواع البيانات',
  goal: 'أن تخزن البيانات في متغيرات، وتعرف أنواعها، وتعرضها في الصفحة.',
  idea: `<p><b>المتغير (Variable)</b> صندوق له اسم تخزن فيه قيمة. نصنعه بـ:</p>
<ul><li><code>const</code>: لا تتغير قيمته (استخدمه أولًا دائمًا).</li><li><code>let</code>: يمكن تغيير قيمته.</li><li><code>var</code>: قديم، تجنبه.</li></ul>
<p><b>أنواع البيانات الأساسية:</b></p>
<ul><li><b>String</b> نص: <code>"أحمد"</code></li><li><b>Number</b> رقم: <code>25</code> أو <code>3.14</code></li><li><b>Boolean</b> صح/خطأ: <code>true</code> أو <code>false</code></li><li><b>undefined</b>: معرّف بدون قيمة. <b>null</b>: فارغ عمدًا.</li></ul>
<p>الأمر <code>typeof</code> يخبرك بنوع القيمة. ودمج النصوص بـ <code>+</code> أو بقوالب النص (Template literals) بعلامة الاقتباس المائلة &#96; مع <code>&#36;{ }</code>.</p>
<p>قواعد الأسماء: تبدأ بحرف، حساسة لحالة الأحرف، ونكتبها بنمط <code>camelCase</code> مثل <code>userName</code>.</p>`,
  terms: [['Variable', 'فاريابل', 'متغير'], ['String', 'سترينج', 'نص'], ['Number', 'نمبر', 'رقم'], ['Boolean', 'بوليان', 'صح أو خطأ'], ['Constant', 'كونستانت', 'ثابت'], ['camelCase', 'كامل كيس', 'نمط كتابة الأسماء']],
  example: { html: '<h3 id="card"></h3>\n<button id="birthday">عيد ميلاد!</button>', css: 'h3 { color: #38bdf8; }\nbutton { padding: 8px 14px; }', js: "const userName = 'سارة';\nlet age = 20;\nconst isStudent = true;\nconst card = document.getElementById('card');\nfunction show() {\n  card.textContent = userName + ' عمرها ' + age + ' سنة';\n}\nshow();\ndocument.getElementById('birthday').onclick = () => {\n  age = age + 1;\n  show();\n};\nconsole.log(typeof userName, typeof age, typeof isStudent);" },
  lines: [["const userName = 'سارة';", 'متغير ثابت نصي اسمه userName.'], ['let age = 20;', 'متغير رقمي يمكن تغييره.'], ['const isStudent = true;', 'قيمة منطقية: صح.'], ['function show() { ... }', 'دالة اسمها show: مجموعة أوامر نستدعيها عند الحاجة.'], ["userName + ' عمرها ' + age", 'دمج نصوص وأرقام بالعلامة +.'], ['show();', 'استدعاء الدالة (تنفيذها).'], ['age = age + 1;', 'خذ قيمة age الحالية وأضف 1 ثم احفظها في age.'], ['console.log(typeof userName ...)', 'اطبع أنواع القيم في الـ Console.']],
  why: 'استخدمنا const للاسم لأنه لن يتغير وlet للعمر لأنه سيزيد. هذه عادة احترافية: ابدأ بـ const وإن احتجت التغيير حوّلها إلى let. جعلنا العرض داخل دالة show لنعيد استخدامه بدل تكرار الكود.',
  words: [['const', 'ثابت'], ['let', 'قابل للتغيير'], ['true / false', 'قيم منطقية'], ['typeof', 'نوع القيمة'], ['function', 'تعريف دالة'], ['=', 'إسناد: ضع القيمة في المتغير'], ['+', 'جمع أو دمج نصوص']],
  alts: 'يمكن دمج النص باستخدام Template literals بدل + وهي أوضح: علامة الاقتباس المائلة ` والقيمة داخل ${ }.',
  mistakes: ['تغيير متغير const.', 'الخلط بين = (إسناد) و === (مقارنة).', 'كتابة نص بدون علامات تنصيص فتعتبره JavaScript اسم متغير.', 'نسيان أن "5" + 1 تعطي "51" وليس 6.'],
  ex: 'اطبع typeof لقيمة "10" ولقيمة 10 وقارن النتيجة.',
  task: { desc: 'عرّف ثلاثة متغيرات: نص بـ const، رقم بـ let، وقيمة boolean. اعرضها في الصفحة داخل عنصر بـ textContent، واكتب زرًا يغيّر الرقم ويحدّث العرض. استخدم typeof مرة.', starter: { html: '', css: '', js: '' },
    checks: [['const ونص', J(/const\s+\w+\s*=\s*["'`]/)], ['let ورقم', J(/let\s+\w+\s*=\s*\d/)], ['قيمة true أو false', J(/=\s*(true|false)/)], ['typeof', J(/typeof/)], ['textContent', J(/textContent/)], ['زر button + click/onclick', h => /<button/i.test(h)], ['حدث click', J(/click/)]],
    hints: ['const name = "علي"; let score = 0; const ok = true;', 'document.getElementById("out").textContent = name + " " + score;', 'عند الضغط: score = score + 1; ثم حدّث textContent.'], solution: { html: '<p id="out"></p><button id="b">زد</button>', css: '', js: 'const name = "علي";\nlet score = 0;\nconst ok = true;\nconst out = document.getElementById("out");\nfunction show() { out.textContent = name + " " + score + " " + ok; }\nshow();\nconsole.log(typeof score);\ndocument.getElementById("b").onclick = () => { score = score + 1; show(); };' } },
  quiz: [
    mc('أي كلمة تعرّف متغيرًا لا تتغير قيمته؟', ['let', 'const', 'var', 'new'], 1, 'const.'),
    mc('ما نتيجة typeof 25 ؟', ['"string"', '"number"', '"boolean"', '"text"'], 1, '"number".'),
    bug('const x = 5;\nx = 10;', 'ما المشكلة؟', ['لا يمكن تغيير قيمة const', 'x اسم قصير', 'ينقص let'], 0, 'استخدم let إن أردت التغيير.', 'js'),
    tf('الكود "5" + 1 يعطي النص "51".', true, 'عند دمج نص مع رقم بـ + يتحول الناتج إلى نص.')
  ]
},
{
  id: 'l13', stage: 3, tags: ['js', 'html', 'css'], title: 'الشروط والحلقات',
  goal: 'أن تجعل برنامجك يتخذ قرارات (if) ويكرر الأعمال (for / while).',
  idea: `<p><b>الشرط (Condition)</b> يجعل الكود ينفذ جزءًا فقط إذا تحقق أمر ما:</p>
<pre class="codebox">if (age >= 18) {\n  // يعمل إذا كان العمر 18 أو أكثر\n} else {\n  // يعمل في غير ذلك\n}</pre>
<p><b>عوامل المقارنة:</b> <code>===</code> يساوي (بدقة)، <code>!==</code> لا يساوي، <code>&gt;</code> <code>&lt;</code> <code>&gt;=</code> <code>&lt;=</code>. <b>العوامل المنطقية:</b> <code>&amp;&amp;</code> (و)، <code>||</code> (أو)، <code>!</code> (النفي).</p>
<p><b>الحلقة (Loop)</b> تكرر كودًا. حلقة for لها ثلاثة أجزاء: <code>for (البداية; الشرط; الخطوة)</code> مثل <code>for (let i = 1; i &lt;= 5; i++)</code>: ابدأ من 1 وكرر ما دام i أصغر من أو يساوي 5 وزد i بواحد كل مرة.</p>
<p>حلقة while تكرر ما دام الشرط صحيحًا، واحذر الحلقة اللانهائية (شرط لا يصبح خطأ أبدًا) فتتجمد الصفحة.</p>`,
  terms: [['Condition', 'كونديشن', 'شرط'], ['If / Else', 'إف / إلس', 'إذا / وإلا'], ['Loop', 'لوب', 'حلقة تكرار'], ['Iteration', 'إيتريشن', 'دورة واحدة من الحلقة'], ['Operator', 'أوبريتر', 'عامل (مثل + و ===)'], ['Infinite loop', 'إنفنت لوب', 'حلقة لا تنتهي']],
  example: { html: '<input id="num" type="number" value="5">\n<button id="go">اختبر</button>\n<p id="res"></p>\n<ul id="table"></ul>', css: 'p { font-weight: bold; }\n.even { color: #22d3a0; }\n.odd { color: #fbbf24; }', js: "document.getElementById('go').onclick = () => {\n  const n = Number(document.getElementById('num').value);\n  const res = document.getElementById('res');\n  if (n > 0) {\n    res.textContent = 'الرقم موجب';\n  } else if (n < 0) {\n    res.textContent = 'الرقم سالب';\n  } else {\n    res.textContent = 'الرقم صفر';\n  }\n  const table = document.getElementById('table');\n  table.innerHTML = '';\n  for (let i = 1; i <= 5; i++) {\n    const li = document.createElement('li');\n    li.textContent = n + ' × ' + i + ' = ' + (n * i);\n    li.className = i % 2 === 0 ? 'even' : 'odd';\n    table.appendChild(li);\n  }\n};" },
  lines: [["Number(document.getElementById('num').value)", 'قيمة الحقل تأتي نصًا دائمًا، و Number تحوّلها إلى رقم.'], ['if (n > 0) {...}', 'إن كان الرقم أكبر من صفر نفّذ ما داخل القوسين.'], ['else if (n < 0)', 'وإلا فاختبر شرطًا آخر.'], ['else { ... }', 'وإلا نفّذ هذا في بقية الحالات.'], ["table.innerHTML = '';", 'امسح محتوى القائمة قبل أن نملأها من جديد.'], ['for (let i = 1; i <= 5; i++)', 'كرر 5 مرات: i = 1، 2، 3، 4، 5.'], ['i % 2 === 0', '% يعطي باقي القسمة. إن كان الباقي صفرًا فالرقم زوجي.']],
  why: 'نحوّل القيمة إلى Number لأن حقول الإدخال تعطي نصوصًا، والمقارنة والضرب تحتاج أرقامًا. واستخدمنا === بدل == لأنها لا تحوّل الأنواع تلقائيًا فتتجنب مفاجآت.',
  words: [['if / else if / else', 'سلسلة شروط'], ['===', 'مقارنة صارمة'], ['%', 'باقي القسمة'], ['for', 'حلقة بعدد محدد'], ['i++', 'زيادة العداد'], ['Number()', 'تحويل إلى رقم'], ['innerHTML', 'محتوى HTML الداخلي']],
  alts: 'نستطيع استخدام while بدل for عندما لا نعرف عدد التكرارات مسبقًا. وswitch بدل if المتعددة عندما نقارن قيمة واحدة بحالات كثيرة.',
  mistakes: ['استخدام = بدل === في الشرط.', 'نسيان تحويل قيمة input إلى رقم.', 'حلقة بلا نهاية: نسيان i++.', 'وضع فاصلة منقوطة بعد if(...) مباشرة.'],
  ex: 'غيّر الحلقة لتعرض 10 أسطر بدل 5.',
  task: { desc: 'اكتب برنامجًا يقرأ رقمًا من input، ويستخدم if / else لعرض هل هو زوجي أم فردي (استخدم %)، ويستخدم حلقة for لعرض الأرقام من 1 إلى الرقم المدخل في قائمة.', starter: { html: '', css: '', js: '' },
    checks: [['حقل input', H(/<input/i)], ['زر button', H(/<button/i)], ['if و else', J(/\bif\s*\([\s\S]*\belse\b/)], ['استخدام % ', J(/%/)], ['حلقة for', J(/\bfor\s*\(/)], ['تحويل Number', J(/Number\s*\(|parseInt\s*\(|\+\s*document/)]],
    hints: ['const n = Number(input.value);', 'if (n % 2 === 0) {...} else {...}', 'for (let i = 1; i <= n; i++) { ... ينشئ li ... }'], solution: { html: '<input id="n" type="number"><button id="b">اختبر</button><p id="r"></p><ul id="l"></ul>', css: '', js: 'document.getElementById("b").onclick = () => {\n  const n = Number(document.getElementById("n").value);\n  const r = document.getElementById("r");\n  if (n % 2 === 0) { r.textContent = "زوجي"; } else { r.textContent = "فردي"; }\n  const l = document.getElementById("l");\n  l.innerHTML = "";\n  for (let i = 1; i <= n; i++) {\n    const li = document.createElement("li");\n    li.textContent = i;\n    l.appendChild(li);\n  }\n};' } },
  quiz: [
    mc('ما ناتج 7 % 2 ؟', ['3', '1', '0', '2'], 1, 'باقي قسمة 7 على 2 يساوي 1.'),
    mc('كم مرة تتكرر for (let i = 0; i < 3; i++) ؟', ['2', '3', '4', 'لا نهائي'], 1, 'القيم: 0 و 1 و 2 أي 3 مرات.'),
    bug('let n = 5;\nif (n = 10) {\n  console.log("عشرة");\n}', 'أي نوع الخطأ هنا؟', ['استخدام = بدل === في الشرط', 'نسيان else', 'let خاطئة'], 0, 'الإشارة = تسند قيمة ولا تقارن.', 'js'),
    tf('الحلقة while (true) { } بدون break تنتهي وحدها.', false, 'هي حلقة لا نهائية وتجمّد الصفحة.')
  ]
},
{
  id: 'l14', stage: 3, tags: ['js', 'html', 'css'], title: 'الدوال والمصفوفات والكائنات',
  goal: 'أن تنظم الكود في دوال، وتخزن مجموعات البيانات في مصفوفات وكائنات.',
  idea: `<p><b>الدالة (Function)</b> مجموعة أوامر لها اسم نستدعيها متى شئنا، ويمكن أن تأخذ <b>معاملات (Parameters)</b> وتعيد <b>قيمة (return)</b>:</p>
<pre class="codebox">function add(a, b) {\n  return a + b;\n}\nadd(2, 3); // 5</pre>
<p><b>المصفوفة (Array)</b> قائمة مرتبة: <code>const fruits = ['تفاح','موز'];</code> نصل للعنصر برقمه (يبدأ من 0): <code>fruits[0]</code>. أهم أوامرها: <code>push</code> إضافة، <code>pop</code> حذف الأخير، <code>length</code> العدد، <code>forEach</code> المرور على كل عنصر.</p>
<p><b>الكائن (Object)</b> مجموعة أزواج <code>مفتاح: قيمة</code> تصف شيئًا: <code>const user = { name: 'علي', age: 20 };</code> ونصل لقيمة بـ <code>user.name</code>.</p>
<p>مصفوفة من الكائنات هي طريقة تخزين أغلب بيانات المواقع (قائمة منتجات، قائمة مهام...).</p>`,
  terms: [['Function', 'فنكشن', 'دالة'], ['Parameter', 'باراميتر', 'معامل يدخل الدالة'], ['Return', 'ريترن', 'إعادة قيمة'], ['Array', 'أراي', 'مصفوفة'], ['Index', 'إندكس', 'رقم موضع العنصر'], ['Object', 'أوبجكت', 'كائن'], ['Property', 'بروبرتي', 'خاصية للكائن']],
  example: { html: '<input id="t" placeholder="مهمة جديدة">\n<button id="add">أضف</button>\n<ul id="list"></ul>', css: 'li { padding: 4px 0; }\nli.done { text-decoration: line-through; opacity: .6; }', js: "const tasks = [{ text: 'تعلم HTML', done: true }, { text: 'تعلم CSS', done: false }];\nfunction render() {\n  const list = document.getElementById('list');\n  list.innerHTML = '';\n  tasks.forEach(function (task, i) {\n    const li = document.createElement('li');\n    li.textContent = task.text;\n    if (task.done) li.classList.add('done');\n    li.onclick = () => { task.done = !task.done; render(); };\n    list.appendChild(li);\n  });\n}\ndocument.getElementById('add').onclick = () => {\n  const input = document.getElementById('t');\n  if (input.value.trim() === '') return;\n  tasks.push({ text: input.value, done: false });\n  input.value = '';\n  render();\n};\nrender();" },
  lines: [["const tasks = [{ text: '...', done: true }, ...]", 'مصفوفة عناصرها كائنات، لكل كائن نص وحالة.'], ['function render() {...}', 'دالة ترسم القائمة بالكامل من المصفوفة.'], ['tasks.forEach(function (task, i) {...})', 'مر على كل مهمة وشغّل الدالة لها.'], ["li.classList.add('done')", 'أضف الصنف done (يرسم خطًا على النص).'], ['task.done = !task.done;', 'اعكس القيمة: صح تصبح خطأ والعكس.'], ["input.value.trim() === ''", 'trim يحذف المسافات الزائدة. إن كان النص فارغًا اخرج من الدالة.'], ['tasks.push({...})', 'أضف مهمة جديدة لنهاية المصفوفة.']],
  why: 'نفصل البيانات (المصفوفة) عن العرض (render). عندما تتغير البيانات نستدعي render فيتحدث العرض. هذه الفكرة هي أساس أغلب تطبيقات الويب الحديثة.',
  words: [['function', 'دالة'], ['forEach', 'تنفيذ لكل عنصر'], ['push', 'إضافة في النهاية'], ['!', 'نفي (عكس القيمة)'], ['return', 'خروج من الدالة / إعادة قيمة'], ['trim()', 'حذف المسافات الجانبية'], ['{ key: value }', 'كائن']],
  alts: 'يمكن استخدام for عادية بدل forEach، أو map و filter لتحويل المصفوفات (ستحتاجها لاحقًا).',
  mistakes: ['البدء بالعد من 1 بدل 0.', 'نسيان return فتعيد الدالة undefined.', 'نسيان أن الدالة لا تعمل حتى تستدعيها.', 'الخلط بين [ ] للمصفوفات و { } للكائنات.'],
  ex: 'أضف حقل priority لكل مهمة واعرضه.',
  task: { desc: 'اكتب مصفوفة فيها 3 كائنات (لكل كائن name وprice)، ودالة تعيد مجموع الأسعار (return)، واعرض كل منتج في قائمة باستخدام forEach، واعرض المجموع.', starter: { html: '', css: '', js: '' },
    checks: [['مصفوفة [ ] من كائنات { }', J(/\[\s*\{[\s\S]*\}\s*\]/)], ['خاصية name و price', (h, c, j) => /name\s*:/.test(j) && /price\s*:/.test(j)], ['دالة function أو سهم', J(/function\s+\w+\s*\(|=>\s*\{?/)], ['return', J(/\breturn\b/)], ['forEach أو for', J(/forEach\s*\(|\bfor\s*\(/)], ['textContent لعرض النتيجة', J(/textContent|innerHTML/)]],
    hints: ['const items = [{name:"قلم", price:5}, ...];', 'function total() { let s = 0; items.forEach(i => { s += i.price; }); return s; }', 'اعرض: el.textContent = "المجموع " + total();'], solution: { html: '<ul id="l"></ul><p id="t"></p>', css: '', js: 'const items = [{name:"قلم", price:5},{name:"كتاب", price:20},{name:"دفتر", price:8}];\nfunction total() {\n  let s = 0;\n  items.forEach(i => { s += i.price; });\n  return s;\n}\nitems.forEach(i => {\n  const li = document.createElement("li");\n  li.textContent = i.name + " - " + i.price;\n  document.getElementById("l").appendChild(li);\n});\ndocument.getElementById("t").textContent = "المجموع " + total();' } },
  quiz: [
    mc('ما الفهرس (index) للعنصر الأول في المصفوفة؟', ['1', '0', '-1', 'first'], 1, 'يبدأ العد من صفر.'),
    mc('كيف تقرأ خاصية name من الكائن user؟', ['user[name]', 'user.name', 'user->name', 'name.user'], 1, 'بالنقطة: user.name'),
    fill('أكمل: لإضافة عنصر في نهاية مصفوفة نستخدم arr.____(5)', ['push'], 'push.', '', 'js'),
    bug('function add(a, b) {\n  a + b;\n}\nconsole.log(add(2, 3));', 'لماذا تظهر undefined؟', ['نسيان return', 'اسم الدالة قصير', 'المعاملات خطأ'], 0, 'الدالة لا تعيد النتيجة بدون return.', 'js')
  ]
},
{
  id: 'l15', stage: 3, tags: ['js', 'html', 'css'], title: 'DOM والأحداث: التحكم في الصفحة',
  goal: 'أن تفهم شجرة الصفحة (DOM) وتتحكم فيها بالأحداث المختلفة.',
  idea: `<p><b>DOM</b> (Document Object Model) هو تمثيل المتصفح للصفحة على شكل <b>شجرة</b> من العناصر. JavaScript تتحدث إلى هذه الشجرة: تبحث عن عناصر، تغيّر نصوصها وأنماطها، تضيف وتحذف.</p>
<p><b>البحث:</b> <code>getElementById</code>، <code>querySelector</code> (أول عنصر)، <code>querySelectorAll</code> (كل العناصر).</p>
<p><b>التعديل:</b> <code>textContent</code>، <code>classList.add/remove/toggle</code>، <code>style</code>، <code>setAttribute</code>.</p>
<p><b>الأحداث (Events):</b> <code>click</code> ضغط، <code>input</code> كتابة، <code>mouseover</code> مرور، <code>keydown</code> ضغط مفتاح، <code>submit</code> إرسال. نستمع لها بـ <code>addEventListener</code>.</p>
<p><b>مهم:</b> السكربت يجب أن يعمل بعد ظهور العناصر. لذلك نضع <code>&lt;script&gt;</code> في آخر body (وهذا ما يفعله المحرر هنا) أو نستخدم الحدث <code>DOMContentLoaded</code>.</p>`,
  terms: [['DOM', 'دوم', 'شجرة عناصر الصفحة'], ['Event', 'إيفنت', 'حدث'], ['Listener', 'ليسنر', 'مستمع للحدث'], ['Selector', 'سيليكتور', 'محدد'], ['Node', 'نود', 'عقدة في الشجرة'], ['Callback', 'كول باك', 'دالة تُنفذ عند وقوع الحدث']],
  example: { html: '<div id="box">مرّر الفأرة فوقي</div>\n<input id="typing" placeholder="اكتب..." >\n<p id="count">0 حرف</p>\n<div class="dots">\n  <span class="dot"></span><span class="dot"></span><span class="dot"></span>\n</div>', css: '#box { padding: 20px; background: #334155; color: #fff; border-radius: 10px; transition: .3s; }\n#box.hover { background: #ef4444; transform: scale(1.03); }\n.dot { display: inline-block; width: 28px; height: 28px; border-radius: 50%; background: #94a3b8; margin: 6px; cursor: pointer; }\n.dot.on { background: #22d3a0; }', js: "const box = document.getElementById('box');\nbox.addEventListener('mouseover', () => box.classList.add('hover'));\nbox.addEventListener('mouseout', () => box.classList.remove('hover'));\nconst typing = document.getElementById('typing');\ntyping.addEventListener('input', () => {\n  document.getElementById('count').textContent = typing.value.length + ' حرف';\n});\ndocument.querySelectorAll('.dot').forEach(dot => {\n  dot.addEventListener('click', () => dot.classList.toggle('on'));\n});" },
  lines: [["box.addEventListener('mouseover', ...)", 'عند مرور الفأرة فوق العنصر نفّذ الدالة.'], ["classList.add('hover') / remove", 'أضف أو احذف صنفًا ليظهر التنسيق من CSS.'], ["'input'", 'حدث يقع عند كل تغيير في الحقل (كل حرف).'], ['typing.value.length', 'عدد الحروف المكتوبة.'], ["document.querySelectorAll('.dot')", 'كل العناصر التي صنفها dot (قائمة).'], ['.forEach(dot => {...})', 'اربط حدثًا بكل عنصر على حدة.']],
  why: 'استخدمنا classList لنتحكم في الشكل بـ CSS ولا نكتب ألوانًا داخل JavaScript. واستخدمنا querySelectorAll مع forEach لأنك غالبًا ستتعامل مع مجموعة عناصر لا عنصر واحد.',
  words: [['mouseover / mouseout', 'دخول الفأرة / خروجها'], ['input', 'حدث الكتابة'], ['querySelectorAll', 'كل العناصر المطابقة'], ['transition', 'انتقال ناعم في CSS'], ['transform: scale', 'تكبير العنصر'], ['length', 'الطول/العدد']],
  alts: 'يمكن استخدام event delegation: ربط حدث واحد على الأب بدل ربطه بكل ابن، وهو مفيد للقوائم التي تتغير. موضوع للمتقدمين.',
  mistakes: ['البحث عن عنصر قبل أن يظهر (null).', 'نسيان أن querySelectorAll تعيد قائمة.', 'ربط الحدث بكل عنصر داخل حلقة بشكل خاطئ.', 'استخدام click لكل شيء بدل الحدث المناسب.'],
  ex: 'أضف حدث keydown يغيّر لون الخلفية عند ضغط أي مفتاح.',
  task: { desc: 'اصنع صفحة فيها حقل input وفقرة. استمع لحدث input لتعرض عدد الحروف. وأنشئ 3 عناصر بنفس الصنف واربط كل واحد بحدث click يبدّل صنفًا باستخدام querySelectorAll و forEach و classList.toggle.', starter: { html: '', css: '', js: '' },
    checks: [['input وفقرة', h => /<input/i.test(h) && /<p[\s>]/i.test(h)], ['3 عناصر بنفس الصنف', h => { const m = h.match(/class\s*=\s*["']([\w-]+)["']/gi) || []; const c = {}; m.forEach(x => c[x] = (c[x] || 0) + 1); return Object.values(c).some(v => v >= 3); }], ['حدث input', J(/['"]input['"]/)], ['.length', J(/\.length/)], ['querySelectorAll', J(/querySelectorAll\s*\(/)], ['forEach', J(/forEach\s*\(/)], ['classList.toggle', J(/classList\.toggle/)]],
    hints: ['<span class="dot"></span> ثلاث مرات.', 'document.querySelectorAll(".dot").forEach(d => { ... });', 'داخلها: d.addEventListener("click", () => d.classList.toggle("on"));'], solution: { html: '<input id="i"><p id="c"></p>\n<span class="dot">1</span><span class="dot">2</span><span class="dot">3</span>', css: '.dot.on { color: red; }', js: 'const i = document.getElementById("i");\ni.addEventListener("input", () => {\n  document.getElementById("c").textContent = i.value.length;\n});\ndocument.querySelectorAll(".dot").forEach(d => {\n  d.addEventListener("click", () => d.classList.toggle("on"));\n});' } },
  quiz: [
    mc('أي دالة تعيد كل العناصر المطابقة للمحدد؟', ['getElementById', 'querySelector', 'querySelectorAll', 'getAll'], 2, 'querySelectorAll.'),
    mc('أي حدث يقع عند كتابة حرف في حقل؟', ['click', 'input', 'load', 'submit'], 1, 'input.'),
    tf('DOM هو شجرة تمثل عناصر الصفحة في المتصفح.', true, 'نعم.'),
    bug('const el = document.getElementById("missing");\nel.textContent = "Hi";', 'ماذا سيحدث؟', ['خطأ: el يساوي null لأن العنصر غير موجود', 'لا شيء', 'ينشئ العنصر'], 0, 'getElementById تعيد null إذا لم تجد العنصر.', 'js')
  ]
},
{
  id: 'l16', stage: 4, tags: ['html', 'css', 'js'], title: 'الدمج: بناء مكوّن تفاعلي كامل',
  goal: 'أن تجمع اللغات الثلاث في مكوّن واحد منظم: عداد بخطوات وحدود وحفظ في localStorage.',
  idea: `<p>الآن نبني مكوّنًا حقيقيًا خطوة بخطوة، والفكرة دائمًا: <b>HTML</b> يضع العناصر، <b>CSS</b> يعطيها شكلًا وحالات، <b>JavaScript</b> يحتفظ بـ <b>الحالة (State)</b> ويحدّث الواجهة.</p>
<ol><li>فكّر في الحالة: ما الذي يتغير؟ (رقم العداد).</li><li>HTML: عنصر يعرض الرقم + أزرار.</li><li>CSS: ألوان مختلفة حسب الحالة (موجب/سالب).</li><li>JS: دالة render تقرأ الحالة وتحدّث الصفحة، وكل زر يغيّر الحالة ثم يستدعي render.</li><li>التخزين: <b>localStorage</b> يحفظ بيانات في المتصفح حتى بعد إغلاق الصفحة: <code>localStorage.setItem('k', v)</code> و <code>localStorage.getItem('k')</code>. (القيم تُحفظ كنصوص).</li></ol>`,
  terms: [['State', 'ستيت', 'حالة البرنامج (بياناته الحالية)'], ['Render', 'رندر', 'رسم الواجهة حسب الحالة'], ['localStorage', 'لوكال ستورج', 'تخزين دائم في المتصفح'], ['Component', 'كومبوننت', 'قطعة واجهة مستقلة'], ['Persist', 'برسيست', 'حفظ دائم'], ['Parse', 'بارس', 'تحويل النص إلى قيمة']],
  example: { html: '<div class="counter">\n  <button id="minus" aria-label="نقص">−</button>\n  <span id="value">0</span>\n  <button id="plus" aria-label="زِد">+</button>\n</div>\n<button id="reset">إعادة ضبط</button>', css: '.counter { display: flex; align-items: center; justify-content: center; gap: 18px; font-size: 32px; }\n.counter button { width: 52px; height: 52px; font-size: 28px; border-radius: 50%; border: none; cursor: pointer; }\n#value.pos { color: #22d3a0; }\n#value.neg { color: #ef4444; }', js: "let count = Number(localStorage.getItem('count')) || 0;\nconst value = document.getElementById('value');\nfunction render() {\n  value.textContent = count;\n  value.className = count > 0 ? 'pos' : count < 0 ? 'neg' : '';\n  localStorage.setItem('count', count);\n}\ndocument.getElementById('plus').onclick = () => { count++; render(); };\ndocument.getElementById('minus').onclick = () => { count--; render(); };\ndocument.getElementById('reset').onclick = () => { count = 0; render(); };\nrender();" },
  lines: [["let count = Number(localStorage.getItem('count')) || 0;", 'اقرأ القيمة المحفوظة وحوّلها لرقم، وإن لم توجد (null) استخدم 0. العامل || يختار القيمة الثانية إذا كانت الأولى «فارغة».'], ['function render()', 'دالة وحيدة مسؤولة عن تحديث الواجهة.'], ["value.className = count > 0 ? 'pos' : count < 0 ? 'neg' : '';", 'اختر الصنف حسب الحالة: موجب أخضر، سالب أحمر، صفر بلا لون.'], ["localStorage.setItem('count', count);", 'احفظ الحالة بعد كل تغيير.'], ['count++; render();', 'غيّر الحالة ثم أعد الرسم. هذا النمط يتكرر في كل التطبيقات.']],
  why: 'قاعدة ذهبية: غيّر الحالة أولًا ثم استدعِ render. بهذا لا يحدث تضارب بين ما تراه وما هو مخزن في الذاكرة. واستخدمنا aria-label لأن الأزرار رموز فقط ولا يفهمها قارئ الشاشة.',
  words: [['localStorage.setItem', 'حفظ'], ['localStorage.getItem', 'قراءة'], ['||', 'أو: يعطي القيمة البديلة'], ['? :', 'شرط مختصر'], ['aria-label', 'وصف للأزرار لقارئ الشاشة'], ['className', 'اسم الصنف']],
  alts: 'يمكن حفظ الكائنات والمصفوفات في localStorage بتحويلها لنص بـ JSON.stringify وقراءتها بـ JSON.parse. سنستخدمهما في المشاريع.',
  mistakes: ['نسيان أن localStorage يحفظ نصوصًا فقط (يجب تحويل الأرقام).', 'تغيير الواجهة مباشرة بدون الحالة فتتضارب.', 'نسيان استدعاء render أول مرة.', 'تكرار الكود بدل وضعه في دالة.'],
  ex: 'أضف خطوة (step) يختارها المستخدم من حقل رقم.',
  task: { desc: 'ابنِ عدادًا: عنصر يعرض الرقم + زر زيادة + زر نقصان + زر إعادة ضبط. استخدم دالة render، ومتغيرًا للحالة، ولوّن الرقم بـ CSS حسب كونه موجبًا أو سالبًا، واحفظه في localStorage.', starter: { html: '', css: '', js: '' },
    checks: [['3 أزرار على الأقل', h => (h.match(/<button[\s>]/gi) || []).length >= 3], ['متغير حالة بـ let', J(/let\s+\w+\s*=/)], ['دالة render', J(/function\s+render|const\s+render|render\s*=/)], ['استخدام localStorage للحفظ والقراءة', (h, c, j) => /localStorage\.setItem/.test(j) && /localStorage\.getItem/.test(j)], ['استخدام classList أو className لتلوين الرقم', J(/classList|className/)], ['CSS: قواعد لألوان الحالة', (h, c) => (c.match(/color\s*:/gi) || []).length >= 2], ['مستمع click لكل زر', (h, c, j) => (j.match(/click|onclick/g) || []).length >= 3]],
    hints: ['let n = 0; function render() { out.textContent = n; }', 'كل زر: btn.onclick = () => { n++; render(); };', 'احفظ في render: localStorage.setItem("n", n); واقرأ أول الملف.'], solution: { html: '<button id="m">-</button><span id="o">0</span><button id="p">+</button><button id="r">صفر</button>', css: '.pos { color: green; } .neg { color: red; }', js: 'let n = Number(localStorage.getItem("n")) || 0;\nconst o = document.getElementById("o");\nfunction render() {\n  o.textContent = n;\n  o.className = n > 0 ? "pos" : n < 0 ? "neg" : "";\n  localStorage.setItem("n", n);\n}\ndocument.getElementById("p").onclick = () => { n++; render(); };\ndocument.getElementById("m").onclick = () => { n--; render(); };\ndocument.getElementById("r").onclick = () => { n = 0; render(); };\nrender();' } },
  quiz: [
    mc('ما أفضل ترتيب عند تغيير الواجهة؟', ['غيّر الواجهة ثم تذكر الحالة', 'غيّر الحالة ثم استدعِ render', 'لا تحتاج حالة', 'أعد تحميل الصفحة'], 1, 'الحالة أولًا ثم render.'),
    tf('localStorage يحتفظ بالقيم حتى بعد إغلاق المتصفح.', true, 'نعم، لا تُحذف إلا إذا مسحها المستخدم أو الكود.'),
    mc('ما نوع القيمة التي تعيدها localStorage.getItem دائمًا؟', ['رقم', 'نص (أو null)', 'كائن', 'boolean'], 1, 'نص، أو null إذا لم يوجد المفتاح.'),
    fill('أكمل: لحفظ قيمة نكتب localStorage.____("k", v)', ['setItem'], 'setItem للحفظ، getItem للقراءة.', '', 'js')
  ]
},
{
  id: 'l17', stage: 5, tags: ['html', 'css', 'js'], title: 'الاحتراف: تنظيم الملفات وكتابة كود نظيف وإصلاح الأخطاء',
  goal: 'أن تكتب كودًا نظيفًا ومنظمًا، وتعرف كيف تجد الأخطاء وتصلحها باحتراف، وتحسّن أداء صفحتك.',
  idea: `<p><b>تنظيم المشروع:</b> ثلاثة ملفات متصلة: <code>index.html</code> (الهيكل) و<code>index.css</code> (الشكل) و<code>index.js</code> (السلوك). نربطها هكذا: <code>&lt;link rel="stylesheet" href="index.css"&gt;</code> في head، و<code>&lt;script src="index.js"&gt;&lt;/script&gt;</code> قبل إغلاق body.</p>
<p><b>الكود النظيف:</b> أسماء واضحة (<code>totalPrice</code> لا <code>x</code>)، دوال قصيرة تفعل شيئًا واحدًا، مسافات بادئة منتظمة، تعليقات تشرح «لماذا» وليس «ماذا»، وعدم تكرار نفس الكود.</p>
<p><b>إصلاح الأخطاء (Debugging)</b> بخطوات:</p>
<ol><li>اقرأ رسالة الخطأ كاملة (في Console): نوع الخطأ + السطر.</li><li>اطبع القيم بـ <code>console.log</code> لترى ما يحدث فعلًا.</li><li>اختبر جزءًا صغيرًا: عطّل الباقي كتعليق.</li><li>ابحث عن الأسباب الشائعة: خطأ إملائي، قوس ناقص، عنصر غير موجود، نوع بيانات خاطئ.</li></ol>
<p><b>تحسين الأداء:</b> صور بحجم مناسب، تقليل عمليات DOM المتكررة (ابنِ ثم أضف مرة واحدة)، ومنع تكرار الكود. واستخدم <code>defer</code> مع سكربت في head ليتحمّل بعد الصفحة.</p>`,
  terms: [['Clean code', 'كلين كود', 'كود نظيف'], ['Refactor', 'ريفاكتور', 'إعادة تنظيم الكود دون تغيير عمله'], ['DRY', 'دراي', 'لا تكرر نفسك'], ['Console', 'كونسول', 'نافذة الرسائل والأخطاء'], ['Comment', 'كومنت', 'تعليق لا ينفذ'], ['Performance', 'برفورمانس', 'سرعة الأداء']],
  example: { html: '<h2>مجموع الأسعار</h2>\n<ul id="items"></ul>\n<p id="total"></p>', css: '/* 1) متغيرات الألوان في مكان واحد */\n:root { --main: #38bdf8; }\nh2 { color: var(--main); }\nli { padding: 2px 0; }', js: "// 2) بيانات منفصلة عن العرض\nconst prices = [10, 25, 7.5];\n\n// 3) دالة صغيرة بأسم واضح\nfunction sum(list) {\n  let total = 0;\n  for (const p of list) total += p;\n  return total;\n}\n\n// 4) نبني العناصر ثم نضيفها دفعة واحدة (أسرع)\nconst fragment = document.createDocumentFragment();\nprices.forEach(p => {\n  const li = document.createElement('li');\n  li.textContent = p + ' جنيه';\n  fragment.appendChild(li);\n});\ndocument.getElementById('items').appendChild(fragment);\ndocument.getElementById('total').textContent = 'المجموع: ' + sum(prices);\nconsole.log('تم الحساب', sum(prices));" },
  lines: [[':root { --main: #38bdf8; }', 'متغير CSS: نغيّر اللون من مكان واحد فيتغير في كل الصفحة.'], ['color: var(--main);', 'استخدام المتغير.'], ['for (const p of list)', 'حلقة تمر على كل قيمة مباشرة بدون فهرس.'], ['document.createDocumentFragment()', 'وعاء مؤقت نملؤه ثم نضيفه للصفحة مرة واحدة فيقل العمل على المتصفح.'], ['// تعليق', 'يقرأه الإنسان ويتجاهله الحاسوب.'], ["console.log('...')", 'أداة التنقيح الأساسية.']],
  why: 'الكود يُقرأ أكثر مما يُكتب. الاسم الواضح والدالة الصغيرة يجعلانك تفهم برنامجك بعد شهر، ويجعلان الآخرين يفهمونه. ومتغيرات CSS تمنع تكرار اللون عشرات المرات.',
  words: [[':root', 'عنصر الجذر لتعريف المتغيرات'], ['--main', 'اسم متغير CSS'], ['var()', 'استدعاء متغير CSS'], ['for...of', 'حلقة على القيم'], ['DocumentFragment', 'وعاء مؤقت للعناصر'], ['//  و /* */', 'تعليقات']],
  alts: 'بدل DocumentFragment يمكن بناء نص HTML كامل ووضعه في innerHTML مرة واحدة، لكن احذر من إدخال نصوص المستخدم (خطر الأمان XSS).',
  mistakes: ['أسماء مثل a و b و x1.', 'دالة طويلة تفعل أشياء كثيرة.', 'تعليقات قديمة لا تطابق الكود.', 'تجاهل رسائل Console الحمراء.'],
  ex: 'غيّر قيمة --main وشاهد كل الألوان تتغير.',
  task: { desc: 'أعد تنظيم كود: اكتب مصفوفة أرقام، ودالة بأسم واضح تحسب متوسطها وتعيده (return)، وعرّف متغير CSS في :root واستخدمه بـ var()، واكتب تعليقين على الأقل، واعرض النتيجة في الصفحة واطبعها بـ console.log.', starter: { html: '', css: '', js: '' },
    checks: [['متغير CSS في :root', C(/:root\s*\{[^}]*--[\w-]+\s*:/i)], ['استخدام var()', C(/var\(\s*--[\w-]+\s*\)/i)], ['تعليقان على الأقل في الكود', (h, c, j) => ((j.match(/\/\/|\/\*/g) || []).length + (c.match(/\/\*/g) || []).length) >= 2], ['دالة تعيد قيمة', J(/function\s+\w+\s*\([^)]*\)\s*\{[\s\S]*return\b/)], ['مصفوفة أرقام', J(/\[\s*\d+(\.\d+)?\s*(,\s*\d+(\.\d+)?\s*)+\]/)], ['console.log', J(/console\.log/)], ['عرض في الصفحة', J(/textContent|innerHTML/)]],
    hints: ['const nums = [4, 8, 6];', 'function average(list) { let s = 0; for (const n of list) s += n; return s / list.length; }', 'CSS: :root { --c: tomato; } h1 { color: var(--c); }'], solution: { html: '<h1>المتوسط</h1><p id="o"></p>', css: ':root { --c: tomato; }\nh1 { color: var(--c); }', js: '// بيانات\nconst nums = [4, 8, 6];\n// حساب المتوسط\nfunction average(list) {\n  let s = 0;\n  for (const n of list) s += n;\n  return s / list.length;\n}\ndocument.getElementById("o").textContent = average(nums);\nconsole.log(average(nums));' } },
  quiz: [
    mc('أي اسم متغير أفضل؟', ['x1', 'totalPrice', 'a', 'tp2'], 1, 'الاسم الواضح يشرح المحتوى.'),
    mc('ما أول خطوة عند ظهور خطأ؟', ['حذف الملف', 'قراءة رسالة الخطأ في Console وسطرها', 'إعادة كتابة المشروع', 'تجاهله'], 1, 'الرسالة تخبرك بنوع الخطأ ومكانه.'),
    tf('التعليقات في الكود ينفذها المتصفح.', false, 'يتجاهلها المتصفح؛ هي للبشر.'),
    fill('أكمل: لاستخدام متغير CSS اسمه --main نكتب ____(--main)', ['var'], 'var().', '', 'css')
  ]
}
];

/* ---------- المشاريع التطبيقية ---------- */
const PROJECTS = [
  { id: 'p1', title: 'صفحة شخصية', needs: 'l7', xp: 120, skills: ['HTML هيكل ونصوص وصور', 'CSS ألوان وخطوط وصندوق', 'JS تغيير نص'],
    desc: 'ابنِ صفحة تعريفية عنك: اسمك ونبذة عنك وقائمة هواياتك وصورة ورابط للتواصل، بتصميم جميل.',
    steps: ['اكتب الهيكل الكامل (DOCTYPE, head, body).', 'ضع h1 باسمك وفقرة نبذة.', 'أضف قائمة ul بثلاث هوايات.', 'أضف صورة مع alt ورابطًا.', 'نسّق الصفحة بألوان وخطوط وتوسيط.', 'اجعل زرًا يغيّر نص النبذة.'],
    challenges: ['أضف تدرجًا لونيًا للخلفية.', 'اجعل الصورة دائرية بـ border-radius: 50%.'],
    starter: { html: '<!DOCTYPE html>\n<html lang="ar">\n<head>\n  <meta charset="UTF-8">\n  <title>صفحتي الشخصية</title>\n</head>\n<body>\n  <!-- ابدأ هنا -->\n</body>\n</html>', css: 'body {\n  font-family: Tahoma, sans-serif;\n}', js: '' },
    criteria: [['هيكل HTML كامل', H(/<!DOCTYPE html>[\s\S]*<head>[\s\S]*<body/i)], ['عنوان h1', H(/<h1[^>]*>[^<]+<\/h1>/i)], ['قائمة ul بثلاث عناصر', h => (h.match(/<li[\s>]/gi) || []).length >= 3], ['صورة مع alt', H(/<img[^>]*alt\s*=\s*["'][^"']+/i)], ['رابط', H(/<a[^>]*href/i)], ['تنسيق CSS (3 قواعد على الأقل)', (h, c) => (c.match(/\{/g) || []).length >= 3], ['تفاعل JavaScript', J(/addEventListener|onclick/)]] },
  { id: 'p2', title: 'بطاقة تعريف تفاعلية', needs: 'l9', xp: 130, skills: ['صندوق CSS', 'Flexbox', 'أحداث JS'],
    desc: 'بطاقة هوية رقمية تظهر اسمك ومهنتك ومهاراتك، وعند الضغط عليها تنقلب لتعرض معلومات الاتصال.',
    steps: ['صمم بطاقة بحجم ثابت وحواف مدورة وظل.', 'ضع فيها اسمًا ومسمى وصورة رمزية.', 'استخدم flex لترتيب المحتوى.', 'اصنع صنف flipped بتنسيق مختلف.', 'بالضغط بدّل الصنف بـ classList.toggle وغيّر محتوى البطاقة.'],
    challenges: ['أضف transition ناعمًا.', 'أضف زرًا لتبديل لون البطاقة.'],
    starter: { html: '<div class="card" id="card">\n  <h2>اسمك</h2>\n  <p>مهنتك</p>\n</div>', css: '.card {\n  width: 280px;\n}', js: '' },
    criteria: [['بطاقة div بصنف', H(/<div[^>]*class\s*=\s*["'][^"']*card/i)], ['padding و border-radius', (h, c) => /padding\s*:/.test(c) && /border-radius\s*:/.test(c)], ['box-shadow أو border', C(/box-shadow|border\s*:/i)], ['استخدام flex', C(/display\s*:\s*flex/i)], ['classList.toggle عند click', (h, c, j) => /classList\.toggle/.test(j) && /click/.test(j)], ['transition', C(/transition\s*:/i)]] },
  { id: 'p3', title: 'آلة حاسبة', needs: 'l13', xp: 160, skills: ['Grid', 'دوال', 'شروط', 'أحداث'],
    desc: 'آلة حاسبة تجمع وتطرح وتضرب وتقسم، بأزرار مرتبة في شبكة، وتعرض النتيجة على شاشة.',
    steps: ['اصنع شاشة عرض وأزرار الأرقام والعمليات.', 'رتب الأزرار بـ grid-template-columns: repeat(4, 1fr).', 'اربط كل زر بحدث click بحلقة forEach.', 'خزّن الرقم الأول والعملية والرقم الثاني.', 'عند الضغط على = احسب بـ if أو switch.', 'تعامل مع القسمة على صفر برسالة مناسبة.'],
    challenges: ['أضف زر مسح C وزر حذف آخر رقم.', 'أضف دعم لوحة المفاتيح.'],
    starter: { html: '<div class="calc">\n  <div id="screen">0</div>\n  <div class="keys" id="keys">\n    <!-- الأزرار هنا -->\n  </div>\n</div>', css: '.keys {\n  display: grid;\n}', js: '' },
    criteria: [['شاشة عرض', H(/id\s*=\s*["']screen["']|class\s*=\s*["'][^"']*(screen|display)/i)], ['10 أزرار على الأقل', h => (h.match(/<button[\s>]/gi) || []).length >= 10], ['grid للأزرار', C(/display\s*:\s*grid/i)], ['أحداث الأزرار (forEach أو addEventListener)', J(/forEach|addEventListener|onclick/)], ['عمليات حسابية + - * /', (h, c, j) => /\+/.test(j) && /\*/.test(j) && /\//.test(j.replace(/\/\/.*/g, ''))], ['شرط if أو switch', J(/\bif\b|\bswitch\b/)], ['معالجة القسمة على صفر', J(/===?\s*0|!==?\s*0|\b0\b[\s\S]{0,40}(خطأ|error|لا يمكن)/i)]] },
  { id: 'p4', title: 'قائمة مهام (To-Do)', needs: 'l14', xp: 180, skills: ['مصفوفات وكائنات', 'DOM', 'localStorage'],
    desc: 'قائمة مهام تضيف وتحذف وتعلّم المهمة كمنجزة، وتحفظ كل شيء في localStorage.',
    steps: ['حقل إدخال وزر إضافة وقائمة ul.', 'مصفوفة tasks من كائنات {text, done}.', 'دالة render ترسم القائمة.', 'الضغط على المهمة يعكس done، وزر حذف يحذفها.', 'احفظ المصفوفة بـ JSON.stringify واقرأها بـ JSON.parse.', 'اعرض عدد المهام المتبقية.'],
    challenges: ['أضف تصفية: الكل / المنجز / غير المنجز.', 'امنع إضافة مهمة فارغة.'],
    starter: { html: '<h2>مهامي</h2>\n<input id="task" placeholder="مهمة جديدة">\n<button id="add">أضف</button>\n<ul id="list"></ul>\n<p id="left"></p>', css: '.done {\n  text-decoration: line-through;\n}', js: '' },
    criteria: [['حقل وزر وقائمة', h => /<input/i.test(h) && /<button/i.test(h) && /<ul/i.test(h)], ['مصفوفة كائنات', J(/\[[\s\S]*\{[\s\S]*\}[\s\S]*\]|=\s*\[\s*\]/)], ['دالة render', J(/function\s+render|render\s*=/)], ['push للإضافة', J(/\.push\s*\(/)], ['حذف بـ splice أو filter', J(/\.splice\s*\(|\.filter\s*\(/)], ['localStorage مع JSON', (h, c, j) => /localStorage/.test(j) && /JSON\.(parse|stringify)/.test(j)], ['منع المهمة الفارغة', J(/trim\s*\(\s*\)/)]] },
  { id: 'p5', title: 'موقع تعليمي', needs: 'l15', xp: 200, skills: ['DOM', 'مصفوفات', 'أحداث', 'تنسيق'],
    desc: 'موقع صغير لتعليم موضوع تحبه (مثل الحيوانات أو الدول). فيه تبويبات للدروس، وكل تبويب يظهر درسًا مختلفًا، واختبار قصير.',
    steps: ['اكتب 3 دروس كمصفوفة كائنات (العنوان والمحتوى).', 'اصنع أزرار تبويب من المصفوفة بحلقة.', 'عند الضغط على تبويب اعرض محتواه وأبرز التبويب الحالي.', 'أضف سؤال اختبار بأزرار إجابة.', 'اعرض رسالة صح أو خطأ.'],
    challenges: ['أضف شريط تقدم.', 'احفظ آخر تبويب فتحه الطالب.'],
    starter: { html: '<h1>موقعي التعليمي</h1>\n<nav id="tabs"></nav>\n<section id="content"></section>', css: '.active {\n  font-weight: bold;\n}', js: '' },
    criteria: [['مصفوفة دروس', J(/\[\s*\{[\s\S]*\}\s*\]/)], ['إنشاء التبويبات بحلقة', J(/forEach|for\s*\(/)], ['createElement', J(/createElement/)], ['إبراز التبويب النشط بصنف', J(/classList|className/)], ['CSS للتبويب النشط', C(/\.active/)], ['سؤال واختبار (شرط)', J(/\bif\b/)], ['nav و section', H(/<nav[\s\S]*<section/i)]] },
  { id: 'p6', title: 'موقع تسجيل دخول تجريبي', needs: 'l15', xp: 200, skills: ['نماذج', 'تحقق من البيانات', 'localStorage'],
    desc: 'صفحة تسجيل وتسجيل دخول تجريبية (بدون خادم): تتحقق من الحقول وتعرض رسائل خطأ واضحة وتحفظ المستخدم في localStorage. ملاحظة: هذا للتعلم فقط، لا تخزن كلمات مرور حقيقية بهذه الطريقة.',
    steps: ['نموذج فيه email و password وزر.', 'تحقق: البريد يحتوي @، وكلمة المرور 6 أحرف على الأقل.', 'اعرض رسالة خطأ ملونة تحت الحقل الخطأ.', 'إذا نجح التحقق احفظ الاسم في localStorage وأظهر رسالة ترحيب.', 'أضف زر تسجيل الخروج يمسح التخزين.'],
    challenges: ['أضف زرًا لإظهار/إخفاء كلمة المرور.', 'أضف مؤشر قوة كلمة المرور.'],
    starter: { html: '<form id="login">\n  <label for="email">البريد:</label>\n  <input id="email" type="email">\n  <label for="pass">كلمة المرور:</label>\n  <input id="pass" type="password">\n  <button type="submit">دخول</button>\n  <p id="msg"></p>\n</form>', css: '#msg {\n  color: crimson;\n}', js: '' },
    criteria: [['نموذج مع label', H(/<form[\s\S]*<label/i)], ['حقل بريد وكلمة مرور', h => /type\s*=\s*["']email/i.test(h) && /type\s*=\s*["']password/i.test(h)], ['preventDefault', J(/preventDefault/)], ['تحقق من @ أو طول 6', (h, c, j) => /includes\s*\(\s*['"]@/.test(j) || /indexOf\s*\(\s*['"]@/.test(j) || /@/.test(j)], ['تحقق من طول كلمة المرور', J(/\.length\s*(<|>=|>|<=)\s*\d/)], ['رسائل خطأ', J(/textContent|innerHTML/)], ['localStorage', J(/localStorage/)]] },
  { id: 'p7', title: 'لوحة تحكم', needs: 'l16', xp: 240, skills: ['Grid', 'مصفوفات', 'حسابات', 'متغيرات CSS'],
    desc: 'لوحة تحكم (Dashboard) تعرض بطاقات إحصائيات (مبيعات، زوار...) ورسمًا بيانيًا بسيطًا من أشرطة div وجدول بيانات، مع زر لتحديث الأرقام عشوائيًا.',
    steps: ['شبكة بطاقات إحصاء (grid).', 'مصفوفة بيانات (شهر وقيمة).', 'ارسم أشرطة ارتفاعها يعتمد على القيمة (style.height).', 'اعرض البيانات في جدول.', 'زر يولد أرقامًا عشوائية بـ Math.random ثم يعيد الرسم.', 'استخدم متغيرات CSS للألوان.'],
    challenges: ['أضف وضعًا داكنًا للوحة.', 'اعرض أعلى قيمة وأقل قيمة.'],
    starter: { html: '<h1>لوحة التحكم</h1>\n<div class="stats" id="stats"></div>\n<div class="chart" id="chart"></div>\n<button id="refresh">حدّث الأرقام</button>', css: ':root {\n  --main: #38bdf8;\n}\n.stats {\n  display: grid;\n}', js: '' },
    criteria: [['grid للبطاقات', C(/display\s*:\s*grid/i)], ['متغيرات CSS', C(/--[\w-]+\s*:[\s\S]*var\(/i)], ['مصفوفة بيانات', J(/\[\s*(\d|\{)/)], ['أشرطة بارتفاع ديناميكي', J(/style\.height|style\.width|style\.setProperty/)], ['Math.random', J(/Math\.random/)], ['دالة render أو draw', J(/function\s+\w+\s*\(/)], ['حلقة أو forEach/map', J(/forEach|map\s*\(|for\s*\(/)]] },
  { id: 'p8', title: 'موقع متكامل متعدد الصفحات', needs: 'l17', xp: 320, skills: ['كل ما تعلمته', 'تنظيم', 'متجاوب'],
    desc: 'موقع من 3 «صفحات» (رئيسية، خدمات، اتصل بنا) بقائمة تنقل. نبنيها هنا بتبديل الأقسام بـ JavaScript لأن المحرر ملف واحد (في مشروعك الحقيقي ستكون ملفات HTML منفصلة).',
    steps: ['شريط تنقل nav فيه 3 روابط.', 'ثلاثة أقسام section، يظهر واحد فقط.', 'JavaScript يبدّل القسم الظاهر عند الضغط.', 'قسم اتصل بنا فيه نموذج يتحقق من الحقول.', 'تصميم متجاوب بـ @media.', 'متغيرات CSS ووضع داكن بزر.', 'كود منظم بتعليقات ودوال.'],
    challenges: ['أضف شريط تنقل ثابتًا في الأعلى.', 'أضف حركة انتقال بين الأقسام.'],
    starter: { html: '<header>\n  <nav id="nav">\n    <a href="#home">الرئيسية</a>\n    <a href="#services">خدماتنا</a>\n    <a href="#contact">اتصل بنا</a>\n  </nav>\n</header>\n<main>\n  <section id="home">الرئيسية</section>\n  <section id="services" hidden>خدماتنا</section>\n  <section id="contact" hidden>اتصل بنا</section>\n</main>\n<footer>جميع الحقوق محفوظة</footer>', css: 'section[hidden] { display: none; }', js: '' },
    criteria: [['header و nav و main و footer', H(/<header[\s\S]*<nav[\s\S]*<main[\s\S]*<footer/i)], ['3 أقسام section', h => (h.match(/<section[\s>]/gi) || []).length >= 3], ['نموذج اتصال', H(/<form/i)], ['تبديل الأقسام بـ JS', J(/hidden|classList|style\.display/)], ['@media', C(/@media/i)], ['متغيرات CSS', C(/--[\w-]+\s*:/i)], ['دوال وتعليقات', (h, c, j) => /function|=>/.test(j) && /\/\/|\/\*/.test(j)]] }
];

/* ---------- الشارات والتحديات اليومية ---------- */
const doneCount = () => Object.keys(S.done).length;
const langLessons = lang => LESSONS.filter(l => (lang === 'html' && l.stage <= 1) || (lang === 'css' && l.stage === 2) || (lang === 'js' && l.stage === 3) || l.stage >= 4);
const langDone = lang => langLessons(lang).filter(l => S.done[l.id]).length;
const langTotal = lang => langLessons(lang).length;
const stageDone = id => LESSONS.filter(l => l.stage === id).every(l => S.done[l.id]);
const projDone = () => Object.values(S.projects).filter(p => p.done).length;
const BADGES = [
  { id: 'first', ic: '🌟', name: 'الخطوة الأولى', desc: 'أكمل أول درس', test: () => doneCount() >= 1 },
  { id: 'stage0', ic: '🌱', name: 'خريج مرحلة الصفر', desc: 'أكمل مرحلة الصفر', test: () => stageDone(0) },
  { id: 'html', ic: '🧱', name: 'بنّاء HTML', desc: 'أكمل مرحلة HTML', test: () => stageDone(1) },
  { id: 'css', ic: '🎨', name: 'مصمم CSS', desc: 'أكمل مرحلة CSS', test: () => stageDone(2) },
  { id: 'js', ic: '⚡', name: 'مبرمج JavaScript', desc: 'أكمل مرحلة JavaScript', test: () => stageDone(3) },
  { id: 'merge', ic: '🔗', name: 'سيد الدمج', desc: 'أكمل مرحلة الدمج', test: () => stageDone(4) },
  { id: 'pro', ic: '🏅', name: 'المحترف', desc: 'أكمل مرحلة الاحتراف', test: () => stageDone(5) },
  { id: 'perfect', ic: '💯', name: 'علامة كاملة', desc: 'احصل على 100% في اختبار', test: () => S.stats.perfect >= 1 },
  { id: 'streak3', ic: '🔥', name: 'ثلاثة أيام', desc: 'سلسلة تعلم 3 أيام', test: () => S.streak.count >= 3 },
  { id: 'streak7', ic: '🚒', name: 'أسبوع كامل', desc: 'سلسلة تعلم 7 أيام', test: () => S.streak.count >= 7 },
  { id: 'runner', ic: '▶️', name: 'مجرّب', desc: 'شغّل الكود 25 مرة', test: () => S.stats.runs >= 25 },
  { id: 'asker', ic: '🙋', name: 'فضولي', desc: 'اسأل المدرس 5 أسئلة', test: () => S.stats.asks >= 5 },
  { id: 'proj1', ic: '🚀', name: 'مشروعك الأول', desc: 'أنجز مشروعًا', test: () => projDone() >= 1 },
  { id: 'proj4', ic: '🛠️', name: 'صانع مشاريع', desc: 'أنجز 4 مشاريع', test: () => projDone() >= 4 },
  { id: 'proj8', ic: '👑', name: 'ملك المشاريع', desc: 'أنجز المشاريع الثمانية', test: () => projDone() >= PROJECTS.length },
  { id: 'lvl5', ic: '🎖️', name: 'المستوى 5', desc: 'ابلغ المستوى 5', test: () => levelInfo().n >= 5 }
];
function checkBadges() {
  BADGES.forEach(b => {
    if (!S.badges[b.id] && b.test()) { S.badges[b.id] = todayKey(); save(); toast('🏆 شارة جديدة: ' + b.name); }
  });
}
const DAILY_POOL = [
  { id: 'run', t: 'شغّل الكود في المحرر 3 مرات', test: d => d.runs >= 3 },
  { id: 'quiz', t: 'أنهِ اختبارًا واحدًا', test: d => d.quizzes >= 1 },
  { id: 'ask', t: 'اسأل المدرس الذكي سؤالًا', test: d => d.asks >= 1 },
  { id: 'lesson', t: 'أكمل درسًا جديدًا', test: d => d.lessons >= 1 },
  { id: 'run8', t: 'شغّل الكود 8 مرات (تدرّب!)', test: d => d.runs >= 8 }
];
function todaysChallenges() {
  const n = Number(todayKey().replace(/-/g, '')); const pick = [];
  const base = n % DAILY_POOL.length;
  [0, 1, 3].forEach(o => pick.push(DAILY_POOL[(base + o) % DAILY_POOL.length]));
  return [...new Map(pick.map(p => [p.id, p])).values()];
}
function checkDaily() {
  const d = dayData();
  todaysChallenges().forEach(c => {
    if (c.test(d) && !d.claimed[c.id]) { d.claimed[c.id] = true; save(); addXP(20, 'تحدي اليوم: ' + c.t); }
  });
}

/* ---------- 4) المحرر والمعاينة ---------- */
const EX = { // أمثلة جاهزة
  blank: { name: 'صفحة فارغة', html: '', css: '', js: '' },
  hello: { name: 'مرحبًا بالعالم', html: '<h1>مرحبًا بالعالم</h1>\n<p>عدّل الكود وشاهد التغيير فورًا.</p>', css: 'body { font-family: sans-serif; text-align: center; }\nh1 { color: tomato; }', js: "console.log('تم التشغيل');" },
  broken: { name: 'كود فيه أخطاء (اكتشفها!)', html: '<h1>عنوان</h2>\n<p>فقرة بدون إغلاق\n<img src="a.png">', css: 'p {\n  color: red\n  font-size: 20px;\n}', js: "const x = 5;\nx = 10;\nconsole.log(y);" }
};
LESSONS.forEach(l => { EX[l.id] = { name: 'درس ' + (LESSONS.indexOf(l) + 1) + ': ' + l.title, html: l.example.html, css: l.example.css, js: l.example.js }; });

const ED = { ctx: null, timer: null, errors: [], logs: [], frame: null };
function ctxKey(c) { return c ? c.kind + ':' + c.id : ''; }
function getTask(ctx) {
  if (!ctx) return null;
  if (ctx.kind === 'lesson') { const l = LESSONS.find(x => x.id === ctx.id); return l && { title: l.title, desc: l.task.desc, checks: l.task.checks, starter: l.task.starter, xp: 40 }; }
  const p = PROJECTS.find(x => x.id === ctx.id); return p && { title: p.title, desc: p.desc, checks: p.criteria, starter: p.starter, xp: p.xp };
}
function evalChecks(checks, code) {
  const h = strip(code.html || ''), c = (code.css || '').replace(/\/\*[\s\S]*?\*\//g, ''), j = code.js || '';
  return checks.map(([label, fn]) => { let ok = false; try { ok = !!fn(code.html || '', c, j); } catch (e) { ok = false; } return { label, ok }; });
}
function previewDoc(code) {
  const bridge = "(function(){var P=function(t,m,l){parent.postMessage({wma:1,type:t,msg:m,line:l},'*')};" +
    "var data=" + JSON.stringify(S.sandboxLS || {}).replace(/</g, '\\u003c') + ";" +
    "var ls={getItem:function(k){return Object.prototype.hasOwnProperty.call(data,k)?data[k]:null},setItem:function(k,v){data[k]=String(v);P('ls',JSON.stringify(data))},removeItem:function(k){delete data[k];P('ls',JSON.stringify(data))},clear:function(){data={};P('ls','{}')},key:function(i){return Object.keys(data)[i]||null}};" +
    "Object.defineProperty(ls,'length',{get:function(){return Object.keys(data).length}});" +
    "try{Object.defineProperty(window,'localStorage',{value:ls,configurable:true})}catch(e){}" +
    "window.onerror=function(m,s,l){P('error',String(m),l);return false};" +
    "window.addEventListener('unhandledrejection',function(e){P('error',String(e.reason),0)});" +
    "['log','info','warn','error'].forEach(function(k){var o=console[k];console[k]=function(){var a=[].slice.call(arguments).map(function(x){try{return typeof x==='object'?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(' ');P(k,a);try{o.apply(console,arguments)}catch(e){}}});})();";
  const pre = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:Tahoma,Arial,sans-serif;margin:14px;color:#111}</style><script>' + bridge + '<\/script><style>' + (code.css || '') + '</style></head><body>\n' + (code.html || '') + '\n';
  const body = pre + '<script>\n';
  const preLines = body.split('\n').length - 1; // السطر الذي يسبق أول سطر في كود الطالب
  return { doc: body + (code.js || '') + '\n<\/script></body></html>', offset: preLines };
}
function runPreview(manual) {
  const frame = $('#previewFrame'); if (!frame) return;
  ED.logs = []; ED.errors = [];
  const { doc, offset } = previewDoc(S.code);
  ED.offset = offset;
  frame.srcdoc = doc;
  const jsErr = lintJS(S.code.js);
  if (jsErr.length) ED.errors.push({ type: 'syntax', msg: jsErr[0].msg });
  renderConsole();
  if (manual) { S.stats.runs++; dayData().runs++; touchStreak(); save(); checkDaily(); checkBadges(); }
  renderIssues(); renderTaskChecks();
}
window.addEventListener('message', e => {
  const f = $('#previewFrame'); if (!f || e.source !== f.contentWindow) return;
  const d = e.data; if (!d || d.wma !== 1) return;
  if (d.type === 'ls') { try { S.sandboxLS = JSON.parse(d.msg); save(); } catch (x) { } return; }
  if (d.type === 'error') {
    if (/SyntaxError/.test(d.msg) && ED.errors.some(x => x.type === 'syntax')) return;
    const line = d.line ? Math.max(1, d.line - ED.offset) : 0;
    ED.errors.push({ type: 'runtime', msg: d.msg.replace(/^Uncaught\s*/, ''), line });
  } else ED.logs.push({ k: d.type, msg: d.msg });
  renderConsole();
});
function renderConsole() {
  const box = $('#consoleBox'); if (!box) return;
  let h = '';
  ED.logs.forEach(l => { h += '<div class="l-' + (l.k === 'error' ? 'err' : l.k === 'warn' ? 'warn' : 'log') + '">› ' + esc(l.msg) + '</div>'; });
  ED.errors.forEach(er => { h += '<div class="l-err">✖ ' + esc(er.msg) + (er.line ? ' (السطر ' + er.line + ' في JavaScript)' : '') + '</div>'; });
  box.innerHTML = h || '<span class="muted">Console: رسائل console.log والأخطاء تظهر هنا</span>';
  const eh = $('#errHelp');
  if (eh) eh.innerHTML = ED.errors.length ? '<div class="callout bad err-help">' + ED.errors.map(er => '<b>' + esc(er.msg.split('\n')[0]) + '</b><br>' + esc(jsErrorHelp(er.msg))).join('<hr style="border-color:var(--line)">') + '</div>' : '';
}
function renderIssues() {
  const box = $('#issuesBox'); if (!box) return;
  const issues = lintAll(S.code).filter(i => i.lang !== 'JS');
  box.innerHTML = issues.length ? '<div class="callout">' + issues.map(i => '<div>' + (i.level === 'error' ? '❌' : '⚠️') + ' <b>' + i.lang + (i.line ? ' سطر ' + i.line : '') + ':</b> ' + esc(i.msg) + '</div>').join('') + '</div>' : (S.code.html || S.code.css ? '<div class="callout ok">✅ لم يجد الفاحص أخطاء كتابة في HTML وCSS.</div>' : '');
}
function renderTaskChecks() {
  const box = $('#taskChecks'); if (!box || !ED.ctx) return;
  const t = getTask(ED.ctx); const res = evalChecks(t.checks, S.code);
  box.innerHTML = res.map(r => '<li class="' + (r.ok ? 'pass' : 'fail') + '">' + (r.ok ? '✅' : '⬜') + ' ' + esc(r.label) + '</li>').join('');
  const n = res.filter(r => r.ok).length; $('#taskScore').textContent = n + ' / ' + res.length;
  const sub = $('#submitTask'); if (sub) sub.disabled = n < res.length;
  ED.lastRes = res;
}
function setCode(k, v) { S.code[k] = v; if (ED.ctx) { S.tcode = S.tcode || {}; S.tcode[ctxKey(ED.ctx)] = Object.assign({}, S.code); } save(); }
function paneHTML(k, title) {
  return '<div class="ed-pane ' + k + '" data-pane="' + k + '"><div class="ed-title"><span>' + title + '</span><button class="btn sm" data-clear="' + k + '">مسح</button></div><div class="code-ed"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="محرر ' + title + '" data-ed="' + k + '"></textarea></div></div>';
}
function syncPane(k) {
  const ta = $('textarea[data-ed="' + k + '"]'); if (!ta) return;
  const pre = ta.previousElementSibling;
  pre.innerHTML = hl(ta.value, k) + '\n';
  pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft;
}
function loadBuffers(code) {
  S.code = { html: code.html || '', css: code.css || '', js: code.js || '' };
  ['html', 'css', 'js'].forEach(k => { const ta = $('textarea[data-ed="' + k + '"]'); if (ta) { ta.value = S.code[k]; syncPane(k); } });
}
function viewEditor(param) {
  // param: 'lesson/l1' | 'project/p1' | ''
  let ctx = null;
  if (param) { const [kind, id] = param.split('/'); if (getTask({ kind, id })) ctx = { kind, id }; }
  const changed = ctxKey(ctx) !== ctxKey(ED.ctx);
  ED.ctx = ctx;
  const t = getTask(ctx);
  const opts = Object.entries(EX).map(([k, v]) => '<option value="' + k + '">' + esc(v.name) + '</option>').join('');
  $('#view').innerHTML = `
  <div class="ed-bar">
    <button class="btn primary" id="runBtn">▶ تشغيل</button>
    <button class="btn" id="resetBtn">↺ إعادة ضبط</button>
    <select id="exSel" aria-label="أمثلة جاهزة"><option value="">📂 أمثلة جاهزة قابلة للتعديل...</option>${opts}</select>
    <button class="btn" id="fmtBtn" title="يضبط المسافات البادئة">✨ ترتيب</button>
    <span class="muted" id="liveNote">تحديث تلقائي أثناء الكتابة</span>
  </div>
  ${t ? `<div class="card task-panel"><div class="row" style="justify-content:space-between"><b>🎯 ${ctx.kind === 'lesson' ? 'تمرين الدرس' : 'مشروع'}: ${esc(t.title)}</b><span class="chip" id="taskScore"></span></div><p>${esc(t.desc)}</p><ul class="checklist" id="taskChecks"></ul><div class="row"><button class="btn ok" id="submitTask" disabled>✔ سلّم وأكمل</button><button class="btn" id="hintBtn">💡 تلميح</button><a class="btn" href="#${ctx.kind === 'lesson' ? 'lesson/' + ctx.id : 'project/' + ctx.id}">↩ العودة ${ctx.kind === 'lesson' ? 'للدرس' : 'للمشروع'}</a></div></div>` : ''}
  <div class="ed-tabs" id="edTabs"><button class="btn on" data-tab="html">HTML</button><button class="btn" data-tab="css">CSS</button><button class="btn" data-tab="js">JS</button></div>
  <div class="editor-grid" id="edGrid">${paneHTML('html', 'HTML')}${paneHTML('css', 'CSS')}${paneHTML('js', 'JavaScript')}</div>
  <div id="issuesBox"></div>
  <div class="preview-wrap" style="margin-top:12px">
    <div class="preview-head"><b>👁 المعاينة المباشرة (Live Preview)</b><span>معزولة داخل iframe آمن</span></div>
    <iframe id="previewFrame" title="معاينة" sandbox="allow-scripts allow-modals"></iframe>
    <div class="console" id="consoleBox"></div>
  </div>
  <div id="errHelp"></div>`;
  if (changed || !S.code) {
    if (ctx) { S.tcode = S.tcode || {}; const saved = S.tcode[ctxKey(ctx)]; S.code = saved ? saved : Object.assign({}, t.starter); }
  }
  ['html', 'css', 'js'].forEach(k => {
    const ta = $('textarea[data-ed="' + k + '"]'); ta.value = S.code[k] || ''; syncPane(k);
    ta.addEventListener('input', () => { setCode(k, ta.value); syncPane(k); clearTimeout(ED.timer); ED.timer = setTimeout(() => runPreview(false), 700); });
    ta.addEventListener('scroll', () => { const p = ta.previousElementSibling; p.scrollTop = ta.scrollTop; p.scrollLeft = ta.scrollLeft; });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runPreview(true); }
    });
  });
  $$('[data-clear]').forEach(b => b.onclick = () => { const k = b.dataset.clear; $('textarea[data-ed="' + k + '"]').value = ''; setCode(k, ''); syncPane(k); runPreview(false); });
  $('#runBtn').onclick = () => runPreview(true);
  $('#resetBtn').onclick = () => {
    if (!confirm('هل تريد إعادة الكود إلى نقطة البداية؟')) return;
    loadBuffers(ctx ? t.starter : EX.blank); setCode('html', S.code.html); runPreview(false);
  };
  $('#fmtBtn').onclick = () => { ['html', 'css', 'js'].forEach(k => { const ta = $('textarea[data-ed="' + k + '"]'); ta.value = tidy(ta.value, k); setCode(k, ta.value); syncPane(k); }); runPreview(false); toast('تم ترتيب المسافات'); };
  $('#exSel').onchange = e => {
    const v = e.target.value; if (!v) return;
    if (ctx && !confirm('تحميل مثال سيخرجك من التمرين الحالي (عملك محفوظ). متابعة؟')) { e.target.value = ''; return; }
    ED.ctx = null; loadBuffers(EX[v]); save();
    history.replaceState(null, '', '#editor'); route(true);
  };
  $$('#edTabs button').forEach(b => b.onclick = () => selectTab(b.dataset.tab));
  selectTab('html', true);
  if (t) {
    $('#hintBtn').onclick = () => { openTutor(); tutorSay('hint'); };
    $('#submitTask').onclick = () => submitTask(ctx);
  }
  runPreview(false);
}
function selectTab(k, init) {
  if (window.innerWidth > 1000) { $$('.ed-pane').forEach(p => p.classList.remove('hide')); return; }
  $$('#edTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === k));
  $$('.ed-pane').forEach(p => p.classList.toggle('hide', p.dataset.pane !== k));
}
window.addEventListener('resize', () => { if ($('#edTabs')) selectTab(($('#edTabs .on') || {}).dataset ? $('#edTabs .on').dataset.tab : 'html'); });
function tidy(code, lang) { // ترتيب مبسط للمسافات
  if (lang === 'js' || lang === 'css') {
    let d = 0; return code.split('\n').map(l => { const t = l.trim(); if (!t) return ''; const cl = (t.match(/^[}\])]/) ? 1 : 0); d = Math.max(0, d - cl); const out = '  '.repeat(d) + t; d += (t.match(/[{\[(]/g) || []).length - (t.match(/[}\])]/g) || []).length + cl; d = Math.max(0, d); return out; }).join('\n');
  }
  let d = 0; return code.split('\n').map(l => {
    const t = l.trim(); if (!t) return '';
    const closeFirst = /^<\//.test(t) ? 1 : 0; d = Math.max(0, d - closeFirst);
    const out = '  '.repeat(d) + t;
    const opens = (t.match(/<([a-zA-Z][\w-]*)(?![^>]*\/>)[^>]*>/g) || []).filter(x => !VOID.has(x.match(/<([a-zA-Z][\w-]*)/)[1].toLowerCase())).length;
    const closes = (t.match(/<\/[a-zA-Z]/g) || []).length;
    d = Math.max(0, d + opens - closes + closeFirst); return out;
  }).join('\n');
}
function submitTask(ctx) {
  const t = getTask(ctx); const res = evalChecks(t.checks, S.code);
  const n = res.filter(r => r.ok).length, ok = n === res.length;
  if (ctx.kind === 'lesson') {
    S.task = S.task || {};
    if (ok && !S.task[ctx.id]) { S.task[ctx.id] = true; save(); addXP(40, 'تمرين الدرس'); }
    toast(ok ? '✅ ممتاز! أنجزت تمرين الدرس. اختبر نفسك الآن.' : 'لم تكتمل المعايير بعد');
    if (ok) { tryCompleteLesson(ctx.id); }
  } else {
    const pr = S.projects[ctx.id] || { best: 0, done: false };
    const pct = Math.round(n / res.length * 100); pr.best = Math.max(pr.best, pct);
    if (ok && !pr.done) { pr.done = true; S.projects[ctx.id] = pr; save(); addXP(t.xp, 'مشروع: ' + t.title); } else { S.projects[ctx.id] = pr; save(); }
    toast(ok ? '🚀 مشروع منجز بتقدير ' + pct + '%' : 'تقييم المشروع: ' + pct + '%');
  }
  renderTaskChecks();
}

/* ---------- إكمال الدرس وفتح التالي ---------- */
const lessonIdx = id => LESSONS.findIndex(l => l.id === id);
const isUnlocked = id => { const i = lessonIdx(id); return i === 0 || !!S.done[LESSONS[i - 1].id]; };
function tryCompleteLesson(id) {
  if (S.done[id]) return true;
  S.task = S.task || {};
  const q = S.quiz[id];
  if (S.task[id] && q && q.best >= 70) {
    const score = Math.round((q.best * 0.6) + 40);
    S.done[id] = { score, at: todayKey() }; dayData().lessons++; touchStreak(); S.last.lesson = id; save();
    addXP(60, 'إكمال الدرس'); checkDaily(); checkBadges();
    toast('🎓 أكملت الدرس! تم فتح الدرس التالي');
    return true;
  }
  return false;
}

/* ---------- 5) المدرس الذكي (يعمل داخل المتصفح بدون إنترنت) ---------- */
const norm = s => String(s).toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[؟?!.,،]/g, ' ');
const KB = [
  { k: ['html', 'ايش', 'ما هي'], q: 'ما هو HTML', a: 'HTML لغة وسوم تحدد <b>هيكل</b> الصفحة: العناوين والفقرات والصور والروابط والأزرار. هي ليست لغة برمجة بل لغة وصف. (الدرس 3)' },
  { k: ['css', 'تنسيق', 'تصميم'], q: 'ما هو CSS', a: 'CSS لغة تنسيق تتحكم في <b>شكل</b> الصفحة: الألوان والخطوط والمسافات والتخطيط. قاعدتها: محدد { خاصية: قيمة; } (الدرس 8)' },
  { k: ['javascript', 'جافاسكربت', 'جافا سكريبت', 'js'], q: 'ما هو JavaScript', a: 'JavaScript لغة برمجة تضيف <b>التفاعل</b> للصفحة: تستجيب للضغط والكتابة، وتغيّر المحتوى، وتحفظ البيانات. (الدروس 12-15)' },
  { k: ['فرق', 'class', 'id', 'كلاس', 'اي دي'], q: 'الفرق بين class و id', a: '<b>id</b> اسم فريد لعنصر واحد في الصفحة (يُستهدف بـ #name). <b>class</b> اسم لمجموعة عناصر يمكن تكراره (يُستهدف بـ .name). (الدرسان 4 و 8)' },
  { k: ['margin', 'padding', 'مارجن', 'باديج', 'هامش'], q: 'margin و padding', a: '<b>padding</b> مسافة <b>داخل</b> العنصر بين المحتوى والحد، و<b>margin</b> مسافة <b>خارج</b> العنصر تفصله عن غيره. (الدرس 9)' },
  { k: ['flex', 'فليكس', 'توسيط', 'منتصف'], q: 'Flexbox والتوسيط', a: 'لتوسيط عنصر داخل حاوية: <pre class="codebox">.box {\n  display: flex;\n  justify-content: center; /* أفقيًا */\n  align-items: center;     /* رأسيًا */\n}</pre> (الدرس 10)' },
  { k: ['grid', 'جريد', 'شبكه'], q: 'Grid', a: 'Grid لتخطيط الصفوف والأعمدة معًا: <pre class="codebox">.g { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }</pre> (الدرس 11)' },
  { k: ['متجاوب', 'responsive', 'media', 'ميديا', 'موبايل', 'هاتف'], q: 'التصميم المتجاوب', a: 'استخدم وسم viewport وقواعد <code>@media (max-width: 600px) { ... }</code> مع وحدات مرنة مثل % و fr و rem. (الدرس 11)' },
  { k: ['let', 'const', 'var', 'متغير'], q: 'let و const', a: '<b>const</b> لمتغير لا تتغير قيمته (ابدأ به دائمًا)، و<b>let</b> لمتغير ستغيّر قيمته، و<b>var</b> قديم يُتجنب. (الدرس 12)' },
  { k: ['===', 'مقارنه', 'يساوي', '=='], q: '=== و ==', a: 'الإشارة <code>=</code> للإسناد (وضع قيمة). و<code>===</code> للمقارنة الصارمة (القيمة والنوع) وهي الأفضل. و<code>==</code> يحوّل الأنواع فيعطي مفاجآت. (الدرس 13)' },
  { k: ['دال', 'function', 'فنكشن'], q: 'الدوال', a: 'الدالة مجموعة أوامر لها اسم: <pre class="codebox">function add(a, b) {\n  return a + b;\n}\nconsole.log(add(2, 3)); // 5</pre> (الدرس 14)' },
  { k: ['مصفوفه', 'array', 'اراي'], q: 'المصفوفات', a: 'المصفوفة قائمة مرتبة تبدأ فهارسها من 0: <code>const a = [10, 20]; a[0]</code> تعطي 10. أوامر مفيدة: push, pop, length, forEach. (الدرس 14)' },
  { k: ['كائن', 'object', 'اوبجكت'], q: 'الكائنات', a: 'الكائن أزواج مفتاح: قيمة: <code>const u = { name: "علي", age: 20 }; u.name</code>. (الدرس 14)' },
  { k: ['dom', 'دوم'], q: 'DOM', a: 'DOM هو تمثيل المتصفح للصفحة كشجرة عناصر تستطيع JavaScript البحث فيها وتعديلها. (الدرس 15)' },
  { k: ['حدث', 'event', 'addeventlistener', 'click', 'ايفنت'], q: 'الأحداث', a: 'نستمع لحدث بـ <code>element.addEventListener("click", () => { ... })</code>. أشهر الأحداث: click, input, submit, mouseover, keydown. (الدرس 15)' },
  { k: ['localstorage', 'تخزين', 'حفظ'], q: 'localStorage', a: 'يحفظ نصوصًا في المتصفح: <code>localStorage.setItem("k", v)</code> و <code>localStorage.getItem("k")</code>. للمصفوفات والكائنات استخدم JSON.stringify و JSON.parse. (الدرس 16)' },
  { k: ['null', 'undefined', 'cannot read', 'خطا', 'لا يعمل', 'مش شغال'], q: 'الخطأ الأشهر: عنصر غير موجود', a: 'الرسالة <code>Cannot read properties of null</code> تعني أن querySelector/getElementById لم يجد العنصر. تأكد أن id مطابق تمامًا في HTML وJavaScript، وأن السكربت يعمل بعد ظهور العنصر.' },
  { k: ['وسم', 'tag', 'element', 'عنصر'], q: 'الوسم والعنصر', a: 'الوسم هو <code>&lt;p&gt;</code>. والعنصر = وسم الفتح + المحتوى + وسم الإغلاق. (الدرس 3)' },
  { k: ['alt', 'صوره'], q: 'alt للصور', a: 'alt نص بديل يصف الصورة: يقرؤه قارئ الشاشة ويظهر لو فشل تحميل الصورة. (الدرس 5)' },
  { k: ['سكربت', 'script', 'اربط', 'ربط', 'link'], q: 'ربط الملفات', a: 'في head: <code>&lt;link rel="stylesheet" href="index.css"&gt;</code> وقبل </body>: <code>&lt;script src="index.js"&gt;&lt;/script&gt;</code>. (الدرس 17)' },
  { k: ['loop', 'حلقه', 'تكرار', 'for', 'while'], q: 'الحلقات', a: '<code>for (let i = 0; i &lt; 5; i++) { ... }</code> تكرر 5 مرات. while تكرر ما دام الشرط صحيحًا. (الدرس 13)' },
  { k: ['شرط', 'if', 'else'], q: 'الشروط', a: '<code>if (cond) { ... } else { ... }</code> تنفذ الأول إذا تحقق الشرط وإلا الثاني. (الدرس 13)' },
  { k: ['console', 'كونسول', 'طباعه'], q: 'console.log', a: '<code>console.log(x)</code> تطبع قيمة في نافذة Console لتفهم ما يحدث في برنامجك. هي أهم أدوات إصلاح الأخطاء. (الدرس 17)' },
  { k: ['hover', 'هوفر'], q: 'hover', a: '<code>a:hover { ... }</code> تنسيق يظهر عندما يمر المؤشر فوق العنصر (من الحالات الخاصة pseudo-classes).' },
  { k: ['لون', 'colors', 'hex', 'rgb'], q: 'الألوان', a: 'يمكن كتابة اللون: اسم <code>red</code>، أو Hex <code>#ff0000</code>، أو <code>rgb(255,0,0)</code>، أو <code>hsl(0,100%,50%)</code>. (الدرس 8)' },
  { k: ['من اين ابدا', 'ابدا', 'نصيحه', 'تعلم'], q: 'من أين أبدأ', a: 'ابدأ بالدرس الأول من خريطة الرحلة، واكتب تمرينك بنفسك بدون نسخ، واختبر نفسك، ثم انتقل للتالي. التكرار اليومي القليل أفضل من يوم طويل ثم انقطاع.' }
];
const LINE_RULES = [
  [/^<!doctype/i, 'يخبر المتصفح أن الصفحة بصيغة HTML5.'],
  [/^<html/i, 'العنصر الجذر الذي يحتوي كل الصفحة، وlang يحدد لغتها وdir اتجاه الكتابة.'],
  [/^<head/i, 'بداية رأس الصفحة: معلومات غير ظاهرة مثل العنوان والترميز وروابط الملفات.'],
  [/^<meta[^>]*charset/i, 'يحدد ترميز الحروف UTF-8 لتظهر العربية صحيحة.'],
  [/^<meta[^>]*viewport/i, 'يجعل الصفحة تتكيف مع عرض شاشة الهاتف (للتصميم المتجاوب).'],
  [/^<title/i, 'عنوان الصفحة الذي يظهر في تبويب المتصفح.'],
  [/^<link[^>]*stylesheet/i, 'يربط ملف CSS بالصفحة.'],
  [/^<script[^>]*src/i, 'يربط ملف JavaScript بالصفحة.'],
  [/^<script/i, 'يبدأ كود JavaScript داخل الصفحة.'],
  [/^<style/i, 'يبدأ كود CSS داخل الصفحة.'],
  [/^<body/i, 'بداية جسم الصفحة: كل ما يراه الزائر.'],
  [/^<h[1-6]/i, 'عنوان. h1 الأهم وh6 الأقل أهمية.'],
  [/^<p[\s>]/i, 'فقرة نصية.'],
  [/^<a[\s]/i, 'رابط. وجهته في الخاصية href.'],
  [/^<img/i, 'صورة: src مصدرها وalt وصفها النصي.'],
  [/^<button/i, 'زر يمكن الضغط عليه وربطه بحدث بـ JavaScript.'],
  [/^<input/i, 'حقل إدخال، ونوعه في type.'],
  [/^<form/i, 'نموذج يجمع حقول الإدخال.'],
  [/^<label/i, 'نص يصف حقل إدخال، ويرتبط به بـ for.'],
  [/^<(ul|ol)[\s>]/i, 'قائمة (ul نقطية، ol مرقمة).'],
  [/^<li/i, 'عنصر داخل قائمة.'],
  [/^<table/i, 'جدول بيانات.'],
  [/^<tr/i, 'صف في الجدول.'],
  [/^<(td|th)/i, 'خلية في الجدول (th خلية عنوان).'],
  [/^<div/i, 'صندوق عام لتجميع العناصر وتنسيقها.'],
  [/^<(nav|header|footer|main|section)/i, 'عنصر دلالي يوضح معنى الجزء من الصفحة.'],
  [/^<\//, 'وسم إغلاق ينهي العنصر الذي فُتح سابقًا.'],
  [/^[^{}]*\{\s*$/, 'بداية قاعدة CSS أو كتلة كود: الجزء قبل القوس هو المحدد (من نريد تنسيقه) أو رأس التعليمة.'],
  [/^\}/, 'نهاية كتلة الكود.'],
  [/^@media/, 'شرط على حجم الشاشة: ما بداخله لا يُطبق إلا إذا تحقق الشرط.'],
  [/^\s*color\s*:/, 'لون النص.'], [/^\s*background(-color)?\s*:/, 'لون أو تدرج الخلفية.'],
  [/^\s*font-size\s*:/, 'حجم الخط.'], [/^\s*font-family\s*:/, 'نوع الخط (قائمة أولويات).'],
  [/^\s*padding\s*:/, 'مسافة داخلية بين المحتوى والحد.'], [/^\s*margin\s*:/, 'مسافة خارجية حول العنصر.'],
  [/^\s*border(-radius)?\s*:/, 'الحد حول العنصر أو تدوير حوافه.'],
  [/^\s*display\s*:\s*flex/, 'يجعل العنصر حاوية Flexbox لترتيب أبنائه.'], [/^\s*display\s*:\s*grid/, 'يجعل العنصر حاوية Grid (صفوف وأعمدة).'],
  [/^\s*justify-content\s*:/, 'توزيع العناصر على المحور الرئيسي في flex.'], [/^\s*align-items\s*:/, 'محاذاة العناصر على المحور المتقاطع.'],
  [/^\s*gap\s*:/, 'مسافة بين العناصر داخل flex أو grid.'], [/^\s*width\s*:/, 'العرض.'], [/^\s*height\s*:/, 'الارتفاع.'],
  [/^\s*grid-template-columns/, 'تعريف أعمدة الشبكة.'], [/^\s*text-align\s*:/, 'محاذاة النص.'], [/^\s*transition\s*:/, 'انتقال ناعم بين حالتين.'],
  [/^\s*box-sizing/, 'طريقة حساب الحجم (border-box تشمل padding و border).'],
  [/^\s*(const)\s+\w+\s*=\s*document\.(getElementById|querySelector)/, 'تخزين عنصر من الصفحة في متغير ثابت لنستعمله.'],
  [/^\s*const\s+\w+\s*=/, 'تعريف متغير ثابت لا تتغير قيمته.'], [/^\s*let\s+\w+/, 'تعريف متغير يمكن تغيير قيمته.'], [/^\s*var\s+\w+/, 'تعريف متغير بالطريقة القديمة (الأفضل let أو const).'],
  [/^\s*function\s+\w+/, 'تعريف دالة: مجموعة أوامر لها اسم.'],
  [/addEventListener/, 'الاستماع لحدث على عنصر وتنفيذ دالة عند وقوعه.'],
  [/^\s*if\s*\(/, 'شرط: ينفذ ما بعده إذا كان صحيحًا.'], [/^\s*\}?\s*else/, 'ما ينفذ إذا لم يتحقق الشرط السابق.'],
  [/^\s*for\s*\(/, 'حلقة تكرار.'], [/^\s*while\s*\(/, 'حلقة تتكرر ما دام الشرط صحيحًا.'],
  [/^\s*return\b/, 'إعادة قيمة من الدالة وإنهاؤها.'], [/console\.log/, 'طباعة في نافذة Console.'],
  [/textContent/, 'قراءة أو تغيير النص داخل عنصر.'], [/innerHTML/, 'قراءة أو تغيير كود HTML داخل عنصر.'],
  [/classList\.(add|remove|toggle)/, 'إضافة أو حذف أو تبديل صنف (class) على عنصر.'], [/\.style\./, 'تغيير تنسيق عنصر مباشرة.'],
  [/localStorage/, 'التخزين الدائم في المتصفح.'], [/createElement/, 'إنشاء عنصر HTML جديد.'], [/appendChild/, 'إضافة عنصر داخل عنصر آخر.'],
  [/forEach/, 'تنفيذ دالة لكل عنصر في مصفوفة.'], [/\.push\(/, 'إضافة عنصر لنهاية مصفوفة.'], [/\.value\b/, 'قراءة القيمة المكتوبة في حقل إدخال.'],
  [/^\s*\/\//, 'تعليق: يتجاهله الحاسوب ويقرؤه الإنسان.'], [/^\s*\/\*/, 'تعليق CSS/JS.'], [/^\s*<!--/, 'تعليق HTML.']
];
function explainLine(line) {
  const t = line.trim(); if (!t) return null;
  for (const [re, txt] of LINE_RULES) if (re.test(t)) return txt;
  if (/^\s*[\w-]+\s*:\s*[^;]+;?$/.test(t)) return 'خاصية CSS: الاسم قبل النقطتين والقيمة بعدهما.';
  if (/=/.test(t)) return 'إسناد قيمة أو عملية. الجهة اليسرى هي المتغير أو الخاصية والجهة اليمنى القيمة.';
  return 'سطر يكمل ما قبله. اقرأه مع السطر السابق.';
}
const TUTOR = { open: false, hintLevel: {}, exIdx: 0 };
function tutorMsg(who, html) {
  const box = $('#tutorMsgs'); const d = document.createElement('div'); d.className = 'msg ' + who; d.innerHTML = html;
  box.appendChild(d); box.scrollTop = box.scrollHeight;
}
function openTutor() {
  const t = $('#tutor'); t.hidden = false; TUTOR.open = true;
  if (!$('#tutorMsgs').children.length) {
    tutorMsg('bot', 'أهلًا! أنا مدرسك الخاص 👋<br>أجيب عن أسئلتك، أشرح أي سطر، أبحث عن أخطاء كودك، وأعطيك تلميحات خطوة بخطوة بدل الحل الجاهز.<br>جرّب الأزرار بالأسفل أو اكتب سؤالك.');
  }
  renderQuick();
}
function renderQuick() {
  const items = [['check', '🔍 افحص كودي'], ['explain', '📖 اشرح كودي'], ['hint', '💡 تلميح'], ['exercise', '🎯 تدريب جديد'], ['project', '📊 قيّم مشروعي']];
  $('#tutorQuick').innerHTML = items.map(([k, t]) => '<button class="btn sm" data-q="' + k + '">' + t + '</button>').join('');
  $$('#tutorQuick button').forEach(b => b.onclick = () => { tutorMsg('me', b.textContent); tutorSay(b.dataset.q); });
}
function codeInUse() { return S.code; }
function currentTaskCtx() {
  if (ED.ctx && location.hash.startsWith('#editor')) return ED.ctx;
  const m = location.hash.match(/^#(lesson|project)\/(\w+)/); return m ? { kind: m[1], id: m[2] } : null;
}
function tutorSay(kind, text) {
  dayData().asks++; S.stats.asks++; save(); checkDaily(); checkBadges();
  const c = codeInUse();
  if (kind === 'check') {
    if (!(c.html || c.css || c.js).trim()) return tutorMsg('bot', 'المحرر فارغ. اكتب بعض الكود في المحرر ثم اطلب الفحص.');
    const issues = lintAll(c); const rt = ED.errors || [];
    if (!issues.length && !rt.length) return tutorMsg('bot', '✅ لم أجد أخطاء كتابة واضحة. لو كان الناتج مختلفًا عما تريد، فالمشكلة غالبًا في المنطق: اطبع القيم بـ console.log وتتبعها.');
    let out = '<b>وجدت ' + (issues.length + rt.length) + ' ملاحظة:</b><ol>';
    issues.forEach(i => { out += '<li><b>' + i.lang + (i.line ? ' (سطر ' + i.line + ')' : '') + ':</b> ' + esc(i.msg) + '</li>'; });
    rt.filter(r => !issues.some(i => i.lang === 'JS' && r.type === 'syntax')).forEach(r => { out += '<li><b>JS' + (r.line ? ' (سطر ' + r.line + ')' : '') + ':</b> ' + esc(r.msg) + '<br>' + esc(jsErrorHelp(r.msg)) + '</li>'; });
    out += '</ol>ابدأ بأول ملاحظة، أصلحها، ثم شغّل الكود وأعد الفحص.'; return tutorMsg('bot', out);
  }
  if (kind === 'explain') {
    const lang = ['html', 'css', 'js'].find(k => (c[k] || '').trim() && (k === (text || '') || true)) || null;
    const parts = [];
    ['html', 'css', 'js'].forEach(k => {
      const lines = (c[k] || '').split('\n').filter(l => l.trim()).slice(0, 14);
      if (lines.length) parts.push('<b>' + k.toUpperCase() + '</b>' + lines.map(l => '<div class="line-exp" style="grid-template-columns:1fr"><div class="codebox">' + hl(l.trim(), k) + '</div><div class="t">' + esc(explainLine(l)) + '</div></div>').join(''));
    });
    return tutorMsg('bot', parts.length ? parts.join('<hr style="border-color:var(--line)">') + '<div class="muted">شرحت أول 14 سطرًا من كل لغة. للشرح الأعمق افتح الدرس المناسب.</div>' : 'المحرر فارغ. اكتب كودًا أو الصقه هنا في الرسالة.');
  }
  if (kind === 'hint') {
    const ctx = currentTaskCtx(); const t = ctx && (ctx.kind === 'lesson' ? LESSONS.find(l => l.id === ctx.id).task : null);
    if (ctx && ctx.kind === 'lesson' && t) {
      const key = ctxKey(ctx); const lvl = TUTOR.hintLevel[key] || 0;
      const res = evalChecks(t.checks, S.code); const next = res.find(r => !r.ok);
      if (!next) return tutorMsg('bot', '🎉 كل معايير التمرين متحققة! اضغط «سلّم وأكمل» من المحرر.');
      if (lvl < t.hints.length) { TUTOR.hintLevel[key] = lvl + 1; return tutorMsg('bot', '💡 <b>تلميح ' + (lvl + 1) + ' من ' + t.hints.length + '</b> (المعيار الناقص: «' + esc(next.label) + '»)<br>' + esc(t.hints[lvl]).replace(/&lt;/g, '&lt;')); }
      return tutorMsg('bot', 'استخدمت كل التلميحات. المعيار الناقص: «' + esc(next.label) + '». اقرأ الدرس وانظر لمثاله مرة ثانية ثم جرّب بنفسك. الحل الجاهز لا يعلمك، لكن عندما تحاول وتعلق اسألني عن سطر محدد.');
    }
    if (ctx && ctx.kind === 'project') {
      const p = PROJECTS.find(x => x.id === ctx.id); const res = evalChecks(p.criteria, S.code); const next = res.find(r => !r.ok);
      return tutorMsg('bot', next ? '💡 المعيار التالي: «' + esc(next.label) + '». فكّر: أي وسم أو خاصية أو أمر يحققه؟ جرّب وشغّل الكود.' : '🎉 كل معايير المشروع متحققة! سلّمه من المحرر.');
    }
    return tutorMsg('bot', 'افتح درسًا أو مشروعًا ثم اطلب التلميح وسأساعدك في الخطوة التي تعلق فيها.');
  }
  if (kind === 'exercise') return tutorMsg('bot', makeExercise());
  if (kind === 'project') {
    const ctx = currentTaskCtx(); const p = ctx && ctx.kind === 'project' ? PROJECTS.find(x => x.id === ctx.id) : null;
    if (!p) return tutorMsg('bot', 'افتح أحد المشاريع في المحرر أولًا ثم اطلب التقييم.');
    const res = evalChecks(p.criteria, S.code); const n = res.filter(r => r.ok).length; const pct = Math.round(n / res.length * 100);
    const qual = lintAll(S.code).length;
    return tutorMsg('bot', '<b>تقييم «' + esc(p.title) + '»: ' + pct + '%</b><ul>' + res.map(r => '<li>' + (r.ok ? '✅ ' : '❌ ') + esc(r.label) + '</li>').join('') + '</ul>' + (qual ? '⚠️ عندك ' + qual + ' ملاحظة كتابة (اضغط «افحص كودي»).<br>' : '👏 كودك خالٍ من أخطاء الكتابة الظاهرة.<br>') + (pct === 100 ? 'ممتاز! سلّم المشروع.' : 'ركّز على المعايير الناقصة ثم أعد التقييم.'));
  }
  if (kind === 'ask') return answer(text);
}
function makeExercise() {
  const lvl = Math.min(2, Math.floor(doneCount() / 6));
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const colors = ['tomato', 'teal', 'gold', 'purple', 'seagreen', 'navy'];
  const nouns = ['بطاقة', 'زر', 'عنوان', 'صندوق', 'قائمة'];
  const pool = [
    ['HTML/CSS', 'اكتب ' + rnd(nouns) + ' بخلفية ' + rnd(colors) + ' ونص بلون مختلف وحواف مدورة 12px وpadding 16px.'],
    ['HTML/CSS', 'اصنع قائمة من 4 عناصر وغيّر لون العنصر عند مرور الفأرة (li:hover).'],
    ['HTML/CSS', 'اكتب نموذجًا بحقلين label مرتبطين، وزر بلون ' + rnd(colors) + '.'],
    ['CSS/JS', 'اصنع زرًا يبدل لون خلفية الصفحة بين ' + rnd(colors) + ' و' + rnd(colors) + ' عند كل ضغطة.'],
    ['JS', 'اكتب دالة تأخذ رقمين وتعيد الأكبر، واعرض النتيجة في فقرة.'],
    ['JS', 'اصنع عدادًا يزيد 2 في كل ضغطة وينبه بلون أحمر عندما يتجاوز 10.'],
    ['JS/DOM', 'اطلب من المستخدم كتابة اسمه في حقل، واعرض تحية مناسبة للصباح أو المساء حسب new Date().getHours().'],
    ['JS/DOM', 'اعرض أرقام الجدول ' + (2 + Math.floor(Math.random() * 8)) + ' من 1 إلى 10 في قائمة باستخدام حلقة for.'],
    ['مشروع مصغّر', 'ابنِ قائمة مفضلات: إدخال عنصر، زر حذف لكل عنصر، وحفظ القائمة في localStorage.'],
    ['مشروع مصغّر', 'ابنِ لعبة تخمين رقم من 1 إلى 20: المستخدم يكتب تخمينه فتقول له «أكبر» أو «أصغر» أو «صح».']
  ];
  const pick = pool.filter((_, i) => lvl === 0 ? i < 4 : lvl === 1 ? i >= 3 && i < 8 : i >= 5)[Math.floor(Math.random() * 4)] || pool[0];
  return '<b>🎯 تدريب (' + pick[0] + ') — مستواك ' + ['مبتدئ', 'متوسط', 'متقدم'][lvl] + '</b><br>' + esc(pick[1]) + '<br><span class="muted">افتح المحرر الحر واكتبه بنفسك، ثم اطلب «افحص كودي». لا تنسخ.</span> <a href="#editor">افتح المحرر</a>';
}
function answer(q) {
  const raw = (q || '').trim(); if (!raw) return;
  const looksCode = /[<>{};=]/.test(raw) && raw.length > 8;
  if (looksCode) {
    const lines = raw.split(/\n|;(?=\s)/).filter(l => l.trim()).slice(0, 12);
    return tutorMsg('bot', '<b>شرح الكود سطرًا سطرًا:</b>' + lines.map(l => '<div class="line-exp" style="grid-template-columns:1fr"><div class="codebox">' + esc(l.trim()) + '</div><div class="t">' + esc(explainLine(l)) + '</div></div>').join(''));
  }
  const n = norm(raw);
  if (/اشرح كودي|شرح كودي|اشرح الكود/.test(n)) return tutorSay('explain');
  if (/افحص|اخطاء كودي|فين الخطا|اين الخطا|مكان الخطا/.test(n)) return tutorSay('check');
  if (/تلميح|ساعدني|لمح/.test(n)) return tutorSay('hint');
  if (/تدريب|تمرين اضافي|تمارين/.test(n)) return tutorSay('exercise');
  if (/قيم مشروعي|تقييم/.test(n)) return tutorSay('project');
  let best = null, bs = 0;
  KB.forEach(e => { let s = 0; e.k.forEach(k => { if (n.includes(norm(k))) s += norm(k).length > 3 ? 2 : 1; }); if (s > bs) { bs = s; best = e; } });
  if (best && bs >= 1) return tutorMsg('bot', '<b>' + esc(best.q) + '</b><br>' + best.a);
  const lm = LESSONS.find(l => n.split(/\s+/).some(w => w.length > 3 && norm(l.title).includes(w)));
  if (lm) return tutorMsg('bot', 'لم أجد جوابًا مباشرًا، لكن الدرس «' + esc(lm.title) + '» قد يفيدك: <a href="#lesson/' + lm.id + '">افتح الدرس</a>');
  tutorMsg('bot', 'لم أفهم سؤالك تمامًا 🤔. جرّب سؤالًا محددًا مثل: «ما الفرق بين margin و padding؟» أو «كيف أوسّط عنصرًا؟» أو الصق سطر كود لأشرحه، أو استعمل أزرار الفحص والتلميح.');
}

/* ---------- 6) الصفحات (Views) ---------- */
const view = html => { $('#view').innerHTML = html; };
const pctOverall = () => Math.round((doneCount() + projDone()) / (LESSONS.length + PROJECTS.length) * 100);
const langName = { html: 'HTML', css: 'CSS', js: 'JavaScript' };
function langLevel(p) { return p >= 100 ? 'محترف' : p >= 60 ? 'متقدم' : p >= 25 ? 'متوسط' : p > 0 ? 'مبتدئ' : 'لم تبدأ'; }
const tagsHTML = tags => tags.map(t => '<span class="tag ' + t + '">' + ({ html: 'HTML', css: 'CSS', js: 'JS' })[t] + '</span>').join('');
const nextLesson = () => LESSONS.find(l => !S.done[l.id]);

function viewDashboard() {
  const nl = nextLesson(); const last = S.last.lesson && LESSONS.find(l => l.id === S.last.lesson);
  const resumeId = (last && !S.done[last.id]) ? last.id : (nl && nl.id);
  const quizzes = Object.entries(S.quiz);
  const avg = quizzes.length ? Math.round(quizzes.reduce((a, [, q]) => a + q.best, 0) / quizzes.length) : 0;
  const li = levelInfo();
  const dc = todaysChallenges(), dd = dayData();
  view(`
  <div class="hero"><h1>${S.xp || doneCount() ? 'أهلًا بعودتك! 👋' : 'أهلًا بك في أكاديمية إتقان الويب 🚀'}</h1>
    <p>${nl ? 'جاهز لتكمل رحلتك؟ التالي: <b>' + esc(nl.title) + '</b>' : '🎉 أكملت كل الدروس! تابع المشاريع.'}</p>
    <div class="row">${resumeId ? '<a class="btn primary" href="#lesson/' + resumeId + '">' + (doneCount() ? '▶ أكمل من حيث توقفت' : '▶ ابدأ الدرس الأول') + '</a>' : ''}<a class="btn" href="#map">🗺️ خريطة الرحلة</a><a class="btn" href="#editor">💻 المحرر الحر</a></div></div>
  <div class="grid g4">
    <div class="card stat"><b>${pctOverall()}%</b><span>التقدم الإجمالي</span><div class="bar" style="margin-top:8px"><span style="width:${pctOverall()}%"></span></div></div>
    <div class="card stat"><b>${S.xp}</b><span>نقاط الخبرة XP</span></div>
    <div class="card stat"><b>${li.n}</b><span>المستوى: ${li.name}</span><div class="bar" style="margin-top:8px"><span style="width:${li.into / li.need * 100}%"></span></div></div>
    <div class="card stat"><b>🔥 ${S.streak.count}</b><span>سلسلة أيام التعلم</span></div>
  </div>
  <h2 class="section-title">📈 مستواك في كل لغة</h2>
  <div class="card">${['html', 'css', 'js'].map(k => { const p = Math.round(langDone(k) / langTotal(k) * 100); return '<div class="lang-row"><b class="tag ' + k + '" style="text-align:center">' + langName[k] + '</b><div class="bar ' + k + '"><span style="width:' + p + '%"></span></div><span>' + langLevel(p) + ' · ' + p + '%</span></div>'; }).join('')}</div>
  <div class="grid g2" style="margin-top:16px">
    <div class="card"><h3>✅ الدروس (${doneCount()} / ${LESSONS.length})</h3>
      <p class="muted">المتبقية: ${LESSONS.length - doneCount()} درسًا</p>
      <div>${LESSONS.map((l, i) => '<a class="chip" title="' + esc(l.title) + '" style="display:inline-block;margin:2px;' + (S.done[l.id] ? 'background:var(--ok);color:#022' : '') + '" href="#lesson/' + l.id + '">' + (i + 1) + '</a>').join('')}</div>
      <p style="margin-top:10px">${last ? 'آخر درس وصلت إليه: <a href="#lesson/' + last.id + '">' + esc(last.title) + '</a>' : 'لم تبدأ أي درس بعد.'}</p></div>
    <div class="card"><h3>📝 نتائج الاختبارات</h3>
      ${quizzes.length ? '<p>المتوسط: <b>' + avg + '%</b></p>' + quizzes.slice(-6).map(([id, q]) => { const l = LESSONS.find(x => x.id === id); return '<div class="row" style="justify-content:space-between"><span>' + esc(l.title.slice(0, 34)) + '</span><b style="color:' + (q.best >= 70 ? 'var(--ok)' : 'var(--bad)') + '">' + q.best + '%</b></div>'; }).join('') : '<p class="muted">لم تخض اختبارًا بعد.</p>'}</div>
    <div class="card"><h3>🚀 المشاريع المنجزة (${projDone()} / ${PROJECTS.length})</h3>
      ${PROJECTS.map(p => '<div>' + (S.projects[p.id] && S.projects[p.id].done ? '✅' : '⬜') + ' <a href="#project/' + p.id + '">' + esc(p.title) + '</a></div>').join('')}</div>
    <div class="card"><h3>🎯 تحديات اليوم</h3>
      ${dc.map(c => '<div class="daily ' + (dd.claimed[c.id] ? 'done' : '') + '">' + (dd.claimed[c.id] ? '✅' : '⬜') + ' ' + esc(c.t) + ' <span class="chip">+20 XP</span></div>').join('')}</div>
  </div>
  <h2 class="section-title">🏆 الإنجازات والشارات (${Object.keys(S.badges).length} / ${BADGES.length})</h2>
  <div>${BADGES.map(b => '<span class="chip" style="margin:2px;display:inline-block;' + (S.badges[b.id] ? '' : 'opacity:.4') + '" title="' + esc(b.desc) + '">' + b.ic + ' ' + esc(b.name) + '</span>').join('')}</div>`);
}

function viewMap() {
  view('<h2 class="section-title">🗺️ خريطة رحلة التعلم</h2><p class="muted">اضغط على أي محطة مفتوحة. تُفتح المحطة التالية عندما تجتاز التمرين والاختبار (70% فأكثر).</p><div class="map">' +
    STAGES.map(st => {
      const ls = LESSONS.filter(l => l.stage === st.id); const first = !ls.every(l => S.done[l.id]) && ls.find(l => !S.done[l.id] && isUnlocked(l.id));
      const ps = PROJECTS.filter(p => { const l = LESSONS.find(x => x.id === p.needs); return l && l.stage === st.id; });
      return '<div class="map-stage card"><h3>' + st.icon + ' ' + st.name + ' <small class="muted">— ' + st.desc + '</small></h3><div class="map-nodes">' +
        ls.map(l => { const i = lessonIdx(l.id); const cls = S.done[l.id] ? 'done' : (first && first.id === l.id) ? 'cur' : isUnlocked(l.id) ? 'cur' : 'lock'; return '<a class="node ' + cls + '" href="#lesson/' + l.id + '"><div class="dot">' + (S.done[l.id] ? '✓' : i + 1) + '</div>' + esc(l.title.split(':')[0].slice(0, 26)) + '</a>'; }).join('') +
        ps.map(p => { const ok = !!S.done[p.needs]; const d = S.projects[p.id] && S.projects[p.id].done; return '<a class="node ' + (d ? 'done' : ok ? 'cur' : 'lock') + '" href="#project/' + p.id + '"><div class="dot">' + (d ? '✓' : '🚀') + '</div>' + esc(p.title) + '</a>'; }).join('') + '</div></div>';
    }).join('') + '</div>');
}

function viewLessons() {
  let h = '<h2 class="section-title">📚 كل الدروس</h2>';
  STAGES.forEach(st => {
    h += '<div class="stage-head">' + st.icon + ' ' + st.name + '</div>';
    LESSONS.filter(l => l.stage === st.id).forEach(l => {
      const i = lessonIdx(l.id), d = S.done[l.id], lock = !isUnlocked(l.id);
      h += '<a class="lesson-item ' + (d ? 'done' : '') + (lock ? ' locked' : '') + '" href="#lesson/' + l.id + '"><div class="lesson-num">' + (d ? '✓' : lock ? '🔒' : i + 1) + '</div><div style="flex:1"><b>' + esc(l.title) + '</b><div>' + tagsHTML(l.tags) + '</div></div><span class="muted">' + (d ? d.score + '/100' : lock ? 'مغلق' : 'متاح') + '</span></a>';
    });
  });
  view(h);
}

function viewLesson(id) {
  const l = LESSONS.find(x => x.id === id); if (!l) return view('<div class="card">الدرس غير موجود. <a href="#lessons">قائمة الدروس</a></div>');
  if (!isUnlocked(id)) return view('<div class="card"><h2>🔒 هذا الدرس مغلق</h2><p>أكمل الدرس السابق (التمرين + الاختبار 70% فأكثر) لتفتحه. لا ننتقل قبل التأكد من الفهم.</p><a class="btn primary" href="#lesson/' + LESSONS[lessonIdx(id) - 1].id + '">اذهب للدرس السابق</a></div>');
  S.last.lesson = id; save();
  const i = lessonIdx(id), prev = LESSONS[i - 1], next = LESSONS[i + 1];
  const done = S.done[id], taskOK = (S.task || {})[id], q = S.quiz[id];
  view(`<article class="lesson">
    <div class="row" style="justify-content:space-between"><span class="muted">الدرس ${i + 1} من ${LESSONS.length} · ${STAGES[l.stage].name}</span><span>${tagsHTML(l.tags)}</span></div>
    <h1>الدرس ${i + 1}: ${esc(l.title)}</h1>
    ${done ? '<div class="callout ok">✅ أكملت هذا الدرس بدرجة ' + done.score + '/100</div>' : ''}
    <section><h3>1) 🎯 هدف الدرس</h3><p>${esc(l.goal)}</p></section>
    <section><h3>2) 💡 شرح الفكرة من الصفر</h3>${l.idea}</section>
    <section><h3>3) 🔤 المصطلحات وطريقة نطقها <small>(English terms)</small></h3><table class="term-table"><tr><th>المصطلح</th><th>النطق</th><th>المعنى</th></tr>${l.terms.map(t => '<tr><td dir="ltr"><b>' + esc(t[0]) + '</b></td><td>' + esc(t[1]) + '</td><td>' + esc(t[2]) + '</td></tr>').join('')}</table></section>
    <section><h3>4) 🧩 المثال العملي <small>(HTML + CSS + JS معًا)</small></h3>
      <b class="tag html">HTML</b>${codeBlock(l.example.html, 'html')}<b class="tag css">CSS</b>${codeBlock(l.example.css, 'css')}<b class="tag js">JavaScript</b>${codeBlock(l.example.js, 'js')}
      <div class="row"><button class="btn primary" id="tryEx">▶ جرّبه وعدّله في المحرر</button></div><p class="muted">💬 ${esc(l.ex)}</p></section>
    <section><h3>5) 🔎 شرح الكود سطرًا سطرًا</h3>${l.lines.map(x => '<div class="line-exp"><div class="codebox">' + esc(x[0]) + '</div><div class="t">' + esc(x[1]) + '</div></div>').join('')}</section>
    <section><h3>6) ❓ لماذا استخدمنا هذا الكود؟</h3><p>${esc(l.why)}</p></section>
    <section><h3>7) 🧠 وظيفة كل كلمة ورمز</h3><table class="tbl"><tr><th>الكلمة / الرمز</th><th>وظيفتها</th></tr>${l.words.map(w => '<tr><td dir="ltr"><code>' + esc(w[0]) + '</code></td><td>' + esc(w[1]) + '</td></tr>').join('')}</table></section>
    <section><h3>8) 🔀 هل توجد بدائل؟ ولماذا اخترنا هذا الأسلوب؟</h3><p>${esc(l.alts)}</p></section>
    <section><h3>9) ⚠️ أخطاء المبتدئين الشائعة</h3><ul>${l.mistakes.map(m => '<li>' + m + '</li>').join('')}</ul></section>
    <section class="task-box"><h3>10) ✍️ تطبيق عملي تكتبه بنفسك ${taskOK ? '✅' : ''}</h3><p>${esc(l.task.desc)}</p><p class="muted">اكتب الكود بنفسك ولا تنسخ. المعايير تُفحص تلقائيًا، وإذا علقت اطلب تلميحًا من المدرس.</p>
      <a class="btn primary" href="#editor/lesson/${l.id}">💻 افتح التمرين في المحرر</a></section>
    <section><h3>11) 📝 اختبار قصير</h3><div id="quizBox"></div></section>
    <section><h3>📓 ملاحظاتي <small>(تحفظ تلقائيًا)</small></h3><textarea class="notes" id="notes" placeholder="اكتب ما فهمته بكلماتك...">${esc((S.notes || {})[id] || '')}</textarea></section>
    <div class="callout info">${done ? 'درس مكتمل.' : 'للانتقال للدرس التالي: <b>' + (taskOK ? '✅' : '⬜') + ' التمرين</b> و <b>' + (q && q.best >= 70 ? '✅' : '⬜') + ' الاختبار (70%+)</b>'}</div>
    <div class="lesson-nav">${prev ? '<a class="btn" href="#lesson/' + prev.id + '">→ الدرس السابق</a>' : '<span></span>'}${next ? '<a class="btn ' + (done ? 'primary' : '') + '" href="#lesson/' + next.id + '">الدرس التالي ←</a>' : ''}</div>
  </article>`);
  $('#tryEx').onclick = () => { ED.ctx = null; S.code = { html: l.example.html, css: l.example.css, js: l.example.js }; save(); location.hash = '#editor'; };
  $('#notes').oninput = e => { S.notes = S.notes || {}; S.notes[id] = e.target.value; save(); };
  mountQuiz($('#quizBox'), l);
}

/* ---------- الاختبارات ---------- */
function mountQuiz(box, l) {
  let h = '<form id="quizForm">';
  l.quiz.forEach((q, n) => {
    h += '<div class="quiz-q" data-n="' + n + '"><div class="qt">س' + (n + 1) + ': ' + esc(q.q) + '</div>';
    if (q.t === 'bug' || (q.t === 'fill' && q.code)) h += '<pre class="codebox">' + hl(q.code, q.lang) + '</pre>';
    if (q.t === 'mc' || q.t === 'bug') h += q.opts.map((o, k) => '<label class="opt"><input type="radio" name="q' + n + '" value="' + k + '"><span>' + esc(o) + '</span></label>').join('');
    if (q.t === 'tf') h += '<label class="opt"><input type="radio" name="q' + n + '" value="1"><span>صح</span></label><label class="opt"><input type="radio" name="q' + n + '" value="0"><span>خطأ</span></label>';
    if (q.t === 'fill') h += '<input type="text" name="q' + n + '" placeholder="اكتب الإجابة" autocomplete="off">';
    if (q.t === 'wr') h += '<textarea name="q' + n + '" placeholder="اكتب الكود هنا" spellcheck="false"></textarea>';
    h += '<div class="explain"></div></div>';
  });
  const prevQ = S.quiz[l.id];
  h += '<div class="row"><button class="btn primary" type="submit">تصحيح الاختبار</button>' + (prevQ ? '<span class="muted">أفضل نتيجة سابقة: ' + prevQ.best + '%</span>' : '') + '</div><div id="quizRes"></div></form>';
  box.innerHTML = h;
  $$('.opt input', box).forEach(r => r.addEventListener('change', () => { $$('input[name="' + r.name + '"]', box).forEach(x => x.closest('.opt').classList.toggle('sel', x.checked)); }));
  $('#quizForm', box).onsubmit = e => {
    e.preventDefault(); const f = e.target; let right = 0; const wrong = [];
    l.quiz.forEach((q, n) => {
      const el = $('.quiz-q[data-n="' + n + '"]', box); let ok = false; let val = '';
      if (q.t === 'mc' || q.t === 'bug') { const c = f.querySelector('input[name="q' + n + '"]:checked'); ok = !!c && Number(c.value) === q.ans; }
      else if (q.t === 'tf') { const c = f.querySelector('input[name="q' + n + '"]:checked'); ok = !!c && (c.value === '1') === q.ans; }
      else if (q.t === 'fill') { val = f.elements['q' + n].value.trim().toLowerCase(); ok = q.answers.some(a => a.toLowerCase() === val); }
      else { val = f.elements['q' + n].value; ok = q.res.every(r => r.test(val)); }
      if (ok) right++; else wrong.push(n);
      el.classList.remove('right', 'wrong'); el.classList.add(ok ? 'right' : 'wrong');
      let ansTxt = '';
      if (!ok) ansTxt = q.t === 'mc' || q.t === 'bug' ? 'الإجابة الصحيحة: ' + q.opts[q.ans] : q.t === 'tf' ? 'الإجابة الصحيحة: ' + (q.ans ? 'صح' : 'خطأ') : q.t === 'fill' ? 'الإجابة الصحيحة: ' + q.answers[0] : '';
      $('.explain', el).innerHTML = (ok ? '✅ <b>إجابة صحيحة.</b> ' : '❌ <b>إجابة خاطئة.</b> ' + esc(ansTxt) + '<br>') + '<b>السبب:</b> ' + esc(q.why);
    });
    const pct = Math.round(right / l.quiz.length * 100); const old = S.quiz[l.id] || { best: 0 };
    S.quiz[l.id] = { best: Math.max(old.best, pct), last: pct, wrong }; dayData().quizzes++; touchStreak();
    if (pct === 100) S.stats.perfect++;
    save();
    const gain = Math.round(Math.max(0, pct - old.best) / 100 * 50); if (gain) addXP(gain, 'نتيجة الاختبار');
    checkDaily(); checkBadges();
    const review = wrong.length ? '<div class="callout bad"><b>نقترح المراجعة:</b> ' + [...new Set(wrong.map(n => l.quiz[n].t === 'wr' || l.quiz[n].t === 'fill' || l.quiz[n].t === 'bug' ? 'قسم «أخطاء المبتدئين» و«شرح الكود سطرًا سطرًا»' : 'قسم «شرح الفكرة من الصفر»'))].join(' و') + ' في هذا الدرس، وأعد الاختبار. ' + (lessonIdx(l.id) > 0 && pct < 70 ? '<a href="#lesson/' + LESSONS[lessonIdx(l.id) - 1].id + '">راجع الدرس السابق</a>' : '') + '</div>' : '<div class="callout ok">🎉 كل الإجابات صحيحة!</div>';
    const completed = tryCompleteLesson(l.id);
    $('#quizRes', box).innerHTML = '<div class="card" style="margin-top:12px"><div class="score" style="color:' + (pct >= 70 ? 'var(--ok)' : 'var(--bad)') + '">' + pct + '%</div><p style="text-align:center">' + right + ' من ' + l.quiz.length + ' إجابات صحيحة · ' + (pct >= 70 ? 'اجتزت الاختبار ✅' : 'تحتاج 70% للنجاح') + '</p>' + review +
      (completed || S.done[l.id] ? '<a class="btn primary" href="#lesson/' + (LESSONS[lessonIdx(l.id) + 1] || l).id + '">الدرس التالي ←</a>' : (pct >= 70 ? '<div class="callout">بقي تمرين الدرس: <a href="#editor/lesson/' + l.id + '">افتح المحرر</a></div>' : '')) + '</div>';
    $('#quizRes', box).scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
}
function viewQuizzes() {
  view('<h2 class="section-title">📝 الاختبارات</h2><p class="muted">لكل درس اختبار متنوع: اختيار من متعدد، صح وخطأ، اكتشاف أخطاء، إكمال أكواد، وكتابة كود قصير. افتح الدرس للاختبار.</p>' +
    LESSONS.map((l, i) => { const q = S.quiz[l.id]; const lock = !isUnlocked(l.id); return '<a class="lesson-item ' + (lock ? 'locked' : '') + '" href="#lesson/' + l.id + '"><div class="lesson-num">' + (i + 1) + '</div><div style="flex:1"><b>' + esc(l.title) + '</b><div class="muted">' + l.quiz.length + ' أسئلة</div></div><b style="color:' + (q ? (q.best >= 70 ? 'var(--ok)' : 'var(--bad)') : 'var(--muted)') + '">' + (q ? q.best + '%' : lock ? '🔒' : 'لم يُجرَ') + '</b></a>'; }).join(''));
}

function viewProjects() {
  view('<h2 class="section-title">🚀 المشاريع التطبيقية</h2><p class="muted">تتعلم بالبناء. كل مشروع يفتح بعد درس معين، وله وصف ومهارات وخطوات وتحديات ومعايير تقييم تُفحص تلقائيًا.</p><div class="grid g2">' +
    PROJECTS.map((p, i) => { const ok = !!S.done[p.needs]; const st = S.projects[p.id] || {}; return '<div class="card proj-card" style="' + (ok ? '' : 'opacity:.55') + '"><h3>' + (i + 1) + '. ' + esc(p.title) + ' ' + (st.done ? '✅' : '') + '</h3><p>' + esc(p.desc) + '</p><div>' + p.skills.map(s => '<span class="chip">' + esc(s) + '</span> ').join('') + '</div><p class="muted">' + (ok ? 'أفضل تقييم: ' + (st.best || 0) + '% · +' + p.xp + ' XP' : '🔒 يفتح بعد الدرس ' + (lessonIdx(p.needs) + 1)) + '</p><a class="btn ' + (ok ? 'primary' : '') + '" href="#project/' + p.id + '">' + (ok ? 'افتح المشروع' : 'التفاصيل') + '</a></div>'; }).join('') + '</div>');
}
function viewProject(id) {
  const p = PROJECTS.find(x => x.id === id); if (!p) return view('<div class="card">المشروع غير موجود</div>');
  const ok = !!S.done[p.needs]; const st = S.projects[id] || {};
  view(`<article class="lesson"><h1>🚀 ${esc(p.title)} ${st.done ? '✅' : ''}</h1>
    ${ok ? '' : '<div class="callout bad">🔒 يفتح بعد إكمال الدرس ' + (lessonIdx(p.needs) + 1) + ': ' + esc(LESSONS[lessonIdx(p.needs)].title) + '</div>'}
    <section><h3>📌 وصف المطلوب</h3><p>${esc(p.desc)}</p></section>
    <section><h3>🧰 المهارات المستخدمة</h3><div>${p.skills.map(s => '<span class="chip">' + esc(s) + '</span> ').join('')}</div></section>
    <section><h3>🪜 خطوات التنفيذ</h3><ol>${p.steps.map(s => '<li>' + esc(s) + '</li>').join('')}</ol></section>
    <section><h3>🔥 تحديات إضافية</h3><ul>${p.challenges.map(s => '<li>' + esc(s) + '</li>').join('')}</ul></section>
    <section><h3>📏 معايير التقييم</h3><ul class="checklist">${p.criteria.map(c => '<li class="fail">⬜ ' + esc(c[0]) + '</li>').join('')}</ul><p class="muted">أفضل تقييم لك: ${st.best || 0}%</p></section>
    <a class="btn primary" href="#editor/project/${p.id}" ${ok ? '' : 'style="pointer-events:none;opacity:.5"'}>💻 ابدأ البناء في المحرر</a></article>`);
}

function viewAchievements() {
  view('<h2 class="section-title">🏆 الإنجازات والشارات</h2><div class="grid g4">' +
    BADGES.map(b => '<div class="card badge-card ' + (S.badges[b.id] ? 'got' : '') + '"><div class="ic">' + b.ic + '</div><b>' + esc(b.name) + '</b><div class="muted">' + esc(b.desc) + '</div>' + (S.badges[b.id] ? '<small>📅 ' + S.badges[b.id] + '</small>' : '') + '</div>').join('') + '</div>' +
    '<h2 class="section-title">🎖️ المستويات</h2><div class="card">' + LEVELS.map((n, i) => '<div class="daily ' + (levelInfo().n > i ? 'done' : '') + '">' + (levelInfo().n > i ? '✅' : '🔒') + ' المستوى ' + (i + 1) + ': ' + n + ' <span class="muted">(من ' + i * XP_PER_LEVEL + ' XP)</span></div>').join('') + '</div>');
}
function viewSettings() {
  view(`<h2 class="section-title">⚙️ الإعدادات</h2><div class="card">
    <div class="settings-row"><span>الوضع (داكن / فاتح)</span><button class="btn" id="stTheme">تبديل</button></div>
    <div class="settings-row"><span>تصدير تقدمي كملف نسخة احتياطية</span><button class="btn" id="stExport">تصدير</button></div>
    <div class="settings-row"><span>استيراد نسخة احتياطية</span><input type="file" id="stImport" accept="application/json"></div>
    <div class="settings-row"><span>مسح كود المحرر فقط</span><button class="btn" id="stClearCode">مسح الكود</button></div>
    <div class="settings-row"><span>مسح كل التقدم والبدء من جديد</span><button class="btn danger" id="stReset">إعادة تعيين الكل</button></div>
    <p class="muted">كل بياناتك محفوظة في متصفحك فقط (LocalStorage) ولا تُرسل لأي مكان.</p></div>`);
  $('#stTheme').onclick = toggleTheme;
  $('#stExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'web-mastery-progress.json'; a.click(); };
  $('#stImport').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { try { S = Object.assign(defaultState(), JSON.parse(t)); save(); applyTheme(); refreshChrome(); toast('تم الاستيراد'); route(); } catch (x) { toast('الملف غير صالح'); } }); };
  $('#stClearCode').onclick = () => { S.code = { html: '', css: '', js: '' }; S.tcode = {}; save(); toast('تم مسح الكود'); };
  $('#stReset').onclick = () => { if (confirm('سيتم مسح كل تقدمك نهائيًا. متأكد؟')) { const th = S.theme; S = defaultState(); S.theme = th; save(); refreshChrome(); location.hash = '#dashboard'; route(); } };
}

/* ---------- 7) التنقل والتشغيل ---------- */
function applyTheme() { document.documentElement.dataset.theme = S.theme; $('#themeBtn').textContent = S.theme === 'dark' ? '🌙' : '☀️'; }
function toggleTheme() { S.theme = S.theme === 'dark' ? 'light' : 'dark'; save(); applyTheme(); }
function refreshChrome() {
  const li = levelInfo();
  $('#sideLevel').textContent = 'المستوى ' + li.n + ' · ' + li.name;
  $('#sideBar').style.width = (li.into / li.need * 100) + '%';
  $('#sideXp').textContent = li.into + ' / ' + li.need + ' XP للمستوى التالي';
  $('#chipXp').textContent = '⭐ ' + S.xp + ' XP'; $('#chipStreak').textContent = '🔥 ' + S.streak.count;
}
const TITLES = { dashboard: 'لوحة التحكم', map: 'خريطة الرحلة', lessons: 'الدروس', lesson: 'درس', editor: 'المحرر التفاعلي', projects: 'المشاريع', project: 'مشروع', quizzes: 'الاختبارات', achievements: 'الإنجازات', settings: 'الإعدادات' };
function route() {
  const hash = location.hash.replace(/^#/, '') || 'dashboard';
  const [r, ...rest] = hash.split('/'); const param = rest.join('/');
  const known = TITLES[r] ? r : 'dashboard';
  $('#topTitle').textContent = TITLES[known];
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.route === known || (known === 'lesson' && a.dataset.route === 'lessons') || (known === 'project' && a.dataset.route === 'projects')));
  $('#sidebar').classList.remove('open'); $('#overlay').hidden = true;
  if (known !== 'editor') ED.ctx = ED.ctx; // يبقى السياق محفوظًا
  ({
    dashboard: viewDashboard, map: viewMap, lessons: viewLessons, lesson: () => viewLesson(param), editor: () => viewEditor(param),
    projects: viewProjects, project: () => viewProject(param), quizzes: viewQuizzes, achievements: viewAchievements, settings: viewSettings
  })[known]();
  if (known !== 'editor') ED.ctx = null;
  window.scrollTo(0, 0); refreshChrome();
}
function init() {
  loadState(); applyTheme();
  touchStreak(); checkBadges(); refreshChrome();
  window.addEventListener('hashchange', () => route());
  $('#themeBtn').onclick = toggleTheme;
  $('#menuBtn').onclick = () => { $('#sidebar').classList.toggle('open'); $('#overlay').hidden = !$('#sidebar').classList.contains('open'); };
  $('#overlay').onclick = () => { $('#sidebar').classList.remove('open'); $('#overlay').hidden = true; };
  $('#tutorBtn').onclick = () => { TUTOR.open ? closeTutor() : openTutor(); };
  $('#tutorClose').onclick = closeTutor;
  $('#tutorForm').onsubmit = e => { e.preventDefault(); const v = $('#tutorInput').value.trim(); if (!v) return; tutorMsg('me', esc(v)); $('#tutorInput').value = ''; answer(v); dayData().asks++; S.stats.asks++; save(); checkDaily(); checkBadges(); };
  route();
}
function closeTutor() { $('#tutor').hidden = true; TUTOR.open = false; }
document.addEventListener('DOMContentLoaded', init);
