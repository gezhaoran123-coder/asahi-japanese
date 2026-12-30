/* Full-word checks for Japanese keyboards and direct romaji entry. */
(() => {
  'use strict';

  const readings = new Map(AsahiCore.kana.map(({h,ro}) => [h,[ro]]));
  const variants = {
    'し':'shi si', 'ち':'chi ti', 'つ':'tsu tu', 'ふ':'fu hu',
    'じ':'ji zi', 'ぢ':'ji di', 'づ':'zu du',
    'いぇ':'ye', 'うぃ':'wi', 'うぇ':'we', 'うぉ':'wo',
    'ふぁ':'fa', 'ふぃ':'fi', 'ふぇ':'fe', 'ふぉ':'fo',
    'ゔ':'vu', 'ゔぁ':'va', 'ゔぃ':'vi', 'ゔぇ':'ve', 'ゔぉ':'vo',
    'しぇ':'she sye', 'ちぇ':'che tye', 'じぇ':'je jye zye',
    'てぃ':'ti thi', 'でぃ':'di dhi', 'とぅ':'tu twu', 'どぅ':'du dwu',
    'でゅ':'dyu dhu','てゅ':'tyu thu','ふゅ':'fyu','うぁ':'wa wha',
    'くぁ':'kwa qa','くぃ':'kwi qi','くぇ':'kwe qe','くぉ':'kwo qo',
    'しぃ':'shii syi','すぃ':'si swi','とぉ':'too two',
    'つぁ':'tsa', 'つぃ':'tsi', 'つぇ':'tse', 'つぉ':'tso',
    'ぁ':'xa la', 'ぃ':'xi li', 'ぅ':'xu lu', 'ぇ':'xe le', 'ぉ':'xo lo',
    'ゃ':'xya lya', 'ゅ':'xyu lyu', 'ょ':'xyo lyo', 'っ':'xtu ltu xtsu ltsu'
  };
  for (const [letter,tail] of [['ゃ','a'],['ゅ','u'],['ょ','o']]) {
    for (const [stem,prefixes] of [['し',['sh','sy','shy']],['ち',['ch','ty','cy']],
                                   ['じ',['j','jy','zy']],['ぢ',['j','dy']]]) {
      variants[stem+letter] = prefixes.map(prefix=>prefix+tail).join(' ');
    }
  }
  for (const [kana,latin] of Object.entries(variants)) readings.set(kana,latin.split(' '));

  // As standalone particles the learner must type the written character, not its sound.
  const writtenParticles = new Set(['は','を','へ']);
  const finalWa = new Set(['こんにちは','こんばんは','では','それでは','じつは','ほんとうは']);
  const macrons = {a:'ā',i:'ī',u:'ū',e:'ē',o:'ō'};
  const accents = {'â':'ā','î':'ī','û':'ū','ê':'ē','ô':'ō'};
  const cache = new Map();

  function normalize(s) {
    return String(s ?? '').normalize('NFKC').toLowerCase().replace(/\s+/gu,'')
      .replace(/[ァ-ヶ]/gu, ch=>String.fromCodePoint(ch.codePointAt(0)-96));
  }
  function reading(word) {
    return normalize(writtenParticles.has(word.term) ? word.term : word.kana || word.term);
  }
  function syllables(kana) {
    const units=[];
    for(let i=0;i<kana.length;i++) {
      const pair=kana.slice(i,i+2);
      if(pair.length===2 && readings.has(pair)) {
        units.push(pair);
        i++;
      } else units.push(kana[i]);
    }
    return units;
  }
  function formsFor(unit) {
    const choices = readings.get(unit);
    if (!choices) return [];
    if (unit.length===1) return choices;
    // IME users can type the base and then a small character separately.
    const more=readings.get(unit[0]).flatMap(head=>readings.get(unit[1]).map(tail=>head+tail));
    return choices.concat(more);
  }
  function doubled(choices) {
    const forms=[];
    for (const next of choices) {
      if (next.startsWith('ch')) forms.push('t'+next);
      if (/^[bcdfghjklmpqrstvwxyz]/.test(next)) forms.push(next[0]+next);
      for (const small of readings.get('っ')) forms.push(small+next);
    }
    return forms;
  }
  function romanForms(kana) {
    if (cache.has(kana)) return cache.get(kana);
    const units=syllables(kana);
    let forms=new Set(['']);
    for(let i=0;i<units.length;i++) {
      const unit=units[i], next=units[i+1] || '';
      let choices=formsFor(unit);
      if (unit==='ん') {
        // Without the separator, konya would be こにゃ and genin would be げにん.
        choices=/^[あいうえおやゆよ]/.test(next) ? ["n'",'nn','xn'] : ['n','nn',"n'",'xn'];
        if (/^[ばびぶべぼぱぴぷぺぽまみむめも]/.test(next)) choices.push('m');
      } else if (unit==='っ' && next) {
        choices=doubled(formsFor(next));
        i++;
      } else if (unit==='は' && !next && finalWa.has(kana)) {
        choices=['wa','ha'];
      }
      const extended=new Set();
      for (const prefix of forms) {
        const last=prefix.slice(-1);
        if (unit==='ー' && macrons[last]) {
          extended.add(prefix+'-');
          extended.add(prefix+last);
          extended.add(prefix.slice(0,-1)+macrons[last]);
        } else {
          for(const suffix of choices) extended.add(prefix+suffix);
          // Preserve vowel length: きょう accepts kyou and kyō, never kyo.
          if(macrons[last] && (choices[0]===last || (last==='o' && unit==='う')))
            extended.add(prefix.slice(0,-1)+macrons[last]);
        }
      }
      forms=extended;
    }
    cache.set(kana, forms);
    return forms;
  }
  function romaji(word) {
    return romanForms(reading(word)).values().next().value || '';
  }
  function matches(word,input) {
    if (!word || typeof input!=='string') return false;
    const text=normalize(input);
    if (!text) return false;
    const kana=reading(word);
    const spelling=globalThis.AsahiSpellings?.[word.term];
    if (text===normalize(word.term) || text===kana || (spelling && text===normalize(spelling))) return true;
    const latin=text.replace(/[’‘]/g,"'").replace(/[âîûêô]/g,c=>accents[c]).replace(/ー/g,'-');
    return romanForms(kana).has(latin);
  }

  globalThis.AsahiSpellCore={matches,romaji};
})();
