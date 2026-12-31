// כנפי רוח · shared rules. Runs in the browser (window.KR) and on the server (globalThis.KR).
// Every change to the data is an "op". The server keeps the list of ops; the state is rebuilt
// by replaying them here, so the phone and the server always agree.
(function (G) {
  const HOME = [['👶','שמר על האחים',2],['🍽️','שטף כלים',2],['🧽','עזר לנקות',2],['🛒','עזר בקניות',2],['🛏️','סידר את החדר',2],['🕯️','הכנות לשבת',2]];
  const PRIZES = [['🎟️','שובר לקיוסק 20 ש״ח',100],['🍦','גלידה',40],['🎧','שיר בהפסקה',30],['🪑','לשבת ליד חבר שבוע',60],['📝','פטור משיעורי בית',80],['🍕','פיצה אישית',120],['⚽','כדור כדורגל',150]];
  const FLAVORS = ['וניל עוגיות','וניל נוגט','שוקולד נוגט','אגוזי לוז'];
  const VALUES = ['חברות','למידה','חסד','אחריות','יראת שמיים'];
  const WHY = ['עזר לי בשיעור','למד איתי','היה חבר טוב','שיתף אותי','עודד אותי'];
  const SUBJ = ['תורה','גמרא','משנה','נביא','מתמטיקה','אנגלית','לשון','מדעים','היסטוריה','גיאוגרפיה'];
  const TREATS = ['🍕 מגש פיצה','🍦 גלידה','🍿 חטיפים'];
  const TEACHER = 'המחנך ינון אליה';
  const ARAM0 = [['תָּא שְׁמַע','בוא ושמע'],['מַאי טַעְמָא','מה הסיבה?'],['אִיבַּעְיָא לְהוּ','נשאלה להם שאלה'],['תְּיוּבְתָּא','הפרכה, קושיה שאין עליה תשובה'],['פְּשִׁיטָא','פשוט! ברור!'],['הָכִי נַמִי','כך גם'],['מְנָא הָנֵי מִילֵּי','מניין הדברים האלה?'],['אִי נַמִי','או גם, אפשרות אחרת'],['לָא צְרִיכָא','לא נצרך, אין צורך לומר'],['שְׁמַע מִינַּהּ','למד מכאן']];
  const CATS = {
    'חברותא ועזרה לחבר':[['🤝','עזר לחבר בשיעור',5],['📖','למד עם חבר (חברותא)',10],['💡','הסביר לחבר חומר',5],['💬','ניגש לחבר שהיה לבד',5]],
    'גמרא':[['🗣️','אמר שקלא וטריא של עמוד גמרא',20]],
    'לימודים':[['📚','הכין שיעורי בית',3],['✋','השתתפות פעילה',3],['📜','חזר על תורה בבית',5]],
    'כיתה':[['🎒','היה עם ציוד על השולחן',3],['🧹','סידר את הכיתה',3],['🎧','שקט ומרוכז',2],['📘','הגיע בזמן (גם אחרי הפסקה) עם ספר, מחברת וכלי כתיבה בלבד',3],['⏰','הגיע בזמן',2],['🙋','התנדב לתפקיד',4]],
    'ערכים':[['🙏','כבוד לצוות',4],['💛','מעשה חסד',6],['🕊️','השכין שלום',6],['🎯','התמדה ומאמץ',5]],
    'מבחנים':[['📝','מעל 80 במבחן',6],['🏅','מעל 90 במבחן',10],['💯','100 במבחן',15]],
    'הפתעה':[['⭐','שמתי לב!',5],['🌟','משהו מיוחד',8]] };
  const defCfg = () => ({ prizes: PRIZES.map((p, i) => ({ id: 'p' + i, e: p[0], name: p[1], cost: p[2], stock: null })),
    cats: JSON.parse(JSON.stringify(CATS)), home: HOME.map(h => h.slice()), treats: TREATS.slice() });
  let HIST_MAX = 120; const FEED_MAX = 150;

  // ---- Israel time ----
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
  function il(ts) {
    const o = {}; fmt.formatToParts(new Date(ts)).forEach(p => o[p.type] = p.value);
    const date = `${o.year}-${o.month}-${o.day}`, dow = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(o.weekday);
    const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - dow);
    return { date, min: (+o.hour) * 60 + (+o.minute), dow, wk: d.toISOString().slice(0, 10) };
  }

  function newStudent(id, name) {
    return { id, name, points: 0, wallet: 0, goalPts: 0, zr: 0, streak: 0, homeCount: 0, donated: 0, count: {}, values: {}, hist: [], arr: [], crunches: [], flavor: '', goals: [],
      sleep: { bed: '23:30', wake: '06:45', nights: 0, days: {} }, msg: '', gave: '', aramDay: '', zrDay: '', wk: {}, sleepBadge: 0 };
  }
  function init(roster) {
    return { n: 0, students: roster.map(r => Object.assign(newStudent(r.id, r.name), { first: r.first || r.name.split(' ')[0] })), cls: { bonus: 0, feed: [], agent: null, revealed: [], aram: ARAM0.map(x => x.slice()), cfg: defCfg() } };
  }
  // keep the state in step with the roster (new students, renamed students)
  function syncRoster(st, roster) {
    const by = {}; st.students.forEach(s => by[s.id] = s);
    if (!st.cls.cfg) st.cls.cfg = defCfg();
    if (!st.cls.cfg.treats) st.cls.cfg.treats = TREATS.slice();
    if (!st.cls.mig11) { (st.cls.quizzes || (st.cls.quizzes = [])).unshift({ id: 'q1', title: 'חומש · שמות פרק א׳', open: 1, res: {}, qs: [
      { q: 'מה הן "עָרֵי מִסְכְּנוֹת" (פסוק יא)?', o: ['ערים שבהן גרו האנשים המסכנים של מצרים', 'ערי אוצרות ומחסנים של המלך', 'ערים שנבנו לבני ישראל כדי שיגורו בהן', 'ערי מבצר על הגבול לקראת מלחמה'], a: 1 },
      { q: 'מה פירוש "בְּפָרֶךְ" לפי רש״י (פסוק יג)?', o: ['עבודה שנעשית מהר מאוד', 'עבודה בשדה בלבד', 'עבודה שמפרכת את הגוף ומשברת אותו', 'עבודה שמקבלים עליה שכר נמוך'], a: 2 },
      { q: 'למה פרעה לא יצא למלחמה גלויה נגד בני ישראל, לפי הרמב״ן?', o: ['כי לא היה לו מספיק צבא', 'כי פחד מה׳', 'כי השרים לא היו מסכימים, וזו הייתה נראית כבגידה במי שהמלך הקודם הזמין', 'כי בני ישראל היו חבריו הטובים'], a: 2 },
      { q: 'מה קרה לבני ישראל ככל שהמצרים עינו אותם יותר (פסוק יב)?', o: ['הם התרבו והתחזקו עוד יותר: "כֵּן יִרְבֶּה וְכֵן יִפְרֹץ"', 'הם ברחו ממצרים', 'מספרם ירד מאוד', 'הם התחילו לעבוד בשביל פרעה מרצונם'], a: 0 }] }); st.cls.mig11 = 1; }
    if (!st.cls.mig12) { (st.cls.quizzes || []).forEach(z => { if (z.id === 'q1') z.title = 'מבדק הצלחה בגמרא'; }); st.cls.mig12 = 1; }
    if (!st.cls.mig13) { (st.cls.quizzes || []).forEach(z => { if (z.id === 'q1') z.until = Date.parse('2026-11-24T18:30:00Z'); }); st.cls.mig13 = 1; }
    if (!st.cls.mig14) { const ts = Date.parse('2026-12-13T06:45:00Z'), s = st.students.find(x => x.id === 's05');
      if (s) { const wk = il(ts).wk; s.points += 1.5; s.wallet += 1.5; s.wk[wk] = (s.wk[wk] || 0) + 1.5;
        s.hist.unshift({ id: 'm14', ts, p: 1.5, t: 'תיקון: הגעה לפני 7:30 שווה 2 נקודות', who: TEACHER, w: 1.5, l: 1.5, g: 0 }); if (s.hist.length > HIST_MAX) s.hist.length = HIST_MAX; }
      st.cls.mig14 = 1; }
    // vouchers replace the old prizes (Dec 2026)
    if (!st.cls.mig15) { const C = st.cls.cfg || (st.cls.cfg = defCfg());
      C.prizes = [{ id: 'v1', e: '🌭', name: 'לחמניה בנקניקיה בקיוסק', cost: 400, stock: null, img: 'v/hotdog.webp' },
        { id: 'v2', e: '🥤', name: 'ברד בקיוסק', cost: 150, stock: null, img: 'v/barad.webp' },
        { id: 'v3', e: '🪙', name: '10 ש״ח בקיוסק', cost: 250, stock: null, img: 'v/10nis.webp' },
        { id: 'v4', e: '🍕', name: 'פיצה אישית ופחית', cost: 500, stock: null, img: 'v/pizza.webp' }]; st.cls.mig15 = 1; }
    if (!st.cls.mig10) { const day = '2026-11-09';
      st.students.forEach(s => { const a = (s.arr || []).find(x => x.d === day); if (a && a.t <= 450) zrMark(s, day, 'm10-' + s.id, Date.parse(day + 'T06:00:00Z'), TEACHER); }); st.cls.mig10 = 1; }
    if (!st.cls.mig8) { const wk = il(Date.parse(AUTO_ZR_DAY + 'T10:00:00Z')).wk;
      st.students.forEach(s => { const a = (s.arr || []).find(x => x.d === AUTO_ZR_DAY); if (a && a.t <= 450) giveZr(s, AUTO_ZR_DAY, wk, 'm8-' + s.id, Date.parse(AUTO_ZR_DAY + 'T06:00:00Z')); }); st.cls.mig8 = 1; }
    if (!st.cls.mig7) { const day = '2026-11-07';
      st.students.forEach(s => { let removed = false;
        (s.hist || []).forEach(h => { if (!h.u && h.who === 'ההורים' && /המילים בארמית/.test(h.t || '') && h.ts && il(h.ts).date === day) { const w = h.w != null ? h.w : h.p;
            s.wallet = Math.max(0, s.wallet - w); s.points = Math.max(0, s.points - (h.l != null ? h.l : w)); s.goalPts = Math.max(0, s.goalPts - (h.g != null ? h.g : w)); h.u = 1; removed = true; } });
        if (removed && !(s.hist || []).some(h => !h.u && /ענה נכון על כל המילים בארמית/.test(h.t || ''))) { delete s.aramV; if (s.aramDay === day) s.aramDay = ''; } });
      st.cls.feed = (st.cls.feed || []).filter(f => !(/המילים בארמית/.test(f.t || '') && f.ts && il(f.ts).date === day)); st.cls.mig7 = 1; }
    if (!st.cls.mig6) { (st.cls.cfg.home || []).forEach(h => { if (h[2] === 3) h[2] = 2; }); st.cls.mig6 = 1; }
    if (!st.cls.mig5) { (st.cls.aram || []).forEach(w => { if (/שְׁאַל לֵיהּ|שאל ליה/.test(w[0])) w[0] = 'שְׁלַח לֵיהּ'; }); st.cls.mig5 = 1; }
    if (!st.cls.mig4) { (st.cls.aram || []).forEach(w => { if (/שִׁנְצָא|שנצא/.test(w[0])) w[0] = 'פַּנְדָּא דְּמָרָא'; }); st.cls.mig4 = 1; }
    if (!st.cls.mig3) { st.cls.aram = [['לֵיהּ','לו'],['פַּנְדָּא דְּמָרָא','בית היד של המעדר'],['קוּפִינָא דְּמָרָא','הברזל של המעדר'],['קְנָסָא','קנס'],['שְׁלַח לֵיהּ','שאל אותו'],['מַאי','מה'],['קָא מַגְבֵּית','גובה (מלשון לגבות)'],['אֵימָא לִי','אמור לי'],['גּוּפָא דְּעוּבְדָּא','גוף המעשה (מקרה)'],['הֵיכִי הֲוָה','איך היה']]; st.cls.mig3 = 1; }
    if (!st.cls.mig2) { const k = st.cls.cfg.cats['כיתה'] || (st.cls.cfg.cats['כיתה'] = []); if (!k.some(d => d[1] === 'היה עם ציוד על השולחן')) k.unshift(['🎒', 'היה עם ציוד על השולחן', 3]); st.cls.mig2 = 1; }
    if (!st.cls.mig1) { st.students.forEach(s => { s.goals = (s.goals || []).filter(g => KEEP_SUB.test(g.sub || '')); }); st.cls.mig1 = 1; }
    // Aramaic words from the proofs (ת״ש) of בבא קמא כז:–כח.
    // 31.12: participated nicely in the English lesson: +5 and a message (students by id only)
    if (!st.cls.mig19) { const ts = Date.parse('2026-12-31T10:20:00Z'), wk = il(ts).wk, MSG = 'ישר כוח! השתתפות יפה מאוד בשיעור אנגלית, ועל זה 5 נקודות. רק חזק ואמץ!';
      ['s02', 's25', 's15', 's18', 's07', 's14', 's28', 's04'].forEach(id => { const s = st.students.find(x => x.id === id); if (!s) return;
        s.points += 5; s.wallet += 5; s.goalPts += 5; s.wk = s.wk || {}; s.wk[wk] = (s.wk[wk] || 0) + 5; s.msg = MSG;
        s.hist.unshift({ id: 'm19' + id, ts, p: 5, t: 'השתתפות יפה בשיעור אנגלית', who: TEACHER, q: 0, w: 5, l: 5, g: 5 }); });
      st.cls.mig19 = 1; }
    // 31.12: excelled in the first-period Gemara lesson: +5 and a message (students by id only)
    if (!st.cls.mig20) { const ts = Date.parse('2026-12-31T10:58:00Z'), wk = il(ts).wk, BOTH = ['s25', 's02', 's15', 's28'];
      ['s25', 's02', 's22', 's15', 's01', 's28'].forEach(id => { const s = st.students.find(x => x.id === id); if (!s) return;
        s.points += 5; s.wallet += 5; s.goalPts += 5; s.wk = s.wk || {}; s.wk[wk] = (s.wk[wk] || 0) + 5;
        s.msg = BOTH.includes(id) ? 'ישר כוח! היום הצטיינת פעמיים: בשיעור גמרא בבוקר ובשיעור אנגלית, ועל כל אחד מהם 5 נקודות. רק חזק ואמץ!' : 'ישר כוח! הצטיינות בשיעור גמרא בבוקר, ועל זה 5 נקודות. רק חזק ואמץ!';
        s.hist.unshift({ id: 'm20' + id, ts, p: 5, t: 'הצטיינות בשיעור גמרא בבוקר', who: TEACHER, q: 0, w: 5, l: 5, g: 5 }); });
      st.cls.mig20 = 1; }
    // 31.12: Itamar also excelled in the first-period Gemara lesson (by id)
    if (!st.cls.mig21) { const ts = Date.parse('2026-12-31T11:30:00Z'), wk = il(ts).wk, s = st.students.find(x => x.id === 's04');
      if (s) { s.points += 5; s.wallet += 5; s.goalPts += 5; s.wk = s.wk || {}; s.wk[wk] = (s.wk[wk] || 0) + 5;
        s.msg = 'ישר כוח! היום הצטיינת פעמיים: בשיעור גמרא בבוקר ובשיעור אנגלית, ועל כל אחד מהם 5 נקודות. רק חזק ואמץ!';
        s.hist.unshift({ id: 'm21s04', ts, p: 5, t: 'הצטיינות בשיעור גמרא בבוקר', who: TEACHER, q: 0, w: 5, l: 5, g: 5 }); }
      st.cls.mig21 = 1; }
    // 31.12: undo the Gemara +5 given to s04 by mistake; back to the English message only
    if (!st.cls.mig22) { const s = st.students.find(x => x.id === 's04'), ts = Date.parse('2026-12-31T11:30:00Z'), wk = il(ts).wk;
      if (s && st.cls.mig21) { const i = s.hist.findIndex(h => h.id === 'm21s04'); if (i >= 0) { s.hist.splice(i, 1); s.points -= 5; s.wallet -= 5; s.goalPts -= 5; if (s.wk && s.wk[wk]) s.wk[wk] -= 5; }
        s.msg = 'ישר כוח! השתתפות יפה מאוד בשיעור אנגלית, ועל זה 5 נקודות. רק חזק ואמץ!'; }
      st.cls.mig22 = 1; }
    // 31.12: wording: English = worked and participated nicely (not "excelled")
    if (!st.cls.mig23) { const EN = 'ישר כוח! עבדת יפה והשתתפת יפה בשיעור אנגלית, ועל זה 5 נקודות. רק חזק ואמץ!', BOTH = 'ישר כוח! היום הצטיינת בשיעור גמרא בבוקר, ועבדת יפה בשיעור אנגלית. על כל אחד מהם 5 נקודות. רק חזק ואמץ!';
      ['s18', 's07', 's14', 's04'].forEach(id => { const s = st.students.find(x => x.id === id); if (s) s.msg = EN; });
      ['s25', 's02', 's15', 's28'].forEach(id => { const s = st.students.find(x => x.id === id); if (s) s.msg = BOTH; });
      st.cls.mig23 = 1; }
    // 30.12: location check turned off (students could not get registered); the teacher still approves every zariz
    if (!st.cls.mig18) { if (st.cls.cfg) st.cls.cfg.loc = null; st.cls.mig18 = 1; }
    if (!st.cls.mig17) { const C = st.cls.cfg || (st.cls.cfg = defCfg()); const ICN = { v1: 'hot', v2: 'slush', v3: 'coin', v4: 'pizza' }, SUB = { v1: 'שובר לקיוסק של הישיבה', v2: 'שובר לקיוסק של הישיבה', v3: 'שובר לקיוסק של הישיבה', v4: 'שובר מהמחנך' };
      C.prizes.forEach(p => { if (ICN[p.id]) { p.ic = ICN[p.id]; p.sub = SUB[p.id]; p.name = p.name.replace(' בקיוסק', ''); } });
      if (!C.prizes.find(p => p.id === 'v5')) C.prizes.push({ id: 'v5', e: '🪑', name: 'לשבת ליד מי שאני רוצה', cost: 300, stock: null, ic: 'seat', sub: 'ליום שלם, בתיאום עם המחנך' });
      if (!C.prizes.find(p => p.id === 'v6')) C.prizes.push({ id: 'v6', e: '📝', name: 'פטור משיעורי בית', cost: 350, stock: null, ic: 'hw', sub: 'ביום אחד לבחירתך' });
      if (!C.prizes.find(p => p.id === 'c1')) C.prizes.push({ id: 'c1', e: '⚽', name: 'משחק בסינתטי', cost: 2500, stock: null, ic: 'field', sub: 'כל הכיתה יוצאת למגרש', cls: 1 });
      if (!C.prizes.find(p => p.id === 'c2')) C.prizes.push({ id: 'c2', e: '🍕', name: 'פיצה לכל הכיתה', cost: 2500, stock: null, ic: 'fam', sub: 'ארוחה כיתתית משותפת', cls: 1 });
      st.cls.mig17 = 1; }
    if (!st.cls.mig16) { st.cls.aram = [['תָּא שְׁמַע', 'בוא ושמע'], ['יְחִידָאָה', 'יחיד (דעה של אחד)'], ['רַבָּנַן', 'החכמים'], ['פְּלִיגֵי עֲלֵיהּ', 'חולקים עליו'], ['לֵימָא', 'נאמר'],
      ['מְסַיֵּיעַ לֵיהּ', 'מסייע לו'], ['תְּיוּבְתָּא', 'קושיה שמפילה את הדעה'], ['בְּמַאי עָסְקִינַן', 'במה אנו עוסקים'], ['מַאי לָאו', 'האם לא?'], ['הָתָם', 'שם']];
      st.cls.aramV = (st.cls.aramV || 1) + 1; st.cls.mig16 = 1; }
    st.students = roster.map(r => { const s = by[r.id] || newStudent(r.id, r.name); s.name = r.name; s.first = r.first || r.name.split(' ')[0]; if (r.deal && !s.dealSet) { s.deal = r.deal; s.dealSet = 1; } return s; });
    return st;
  }

  function dist(a, b, c, d) { const R = 6371000, t = x => x * Math.PI / 180, dLa = t(c - a), dLo = t(d - b);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
  // parents: 2 good deeds a day, 3 on Thursday-Saturday (rule starts 5.11.2026 08:30)
  const HOME_FROM = Date.parse('2026-11-05T06:30:00Z');
  const HOME2_FROM = Date.parse('2026-11-06T07:30:00Z');
  const homeLimit = (dow, ts) => (ts == null || ts >= HOME2_FROM) ? (dow === 5 ? 3 : 2) : (dow >= 4 && dow <= 6 ? 3 : 2);
  const LEGACY_GOALS = Date.parse('2026-11-05T23:20:00Z'), KEEP_SUB = /גמרא|תלמוד/;
  const tparts = t => { const m = String(t).match(/^(\p{Extended_Pictographic}\S*)\s+(.*)$/u); return m ? [m[1], m[2]] : ['🎁', String(t)]; };
  const SUNTHU_FROM = Date.parse('2026-11-06T07:00:00Z');
  // was the student a "zariz" on this date? (new records + older history)
  // which school day a zariz record belongs to (a fix made today can be for an earlier day; the "before the app" count has no day)
  function zrDate(h) { if (h.d) return h.d; if (/מלפני האפליקציה|תיקון זריזין:/.test(h.t || '')) return '';
    const m = /ב-(\d\d)\/(\d\d)/.exec(h.t || ''); if (m && h.ts) return il(h.ts).date.slice(0, 4) + '-' + m[2] + '-' + m[1]; return h.ts ? il(h.ts).date : ''; }
  function zrOn(s, date) { if (s.zd && s.zd[date]) return true; return s.hist.some(h => h.z > 0 && !h.u && zrDate(h) === date); }
  // the five school days (Sunday-Thursday) of a week
  const wkDays = wk => [0, 1, 2, 3, 4].map(i => { const x = new Date(wk + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + i); return x.toISOString().slice(0, 10); });
  // mark a zariz day. All five days of the week = "zrizin pro": the fifth day is worth 4, so the week is worth 8
  function zrMark(s, date, id, ts, who, fix) { if (zrOn(s, date)) return false; (s.zd || (s.zd = {}))[date] = 1; s.zrDay = date;
    const wk = il(Date.parse(date + 'T12:00:00Z')).wk, all = wkDays(wk).every(d => zrOn(s, d));
    const h = all ? { p: '⚡', t: 'זריזין פרו! 5 ימים ברצף, שווה 8', z: 4, pro: 1 } : { p: '☀️', t: fix ? `תיקון: זריז ב-${date.slice(8)}/${date.slice(5, 7)}` : 'זריזין, הגעת לפני 7:30', z: 1 };
    s.zr += h.z; s.hist.unshift(Object.assign({ id, ts, who, d: date }, h)); if (s.hist.length > HIST_MAX) s.hist.length = HIST_MAX;
    while (s.zr >= 15) { s.zr -= 15; const f = s.flavor || 'שוקולד נוגט'; s.crunches.push(f); s.points += 4; s.wallet += 4; s.wk[wk] = (s.wk[wk] || 0) + 4;
      s.hist.unshift({ id: id + 'c' + s.crunches.length, ts, p: '🍦', t: `קיבלת קראנץ' ${f}! (מס' ${s.crunches.length})`, who: 'זריזין' }); }
    return true; }
  const ARAM_ONCE = Date.parse('2026-11-06T07:15:00Z');
  const NO_PARENT_ARAM = Date.parse('2026-11-06T22:00:00Z'); // 7.11.2026 00:00 Israel
  const AUTO_ZR_DAY = '2026-11-08';
  function giveZr(s, date, wk, id, ts) { if (s.zrDay === date || zrOn(s, date)) return false; s.zrDay = date; (s.zd || (s.zd = {}))[date] = 1;
    if (s.streakWk !== wk) { s.streak = 0; s.streakWk = wk; } s.streak++;
    const h = s.streak >= 5 ? { p: '⚡', t: 'זריזין פרו! 5 ימים ברצף, שווה 8', z: 4 } : { p: '☀️', t: 'זריזין, הגעת לפני 7:30', z: 1 };
    if (s.streak >= 5) s.streak = 0; s.zr += h.z; s.hist.unshift(Object.assign({ id, ts, who: 'המחנך ינון אליה' }, h)); if (s.hist.length > HIST_MAX) s.hist.length = HIST_MAX;
    while (s.zr >= 15) { s.zr -= 15; const f = s.flavor || 'שוקולד נוגט'; s.crunches.push(f); s.points += 4; s.wallet += 4; s.wk[wk] = (s.wk[wk] || 0) + 4;
      s.hist.unshift({ id: id + 'c' + s.crunches.length, ts, p: '🍦', t: `קיבלת קראנץ' ${f}! (מס' ${s.crunches.length})`, who: 'זריזין' }); }
    return true; }
  const HALF_FROM = Date.parse('2026-11-09T08:40:00Z');
  // from here: check-in before 7:30 = 2 points, 7:30-8:00 = half a point
  const TWO_FROM = Date.parse('2026-12-13T06:40:00Z');
  // from here, a student's own points no longer add to the class goal (the teacher will decide what does)
  const CLS_LOCK = Date.parse('2026-11-22T11:40:00Z');
  // from here, every point a student earns adds to the class climb again (2,500 per summit)
  const CLS_OPEN = Date.parse('2026-12-29T20:00:00Z');
  const lockedG = ts => ts >= CLS_LOCK && ts < CLS_OPEN;
  const IRON_WEEK = 18;
  const ZR2_FROM = Date.parse('2026-11-09T16:00:00Z'); // from here: check-in before 7:30 = zariz automatically, pro = all 5 days of the week
  class Bad extends Error {}
  const need = (c, m) => { if (!c) throw new Bad(m || 'לא מורשה'); };

  function apply(st, op) {
    const T = il(op.ts), r = op.r, a = op.a; // r = role of who sent it, a = his student index (student/parent)
    const S = i => { const s = st.students[i]; need(s, 'תלמיד לא קיים'); return s; };
    const isT = r === 'teacher'; const C = st.cls.cfg || (st.cls.cfg = defCfg());
    const own = i => isT || (+i === +a);
    const hid = k => `${op.i}.${k}`;
    let hk = 0;
    const hist = (s, h) => { s.hist.unshift(Object.assign({ id: hid(hk++), ts: op.ts }, h)); if (s.hist.length > HIST_MAX) s.hist.length = HIST_MAX; };
    const feed = f => { st.cls.feed.unshift(Object.assign({ id: hid(hk++), ts: op.ts }, f)); if (st.cls.feed.length > FEED_MAX) st.cls.feed.length = FEED_MAX; };
    const add = (s, p, t, who, q, noGoal) => { if (lockedG(op.ts)) noGoal = 1; s.points += p; s.wallet += p; if (!noGoal) s.goalPts += p; s.wk[T.wk] = (s.wk[T.wk] || 0) + p; hist(s, { p, t, who, q: q ? 1 : 0, w: p, l: p, g: noGoal ? 0 : p }); };
    const crunch = s => { while (s.zr >= 15) { s.zr -= 15; const f = s.flavor || 'שוקולד נוגט'; s.crunches.push(f); add(s, 4, 'בונוס 15 זריזין', 'זריזין', 0, 1);
      hist(s, { p: '🍦', t: `קיבלת קראנץ' ${f}! (מס' ${s.crunches.length})`, who: 'זריזין' }); } };

    switch (op.t) {
      case 'award': { need(isT); const s = S(op.s), p = Math.round(+op.p); need(p > 0 && p <= 50, 'ניקוד לא תקין');
        const t = String(op.tx || '').slice(0, 140); need(t); s.count[t] = (s.count[t] || 0) + 1; add(s, p, t, TEACHER); break; }
      case 'home': case 'other': if (r === 'parent' && op.ts >= HOME_FROM) { const s0 = S(op.s), used = (s0.hd && s0.hd[T.date]) || 0, lim = homeLimit(T.dow, op.ts);
          need(used < lim, `אפשר לסמן עד ${lim} מעשים ביום. מחר אפשר שוב 🙂`); s0.hd = { [T.date]: used + 1 }; }
        if (op.t === 'other') { need(r === 'parent' || isT); need(own(op.s)); const s = S(op.s), t = String(op.tx || '').trim().slice(0, 140); need(t, 'כתבו מה הוא עשה');
          const op3 = op.ts >= HOME2_FROM ? 2 : 3; s.homeCount++; feed({ s: s.name, p: op3, t, who: 'הורים' }); add(s, op3, t, 'ההורים', 1); break; }
      { need(r === 'parent' || isT); need(own(op.s)); const s = S(op.s), h = C.home[op.h]; need(h);
        const hp = (op.ts < HOME2_FROM && h[2] === 2) ? 3 : h[2]; s.homeCount++; feed({ s: s.name, p: hp, t: h[1], who: 'הורים' }); s.count[h[1]] = (s.count[h[1]] || 0) + 1; add(s, hp, h[1], 'ההורים'); break; }
      case 'zr': { need(isT); need(T.dow <= 4 || op.ts < SUNTHU_FROM, 'זריזין רק מראשון עד חמישי'); if (op.ts >= ZR2_FROM) { (op.list || []).forEach((i, k) => zrMark(S(i), T.date, hid('zr' + k), op.ts, TEACHER)); break; } (op.list || []).forEach(i => { const s = S(i); if (s.zrDay === T.date) return; s.zrDay = T.date; (s.zd || (s.zd = {}))[T.date] = 1; if (s.streakWk !== T.wk) { s.streak = 0; s.streakWk = T.wk; } s.streak++;
          if (s.streak >= 5) { s.zr += 4; s.streak = 0; hist(s, { p: '⚡', t: 'זריזין פרו! 5 ימים ברצף, שווה 8', who: TEACHER, z: 4 }); }
          else { s.zr += 1; hist(s, { p: '☀️', t: 'זריזין, הגעת לפני 7:30', who: TEACHER, z: 1 }); }
          crunch(s); }); break; }
      case 'zrAdd': { need(isT); need(Array.isArray(op.list) && op.list.length <= 60);
        op.list.forEach(x => { const s = S(x.s), k = Math.round(+x.n); need(k >= -100 && k <= 300, 'מספר זריזין לא תקין'); if (!k) return;
          const tot = s.crunches.length * 15 + s.zr; need(tot + k >= 0, 'אי אפשר לרדת מתחת ל-0');
          if (k < 0) { s.zr += k; while (s.zr < 0 && s.crunches.length) { s.crunches.pop(); s.zr += 15; } }
          else s.zr += k;
          hist(s, { p: '☀️', t: k > 0 ? `${k} זריזין מלפני האפליקציה` : `תיקון זריזין: ${k}`, who: TEACHER, z: k }); crunch(s); }); break; }
      case 'cfgLoc': { need(isT); if (op.off) { C.loc = null; break; } const la = +op.lat, ln = +op.lng, rr = Math.round(+op.rad);
        need(Math.abs(la) <= 90 && Math.abs(ln) <= 180, 'מיקום לא תקין'); need(rr >= 50 && rr <= 2000, 'טווח לא תקין'); C.loc = { lat: la, lng: ln, r: rr }; break; }
      case 'grpReq': { need(r !== 'parent' && own(op.s)); const s = S(op.s); const R0 = st.cls.reqs || (st.cls.reqs = []);
        const L = [...new Set([+op.s, ...(op.list || []).map(Number)])]; L.forEach(i => S(i)); need(L.length >= 2, 'בחרו לפחות חבר אחד');
        need(!R0.some(q => q.st === 'pending' && q.by === +op.s), 'כבר שלחת בקשה שמחכה לאישור');
        R0.unshift({ id: hid('r'), ts: op.ts, by: +op.s, list: L, treat: (C.treats || TREATS).includes(op.treat) ? op.treat : (C.treats || TREATS)[0], sub: SUBJ.includes(op.sub) ? op.sub : '', st: 'pending' });
        if (R0.length > 60) R0.length = 60; break; }
      case 'grpOk': case 'grpNo': { need(isT); const q = (st.cls.reqs || []).find(x => x.id === op.id); need(q && q.st === 'pending', 'הבקשה כבר טופלה');
        q.st = op.t === 'grpOk' ? 'ok' : 'no';
        if (q.st === 'ok') q.list.forEach(i => { const s = S(i); add(s, 10, 'למד בחבורה למבחן' + (q.sub ? ' ב' + q.sub : ''), TEACHER); hist(s, { p: tparts(q.treat)[0], t: `למדתם בחבורה למבחן: ${tparts(q.treat)[1]} עלינו!`, who: TEACHER }); }); break; }
      case 'talk': { need(r !== 'parent' && own(op.s)); const s = S(op.s); s.tk = s.tk || {};
        if (op.done) { s.tk.d = T.date; s.tk.at = ''; } else { need(/^\d\d:\d\d$/.test(op.at || ''), 'שעה לא תקינה'); s.tk.at = op.at; s.tk.ad = T.date; } break; }
      case 'cfgTreats': { need(isT); need(Array.isArray(op.list) && op.list.length >= 1 && op.list.length <= 12, 'צריך לפחות פינוק אחד');
        C.treats = op.list.map(x => String(x || '').trim().slice(0, 40)).filter(Boolean); need(C.treats.length, 'צריך לפחות פינוק אחד'); break; }
      case 'cfgLevels': { need(isT); const L = (op.list || []).map(x => Math.round(+x)); need(L.length === 3, 'צריך 3 שלבים');
        need(L[0] > 0 && L[0] < L[1] && L[1] < L[2] && L[2] <= 100000, 'כל שלב צריך להיות גדול מהקודם'); C.lv = [0, ...L]; break; }
      case 'zrFix': { need(isT); const s = S(op.s), d = String(op.d || ''); need(/^\d{4}-\d\d-\d\d$/.test(d), 'תאריך לא תקין'); need(d <= T.date, 'אי אפשר לתקן יום עתידי');
        const on = zrOn(s, d); s.zd = s.zd || {};
        if (op.on && op.ts >= ZR2_FROM) { need(!on, 'כבר מסומן כזריז ביום הזה'); need(il(Date.parse(d + 'T12:00:00Z')).dow <= 4, 'זריזין רק מראשון עד חמישי'); zrMark(s, d, hid('zf'), op.ts, TEACHER, 1); break; }
        if (op.on) { need(!on, 'כבר מסומן כזריז ביום הזה'); s.zd[d] = 1; s.zr += 1; hist(s, { p: '☀️', t: `תיקון: זריז ב-${d.slice(8)}/${d.slice(5, 7)}`, who: TEACHER, z: 1 }); crunch(s); }
        else { need(on, 'היום הזה לא מסומן כזריז'); delete s.zd[d]; const h = s.hist.find(x => x.z > 0 && !x.u && zrDate(x) === d); const k = h ? h.z : 1; if (h) h.u = 1;
          s.zr -= k; while (s.zr < 0 && s.crunches.length) { s.crunches.pop(); s.zr += 15; } if (s.zr < 0) s.zr = 0; if (s.zrDay === d) s.zrDay = ''; } break; }
      case 'annAdd': { need(isT); const tx = String(op.tx || '').trim().slice(0, 200); need(tx, 'כתוב את ההודעה'); const days = Math.min(30, Math.max(1, Math.round(+op.days || 3)));
        const A = st.cls.ann || (st.cls.ann = []); const to = Number.isInteger(op.s) && st.students[op.s] ? op.s : -1;
        A.unshift({ id: hid('a'), e: String(op.e || '🎉').slice(0, 8), tx, until: op.ts + days * 864e5, s: to, w: [] }); if (A.length > 20) A.length = 20; break; }
      // send a mazal tov to the student of an announcement (no points)
      case 'wish': { const a = (st.cls.ann || []).find(x => x.id === op.id); need(a && a.s >= 0 && st.students[a.s], 'אין למי לשלוח');
        need(op.ts < a.until, 'ההודעה כבר הסתיימה'); need(!(r === 'student' && op.a === a.s), 'אי אפשר לשלוח לעצמך 🙂');
        const key = isT ? 't' : r[0] + op.a; a.w = a.w || []; need(!a.w.includes(key), 'כבר שלחת מזל טוב 🎉'); a.w.push(key);
        const fs = isT ? null : S(op.a), from = isT ? TEACHER : r === 'parent' ? 'הורי ' + (fs.first || fs.name) : (fs.name || fs.first);
        hist(S(a.s), { p: '🎉', t: from + (r === 'parent' ? ' שלחו' : ' שלח') + ' לך מזל טוב!', who: from }); break; }
      // class committee elections (ועד הכיתה): teacher opens registration -> voting -> publishes winners
      case 'elSet': { need(isT); const E = st.cls.el || (st.cls.el = { stage: 'off', seats: 3, cands: [], votes: {}, win: [] });
        if (op.stage) { need(['off', 'reg', 'vote', 'done'].includes(op.stage)); if (op.stage === 'vote') need(E.cands.length >= 1, 'עוד אין מועמדים');
          if (op.stage === 'reg' && op.fresh) { E.cands = []; E.votes = {}; E.win = []; } E.stage = op.stage; E.v = (E.v || 0) + 1; }
        if (op.seats != null) { const k = Math.round(+op.seats); need(k >= 1 && k <= 10, 'מספר מקומות לא תקין'); E.seats = k; } break; }
      case 'elReg': { const E = st.cls.el; need(E && E.stage === 'reg', 'ההרשמה סגורה'); need(r === 'student' || isT); need(own(op.s)); S(op.s);
        E.cands = E.cands.filter(c => c.s !== op.s); if (!op.off) { const tx = String(op.tx || '').trim().slice(0, 300); need(tx.length >= 5, 'כתוב בקצרה למה אתה רוצה ומה תעשה');
          E.cands.push({ s: op.s, tx, ts: op.ts }); } break; }
      case 'elVote': { const E = st.cls.el; need(E && E.stage === 'vote', 'ההצבעה לא פתוחה'); need(r === 'student'); E.votes = E.votes || {}; need(!E.votes[op.a] && !E.voted, 'כבר הצבעת 🙂');
        const L = [...new Set((op.list || []).map(Number))]; need(L.length >= 1 && L.length <= E.seats, `אפשר לבחור עד ${E.seats} מועמדים`);
        L.forEach(i => need(E.cands.some(c => c.s === i), 'מועמד לא קיים')); E.votes[op.a] = L; break; }
      case 'elWin': { need(isT); const E = st.cls.el; need(E, 'אין בחירות'); const L = [...new Set((op.list || []).map(Number))]; L.forEach(i => S(i)); need(L.length >= 1, 'בחר את הנבחרים');
        E.win = L; E.stage = 'done'; E.v = (E.v || 0) + 1; break; }
      // quizzes (no points, a grade the teacher sees)
      case 'quizSet': { need(isT); const title = String(op.title || '').trim().slice(0, 80); need(title, 'כתוב שם לבוחן');
        const qs = (op.qs || []).slice(0, 30).map(x => ({ q: String(x.q || '').slice(0, 300), o: (x.o || []).slice(0, 6).map(y => String(y).slice(0, 200)), a: Math.round(+x.a) }));
        need(qs.length >= 1, 'אין שאלות'); qs.forEach((x, i) => need(x.q && x.o.length >= 2 && x.a >= 0 && x.a < x.o.length, `בשאלה ${i + 1} חסרה תשובה נכונה (✓)`));
        const Q = st.cls.quizzes || (st.cls.quizzes = []); Q.unshift({ id: hid('q'), title, qs, open: 1, res: {} }); if (Q.length > 30) Q.length = 30; break; }
      case 'quizOpen': { need(isT); const z = (st.cls.quizzes || []).find(x => x.id === op.id); need(z); z.open = op.open ? 1 : 0; break; }
      case 'quizUntil': { need(isT); const z = (st.cls.quizzes || []).find(x => x.id === op.id); need(z); z.until = op.until ? +op.until : 0; break; }
      case 'quizDel': { need(isT); st.cls.quizzes = (st.cls.quizzes || []).filter(x => x.id !== op.id); break; }
      case 'praise': { need(r === 'parent' && own(op.s)); const s = S(op.s); const tx = String(op.tx || '').trim().slice(0, 140); need(tx.length >= 2, 'כתבו כמה מילים');
        const n = (s.hist || []).filter(h => h.who === 'ההורים' && h.pr && il(h.ts).date === T.date).length; need(n < 3, 'אפשר לשלוח עד 3 הודעות ביום');
        hist(s, { p: '💌', t: 'מילה טובה מההורים: ' + tx, who: 'ההורים', pr: 1 }); break; }
      case 'msgAck': { need(r === 'parent' && own(op.s)); const s = S(op.s); need(s.msg, 'אין הודעה'); need(!(s.msgAck && s.msgAck.tx === s.msg), 'כבר אישרתם את ההודעה');
        s.msgAck = { tx: s.msg, ts: op.ts, treat: op.treat ? 1 : 0 }; if (op.treat) { add(s, 2, 'פינוק מההורים על ההודעה מהמחנך', 'ההורים'); s.hist[0].ack = 1; } break; }
      case 'quizGrade': { need(isT); const z = (st.cls.quizzes || []).find(x => x.id === op.id); need(z, 'המבדק לא נמצא'); S(op.s); z.res = z.res || {};
        if (op.sc === '' || op.sc == null) { if (z.res[op.s] && z.res[op.s].m) delete z.res[op.s]; break; }
        const v = Math.round(+op.sc); need(v >= 0 && v <= 100, 'ציון בין 0 ל-100'); const old = z.res[op.s] || {};
        z.res[op.s] = { ans: old.ans || z.qs.map(() => -1), ok: old.ok != null ? old.ok : null, sc: v, ts: op.ts, m: 1 }; break; }
      case 'quizAns': { need(r === 'student'); const z = (st.cls.quizzes || []).find(x => x.id === op.id); need(z, 'הבוחן לא נמצא'); need(z.open, 'הבוחן סגור'); need(!z.until || op.ts <= z.until, 'הזמן לענות על המבדק נגמר');
        z.res = z.res || {}; need(!z.res[op.a] && !z.mine, 'כבר ענית על הבוחן הזה'); const ans = (op.ans || []).map(Number); need(ans.length === z.qs.length, 'צריך לענות על כל השאלות');
        const known = z.qs.every(x => x.a != null); const ok = known ? ans.filter((v, i) => v === z.qs[i].a).length : null;
        z.res[op.a] = { ans, ok, sc: ok == null ? null : Math.round(ok / z.qs.length * 100), ts: op.ts }; break; }
      case 'annDel': { need(isT); st.cls.ann = (st.cls.ann || []).filter(a => a.id !== op.id); break; }
      case 'msg': { need(isT); S(op.s).msg = String(op.tx || '').slice(0, 500); break; }
      case 'iron': { need(r !== 'parent' && own(op.s)); need(op.ts >= CLS_OPEN, 'עוד לא נפתח'); const s = S(op.s), I = s.iron || (s.iron = { days: {}, wks: {}, goal: null });
        const d = isT && op.d ? String(op.d).slice(0, 10) : T.date; need(/^\d{4}-\d\d-\d\d$/.test(d)); need(!I.days[d], 'כבר סימנת אימון היום');
        const set = op.set === '1296' ? '1296' : '963'; const ex = {}; const E = op.ex || {};
        ['mtx', 'sq'].forEach(k => { const v = Math.round(+E[k] || 0); if (v > 0 && v <= 200) ex[k] = v; }); const ot = String(E.ot || '').trim().slice(0, 40); if (ot) ex.ot = ot;
        I.days[d] = { set, ex, ts: op.ts }; add(s, 2, `אימון נערי הברזל (${set === '963' ? '9·6·3' : '12·9·6'})`, 'נערי הברזל');
        const wk = il(Date.parse(d + 'T12:00:00Z')).wk, all = [0, 1, 2, 3, 4, 5, 6].every(k => { const x = new Date(wk + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return I.days[x.toISOString().slice(0, 10)]; });
        if (all && !I.wks[wk]) { I.wks[wk] = 1; add(s, IRON_WEEK, 'שבוע של ברזל! 7 אימונים ברצף', 'נערי הברזל'); hist(s, { p: '⚙️', t: 'השבוע שלך הפך לברזל', who: 'נערי הברזל' }); }
        break; }
      case 'ironDel': { need(isT); const s = S(op.s), I = s.iron; const d = String(op.d || ''); need(I && I.days[d], 'אין אימון ביום הזה'); delete I.days[d];
        const wk = il(Date.parse(d + 'T12:00:00Z')).wk; add(s, -2, 'ביטול אימון נערי הברזל', TEACHER);
        if (I.wks[wk]) { delete I.wks[wk]; add(s, -IRON_WEEK, 'ביטול בונוס שבוע של ברזל', TEACHER); } break; }
      case 'ironGoal': { need(r !== 'parent' && own(op.s)); const s = S(op.s), I = s.iron || (s.iron = { days: {}, wks: {}, goal: null });
        const n = Math.round(+op.n), m = Math.round(+op.mtx || 0); need(n >= 1 && n <= 7, 'בין 1 ל-7 אימונים'); need(m >= 0 && m <= 500); I.goal = { n, mtx: m }; break; }
      case 'redeem': { need(r !== 'parent' && own(op.s)); const s = S(op.s), p = C.prizes.find(x => x.id === op.pz); need(p, 'הפרס לא קיים'); need(!p.cls, 'זה פרס כיתתי, הוא נפתח כשהכיתה מגיעה לפסגה'); need(p.stock == null || p.stock > 0, 'הפרס אזל'); need(s.wallet >= p.cost, 'אין מספיק נקודות');
        s.wallet -= p.cost; if (p.stock != null) p.stock--; hist(s, { p: '🎁', t: 'בחרת פרס: ' + p.name, who: 'בנק הפרסים', w: -p.cost, pz: p.id }); feed({ s: s.name, p: '🎁', t: 'ביקש פרס: ' + p.name, who: 'בנק הפרסים' }); break; }
      case 'cfgPrizes': { need(isT); need(Array.isArray(op.list) && op.list.length <= 40); const seen = new Set();
        C.prizes = op.list.map((x, k) => { const c = Math.round(+x.cost), st0 = x.stock === '' || x.stock == null ? null : Math.round(+x.stock); need(String(x.name || '').trim(), 'לכל פרס צריך שם'); need(c > 0 && c <= 5000, 'מחיר לא תקין');
          need(st0 == null || (st0 >= 0 && st0 <= 999), 'מלאי לא תקין'); let id = String(x.id || '').slice(0, 20) || hid('p' + k); if (seen.has(id)) id = hid('p' + k); seen.add(id);
          const img = /^v\/[a-z0-9-]+\.webp$/.test(String(x.img || '')) ? x.img : undefined;
          const ic = /^[a-z0-9]{1,12}$/.test(String(x.ic || '')) ? x.ic : undefined; const sub = String(x.sub || '').trim().slice(0, 60) || undefined;
          return { id, e: String(x.e || '🎁').slice(0, 8), name: String(x.name).trim().slice(0, 60), cost: c, stock: st0, img, ic, sub, cls: x.cls ? 1 : undefined }; }); break; }
      case 'cfgDeeds': { need(isT); const cats = op.cats; need(cats && typeof cats === 'object'); const out = {}; const ks = Object.keys(cats).slice(0, 15);
        ks.forEach(k => { const name = String(k).trim().slice(0, 40); need(name, 'לכל קטגוריה צריך שם'); need(Array.isArray(cats[k]));
          out[name] = cats[k].slice(0, 30).map(d => { const pp = Math.round(+d[2]); need(String(d[1] || '').trim(), 'לכל פעולה צריך שם'); need(pp > 0 && pp <= 50, 'ניקוד בין 1 ל-50'); return [String(d[0] || '⭐').slice(0, 8), String(d[1]).trim().slice(0, 140), pp]; }); });
        C.cats = out; break; }
      case 'cfgHome': { need(isT); need(Array.isArray(op.list) && op.list.length <= 20);
        C.home = op.list.map(d => { const pp = Math.round(+d[2]); need(String(d[1] || '').trim(), 'לכל פעולה צריך שם'); need(pp > 0 && pp <= 20, 'ניקוד בין 1 ל-20'); return [String(d[0] || '🏡').slice(0, 8), String(d[1]).trim().slice(0, 140), pp]; }); break; }
      case 'peer': { need(r !== 'parent' && own(op.s)); const s = S(op.s), f = S(op.to); need(+op.to !== +op.s); need(s.gave !== T.date, 'כבר נתת היום');
        const why = WHY.includes(op.why) ? op.why : WHY[0]; s.gave = T.date; add(f, 5, why, 'מחבר: ' + s.name); break; }
      case 'goal': { need(r !== 'parent' && own(op.s)); const s = S(op.s), tg = Math.round(+op.tg); need(tg >= 65 && tg <= 100, 'היעד צריך להיות בין 65 ל-100');
        if (!op.test && op.sub && op.ts < LEGACY_GOALS) { if (KEEP_SUB.test(op.sub)) s.goals.unshift({ id: hid('g'), sub: op.sub, target: tg, grade: null, st: 'pending' }); break; }
        const te = (st.cls.tests || []).find(x => x.id === op.test); need(te, 'אין כרגע מבחן פתוח להצבת יעד'); need(isT || op.ts <= te.until, 'הזמן להצבת יעד למבחן הזה נגמר');
        const ex = s.goals.find(g => g.test === te.id);
        if (ex) { need(ex.st === 'pending' || ex.st === 'no', 'המחנך כבר אישר את היעד שלך'); ex.target = tg; ex.st = 'pending'; ex.note = ''; }
        else s.goals.unshift({ id: hid('g'), test: te.id, sub: te.sub, target: tg, grade: null, st: 'pending' });
        if (s.goals.length > 40) s.goals.length = 40; break; }
      case 'testOpen': { need(isT); const sub = String(op.sub || '').trim().slice(0, 40), u = +op.until; need(sub, 'בחר מקצוע'); need(u > op.ts, 'השעה שבחרת כבר עברה');
        const T0 = st.cls.tests || (st.cls.tests = []); T0.unshift({ id: hid('t'), sub, until: u, ts: op.ts }); if (T0.length > 30) T0.length = 30; break; }
      case 'testDel': { need(isT); st.cls.tests = (st.cls.tests || []).filter(x => x.id !== op.id); break; }
      case 'goalOk': case 'goalNo': { need(isT); const s = S(op.s), g = s.goals.find(x => x.id === op.g); need(g && (g.st || (g.grade == null ? 'pending' : '')) === 'pending', 'היעד כבר טופל');
        g.st = op.t === 'goalOk' ? 'ok' : 'no'; g.note = op.t === 'goalNo' ? String(op.note || '').trim().slice(0, 200) : ''; g.nts = op.ts; break; }
      case 'goalRes': { need(isT); const s = S(op.s), g = s.goals.find(x => x.id === op.g); need(g && g.st === 'ok' && !g.res, 'היעד כבר סומן');
        g.res = op.hit ? 'hit' : 'miss'; if (op.hit) add(s, 5, `בונוס: עמד ביעד במבחן ב${g.sub} (${g.target})`, TEACHER); break; }
      case 'grade': { need(isT); const s = S(op.s), g = s.goals.find(x => x.id === op.g); need(g && g.grade == null); const v = Math.round(+op.v); need(v >= 0 && v <= 100);
        g.grade = v; if (v >= g.target) { add(s, 8, `עמד ביעד ב${g.sub} (${v}/${g.target}), למדליה`, TEACHER); add(s, 5, `בונוס מבחן ב${g.sub}`, TEACHER); } break; }
      case 'sleepSet': { need(own(op.s)); const s = S(op.s), ok = x => /^\d\d:\d\d$/.test(x); if (ok(op.bed)) s.sleep.bed = op.bed; if (ok(op.wake)) s.sleep.wake = op.wake; break; }
      case 'bed': { need(r === 'parent' || isT); need(own(op.s)); const s = S(op.s), d = s.sleep.days[T.date] = s.sleep.days[T.date] || {}; need(!d.b, 'כבר סומן');
        d.b = 1; s.sleep.nights++; add(s, 5, 'הלך לישון בזמן 🌙', 'ההורים');
        if (s.sleep.nights >= 5) { s.sleep.nights = 0; s.sleepBadge = 1; add(s, 5, '5 לילות בזמן! ישן כמו אלוף 🌙', 'בונוס שינה'); } break; }
      case 'wake': { need(r === 'parent' || isT); need(own(op.s)); const s = S(op.s), d = s.sleep.days[T.date] = s.sleep.days[T.date] || {}; need(!d.w, 'כבר סומן');
        d.w = 1; add(s, 2, 'קם בזמן ☀️', 'ההורים'); break; }
      case 'flavor': { need(r !== 'parent' && own(op.s)); need(FLAVORS.includes(op.f)); S(op.s).flavor = op.f; break; }
      case 'donate': { need(r !== 'parent' && own(op.s)); const s = S(op.s), v = +op.v; need([10, 25, 50].includes(v)); need(s.wallet >= v, 'אין מספיק נקודות');
        s.wallet -= v; s.donated += v; st.cls.bonus += v; hist(s, { p: '💛', t: `תרמת ${v} נקודות לכיתה`, who: 'תרומה', w: -v, b: v }); break; }
      case 'checkin': { need(r !== 'parent' && own(op.s)); const s = S(op.s); need(!s.arr.some(x => x.d === T.date), 'כבר נרשמת היום');
        if (C.loc && !isT) { need(isFinite(+op.lat) && isFinite(+op.lng), 'צריך לאשר גישה למיקום כדי להירשם');
          need(dist(+op.lat, +op.lng, C.loc.lat, C.loc.lng) <= C.loc.r, 'אפשר להירשם רק כשנמצאים בישיבה'); }
        if (!isT && op.ts >= SUNTHU_FROM) { need(T.dow <= 4, 'בשישי ובשבת אין רישום לתפילה'); need(T.min >= 420 && T.min <= 540, 'אפשר ללחוץ "הגעתי" רק בין 7:00 ל-9:00'); }
        else if (!isT) need(T.min >= 420 && T.min <= 660, 'אפשר ללחוץ "הגעתי" רק בין 7:00 ל-11:00');
        s.arr.push({ d: T.date, t: T.min });
        if (op.ts >= TWO_FROM) { if (T.min <= 450) add(s, 2, 'נרשם לתפילה לפני 7:30', 'תפילה'); else if (T.min <= 480) add(s, 0.5, 'נרשם לתפילה עד 8:00', 'תפילה'); }
        else if (T.min <= 480) add(s, op.ts >= HALF_FROM ? 0.5 : 2, 'נרשם לתפילה עד 8:00', 'תפילה');
        if (op.ts >= ZR2_FROM) { /* zariz only after the teacher approves (zr op) */ }
        else if (T.date === AUTO_ZR_DAY && T.min <= 450) giveZr(s, T.date, T.wk, hid('az'), op.ts);
        else if (T.date === '2026-11-09' && T.min <= 450) zrMark(s, T.date, hid('az'), op.ts, TEACHER);
        if (s.deal && T.min <= s.deal.until) add(s, s.deal.pts, 'הגעה בזמן לתפילה 🎯', TEACHER); break; }
      case 'deal': { need(isT); const s = S(op.s); s.dealSet = 1; if (op.off) { s.deal = null; break; }
        const u = Math.round(+op.until), p = Math.round(+op.pts); need(u >= 400 && u <= 660, 'שעה לא תקינה'); need(p > 0 && p <= 50, 'ניקוד לא תקין'); s.deal = { until: u, pts: p }; break; }
      case 'adj': { need(isT); const s = S(op.s), p = Math.round(+op.p); need(p && Math.abs(p) <= 1000, 'מספר לא תקין');
        const t = String(op.tx || '').trim().slice(0, 140) || (p > 0 ? 'תוספת נקודות' : 'הורדת נקודות');
        need(s.wallet + p >= 0 || p > 0, 'אין לו מספיק נקודות לשימוש להוריד'); s.points = Math.max(0, s.points + p); s.wallet = Math.max(0, s.wallet + p); const g = lockedG(op.ts) ? 0 : p; s.goalPts = Math.max(0, s.goalPts + g);
        s.wk[T.wk] = (s.wk[T.wk] || 0) + p; hist(s, { p, t, who: TEACHER, w: p, l: p, g }); break; }
      case 'undo': { need(isT); const s = S(op.s), h = s.hist.find(x => x.id === op.h); need(h, 'הפעולה לא נמצאה'); const sg = h.u ? 1 : -1; // undo, or bring back
        const w = h.w != null ? h.w : (typeof h.p === 'number' ? h.p : 0), l = h.l != null ? h.l : (typeof h.p === 'number' ? h.p : 0), g = h.g != null ? h.g : l;
        need(w || l || g || h.z || h.b, 'לפעולה הזו אין מה לבטל');
        s.wallet = Math.max(0, s.wallet + sg * w); s.points = Math.max(0, s.points + sg * l); s.goalPts = Math.max(0, s.goalPts + sg * g);
        if (h.b) st.cls.bonus = Math.max(0, st.cls.bonus + sg * h.b);
        if (h.pz) { const pr = C.prizes.find(x => x.id === h.pz); if (pr && pr.stock != null) pr.stock = Math.max(0, pr.stock - sg); }
        if (h.z) { s.zr += sg * h.z; while (s.zr < 0 && s.crunches.length) { s.crunches.pop(); s.zr += 15; } if (s.zr < 0) s.zr = 0; if (sg > 0) crunch(s); }
        h.u = h.u ? 0 : 1; break; }
      case 'reset': { need(isT); const s = S(op.s); const bak = JSON.parse(JSON.stringify(s)); delete bak.bak;
        const f = newStudent(s.id, s.name); f.first = s.first; f.bak = bak; st.students[+op.s] = f; break; }
      case 'restore': { need(isT); const s = S(op.s); need(s.bak, 'אין נתונים לשחזר'); const b = s.bak; b.name = s.name; b.first = s.first; st.students[+op.s] = b; break; }
      case 'agentSet': { need(isT); S(op.idx); st.cls.agent = { date: T.date, idx: +op.idx, status: 'pending' }; break; }
      case 'agentRes': { need(isT); let ag = st.cls.agent;
        if (!(ag && ag.date === T.date)) { S(op.idx); ag = st.cls.agent = { date: T.date, idx: +op.idx, status: 'pending' }; }
        need(ag.status === 'pending', 'הסוכן של היום כבר סומן');
        ag.status = op.ok ? 'yes' : 'no'; if (op.ok) { st.cls.bonus += 10; st.cls.revealed.unshift(S(ag.idx).name); st.cls.revealed.length = Math.min(st.cls.revealed.length, 20); } break; }
      case 'aramSet': { need(isT); need(Array.isArray(op.list)); const nl = op.list.slice(0, 10).map(w => [String(w[0] || '').slice(0, 60), String(w[1] || '').slice(0, 120)]); if (JSON.stringify(nl) !== JSON.stringify(st.cls.aram)) st.cls.aramV = (st.cls.aramV || 1) + 1; st.cls.aram = nl; break; }
      case 'aramMark': { need(r === 'parent' || isT); need(own(op.s)); need(isT || op.ts < NO_PARENT_ARAM, 'הנקודות על המילים בארמית ניתנות עכשיו רק בבוחן של התלמיד'); const s = S(op.s); need(s.aramDay !== T.date, 'כבר סומן היום'); if (op.ts >= ARAM_ONCE) { need(s.aramV !== (st.cls.aramV || 1), 'כבר קיבל נקודות על המילים האלה. כשיהיו מילים חדשות אפשר שוב'); s.aramV = st.cls.aramV || 1; } s.aramDay = T.date; feed({ s: s.name, p: 2, t: 'אמר את המילים בארמית בעל פה', who: 'הורים' }); add(s, 2, 'אמר בעל פה את המילים בארמית', 'ההורים'); break; }
      case 'aramQuiz': { need(r !== 'parent' && own(op.s)); const s = S(op.s), A = st.cls.aram || [], V = st.cls.aramV || 1; need(A.length, 'אין מילים');
        need(s.aramV !== V, 'כבר קיבלת נקודות על המילים האלה'); const ans = op.ans || {}; need(A.every((w, i) => ans[i] === w[1]), 'לא כל התשובות נכונות');
        s.aramV = V; s.aramDay = T.date; add(s, 5, 'ענה נכון על כל המילים בארמית 📜', 'בוחן ארמית'); break; }
      case 'init': { need(isT); const s = S(op.s); need(VALUES.includes(op.val)); const tx = String(op.tx || '').trim().slice(0, 140);
        s.values[op.val] = (s.values[op.val] || 0) + 1; add(s, 10, `יוזמה מבורכת (${op.val})${tx ? ': ' + tx : ''}`, TEACHER); break; }
      case 'grp': { need(isT); const tr = TREATS.includes(op.treat) ? op.treat : TREATS[0]; const L = [...new Set(op.list || [])]; need(L.length >= 2, 'חבורה = לפחות 2 תלמידים');
        L.forEach(i => { const s = S(i); add(s, 10, 'למד בחבורה למבחן', TEACHER); hist(s, { p: tr.split(' ')[0], t: `למדתם בחבורה למבחן: ${tr.slice(3)} עלינו!`, who: TEACHER }); }); break; }
      default: throw new Bad('פעולה לא מוכרת');
    }
    st.n = op.i + 1;
    return st;
  }
  // replay: bad ops are skipped (they change nothing)
  function replay(st, ops) { ops.forEach(op => { const snap = JSON.stringify(st); try { apply(st, op); } catch (e) { if (!(e instanceof Bad)) throw e; Object.assign(st, JSON.parse(snap)); st.n = op.i + 1; } }); return st; }
  // whole-year history for reports: replay everything from the start, without the per-op safety copy
  function fullHist(roster, ops) { const keep = HIST_MAX; HIST_MAX = 1e6; const st = init(roster);
    try { ops.forEach(op => { try { apply(st, op); } catch (e) { if (!(e instanceof Bad)) throw e; st.n = op.i + 1; } }); syncRoster(st, roster); } finally { HIST_MAX = keep; } return st; }
  // try an op on a copy: returns error text or ''
  function check(st, op) { try { apply(JSON.parse(JSON.stringify(st)), op); return ''; } catch (e) { if (e instanceof Bad) return e.message; throw e; } }

  // the daily secret agent: same answer all day, unknown to students
  function agentFor(st, date, secret) {
    const ag = st.cls.agent; if (ag && ag.date === date) return ag;
    let h = 2166136261; const str = secret + '|' + date; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return { date, idx: h % st.students.length, status: 'pending' };
  }

  const KR = { CLS_OPEN, IRON_WEEK, zrOn, zrDate, wkDays, tparts, homeLimit, dist, newStudent, defCfg, CATS, HOME, PRIZES, FLAVORS, VALUES, WHY, SUBJ, TREATS, TEACHER, il, init, syncRoster, apply, replay, fullHist, check, agentFor, Bad };
  G.KR = KR;
})(typeof window !== 'undefined' ? window : globalThis);
