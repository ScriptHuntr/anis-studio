/* Anis Studio — dashboard mobile (vanilla JS, hors-ligne) */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const NF = new Intl.NumberFormat('fr-FR');
  const fmt = n => NF.format(Math.round(n));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const NOW = () => Date.now();

  let DATA = null, POSTS = [], PROFILE = null;

  /* ---------------- helpers dates (Alger = UTC+1) ---------------- */
  function alger(iso) {
    const t = new Date(String(iso).replace(' ', 'T'));
    return new Date(t.getTime() + 3600e3);
  }
  const dstr = d => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const dlong = d => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  const hhmm = d => `${String(d.getUTCHours()).padStart(2, '0')}h${String(d.getUTCMinutes()).padStart(2, '0')}`;
  function rel(d) {
    const h = (NOW() - new Date(String(d).replace(' ', 'T')).getTime()) / 36e5;
    if (h < 1) return "à l'instant";
    if (h < 24) return `il y a ${Math.round(h)} h`;
    const j = Math.round(h / 24);
    if (j === 1) return 'hier';
    if (j < 30) return `il y a ${j} j`;
    return dlong(alger(d));
  }

  /* ---------------- stats ---------------- */
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
  const med = a => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const strip = c => String(c || '').replace(/#[^\s#]+/g, '').replace(/@[\w.]+/g, '').replace(/\s+/g, ' ').trim();
  const hashCount = c => (String(c || '').match(/#[^\s#]+/g) || []).length;
  const instaUrl = code => `https://www.instagram.com/reel/${code}/`;

  function enrich(raw) {
    return raw.map(p => {
      const d = alger(p.taken_at);
      return { ...p, d, hour: d.getUTCHours() + d.getUTCMinutes() / 60, day: d.getUTCDay(), hashes: hashCount(p.caption), hasText: strip(p.caption).length > 0, rate: p.views ? p.likes / p.views * 100 : 0 };
    }).sort((a, b) => b.d - a.d);
  }

  function grouped(posts, keyFn, order) {
    const m = new Map();
    posts.forEach(p => { const k = keyFn(p); if (k == null) return; if (!m.has(k)) m.set(k, []); m.get(k).push(p.views); });
    return order.filter(k => m.has(k)).map(k => ({ k, n: m.get(k).length, avg: avg(m.get(k)), med: med(m.get(k)), max: Math.max(...m.get(k)) }));
  }

  function computeStats(posts) {
    const views = posts.map(p => p.views);
    const top = [...posts].sort((a, b) => b.views - a.views);
    const record = top[0];
    const hookOn = posts.filter(p => p.hasText), hookOff = posts.filter(p => !p.hasText);
    const durBuckets = [['< 30 s', p => p.duration > 0 && p.duration < 30], ['30–35 s', p => p.duration >= 30 && p.duration < 35], ['35–45 s', p => p.duration >= 35 && p.duration < 45], ['45 s +', p => p.duration >= 45]];
    const dur = durBuckets.map(([k, f]) => { const sub = posts.filter(f); return { k, n: sub.length, avg: avg(sub.map(p => p.views)) }; }).filter(b => b.n);
    const hash = grouped(posts, p => p.hashes === 0 ? '0' : p.hashes <= 3 ? '1–3' : p.hashes <= 5 ? '4–5' : '6+', ['0', '1–3', '4–5', '6+']);
    const hourOrder = ['6–9h', '9–11h', '11–13h', '13–15h', '15–17h', '17–19h', '19–21h', '21–24h'];
    const hourIdx = h => h < 6 || h >= 24 ? -1 : h < 9 ? 0 : Math.min(7, Math.floor((h - 9) / 2) + 1);
    const hour = grouped(posts, p => hourOrder[hourIdx(Math.floor(p.hour))], hourOrder);
    return { n: posts.length, avg: avg(views), med: med(views), max: record ? record.views : 0, record, top, hookOn, hookOff, dur, hash, hour, rate: avg(posts.map(p => p.rate)) };
  }

  /* ---------------- petites vues ---------------- */
  const kpi = (l, v, s = '', cls = '') => `<div class="kpi ${cls}"><div class="kpi-l">${esc(l)}</div><div class="kpi-v num">${v}</div>${s ? `<div class="kpi-s">${s}</div>` : ''}</div>`;
  const ic = id => `<svg class="ic"><use href="#i-${id}"/></svg>`;
  const thumbImg = (p, cls) => p.thumb ? `<img class="${cls}" src="${p.thumb}" alt="" loading="lazy" decoding="async">` : `<div class="${cls}"></div>`;

  function bars(el, rows, fmtV = v => fmt(v)) {
    const max = Math.max(1, ...rows.map(r => r.avg));
    const bestIdx = rows.reduce((bi, r, i) => (r.avg > rows[bi].avg ? i : bi), 0);
    el.innerHTML = rows.map((r, i) =>
      `<div class="hb ${i === bestIdx && rows.length > 1 && (r.n >= 2) ? 'best' : ''}">
        <div class="hb-l">${esc(r.k)}</div>
        <div class="hb-t"><div class="hb-i" data-w="${Math.max(4, Math.round(r.avg / max * 100))}"></div></div>
        <div class="hb-v">${fmtV(r.avg)}<small>${r.n} reel${r.n > 1 ? 's' : ''}</small></div>
      </div>`).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.hb-i', el).forEach(b => { b.style.width = b.dataset.w + '%'; })));
    return bestIdx;
  }

  function sparkline(posts) {
    const arr = posts.slice(0, 12).reverse();
    if (arr.length < 2) return;
    const w = 300, h = 56, pad = 6;
    const vals = arr.map(p => p.views), max = Math.max(...vals), min = Math.min(...vals);
    const pts = vals.map((v, i) => [pad + i * (w - 2 * pad) / (vals.length - 1), h - pad - (v - min) / Math.max(1, max - min) * (h - 2 * pad)]);
    const line = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const lp = pts[pts.length - 1];
    $('#spark').innerHTML = `
      <defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC12E" stop-opacity=".38"/><stop offset="1" stop-color="#FFC12E" stop-opacity="0"/></linearGradient></defs>
      <polygon points="${pad},${h} ${line} ${pts[pts.length - 1][0].toFixed(1)},${h}" fill="url(#sg)"/>
      <polyline points="${line}" fill="none" stroke="#FFC12E" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${lp[0].toFixed(1)}" cy="${lp[1].toFixed(1)}" r="8" fill="#FFC12E" opacity=".25"/><circle cx="${lp[0].toFixed(1)}" cy="${lp[1].toFixed(1)}" r="4" fill="#fff"/>`;
    $('#sparkWrap').hidden = false;
  }

  function sparkleBurst(host, n = 14) {
    host.innerHTML = '';
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span'); s.className = 'sp';
      const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 120;
      s.style.left = (20 + Math.random() * 60) + '%'; s.style.top = (15 + Math.random() * 30) + '%';
      s.style.setProperty('--dx', Math.cos(a) * r + 'px'); s.style.setProperty('--dy', Math.sin(a) * r + 'px');
      s.style.animationDelay = (Math.random() * .25) + 's'; s.style.width = s.style.height = (4 + Math.random() * 6) + 'px';
      host.appendChild(s);
    }
    setTimeout(() => { host.innerHTML = ''; }, 2000);
  }

  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

  /* ---------------- ACCUEIL ---------------- */
  function renderHome() {
    const s = computeStats(POSTS);
    $('#brandName').textContent = PROFILE.full_name || PROFILE.username;
    $('#brandHandle').textContent = '@' + PROFILE.username;
    $('#hFollowers').textContent = fmt(PROFILE.followers);
    $('#hMedia').textContent = fmt(PROFILE.media_count ?? POSTS.length);
    $('#hFollowing').textContent = fmt(PROFILE.following);
    if (s.record && s.record.views > s.med * 1.5) {
      $('#hRecordTxt').textContent = `Record : ${fmt(s.record.views)} vues`;
      $('#hRecordChip').hidden = false;
    }
    sparkline(POSTS);
    $('#heroSparkles').innerHTML = '';

    $('#homeKpis').innerHTML =
      kpi('Vues / reel', fmt(s.med), 'médiane', 'acc') +
      kpi('Moyenne', fmt(s.avg), 'par reel') +
      kpi('Taux de like', s.rate.toFixed(1).replace('.', ',') + '%', 'likes / vues');

    const p = POSTS[0];
    if (p) {
      $('#lastReel').innerHTML = `<button class="last" data-open="${p.code}">
        ${thumbImg(p, 'last-th')}
        <div class="last-b">
          <div class="last-top"><div class="last-cap">${esc(strip(p.caption) || p.caption || 'Sans légende')}</div><span class="dotpill">${rel(p.taken_at)}</span></div>
          <div><div class="last-views num">${fmt(p.views)}<small>vues</small></div>
            <div class="last-meta" style="margin-top:8px">
              <span class="dotpill">♥ ${fmt(p.likes)}</span><span class="dotpill">💬 ${fmt(p.comments)}</span><span class="dotpill">${p.duration ? Math.round(p.duration) + ' s' : p.type}</span>
            </div></div>
        </div></button>`;
    }

    // Récap semaine (fin émotionnelle)
    const t0 = new Date(DATA.generated_at).getTime();
    const week = POSTS.filter(x => t0 - new Date(String(x.taken_at).replace(' ', 'T')).getTime() <= 7 * 864e5 && t0 - new Date(String(x.taken_at).replace(' ', 'T')).getTime() >= 0);
    const wv = week.reduce((a, x) => a + x.views, 0);
    const bestW = [...week].sort((a, b) => b.views - a.views)[0];
    const since = new Date(t0 - 6 * 864e5 + 3600e3);
    $('#weekRange').textContent = `du ${dlong(since)} au ${dlong(alger(new Date(t0).toISOString()))}`;
    if (week.length) {
      const good = wv / Math.max(1, week.length) >= s.avg;
      $('#weekRecap').innerHTML = `<h3>${good ? 'Belle semaine 🔥' : 'Semaine posée ☕'}</h3>
        <p>${week.length} reel${week.length > 1 ? 's' : ''} publié${week.length > 1 ? 's' : ''}, ${fmt(wv)} vues cumulées${bestW ? ` — meilleur : ${fmt(bestW.views)} vues` : ''}.</p>
        <div class="recap-row">
          <div class="recap-stat"><b class="num">${fmt(wv / 7)}</b><span>vues / jour</span></div>
          <div class="recap-stat"><b class="num">${(week.length / 7).toFixed(1).replace('.', ',')}</b><span>reel / jour</span></div>
          <div class="recap-stat"><b class="num">${fmt(week.reduce((a, x) => a + x.likes, 0))}</b><span>likes</span></div>
        </div>
        <button class="recap-cta" data-go="studio">${ic('bolt')} Préparer le prochain reel</button>`;
    } else {
      $('#weekRecap').innerHTML = `<h3>Aucun reel cette semaine</h3><p>C'est le moment de repartir : un bon hook texte, 45 s, et c'est lancé.</p>
        <button class="recap-cta" data-go="studio">${ic('bolt')} Voir les idées</button>`;
    }
    $('#genNote').textContent = `Données du compte @${PROFILE.username} · maj ${rel(DATA.generated_at)}`;
  }

  /* ---------------- REELS ---------------- */
  const FILTERS = [
    ['all', 'Tous', () => true],
    ['top', '🔥 Top 5', (p, i) => i < 5],
    ['hook', 'Accroche texte', p => p.hasText],
    ['hash', 'Hashtags seuls', p => !p.hasText && p.hashes > 0],
    ['long', '45 s +', p => p.duration >= 45],
    ['short', '≤ 35 s', p => p.duration > 0 && p.duration <= 35],
  ];
  let filter = 'all', query = '';

  function renderChips() {
    $('#chips').innerHTML = FILTERS.map(([k, l]) => `<button class="chip ${k === filter ? 'on' : ''}" data-f="${k}" role="tab" aria-selected="${k === filter}">${l}</button>`).join('');
  }
  function renderList() {
    const s = computeStats(POSTS);
    let list = [...POSTS].sort((a, b) => b.views - a.views);
    const topCodes = new Set(list.slice(0, 5).map(p => p.code));
    if (filter === 'top') list = list.filter(p => topCodes.has(p.code));
    else if (filter === 'hook') list = list.filter(p => p.hasText);
    else if (filter === 'hash') list = list.filter(p => !p.hasText && p.hashes > 0);
    else if (filter === 'long') list = list.filter(p => p.duration >= 45);
    else if (filter === 'short') list = list.filter(p => p.duration > 0 && p.duration <= 35);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter(p => (p.caption || '').toLowerCase().includes(q) || p.code.toLowerCase().includes(q) || String(p.views).includes(q));
    $('#listMeta').textContent = `${list.length} reel${list.length > 1 ? 's' : ''}${filter === 'all' && !q ? ' · triés par vues' : ''}`;
    $('#postList').innerHTML = list.map(p => {
      const rec = s.record && p.code === s.record.code;
      return `<button class="pcard" data-open="${p.code}">
        ${thumbImg(p, 'pcard-th')}
        <div class="pcard-b">
          <div class="pcard-v num">${fmt(p.views)}<small>vues</small> ${rec ? '<span class="badge hot">🏆 record</span>' : p.views >= s.avg * 1.3 ? '<span class="badge">🔥 au-dessus</span>' : ''}</div>
          <div class="pcard-cap" style="margin-top:4px">${esc(strip(p.caption) || p.caption || 'Sans légende')}</div>
          <div class="pcard-m"><span>♥ ${fmt(p.likes)}</span><span>💬 ${fmt(p.comments)}</span><span>${p.duration ? Math.round(p.duration) + ' s' : ''}</span><span>${dstr(p.d)} · ${rel(p.taken_at)}</span></div>
        </div></button>`;
    }).join('');
    $('#emptyState').hidden = list.length > 0;
  }

  /* ---------------- détail ---------------- */
  function openSheet(code) {
    const s = computeStats(POSTS);
    const p = POSTS.find(x => x.code === code);
    if (!p) return;
    const ratio = p.views / Math.max(1, s.med);
    let msg = '', cls = '';
    if (s.record && p.code === s.record.code) { msg = `🏆 C'est ton record absolu : ${fmt(p.views)} vues, ${fmt(ratio)}× ta médiane. Garde ce format : ${p.hasText ? 'un texte d\'accroche' : 'des hashtags'}${p.duration ? `, ${Math.round(p.duration)} s` : ''}.`; cls = 'hot'; }
    else if (ratio >= 1.5) { msg = `🔥 ${fmt(ratio)}× ta médiane. Ce thème marche : refais un reel dans la même veine (${p.hasText ? 'avec un texte d\'accroche' : 'même style de légende'}).`; cls = 'good'; }
    else if (ratio < 0.7) { msg = `Sous ta médiane (${fmt(ratio)}×). Teste un texte d'accroche en 1ère ligne et une durée de 45 s ou plus.`; }
    else { msg = `Dans ta moyenne (${fmt(ratio)}× la médiane). Réponds aux commentaires pour relancer la visibilité.`; }

    $('#sheetBody').innerHTML = `
      <button class="d-close" id="sheetClose" aria-label="Fermer">${ic('x')}</button>
      <div class="d-top">
        ${thumbImg(p, 'd-th')}
        <div class="d-side">
          <div class="d-views num">${fmt(p.views)}<small>vues · ${rel(p.taken_at)}</small></div>
          <div class="last-meta"><span class="dotpill">${dlong(p.d)} · ${hhmm(p.d)}</span><span class="dotpill">${p.duration ? Math.round(p.duration) + ' s' : p.type}</span>${p.hasText ? '<span class="dotpill">Texte hook</span>' : '<span class="dotpill">Hashtags seuls</span>'}</div>
        </div>
      </div>
      <div class="d-grid">
        ${kpi('Likes', fmt(p.likes))}${kpi('Commentaires', fmt(p.comments))}${kpi('Taux de like', p.rate.toFixed(1).replace('.', ',') + '%')}
      </div>
      <div class="d-cap"><div class="lbl">Légende · ${p.hashes} hashtag${p.hashes > 1 ? 's' : ''}</div><p>${esc(p.caption || 'Sans légende')}</p></div>
      <div class="d-insight ${cls}">${msg}</div>
      <div class="d-actions">
        <a class="btn btn-ink" href="${instaUrl(p.code)}" target="_blank" rel="noopener">${ic('ext')} Voir sur Instagram</a>
        <button class="btn btn-ghost" id="sheetCopy">${ic('share')} Copier le lien</button>
      </div>`;
    $('#sheetBack').hidden = false; $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#sheetClose').onclick = closeSheet;
    $('#sheetCopy').onclick = async () => { try { await navigator.clipboard.writeText(instaUrl(p.code)); toast('Lien copié'); } catch { toast(instaUrl(p.code)); } };
    if (s.record && p.code === s.record.code) { const host = document.createElement('div'); host.className = 'sparkle-host'; host.style.position = 'absolute'; $('#sheetBody').appendChild(host); sparkleBurst(host, 16); setTimeout(() => host.remove(), 2200); }
  }
  function closeSheet() { $('#sheetBack').hidden = true; $('#sheet').hidden = true; document.body.style.overflow = ''; }

  /* ---------------- ANALYSE ---------------- */
  function renderStats() {
    const s = computeStats(POSTS);
    $('#statsSub').textContent = `${s.n} reels analysés · mis à jour ${rel(DATA.generated_at)}`;
    $('#statKpis').innerHTML = `<div class="kpis four">
      ${kpi('Vues moyennes', fmt(s.avg), `${s.n} reels`)}
      ${kpi('Vues médianes', fmt(s.med), '1 reel typique')}
      ${kpi('Record', fmt(s.max), s.record ? dlong(s.record.d) : '', 'acc')}
      ${kpi('Taux de like', s.rate.toFixed(1).replace('.', ',') + '%', `${fmt(avg(POSTS.map(p => p.likes)))} likes / reel`)}
    </div>`;

    const a = avg(s.hookOn.map(p => p.views)), b = avg(s.hookOff.map(p => p.views));
    const mx = Math.max(a, b, 1);
    const rows = [{ k: 'Texte hook', avg: a, n: s.hookOn.length }, { k: 'Hashtags', avg: b, n: s.hookOff.length }];
    $('#chartHook').innerHTML = rows.map((r, i) => `<div class="hb ${a >= b ? (i === 0 ? 'best' : '') : (i === 1 ? 'best' : '')}">
        <div class="hb-l">${r.k}</div><div class="hb-t"><div class="hb-i" data-w="${Math.max(4, Math.round(r.avg / mx * 100))}"></div></div>
        <div class="hb-v">${fmt(r.avg)}<small>${r.n} reel${r.n > 1 ? 's' : ''}</small></div></div>`).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.hb-i', $('#chartHook')).forEach(e => e.style.width = e.dataset.w + '%')));
    if (s.hookOn.length && s.hookOff.length) {
      const ratio = a / Math.max(1, b);
      $('#hookBadge').textContent = (ratio >= 1 ? '×' : '÷') + (ratio >= 1 ? ratio : 1 / ratio).toFixed(1).replace('.', ',');
      $('#hookBadge').className = 'badge ' + (ratio >= 1.3 ? '' : 'soft');
      $('#hookInsight').textContent = ratio >= 1
        ? `Tes reels avec un texte d'accroche font en moyenne ${fmt(a)} vues, contre ${fmt(b)} pour les hashtags seuls. Écris toujours 1 phrase d'accroche.`
        : `En ce moment les hashtags seuls font ${fmt(b)} vues contre ${fmt(a)} avec texte. Continue ce qui marche.`;
    } else { $('#hookBadge').textContent = '—'; $('#hookBadge').className = 'badge soft'; $('#hookInsight').textContent = 'Pas encore assez de reels dans les deux catégories pour comparer.'; }

    const iDur = bars($('#chartDur'), s.dur);
    bars($('#chartHash'), s.hash);
    const iHour = bars($('#chartHour'), s.hour);
    if (s.hour.length) {
      const hbest = s.hour[iHour], hpop = [...s.hour].sort((x, y) => y.n - x.n)[0];
      $('#hourInsight').textContent = `${hbest.k} : meilleure moyenne (${fmt(hbest.avg)} vues sur ${hbest.n} reel${hbest.n > 1 ? 's' : ''}). Tu publies surtout en ${hpop.k} (${hpop.n} reels).`;
    } else $('#hourInsight').textContent = '';

    $('#top5').innerHTML = s.top.slice(0, 5).map((p, i) => `<button class="t5" data-open="${p.code}">
        <span class="t5-r num">${i + 1}</span>
        <span class="t5-b"><span class="t5-v num">${fmt(p.views)} vues</span><span class="t5-c" style="display:block">${esc(strip(p.caption) || p.caption || 'Sans légende')}</span></span>
        <span class="muted">${dstr(p.d)}</span></button>`).join('');

    const take = [];
    if (s.record) take.push(`Ton record (${fmt(s.record.views)} vues) ${s.record.hasText ? 'a un texte d\'accroche' : 'a été publié sans texte'}${s.record.duration ? ` et dure ${Math.round(s.record.duration)} s` : ''}.`);
    if (s.hookOn.length && s.hookOff.length) take.push(`Le texte d'accroche ressort ${(a / Math.max(1, b)) >= 1 ? 'gagnant' : 'moins fort pour l\'instant'}.`);
    if (s.dur.length) { const bd = s.dur[iDur]; take.push(`Le format ${bd.k} a ta meilleure moyenne (${fmt(bd.avg)} vues).`); }
    $('#retainTxt').textContent = take.join(' ');
  }

  /* ---------------- STUDIO ---------------- */
  const CHECKS = [
    ['hook', "Écrire un texte d'accroche en 1ère ligne"],
    ['hash', '5 hashtags max (#دراهم #جزائر #انيمايشن…)'],
    ['hour', 'Publier entre 17h et 20h (heure d\'Alger)'],
    ['dur', 'Viser 45 s ou plus'],
    ['reply', 'Répondre aux commentaires dans l\'heure'],
  ];
  function renderStudio() {
    const s = computeStats(POSTS);
    const tips = [];
    const a = avg(s.hookOn.map(p => p.views)), b = avg(s.hookOff.map(p => p.views));
    if (s.hookOn.length && s.hookOff.length) {
      const r = a / Math.max(1, b);
      const txt = r >= 1
        ? `Tes reels avec une phrase d'accroche font ${fmt(a)} vues en moyenne, contre ${fmt(b)} pour les hashtags seuls (×${r.toFixed(1).replace('.', ',')}).`
        : `Hashtags seuls : ${fmt(b)} vues contre ${fmt(a)} avec texte.`;
      tips.push(['Accroche en texte', txt]);
    } else tips.push(['Accroche en texte', "Ajoute une phrase d'accroche avant les hashtags : c'est ce qui déclenche le swipe."]);
    if (s.hour.length) { const best = s.hour.reduce((x, y) => y.avg > x.avg ? y : x, s.hour[0]); tips.push(['Bon créneau', `Publie vers ${best.k} (heure d'Alger) : ${fmt(best.avg)} vues en moyenne sur ${best.n} reel${best.n > 1 ? 's' : ''}.`]); }
    if (s.dur.length) { const best = s.dur.reduce((x, y) => y.avg > x.avg ? y : x, s.dur[0]); tips.push(['Durée idéale', `Le format ${best.k} a ta meilleure moyenne : ${fmt(best.avg)} vues.`]); }
    if (s.hash.length) { const best = s.hash.reduce((x, y) => y.avg > x.avg ? y : x, s.hash[0]); tips.push(['Hashtags', `${best.k} hashtag${best.k === '0' ? '' : 's'} : ${fmt(best.avg)} vues en moyenne. Reste simple et constant.`]); }
    if (s.record) tips.push(['Ton record à copier', `« ${(strip(s.record.caption) || s.record.caption || 'Sans légende').slice(0, 70)} » — ${fmt(s.record.views)} vues. Reprends la même mécanique : une situation + une question.`]);
    $('#tips').innerHTML = tips.map((t, i) => `<div class="tip"><span class="tip-n num">${i + 1}</span><div><strong>${esc(t[0])}</strong><span>${esc(t[1])}</span></div></div>`).join('');

    const IDEAS = [
      ["« افتح مشروع » — épisode 2 : التاكوس شوب", "« 100 مليون في الشهر… بصح شحال تخرجلك صافي؟ » Recettes, matières, loyer, salaires, électricité, impôts. 55–65 s. C'est la suite de ton record (garderie, 24 937 vues)."],
      ["« بالأرقام: 10 … » classement", "« أغلى 10 ولايات في المعيشة » ou « 10 مهن: شحال يخلصو؟ » — 60 s, classement de 10 à 1. Termine par « شكون يستاهل رقم 1؟ ولايتك جات في القائمة؟ قولنا في الكومنتير ». (@dz_facts_dz : 107 486 vues)"],
      ["« علاش » — essai animé", "« علاش السلع تنقص كل مرة؟ » ou « علاش كل الجزائريين يحوسو على نفس المشروع؟ » — 75–90 s, 3 chiffres clés. (@ultraalgeria : 428 000 vues avec 4 600 abonnés)"],
      ["« حقك بالقانون »", "« 3 حقوق في القانون ما يعرفوهمش بزاف » : congé maternité 150 jours (dont 42 avant l'accouchement), prix réel d'un bien immobilier… 35–45 s. (@law.dz : 629 000 vues)"],
      ["« قضية اليوم » — histoire 2D à épisodes", "Personnage récurrent, horodatage « اليوم 1 — 14:32 », cliffhanger et « اكتب توقّعك 👇 ». 60–90 s par épisode. (@bil.arqam : 740 000 vues)"],
      ["« شحال يلزمك تخدم باش تشري X ? »", "« باش تشري PS5 (ou آيفون، طوموبيل)… شحال من شهر خدمة؟ » 30–45 s."]
    ];
    $('#compIdeas').innerHTML = IDEAS.map((t, i) => `<div class="tip"><span class="tip-n num">${i + 1}</span><div><strong>${esc(t[0])}</strong><span>${esc(t[1])}</span></div></div>`).join('');

    let saved = {}; try { saved = JSON.parse(localStorage.getItem('anis_check') || '{}'); } catch { }
    $('#checklist').innerHTML = CHECKS.map(([id, txt]) => `<button class="chk ${saved[id] ? 'on' : ''}" data-chk="${id}" role="checkbox" aria-checked="${!!saved[id]}"><span class="chk-box">${ic('check')}</span><span class="chk-t">${esc(txt)}</span></button>`).join('');
    const done = CHECKS.filter(([id]) => saved[id]).length;
    $('#checkCount').textContent = `${done}/${CHECKS.length} fait${done > 1 ? 's' : ''}`;

    $('#studioNote').textContent = `Anis Studio · @${PROFILE.username} · dashboard privé, données mises à jour le ${dlong(alger(DATA.generated_at))}`;
  }

  /* ---------------- navigation & events ---------------- */
  const TABS = ['home', 'reels', 'stats', 'studio'];
  function show(tab, push = true) {
    if (!TABS.includes(tab)) tab = 'home';
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'v-' + tab));
    $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    if (push && location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
    window.scrollTo({ top: 0 });
    if (tab === 'home') { const h = $('#heroSparkles'); if (!sessionStorage.getItem('sparkled')) { sessionStorage.setItem('sparkled', '1'); setTimeout(() => sparkleBurst(h, 18), 350); } }
  }

  function bind() {
    document.addEventListener('click', e => {
      const tab = e.target.closest('[data-tab]'); if (tab) return show(tab.dataset.tab);
      const go = e.target.closest('[data-go]'); if (go) return show(go.dataset.go);
      const open = e.target.closest('[data-open]'); if (open) return openSheet(open.dataset.open);
      const ch = e.target.closest('[data-f]'); if (ch) { filter = ch.dataset.f; renderChips(); renderList(); return; }
      const ck = e.target.closest('[data-chk]'); if (ck) {
        let saved = {}; try { saved = JSON.parse(localStorage.getItem('anis_check') || '{}'); } catch { }
        saved[ck.dataset.chk] = !saved[ck.dataset.chk]; localStorage.setItem('anis_check', JSON.stringify(saved)); renderStudio(); return;
      }
    });
    $('#q').addEventListener('input', e => { query = e.target.value; renderList(); });
    $('#resetFilters').addEventListener('click', () => { filter = 'all'; query = ''; $('#q').value = ''; renderChips(); renderList(); });
    $('#sheetBack').addEventListener('click', closeSheet);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
    $('#btnShare').addEventListener('click', async () => {
      const url = location.href.split('#')[0];
      const data = { title: 'Anis Studio', text: 'Le dashboard des reels d\'Anis Talks', url };
      if (navigator.share) { try { await navigator.share(data); return; } catch { } }
      try { await navigator.clipboard.writeText(url); toast('Lien copié ✓'); } catch { toast(url); }
    });
  }

  /* ---------------- installation PWA ---------------- */
  let installEvt = null;
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#btnInstall').innerHTML = ic('down') + 'Installer'; });
  window.addEventListener('appinstalled', () => { installEvt = null; $('#installCard').innerHTML = `<div class="install-av"><img src="img/avatar.jpg" alt=""></div><div class="install-txt"><strong>App installée 🎉</strong><p>Anis Studio est sur ton écran d'accueil.</p></div>`; toast('App installée 🎉'); });
  $('#btnInstall').addEventListener('click', async () => {
    if (isStandalone()) return toast('Tu utilises déjà l\'app installée');
    if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice; installEvt = null; if (r.outcome === 'accepted') toast('Installation lancée…'); return; }
    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) return toast('Safari : Partager → « Sur l\'écran d\'accueil »');
    toast('Menu du navigateur → « Installer l\'application »');
  });

  /* ---------------- boot ---------------- */
  async function boot() {
    bind();
    try {
      const r = await fetch('data.json', { cache: 'no-store' });
      DATA = await r.json();
    } catch (e) {
      $('#hero').innerHTML = '<div class="hero-label">Hors-ligne</div><div class="hero-num" style="font-size:21px">Impossible de charger les données</div><div class="hero-sub">Reconnecte-toi puis relance l\'app.</div>';
      return;
    }
    PROFILE = DATA.profile; POSTS = enrich(DATA.posts || []);
    if (isStandalone()) $('#installHint').textContent = 'L\'app est installée sur cet appareil ✓';
    renderHome(); renderChips(); renderList(); renderStats(); renderStudio();
    show((location.hash || '#home').slice(1), false);
    window.addEventListener('hashchange', () => show(location.hash.slice(1), false));
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
  boot();
})();
