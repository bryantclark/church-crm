// All behavior for both the phone app and the website. A template calls CC.vals(this) and draws the result.
window.CC = (() => {
  const ink = '#0f2138', soft = '#4d6079', blue = '#1f62c9', deep = '#174a99', sun = '#ffc83a', pale = '#c6d5e6', tint = 'rgba(31, 98, 201, .09)', white = '#ffffff', clear = 'transparent';
  const TAG = { member: ['rgba(31, 98, 201, .13)', deep], regular: ['rgba(18, 64, 127, .07)', '#3d5470'], visitor: ['#fff0c4', '#664700'], contact: ['transparent', soft] };
  const ICON = {
    people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.870M16 3.130a4 4 0 0 1 0 7.750',
    attendance: 'M22 11v1a10 10 0 1 1-6-9.100M22 4L12 14l-3-3', live: 'M3 11l19-9-9 19-2-8-8-2z',
    map: 'M9 3L3 6v15l6-3 6 3 6-3V3l-6 3-6-3zM9 3v15M15 6v15', more: 'M4 4h6v6H4zM14 4h6v6h-6zM14 14h6v6h-6zM4 14h6v6H4z',
    route: 'M6 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 19h8.500a3.500 3.500 0 0 0 0-7h-11a3.500 3.500 0 0 1 0-7H15M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    followup: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.300 21a2 2 0 0 0 3.400 0', meet: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    plan: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 13v5M9.500 15.500h5',
    fields: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h9M17 18h3M15 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM15 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', access: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  };
  // screen: title, who may open it, one line for the menu
  const SCREENS = {
    people: ['People', 'pastor admin visitation', 'Every card in one place'],
    attendance: ['Attendance', 'pastor admin attendance', 'Tap a name when they arrive'],
    followup: ['Follow up', 'pastor admin', 'Regulars who have been away'],
    map: ['Map', 'pastor admin visitation', 'Where everyone lives'],
    route: ['Visit route', 'pastor admin visitation', 'The shortest way to see everyone'],
    meet: ['Meeting place', 'pastor admin', 'What is closest to the whole group'],
    plan: ['Plan an outing', 'pastor admin', 'Streets, volunteers and survey'],
    live: ['Outing', 'pastor admin outreach', 'Houses mark themselves as you walk'],
    fields: ['Card fields', 'pastor admin', 'What each card holds and who sees it'],
    access: ['Roles and access', 'pastor admin', 'Who can see what'],
    person: ['Person', 'pastor admin visitation'], house: ['House', 'pastor admin visitation'], more: ['More', 'pastor admin'],
  };
  const TABS = { pastor: 'people attendance live map more', admin: 'people attendance live map more', visitation: 'people route map', attendance: 'attendance', outreach: 'live' };
  const ME = { pastor: 'Samuel Reyes', admin: 'Janet Pruitt', visitation: 'Walt Hendricks', attendance: 'Tyler Nguyen', outreach: 'Marcy Boone' };
  const toggle = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const clock = (n) => { const m = 632 + n * 2, h = Math.floor(m / 60); return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

  // ---- streets and distances ----
  const road = (a, b, avenues) => {
    if (a.sy === b.sy) return { d: Math.abs(a.x - b.x), pts: [[a.x, a.sy], [b.x, b.sy]] };
    const via = (x) => Math.abs(a.x - x) + Math.abs(b.x - x);
    const x = avenues.reduce((m, v) => (via(v) < via(m) ? v : m));
    return { d: via(x) + Math.abs(a.sy - b.sy), pts: [[a.x, a.sy], [x, a.sy], [x, b.sy], [b.x, b.sy]] };
  };
  const length = (stops, av) => stops.slice(1).reduce((sum, b, i) => sum + road(stops[i], b, av).d, 0);
  const shortest = (start, stops, av) => {
    let best = [], left = [...stops], at = start;
    while (left.length) { left.sort((a, b) => road(at, a, av).d - road(at, b, av).d); best.push((at = left.shift())); }
    for (let better = true; better;) {
      better = false;
      for (let i = 0; i < best.length; i++) for (let j = i + 1; j < best.length; j++) {
        const next = [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)];
        if (length([start, ...next], av) < length([start, ...best], av) - 1) { best = next; better = true; }
      }
    }
    return best;
  };
  const line = (stops, av) => stops.slice(1).map((b, i) => 'M' + road(stops[i], b, av).pts.map((p) => p.join(' ')).join('L')).join('');
  // the smallest map window that holds every point, with room around it
  const fit = (pts, pad = 70, min = 420) => {
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), w = Math.max(min, Math.max(...xs) - Math.min(...xs) + pad * 2), h = Math.max(min * 0.7, Math.max(...ys) - Math.min(...ys) + pad * 2);
    return `${(Math.max(...xs) + Math.min(...xs) - w) / 2} ${(Math.max(...ys) + Math.min(...ys) - h) / 2} ${w} ${h}`;
  };
  const roomy = (view) => { const [x, y, w, h] = view.split(' ').map(Number); return `${x} ${y} ${w * 1.7} ${h}`; };
  const miles = (d) => d * 0.00038;

  // ---- starting state ----
  const init = (props) => {
    const db = CCData();
    const pick = (st, block, odd) => Object.values(db.houses).filter((h) => h.st === st && h.block === block && h.odd === odd);
    const seed = { '401-Oak': 'no_answer', '407-Oak': 'talked', '413-Oak': null, '419-Oak': 'no_answer', '431-Oak': 'declined', '501-Oak': null };
    const visits = {};
    Object.entries(seed).forEach(([id, result], i) => { visits[id] = { t: clock(i), result, ans: result === 'talked' ? { church: 'Looking', interest: 'Kids programs' } : {}, sent: true }; });
    return {
      db, pick, screen: props.start || 'people', role: props.role || 'pastor', person: props.person || 'p6', house: '412-Oak',
      q: '', filter: 'all', aq: '', present: ['p0', 'p1', 'p2', 'p5', 'p7'], taken: false, newName: null,
      weeks: 3, snoozed: [], checked: [], layers: ['member', 'visitor', 'contact', 'dnv'], pin: null, zoom: 900,
      stops: null, done: [], group: ['p0', 'p3', 'p6', 'p7', 'p11', 'p14'],
      outing: { name: 'Oak Street walk', date: '2027-05-15', from: '10:30', to: '12:30', blocks: ['Oak-4', 'Oak-5'], who: ['Marcy Boone', 'Eli Novak', 'Rosa Delgado'], survey: true, handed: 'Gospel of John booklet' },
      visits, at: 6, walking: false, sel: null, fix: false, ask: false, surveying: false, online: props.online !== false, ended: false,
      field: 'care', edit: false, draft: '', msg: '',
    };
  };

  const vals = (c) => {
    const s = c.store || (c.store = init(c.props));
    const { db } = s;
    const redraw = () => c.setState({ tick: ((c.state && c.state.tick) || 0) + 1 });
    const set = (patch) => { Object.assign(s, patch); redraw(); };
    const act = (fn) => () => { fn(); redraw(); };
    const role = s.role, lead = role === 'pastor' || role === 'admin';
    const allowed = (screen, r = role) => SCREENS[screen][1].split(' ').includes(r);
    const go = (screen, more) => () => set({ screen, edit: false, msg: '', ask: false, ...more });
    const chip = (on) => ({ bg: on ? blue : 'rgba(255, 255, 255, .78)', soft: on ? blue : tint, seg: on ? blue : clear, fg: on ? white : ink, on });
    const toggleLook = (on) => ({ track: on ? blue : '#b9c8d9', knob: on ? '20px' : '0px' });

    // ---- who may see what: the same rule the database enforces ----
    const onCard = (p, r = role) => r === 'pastor' || r === 'admin' || (r === 'visitation' && p.to === ME.visitation);
    const seesField = (f, p, r = role) => (!p || onCard(p, r)) && f.see.includes(r);
    const seesHome = (p) => p.house && onCard(p) && (lead || !p.hidden);
    const home = (p) => (seesHome(p) ? db.houses[p.house].addr : '');
    const label = (p) => p.name || (home(p) ? `Unnamed, ${home(p)}` : 'Unnamed');
    const find = (id) => db.people.find((p) => p.id === id);
    const cards = db.people.filter((p) => onCard(p));
    const mapped = cards.filter((p) => p.house && !p.hidden);

    const row = (p) => ({
      id: p.id, name: label(p), sub: p.name ? home(p) || (p.hidden ? 'Address hidden' : 'No address yet') : 'No name yet', status: db.statuses[p.status], tb: TAG[p.status][0], tf: TAG[p.status][1],
      initials: p.name ? p.name.split(' ').map((w) => w[0]).slice(0, 2).join('') : '?',
      member: p.status === 'member', regular: p.status === 'regular', visitor: p.status === 'visitor', contact: p.status === 'contact',
      away: p.weeks > s.weeks && ['member', 'regular'].includes(p.status) ? `${p.weeks} weeks away` : '',
      current: p.id === s.person, bg: p.id === s.person ? tint : clear, open: go('person', { person: p.id }), pick: () => set({ person: p.id, edit: false }),
    });

    // ---- directory ----
    const q = s.q.trim().toLowerCase();
    const directory = cards.filter((p) => (s.filter === 'all' || p.status === s.filter) && `${label(p)} ${home(p)}`.toLowerCase().includes(q))
      .sort((a, b) => !a.name - !b.name || (a.name || '').split(' ').pop().localeCompare((b.name || '').split(' ').pop())).map(row);
    const filters = [['all', 'Everyone'], ...Object.entries(db.statuses).reverse()].map(([k, name]) => ({
      name: k === 'all' ? name : name + 's', count: k === 'all' ? cards.length : cards.filter((p) => p.status === k).length, ...chip(s.filter === k), pick: () => set({ filter: k }) }));

    // ---- one person ----
    const P = find(s.person), H = db.houses[s.house];
    const personOpen = onCard(P);
    const fieldRows = db.fields.filter((f) => f.on === 'person' && seesField(f, P)).map((f) => ({
      id: 'f-' + f.id, name: f.name, value: P.v[f.id] || 'Not recorded', raw: P.v[f.id] || '', dim: P.v[f.id] ? ink : soft,
      only: f.see.length === 1 ? 'Pastor only' : '', set: (e) => { P.v[f.id] = e.target.value; redraw(); } }));
    const hiddenHere = [...db.fields.filter((f) => f.on === 'person' && !seesField(f, P)).map((f) => f.name),
      ...(P.hidden && !lead ? ['Address'] : []), ...(role !== 'pastor' ? ["Pastor's notes"] : [])];
    const person = {
      ...row(P), rows: fieldRows, open: personOpen, nameRaw: P.name || '', statusRaw: P.status, editing: s.edit, reading: !s.edit,
      setName: (e) => { P.name = e.target.value || null; redraw(); }, setStatus: (e) => { P.status = e.target.value; redraw(); },
      statuses: Object.entries(db.statuses).map(([id, name]) => ({ id, name })),
      home: home(P), hasHome: !!seesHome(P), number: seesHome(P) ? db.houses[P.house].num : '', street: seesHome(P) ? db.houses[P.house].st + ' St' : '', openHome: go('house', { house: P.house }),
      shown: !P.hidden, ...toggleLook(!P.hidden), hide: act(() => { P.hidden = !P.hidden; }),
      seen: P.weeks === null ? 'Never attended' : P.weeks === 0 ? 'Here last Sunday' : `Last here ${plural(P.weeks, 'week')} ago`,
      often: P.status === 'contact' ? 'Contacts are removed after 12 months without activity' : `${P.seen} of the last 13 Sundays`,
      bars: Array.from({ length: 13 }, (_, i) => ({ bg: i < 13 - (P.weeks || 0) && i >= 13 - (P.weeks || 0) - P.seen ? '#4b86dd' : 'rgba(18, 64, 127, .1)' })),
      to: P.to || '', visitors: [{ id: '', name: 'No one' }, ...db.staff.filter((x) => x.roles.includes('visitation')).map((x) => ({ id: x.name, name: x.name }))], assign: (e) => { P.to = e.target.value; redraw(); },
      notes: role === 'pastor', noteRows: db.notes[P.id] || [], draft: s.draft, setDraft: (e) => set({ draft: e.target.value }),
      addNote: act(() => { if (s.draft.trim()) { (db.notes[P.id] ||= []).unshift({ on: 'Today', text: s.draft.trim() }); s.draft = ''; } }),
      canEdit: lead, editText: s.edit ? 'Done editing' : 'Edit this card', toggleEdit: () => set({ edit: !s.edit }),
      hiddenList: hiddenHere.join(', '), showHidden: role !== 'pastor' && hiddenHere.length > 0,
    };
    const newCard = act(() => {
      const p = { id: 'n' + db.people.length, name: null, status: 'visitor', house: '', seen: 0, weeks: null, to: '', hidden: false, v: {} };
      db.people.push(p); Object.assign(s, { person: p.id, screen: 'person', edit: true, q: '', filter: 'all' });
    });

    // ---- one house ----
    const living = cards.filter((p) => p.house === s.house && seesHome(p));
    const mine = s.visits[s.house];
    const house = {
      num: H.num, street: H.st + ' St', people: living.map(row), empty: !living.length, dnv: db.dnv[H.id] || '', isDnv: !!db.dnv[H.id], open: !db.dnv[H.id],
      visits: [...(mine ? [{ on: `Today, ${mine.t}`, result: db.results[mine.result] || 'Visited, no result', gave: mine.handed ?? s.outing.handed }] : []), ...(db.past[H.id] || []).map(([on, result, gave]) => ({ on, result, gave }))],
      door: db.doors[H.id] || '', setDoor: (e) => { db.doors[H.id] = e.target.value; redraw(); }, doors: ['', 'Dog', 'Gate', 'Stairs', 'Ramp on the left', 'Use side door'].map((x) => ({ id: x, name: x || 'Nothing noted' })),
      canEdit: lead, flag: act(() => { db.dnv[H.id] = 'today'; s.ask = false; }), unflag: act(() => { delete db.dnv[H.id]; }), ask: s.ask, noAsk: !s.ask, setAsk: () => set({ ask: true }), cancel: () => set({ ask: false }),
    };
    house.noVisits = !house.visits.length;

    // ---- attendance ----
    const aq = s.aq.trim().toLowerCase();
    const tile = (p) => {
      const on = s.present.includes(p.id);
      return { name: lead ? label(p) : p.name || 'Unnamed', on, off: !on, bg: on ? blue : 'rgba(255, 255, 255, .76)', fg: on ? white : ink, line: on ? white : '#a9bad0', tap: () => set({ present: toggle(s.present, p.id), taken: false }) };
    };
    const comers = db.people.filter((p) => p.status !== 'contact').sort((a, b) => b.seen - a.seen).filter((p) => (p.name || 'Unnamed').toLowerCase().includes(aq));
    const usual = comers.filter((p) => p.seen >= 7).map(tile), others = comers.filter((p) => p.seen < 7).map(tile);
    const addVisitor = act(() => {
      if (!(s.newName || '').trim()) return;
      const p = { id: 'n' + db.people.length, name: s.newName.trim(), status: 'visitor', house: '', seen: 0, weeks: 0, to: '', hidden: false, v: {} };
      db.people.push(p); s.present.push(p.id); Object.assign(s, { newName: null, aq: '', msg: `${p.name} added as a visitor` });
    });
    const missing = db.people.filter((p) => p.seen >= 7 && !s.present.includes(p.id));
    const attendance = {
      usual, others, hasUsual: usual.length > 0, hasOthers: others.length > 0, none: !usual.length && !others.length, count: s.present.length, q: s.aq, setQ: (e) => set({ aq: e.target.value }),
      adding: s.newName !== null, notAdding: s.newName === null, startAdd: () => set({ newName: s.aq || '' }), newName: s.newName || '', setNew: (e) => set({ newName: e.target.value }), add: addVisitor, cancelAdd: () => set({ newName: null }),
      taken: s.taken, open: !s.taken, save: () => set({ taken: true, aq: '', newName: null }), reopen: () => set({ taken: false }),
      missing: missing.map((p) => lead ? label(p) : p.name || 'Unnamed').join(', '), missingCount: missing.length,
    };

    // ---- follow up ----
    const away = db.people.filter((p) => ['member', 'regular'].includes(p.status) && p.weeks > s.weeks && !s.snoozed.includes(p.id) && !s.checked.includes(p.id)).sort((a, b) => a.weeks - b.weeks);
    const followup = {
      weeks: s.weeks, options: [2, 3, 4, 6].map((n) => ({ name: n, ...chip(s.weeks === n), pick: () => set({ weeks: n }) })), count: away.length, none: !away.length,
      rows: away.map((p) => ({ ...row(p), weeks: p.weeks, habit: `${p.seen} of 13 Sundays`, phone: p.v.phone || 'No phone', to: p.to || '', toText: p.to ? `${p.to} is visiting` : '', free: !p.to,
        ask: act(() => { p.to = 'Walt Hendricks'; s.msg = `Walt Hendricks can now see ${label(p)}`; }),
        done: act(() => { s.checked.push(p.id); s.msg = `${label(p)} checked on`; }), later: act(() => { s.snoozed.push(p.id); s.msg = `${label(p)} hidden for 4 weeks`; }) })),
      undo: act(() => { s.snoozed = []; s.checked = []; s.msg = ''; }), changed: s.snoozed.length + s.checked.length > 0,
    };

    // ---- maps ----
    const shape = (h, o = {}) => ({ t: `translate(${h.x} ${h.y})`, fill: '#ffffff', line: '#c9d7e6', w: 1.500, fg: ink, num: '', cross: false, ring: false, tap: undefined, ...o, events: o.tap ? 'auto' : 'none' });
    const plain = Object.values(db.houses).map((h) => shape(h));
    const layerOf = (p) => (p.status === 'regular' ? 'member' : p.status);
    const pinColor = { member: blue, visitor: sun, contact: white };
    const groups = {};
    mapped.filter((p) => s.layers.includes(layerOf(p))).forEach((p) => (groups[p.house] ||= []).push(p));
    const pins = Object.entries(groups).map(([id, ps]) => ({ x: db.houses[id].x, y: db.houses[id].y, fill: pinColor[layerOf(ps[0])], fg: layerOf(ps[0]) === 'member' ? white : ink, line: layerOf(ps[0]) === 'contact' ? '#7f9bbb' : white, text: ps.length > 1 ? ps.length : '', r: s.pin === id ? 20 : 15, tap: () => set({ pin: id }) }));
    if (lead && s.layers.includes('dnv')) Object.keys(db.dnv).forEach((id) => pins.push({ x: db.houses[id].x, y: db.houses[id].y, fill: ink, fg: white, text: '\u00d7', r: s.pin === id ? 20 : 15, tap: () => set({ pin: id }) }));
    const hiddenCount = cards.filter((p) => p.hidden).length;
    const map = {
      houses: plain, pins, view: '0 -110 1000 1000', width: s.zoom + 'px', zoomIn: () => set({ zoom: Math.min(1500, s.zoom + 250) }), zoomOut: () => set({ zoom: Math.max(900, s.zoom - 250) }),
      layers: [['member', 'Members', '#7fb0f5'], ['visitor', 'Visitors', sun], ['contact', 'Contacts', white], ['dnv', 'Do not visit', ink]].filter(([k]) => lead || k !== 'dnv')
        .map(([k, name, dot]) => ({ name, dot, ...chip(s.layers.includes(k)), dim: s.layers.includes(k) ? 1 : 0.55, pick: () => set({ layers: toggle(s.layers, k), pin: null }) })),
      picked: !!s.pin, unpicked: !s.pin, addr: s.pin ? db.houses[s.pin].addr : '', people: s.pin ? mapped.filter((p) => p.house === s.pin).map(row) : [], dnv: !!(s.pin && db.dnv[s.pin]), openHouse: go('house', { house: s.pin || s.house }), close: () => set({ pin: null }),
      hidden: hiddenCount ? `${plural(hiddenCount, 'address', 'addresses')} hidden by request` : '',
    };

    // ---- visit route ----
    const start = db.places[0], routable = mapped.filter((p) => !db.dnv[p.house]);
    if (!s.stops) s.stops = db.people.filter((p) => p.to === ME.visitation && !p.hidden).map((p) => p.id);
    const chosen = routable.filter((p) => s.stops.includes(p.id)), point = (p) => ({ ...db.houses[p.house], p });
    const best = shortest(start, chosen.map(point), db.avenues), full = [start, ...best];
    const byRoad = miles(length(full, db.avenues)), asListed = miles(length([start, ...chosen.map(point)], db.avenues));
    const leftOut = cards.filter((p) => p.hidden && p.to === ME.visitation);
    const corners = full.slice(1).flatMap((b, i) => road(full[i], b, db.avenues).pts.map(([x, y]) => ({ x, y })));
    const routeView = fit([{ x: start.x, y: start.sy }, ...best, ...corners]);
    const next = best.find((h) => !s.done.includes(h.p.id));
    const stopLook = (h) => (s.done.includes(h.p.id) ? { fill: pale, fg: ink } : h === next ? { fill: sun, fg: ink } : { fill: blue, fg: white });
    const route = {
      houses: plain, path: line(full, db.avenues), view: routeView, wide: roomy(routeView),
      pins: [{ x: start.x, y: start.sy + 45, fill: ink, fg: white, text: '', r: 0 }, ...best.map((h, i) => ({ x: h.x, y: h.y, ...stopLook(h), text: i + 1, r: 18 }))],
      stops: best.map((h, i) => ({ ...row(h.p), n: i + 1, addr: h.addr, best: h.p.v.best || 'Any time', done: s.done.includes(h.p.id), bg: stopLook(h).fill, fg: stopLook(h).fg, open2: !s.done.includes(h.p.id),
        mark: () => set({ done: toggle(s.done, h.p.id) }), drop: () => set({ stops: s.stops.filter((x) => x !== h.p.id) }), markText: s.done.includes(h.p.id) ? 'Visited' : 'Mark visited' })),
      count: best.length, miles: byRoad.toFixed(1), minutes: Math.round(byRoad * 20), saved: asListed - byRoad > 0.05 ? `${(asListed - byRoad).toFixed(1)} miles shorter than going in list order` : 'Already the shortest order',
      more: routable.filter((p) => !s.stops.includes(p.id)).map((p) => ({ ...row(p), add: () => set({ stops: [...s.stops, p.id] }) })), hasMore: routable.length > chosen.length,
      leftOut: leftOut.length ? `${leftOut.map(label).join(', ')} left out: address hidden. Call first.` : '', none: !best.length,
    };

    // ---- meeting place ----
    const going = mapped.filter((p) => s.group.includes(p.id)), spots = going.map(point);
    let mid = { x: 510, y: 390 };
    if (spots.length) for (let i = 0; i < 40; i++) {
      const w = spots.map((h) => 1 / Math.max(1, Math.hypot(h.x - mid.x, h.y - mid.y))), sum = w.reduce((a, b) => a + b, 0);
      mid = { x: spots.reduce((a, h, j) => a + h.x * w[j], 0) / sum, y: spots.reduce((a, h, j) => a + h.y * w[j], 0) / sum };
    }
    const homes = going.filter((p) => p.name && p.status === 'member').map((p) => ({ name: `${p.name}'s home`, ...db.houses[p.house] }));
    const ranked = [...db.places, ...homes].map((pl) => { const ds = spots.map((h) => miles(road(pl, h, db.avenues).d)); return { ...pl, avg: ds.reduce((a, b) => a + b, 0) / (ds.length || 1), far: Math.max(0, ...ds) }; }).sort((a, b) => a.avg - b.avg).filter((r, i, all) => !r.id || all.slice(0, i).filter((x) => x.id).length < 2);
    const top = Math.max(0.01, ...ranked.map((r) => r.avg));
    const meetView = fit(spots.length ? [{ x: ranked[0].x, y: ranked[0].sy }, ...spots] : [{ x: 510, y: 390 }]);
    const meet = {
      houses: plain, view: meetView, wide: roomy(meetView), count: going.length, path: spots.map((h) => `M${ranked[0].x} ${ranked[0].sy}L${h.x} ${h.y}`).join(''),
      pins: [...spots.map((h) => ({ x: h.x, y: h.y, fill: blue, fg: white, text: '', r: 11 })), ...(spots.length ? [{ x: ranked[0].x, y: ranked[0].sy, fill: sun, fg: ink, text: '1', r: 20 }] : [])],
      places: spots.length ? ranked.map((r, i) => ({ n: i + 1, name: r.name, avg: `${r.avg.toFixed(2)} mi on average`, far: `Farthest person: ${r.far.toFixed(2)} mi`, w: `${Math.round((r.avg / top) * 100)}%`, bg: i ? '#a9c3e3' : blue })) : [], none: !spots.length,
      people: mapped.filter((p) => p.status !== 'contact').map((p) => ({ name: label(p), ...chip(s.group.includes(p.id)), tap: () => set({ group: toggle(s.group, p.id) }) })),
      hidden: hiddenCount ? `${plural(hiddenCount, 'person', 'people')} with a hidden address can't be included.` : '',
    };

    // ---- outing ----
    const O = s.outing, blockHouses = (key) => { const [st, b] = key.split('-'); return [...s.pick(st, +b, 1), ...s.pick(st, +b, 0)]; };
    const sorted = [...O.blocks].sort((a, b) => a.localeCompare(b));
    const walk = [...new Set(sorted.map((k) => k.split('-')[0]))].flatMap((st) => {
      const bs = sorted.filter((k) => k.startsWith(st + '-')).map((k) => +k.split('-')[1]);
      return [...bs.flatMap((b) => s.pick(st, b, 1)), ...[...bs].reverse().flatMap((b) => [...s.pick(st, b, 0)].reverse())];
    });
    const skip = (h) => db.people.some((p) => p.house === h.id && !p.hidden && ['member', 'regular'].includes(p.status));
    const kind = (h) => (db.dnv[h.id] ? 'dnv' : s.visits[h.id] ? 'visited' : skip(h) ? 'skip' : 'open');
    const LOOK = { dnv: { fill: '#5b6c82', fg: '#5b6c82', line: '#5b6c82', cross: true }, visited: { fill: blue, fg: white, line: blue }, skip: { fill: '#ccdaea', fg: '#40546d', line: '#ccdaea' }, open: { fill: white, fg: ink, line: '#8fb0d8' } };
    const inWalk = new Set(walk.map((h) => h.id));
    const outingShapes = (tap) => Object.values(db.houses).map((h) => (inWalk.has(h.id) ? shape(h, { ...LOOK[kind(h)], w: 2, num: h.num, ring: tap && s.current === h.id, tap: tap ? () => set({ sel: h.id, fix: false, ask: false, surveying: false }) : undefined }) : shape(h, { fill: '#f3f7fb', line: '#d9e4ef' })));
    const here = walk[Math.min(s.at, walk.length - 1)] || H, finished = s.at >= walk.length - 1;
    const step = () => {
      if (s.at >= walk.length - 1 || s.ended) { clearInterval(c.timer); s.walking = false; return redraw(); }
      s.at++; s.sel = null; s.fix = false; s.ask = false;
      const h = walk[s.at];
      if (kind(h) === 'open') s.visits[h.id] = { t: clock(s.at), result: null, ans: {}, sent: s.online };
      redraw();
    };
    c.step = step;
    const S = db.houses[s.sel] || here, V = s.visits[S.id];
    s.current = S.id;
    const near = Object.values(db.houses).filter((h) => inWalk.has(h.id) && h.id !== S.id && kind(h) === 'open' && ((h.sy === S.sy && h.odd === S.odd && Math.abs(h.x - S.x) <= 40) || (h.sy === S.sy && h.x === S.x)));
    const unsent = Object.values(s.visits).filter((v) => !v.sent).length;
    const seen = walk.filter((h) => s.visits[h.id]), tally = (r) => seen.filter((h) => s.visits[h.id].result === r).length;
    const setResult = (r) => act(() => { V.result = V.result === r ? null : r; V.sent = s.online; s.ask = false; if (r === 'do_not_return') { db.dnv[S.id] = 'today'; s.surveying = false; } });
    const skipped = kind(S) === 'skip', barred = kind(S) === 'dnv';
    const survey = db.fields.filter((f) => f.on === 'visit' && f.opts);
    const answers = V ? survey.filter((f) => V.ans[f.id]).length : 0;
    const live = {
      name: O.name, houses: outingShapes(true), view: `${here.x - 118} ${here.sy - 148} 236 511`, wide: '60 20 900 720', me: s.ended ? [] : [{ x: here.x, y: here.sy + (here.odd ? -12 : 12) }], left: walk.filter((h) => kind(h) === 'open').length, seen: seen.length, total: walk.filter((h) => !['dnv', 'skip'].includes(kind(h)) || s.visits[h.id]).length,
      num: S.num, street: S.st + ' St', time: V ? `Marked visited at ${V.t}` : barred ? 'Do not visit' : skipped ? 'Skip, already connected' : 'Not visited yet', door: db.doors[S.id] ? `At the door: ${db.doors[S.id]}` : '',
      marked: !!V && !barred, unmarked: !V && !skipped && !barred, skipped, barred, away: S.id !== here.id, back: () => set({ sel: null, fix: false, ask: false }),
      mark: act(() => { s.visits[S.id] = { t: clock(s.at), result: null, ans: {}, sent: s.online }; }),
      results: Object.entries(db.results).filter(([k]) => k !== 'do_not_return').map(([k, name]) => ({ name, on: V && V.result === k, bg: V && V.result === k ? deep : tint, fg: V && V.result === k ? white : deep, tap: V ? setResult(k) : undefined })),
      ask: s.ask, choices: !!V && !barred && !s.ask && !s.fix, askNo: () => set({ ask: true }), confirmNo: V ? setResult('do_not_return') : undefined, cancelNo: () => set({ ask: false }),
      undoNo: act(() => { delete db.dnv[S.id]; if (V) V.result = null; }), canUndoNo: barred && db.dnv[S.id] === 'today',
      fix: s.fix && !!V, startFix: () => set({ fix: true }), cancelFix: () => set({ fix: false }), remove: act(() => { delete s.visits[S.id]; s.fix = false; }),
      near: near.map((h) => ({ addr: h.addr, move: act(() => { s.visits[h.id] = { ...V, sent: s.online }; delete s.visits[S.id]; Object.assign(s, { sel: h.id, fix: false }); }) })),
      hasSurvey: O.survey, surveying: s.surveying && !!V, surveyText: answers ? `Survey, ${answers} of ${survey.length} answered` : 'Take the survey', openSurvey: () => set({ surveying: true }), closeSurvey: act(() => { s.surveying = false; if (V && answers) V.result ||= 'talked'; }),
      questions: survey.map((f) => ({ name: f.name, opts: f.opts.map((o) => ({ name: o, ...chip(V && V.ans[f.id] === o), tap: act(() => { V.ans[f.id] = V.ans[f.id] === o ? undefined : o; V.sent = s.online; }) })) })),
      handed: V ? V.handed ?? O.handed : O.handed, setHanded: (e) => { if (V) { V.handed = e.target.value; redraw(); } },
      walkText: s.walking ? 'Pause' : finished ? 'End of the street' : 'Walk the street', walking: s.walking, finished, step,
      toggleWalk: () => { clearInterval(c.timer); s.walking = !s.walking && !finished; if (s.walking) c.timer = setInterval(() => c.step(), 1400); redraw(); },
      online: s.online, offline: !s.online, unsent, signalText: s.online ? 'Lose signal' : 'Signal back', offlineText: unsent ? `No signal. ${plural(unsent, 'visit')} saved on this phone.` : 'No signal. Visits will be saved on this phone.',
      signal: act(() => { s.online = !s.online; if (s.online) Object.values(s.visits).forEach((v) => { v.sent = true; }); }),
      end: () => { clearInterval(c.timer); set({ ended: true, walking: false, surveying: false, sel: null }); }, ended: s.ended, running: !s.ended, resume: () => set({ ended: false }),
      tally: [['Talked', tally('talked')], ['No answer', tally('no_answer')], ['Declined', tally('declined')], ['Do not return', tally('do_not_return')], ['Visited, no result', tally(null)]].map(([name, n]) => ({ name, n, w: `${seen.length ? (n / seen.length) * 100 : 0}%` })),
      rows: [...seen].reverse().map((h) => ({ addr: h.addr, t: s.visits[h.id].t, result: db.results[s.visits[h.id].result] || 'No result yet', dim: s.visits[h.id].result ? ink : soft, gave: s.visits[h.id].handed ?? O.handed, pick: () => set({ sel: h.id, fix: false, ask: false }) })),
    };
    const edit = (k) => (e) => { O[k] = e.target.value; redraw(); };
    const plan = {
      ...O, setName: edit('name'), setDate: edit('date'), setFrom: edit('from'), setTo: edit('to'), setHanded: edit('handed'), houses: outingShapes(false), view: '40 40 940 700',
      areas: Object.entries(db.streets).flatMap(([st, sy]) => [3, 4, 5].filter((b) => blockHouses(`${st}-${b}`).length).map((b) => { const k = `${st}-${b}`, on = O.blocks.includes(k); return { key: k, name: `${b}00 ${st}`, count: plural(blockHouses(k).length, 'house'), x: db.avenues[b - 3] + 14, y: sy - 66, ...chip(on), fill: on ? 'rgba(47, 112, 214, .2)' : clear, line: on ? '#2f70d6' : clear, tap: act(() => { O.blocks = toggle(O.blocks, k); Object.assign(s, { at: 0, visits: {}, sel: null, ended: false }); }) }; })),
      count: walk.length, skips: walk.filter((h) => kind(h) === 'skip').length, dnv: walk.filter((h) => db.dnv[h.id]).length,
      team: db.staff.filter((x) => x.roles.includes('outreach')).map((x) => ({ name: x.name, ...chip(O.who.includes(x.name)), tap: act(() => { O.who = toggle(O.who, x.name); }) })),
      ...toggleLook(O.survey), flipSurvey: act(() => { O.survey = !O.survey; }), questions: survey.map((f) => f.name).join(' '),
      ready: walk.length > 0 && O.who.length > 0, notReady: !walk.length ? 'Pick at least one block.' : !O.who.length ? 'Pick at least one volunteer.' : '',
      start: go('live', { ended: false, walking: false, sel: null }),
    };

    // ---- card fields ----
    const F = db.fields.find((f) => f.id === s.field) || db.fields[0];
    const seeText = (f) => f.see.map((r) => db.roles[r]).join(', ');
    const mayEdit = (f) => f.see.includes(role);
    const fields = {
      groups: [['person', 'On a person card'], ['house', 'On a house card'], ['visit', 'On a visit']].map(([on, name]) => ({ name, add: act(() => { const id = 'x' + db.fields.length; db.fields.push({ id, on, name: 'New field', type: 'Text', see: on === 'visit' ? ['pastor', 'admin', 'outreach'] : ['pastor', 'admin'] }); s.field = id; s.editing = true; }),
        rows: db.fields.filter((f) => f.on === on && mayEdit(f)).map((f) => ({ name: f.name, type: f.type, see: seeText(f), bg: f.id === F.id ? tint : clear, pick: () => set({ field: f.id, editing: true }) })) })),
      name: F.name, setName: (e) => { F.name = e.target.value; redraw(); }, type: F.type, setType: (e) => { F.type = e.target.value; redraw(); }, types: ['Text', 'Long text', 'Number', 'Date', 'Phone', 'Email', 'Choice', 'Yes or no'],
      see: ['pastor', 'admin', 'visitation', ...(F.on === 'person' ? [] : ['outreach'])].map((r) => ({ name: db.roles[r], on: F.see.includes(r), off: !F.see.includes(r), ...toggleLook(F.see.includes(r)), locked: r === 'pastor' ? 'Always' : '', tap: r === 'pastor' ? undefined : act(() => { F.see = toggle(F.see, r); }) })),
      open: !!s.editing && mayEdit(F), listing: !s.editing || !mayEdit(F), panel: mayEdit(F), close: () => set({ editing: false }), isVisit: F.on === 'visit', isPerson: F.on === 'person',
      locked: role === 'admin' ? "Fields only the pastor can see aren't listed here." : '',
    };

    // ---- roles ----
    const SEES = {
      pastor: 'Every card, every field and private notes', admin: "Every card, except pastor-only fields and the pastor's notes",
      visitation: 'Only the people assigned to them, until the visit is done', attendance: 'Names, to take attendance. Nothing else', outreach: 'House numbers on their outing, only while it runs',
    };
    const access = {
      canEdit: role === 'pastor', readOnly: role !== 'pastor', opened: db.opened.map(([who, what, when]) => ({ who, what, when })),
      roles: Object.entries(db.roles).map(([id, name]) => ({ id, name, sees: SEES[id], ...chip(role === id), tint: role === id ? tint : clear, mark: role === id ? 1 : 0, here: role === id, pick: () => set({ role: id, edit: false, msg: '', viewing: false, screen: allowed(s.screen, id) ? s.screen : TABS[id].split(' ')[0] }) })),
      staff: db.staff.map((x) => ({ name: x.name, text: x.roles.map((r) => db.roles[r]).join(', ') || 'No access', roles: Object.entries(db.roles).map(([r, name]) => ({ name, ...chip(x.roles.includes(r)), tap: role === 'pastor' && !(r === 'pastor' && x.name === ME.pastor) ? act(() => { x.roles = toggle(x.roles, r); }) : undefined })) })),
    };

    const can = allowed(s.screen) && (s.screen !== 'person' || personOpen);
    const nav = (keys) => keys.filter((k) => allowed(k)).map((k) => ({ name: SCREENS[k][0], about: SCREENS[k][2], d: ICON[k], ...(() => { const on = s.screen === k || (k === 'people' && ['person', 'house'].includes(s.screen)) || (k === 'more' && ['followup', 'route', 'meet', 'plan', 'fields', 'access'].includes(s.screen)); return { on, bg: on ? 'rgba(31, 98, 201, .12)' : clear, fg: on ? blue : '#3a4f6b', current: on ? 'page' : undefined }; })(), go: go(k, { editing: false, pin: null }) }));
    const tabs = nav(TABS[role].split(' '));
    return {
      app: db.appName, church: db.church, me: ME[role], roleName: db.roles[role], preview: role !== 'pastor', title: SCREENS[s.screen][0],
      is: Object.fromEntries(Object.keys(SCREENS).map((k) => [k, can && s.screen === k])), blocked: !can, blockedText: `${db.roles[role]}s can't open this ${s.screen === 'person' ? 'card' : 'page'}.`, home: go(TABS[role].split(' ')[0]),
      isCard: can && ['person', 'house'].includes(s.screen), isPage: !can || !['person', 'house'].includes(s.screen), fade: tabs.length > 1 ? 'linear-gradient(#000 calc(100% - 128px), transparent calc(100% - 44px))' : 'none',
      mapRef: (el) => { if (el && !s.placed) { s.placed = true; setTimeout(() => el.scrollTo(300, 40), 400); } },
      mapTop: role === 'pastor' ? '20px' : '72px', surveyOpen: s.screen === 'live' && live.surveying, surveyShut: !live.surveying, headTop: role === 'pastor' ? '26px' : '76px',
      titled: !can || !['map', 'live'].includes(s.screen), initials: ME[role].split(' ').map((w) => w[0]).join(''), dock: tabs.length > 1 ? '104px' : '14px',
      endPad: { attendance: tabs.length > 1 ? '188px' : '96px' }[s.screen] || (tabs.length > 1 ? '116px' : '28px'),
      tabs, hasTabs: tabs.length > 1, side: nav(Object.keys(SCREENS).filter((k) => SCREENS[k][2])), menu: nav(['followup', 'route', 'meet', 'plan', 'fields', 'access']),
      viewing: !!s.viewing, openView: () => set({ viewing: true }), closeView: () => set({ viewing: false }), stopView: () => set({ role: 'pastor', viewing: false, msg: '' }),
      msg: s.msg, q: s.q, setQ: (e) => set({ q: e.target.value }), filters, directory, shown: plural(directory.length, 'card'), noCards: !directory.length, newCard, lead, mineOnly: role === 'visitation',
      person, house, attendance, followup, map, route, meet, live, plan, fields, access,
      toPeople: go('people'), toMore: go('more'), toPlan: go('plan'), toFollowup: go('followup'), toAttendance: go('attendance'),
    };
  };
  // one label per block, except where the park cuts Birch St short
  const streetNames = Object.entries(CCData().streets).flatMap(([name, y]) => [230, 510, 790].slice(name === 'Birch' ? 1 : 0).map((x) => ({ name: name + ' St', x, y })));
  return { vals, streetNames, stop: (c) => clearInterval(c.timer) };
})();
