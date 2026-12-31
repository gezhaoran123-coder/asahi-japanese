/* Shared learning data and date computations. No remote requests are needed. */
(() => {
  'use strict';
  const categories = ['清音', '浊音', '半浊音', '拗音'];
  const definitions = [
    [0, 'a', 'あいうえお', 'a i u e o'],
    [0, 'k', 'かきくけこ', 'ka ki ku ke ko'],
    [0, 's', 'さしすせそ', 'sa shi su se so'],
    [0, 't', 'たちつてと', 'ta chi tsu te to'],
    [0, 'n', 'なにぬねの', 'na ni nu ne no'],
    [0, 'h', 'はひふへほ', 'ha hi fu he ho'],
    [0, 'm', 'まみむめも', 'ma mi mu me mo'],
    [0, 'y', 'や_ゆ_よ', 'ya _ yu _ yo'],
    [0, 'r', 'らりるれろ', 'ra ri ru re ro'],
    [0, 'w', 'わ___を', 'wa _ _ _ wo'],
    [0, '撥', 'ん____', 'n _ _ _ _'],
    [1, 'g', 'がぎぐげご', 'ga gi gu ge go'],
    [1, 'z', 'ざじずぜぞ', 'za ji zu ze zo'],
    [1, 'd', 'だぢづでど', 'da ji zu de do'],
    [1, 'b', 'ばびぶべぼ', 'ba bi bu be bo'],
    [2, 'p', 'ぱぴぷぺぽ', 'pa pi pu pe po'],
    [3, 'ky', 'きゃ きゅ きょ', 'kya kyu kyo'],
    [3, 'sh', 'しゃ しゅ しょ', 'sha shu sho'],
    [3, 'ch', 'ちゃ ちゅ ちょ', 'cha chu cho'],
    [3, 'ny', 'にゃ にゅ にょ', 'nya nyu nyo'],
    [3, 'hy', 'ひゃ ひゅ ひょ', 'hya hyu hyo'],
    [3, 'my', 'みゃ みゅ みょ', 'mya myu myo'],
    [3, 'ry', 'りゃ りゅ りょ', 'rya ryu ryo'],
    [3, 'gy', 'ぎゃ ぎゅ ぎょ', 'gya gyu gyo'],
    [3, 'j',  'じゃ じゅ じょ', 'ja ju jo'],
    [3, 'by', 'びゃ びゅ びょ', 'bya byu byo'],
    [3, 'py', 'ぴゃ ぴゅ ぴょ', 'pya pyu pyo']
  ];
  const kana = [];
  const rows = definitions.map(([cat, row, letters, romaji]) => {
    const roman = romaji.split(' ');
    const items = (cat === 3 ? letters.split(' ') : [...letters]).map((h, col) => {
      if (h === '_') return null;
      const k = Array.from(h, c => String.fromCodePoint(c.codePointAt(0) + 96)).join('');
      const ro = roman[col];
      const hint = ['ji', 'zu'].includes(ro) ? row + ' 行' : '';
      const entry = { id:kana.length, cat, row, col, h, k, ro, hint };
      kana.push(entry);
      return entry;
    });
    return {cat, row, items};
  });
  const groups = categories.map((name, index) => ({
    index, name, items:kana.filter(item => item.cat === index),
    rows:rows.filter(row => row.cat === index)
  }));

  // Linked browsers switch daily decks together, even across time zones.
  let calendar,calendarZone;
  function dateKey(now = new Date(),zone=globalThis.AsahiAccount?.zone) {
    if(zone){
      try{
        if(!calendar||calendarZone!==zone){
          calendar=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
          calendarZone=zone;
        }
        const parts=Object.fromEntries(calendar.formatToParts(now).map(x=>[x.type,x.value]));
        return parts.year+'-'+parts.month+'-'+parts.day;
      }catch{/* Devices without timezone data keep using their local calendar. */}
    }
    const pad = n => String(n).padStart(2, '0');
    return [now.getFullYear(), pad(now.getMonth()+1), pad(now.getDate())].join('-');
  }
  function ordinal(key) {
    return Date.parse(key + 'T00:00:00Z') / 86400000;
  }
  function shiftDate(key, days) {
    return new Date((ordinal(key)+days)*86400000).toISOString().slice(0,10);
  }
  function elapsed(start, day) {
    return Math.max(0, ordinal(day)-ordinal(start));
  }
  function streak(today, completed) {
    let last = completed.has(today) ? today : shiftDate(today,-1);
    let count = 0;
    while (completed.has(last)) { count++; last = shiftDate(last,-1); }
    return count;
  }

  // Each round covers every word once. Later rounds mix earlier topic groups.
  function wordIds(sinceFirstDay, count) {
    if (count < 20 || count % 20) throw Error('词库需要按每天 20 词分组');
    const days = count / 20;
    const round = Math.floor(sinceFirstDay / days);
    const day = sinceFirstDay % days;
    const step = round % days;
    // Shift columns separately so the first deck of a new round cannot
    // contain a word from the last deck of the previous round.
    return Array.from({length:20}, (_, i) => {
      const column = (i + 7 * round) % 20;
      const offset = (step * (column % Math.max(1, days-1))) % days;
      return ((day + offset) % days) * 20 + column;
    });
  }

  function present(value) {
    return typeof value === 'string' ? !!value.trim() : Array.isArray(value) && value.length > 0;
  }
  function full(pair) { return !!pair && present(pair.h) && present(pair.k); }
  function matches(value, correct) {
    return typeof value === 'string' && value.trim().normalize('NFKC') === correct;
  }
  function countAnswered(quiz, list = kana) {
    return list.filter(item => full(quiz.answers[item.id])).length;
  }
  // Drawings and paper responses are deliberately assessed by the learner.
  function grade(item, quiz) {
    const pair = quiz.answers[item.id] || {};
    const manual = quiz.paper || Array.isArray(pair.h) || Array.isArray(pair.k);
    if (manual) return quiz.marks[item.id] ?? 'check';
    if (!present(pair.h) && !present(pair.k)) return 'blank';
    return matches(pair.h,item.h) && matches(pair.k,item.k) ? 'right' : 'wrong';
  }
  function resultCounts(quiz) {
    const counts = {right:0, wrong:0, blank:0, check:0};
    for (const item of kana) counts[grade(item,quiz)]++;
    return counts;
  }

  function blankDay() {
    return {
      quiz: {cursor:0, answers:{}, marks:{}, submitted:false, paper:false},
      learned:[], again:[], cursor:0, spelling:null
    };
  }

  // Store strokes on a 256 x 256 grid. Short strings keep 208 drawings small.
  function encodePoint(x,y) {
    const clamp = n => Math.max(0,Math.min(255,Math.round(n * 255)));
    return String.fromCharCode(256 + clamp(x),256 + clamp(y));
  }
  function decodeStroke(stroke) {
    const pts = [];
    for (let i=0; i+1<stroke.length; i+=2)
      pts.push([stroke.charCodeAt(i)-256,stroke.charCodeAt(i+1)-256]);
    return pts;
  }

  globalThis.AsahiCore = {categories, groups, kana, rows, dateKey, shiftDate,
    elapsed, streak, wordIds, present, full, matches, countAnswered, grade,
    resultCounts, blankDay, encodePoint, decodeStroke};
})();
