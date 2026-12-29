/*
  design-system_blue  Patterns (JS)
  Copyright (c) 2026 blueshooterX
  Licensed under the MIT License.

  Requires effects.js. Elements with the data attributes below are set up on
  load; call DS.init(root) again after adding HTML.

    data-menu="#id"          button that opens a .menu
    data-open="#id"          button that opens a .modal-overlay / .sheet / .drawer
    data-close               button inside it that closes it
    data-tip="text"          tooltip on hover and focus
    data-copy="#id"          copies the text of the target
    data-reveal="#id"        shows / hides a password or key field
    data-confirm-name="x"    input that enables the button in data-target when it matches
    .num / .range            number field with buttons / slider
    select[data-combo]       searchable select (option data-yomi, data-note)
    .tags[data-name]         free tags (data-max)
    .date                    text input + calendar (data-min, data-closed="0,6")
    .drop                    file picker (data-max-mb)

  Google Apps Script: keep double slashes out of this file.
*/

const DS = (() => {
    'use strict';

    const $ = (s, root = document) => root.querySelector(s);
    const $$ = (s, root = document) => [...root.querySelectorAll(s)];
    let uid = 0;
    const id = el => el.id || (el.id = `ds-${++uid}`);
    const el = (tag, props = {}, ...kids) => {
        const n = document.createElement(tag);
        Object.entries(props).forEach(([k, v]) => {
            if (k === 'class') n.className = v;
            else if (k === 'text') n.textContent = v;
            else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
            else if (v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
        });
        n.append(...kids);
        return n;
    };
    const fire = (n, type = 'change') => n.dispatchEvent(new Event(type, { bubbles: true }));
    const pad = n => String(n).padStart(2, '0');

    /* Same handling for full / half width and hiragana / katakana */
    const norm = s => s.normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/\s+/g, '');

    /* ---------- Dialogs: modal / sheet / drawer ---------- */
    const opened = [];
    const focusables = root => $$('button, a[href], input, select, textarea, [tabindex="0"]', root).filter(n => !n.disabled && n.offsetParent !== null);

    function open(target) {
        const box = typeof target === 'string' ? $(target) : target;
        if (!box || opened.some(o => o.box === box)) return;
        opened.push({ box, back: document.activeElement });
        box.classList.add('show');
        /* Never start on a destructive button */
        setTimeout(() => {
            const list = focusables(box);
            const first = $('[data-focus]', box) || list.find(n => !n.classList.contains('danger')) || list[0];
            if (first) first.focus();
        }, 60);
    }

    function close(target) {
        const box = typeof target === 'string' ? $(target) : target;
        const i = opened.findIndex(o => o.box === box);
        if (i < 0) return;
        const [o] = opened.splice(i, 1);
        box.classList.remove('show');
        if (o.back) o.back.focus();
    }

    /* ---------- Dropdown menu ---------- */
    let menu = null;
    function closeMenu(refocus) {
        if (!menu) return;
        menu.box.hidden = true;
        menu.btn.setAttribute('aria-expanded', 'false');
        if (refocus) menu.btn.focus();
        menu = null;
    }
    function toggleMenu(btn) {
        const box = $(btn.dataset.menu);
        const same = menu && menu.box === box;
        closeMenu();
        if (same || !box) return;
        box.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        menu = { btn, box };
        const first = $('.menu-item', box);
        if (first) first.focus();
    }

    /* ---------- Tooltip ---------- */
    let tip = null;
    function hideTip() {
        if (!tip) return;
        tip.owner.removeAttribute('aria-describedby');
        tip.box.remove();
        tip = null;
    }
    function showTip(owner) {
        hideTip();
        const box = el('div', { class: 'tip', role: 'tooltip', text: owner.dataset.tip });
        document.body.append(box);
        const r = owner.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        box.style.left = `${Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2))}px`;
        box.style.top = `${r.top - b.height - 8 > 0 ? r.top - b.height - 8 : r.bottom + 8}px`;
        owner.setAttribute('aria-describedby', id(box));
        tip = { owner, box };
    }

    /* ---------- Copy / undo ---------- */
    async function copy(text) {
        try {
            await navigator.clipboard.writeText(text);
            MVFX.toast('コピーしました');
        } catch (err) {
            MVFX.toast('コピーできませんでした。文字を選んでコピーしてください', { type: 'warn' });
        }
    }

    /** Toast with an undo button */
    function undo(message, fn, { duration = 8000 } = {}) {
        const box = MVFX.toast(message, { duration });
        box.append(el('button', { class: 'btn', type: 'button', text: '元に戻す', onclick: () => { box.remove(); fn(); } }));
        return box;
    }

    /* ---------- Number / range ---------- */
    function num(root) {
        const input = $('input', root);
        const [minus, plus] = $$('button', root);
        const clampStep = dir => {
            if (dir > 0) input.stepUp(); else input.stepDown();
            fire(input, 'input');
            fire(input);
        };
        const sync = () => {
            minus.disabled = input.min !== '' && Number(input.value) <= Number(input.min);
            plus.disabled = input.max !== '' && Number(input.value) >= Number(input.max);
        };
        minus.addEventListener('click', () => clampStep(-1));
        plus.addEventListener('click', () => clampStep(1));
        input.addEventListener('input', sync);
        sync();
    }

    function range(input) {
        const sync = () => {
            const lo = Number(input.min || 0);
            const hi = Number(input.max || 100);
            input.style.setProperty('--fill', `${(input.value - lo) / (hi - lo) * 100}%`);
            const out = input.dataset.out && $(input.dataset.out);
            if (out) out.textContent = input.value;
        };
        input.addEventListener('input', sync);
        sync();
    }

    /* ---------- Searchable select ---------- */
    function combo(select) {
        const opts = [...select.options].filter(o => o.value !== '');
        const label = $(`label[for="${select.id}"]`);
        const root = el('div', { class: 'combo' });
        const input = el('input', { class: 'input', type: 'text', role: 'combobox', autocomplete: 'off', 'aria-expanded': 'false', 'aria-autocomplete': 'list', placeholder: select.dataset.placeholder || '名前で検索' });
        const list = el('ul', { role: 'listbox', hidden: true });
        const live = el('span', { class: 'visually-hidden', role: 'status' });
        id(list);
        input.setAttribute('aria-controls', list.id);
        if (label) { label.htmlFor = id(input); list.setAttribute('aria-label', label.textContent); }
        select.hidden = true;
        select.after(root);
        root.append(input, list, live);
        let shown = [];
        let at = -1;
        const current = () => opts.find(o => o.value === select.value);
        const reset = () => { input.value = current() ? current().textContent : ''; };
        const hide = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
        const mark = i => {
            at = i;
            [...list.children].forEach((li, k) => li.classList.toggle('on', k === i));
            if (shown[i]) { input.setAttribute('aria-activedescendant', list.children[i].id); list.children[i].scrollIntoView({ block: 'nearest' }); }
        };
        const show = (q = '') => {
            const key = norm(q);
            shown = opts.filter(o => norm(`${o.textContent}${o.dataset.yomi || ''}${o.dataset.note || ''}`).includes(key));
            list.replaceChildren(...shown.map((o, i) => {
                const li = el('li', { role: 'option', id: `${list.id}-${i}`, 'aria-selected': String(o.value === select.value), text: o.textContent });
                if (o.dataset.note) li.append(el('small', { text: o.dataset.note }));
                li.addEventListener('mousedown', e => { e.preventDefault(); pick(o); });
                return li;
            }));
            if (!shown.length) list.append(el('li', { class: 'none', text: '見つかりません。別の言葉で探してください' }));
            live.textContent = shown.length ? `${shown.length}件` : '見つかりません';
            list.hidden = false;
            input.setAttribute('aria-expanded', 'true');
            mark(shown.length ? Math.max(0, q ? 0 : shown.indexOf(current())) : -1);
        };
        const pick = o => { select.value = o.value; reset(); hide(); fire(select); };
        input.addEventListener('focus', () => { input.select(); show(); });
        input.addEventListener('click', () => { if (list.hidden) show(); });
        input.addEventListener('input', () => show(input.value));
        input.addEventListener('blur', () => { reset(); hide(); });
        input.addEventListener('keydown', e => {
            if (e.isComposing) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (list.hidden) { show(); return; }
                if (shown.length) mark((at + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length);
            } else if (e.key === 'Enter' && !list.hidden) {
                e.preventDefault();
                if (shown[at]) pick(shown[at]);
            } else if (e.key === 'Escape' && !list.hidden) {
                e.stopPropagation();
                reset();
                hide();
            }
        });
        reset();
    }

    /* ---------- Tags ---------- */
    function tags(root) {
        const input = $('input', root);
        const max = Number(root.dataset.max || 10);
        const hidden = el('input', { type: 'hidden', name: root.dataset.name || '' });
        const values = (root.dataset.value || '').split(',').map(s => s.trim()).filter(Boolean);
        const hint = input.placeholder;
        root.append(hidden);
        const draw = () => {
            $$('.token', root).forEach(n => n.remove());
            values.forEach((v, i) => input.before(el('span', { class: 'token' }, v, el('button', { type: 'button', text: '×', 'aria-label': `${v}を外す`, onclick: () => { values.splice(i, 1); draw(); input.focus(); } }))));
            hidden.value = values.join(',');
            input.disabled = values.length >= max;
            input.placeholder = input.disabled ? `上限の${max}個です` : hint;
        };
        const add = () => {
            const v = input.value.trim();
            if (v && !values.some(x => norm(x) === norm(v))) values.push(v);
            input.value = '';
            draw();
            input.focus();
            fire(hidden);
        };
        input.addEventListener('keydown', e => {
            if (e.isComposing) return;
            if (e.key === 'Enter') { e.preventDefault(); add(); }
            if (e.key === 'Backspace' && !input.value && values.length) { values.pop(); draw(); input.focus(); }
        });
        input.addEventListener('blur', () => { if (input.value.trim()) { add(); input.blur(); } });
        root.addEventListener('click', e => { if (e.target === root) input.focus(); });
        draw();
    }

    /* ---------- Calendar ---------- */
    const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
    const ymd = d => `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
    function parseDate(s) {
        const m = s.normalize('NFKC').trim().match(/^(\d{4})[-.\u002f年](\d{1,2})[-.\u002f月](\d{1,2})日?$/);
        if (!m) return null;
        const d = new Date(Number(m[1]), m[2] - 1, Number(m[3]));
        return d.getMonth() === m[2] - 1 && d.getDate() === Number(m[3]) ? d : null;
    }

    /**
     * month(root, { value, min, closed, marks, onPick }): draw a month grid into root.
     * closed: weekdays (0 = Sunday) that cannot be chosen. marks: { 'yyyy/mm/dd': 'label' }.
     */
    function month(root, { value = null, min = null, closed = [], marks = {}, onPick = () => {} } = {}) {
        const box = typeof root === 'string' ? $(root) : root;
        const today = ymd(new Date());
        let sel = value;
        let view = new Date((value || new Date()).getFullYear(), (value || new Date()).getMonth(), 1);
        const blocked = d => (min && d < min) || closed.includes(d.getDay());
        function draw(focusDay) {
            const y = view.getFullYear();
            const m = view.getMonth();
            const nav = (n, name, icon) => el('button', { class: 'icon-btn sm ghost', type: 'button', 'aria-label': name, text: icon, onclick: () => { view = new Date(y, m + n, 1); draw(); $$('.month-head button', box)[n < 0 ? 0 : 1].focus(); } });
            const grid = el('div', { class: 'month-grid' }, ...WEEK.map(w => el('span', { text: w })));
            for (let i = 0; i < new Date(y, m, 1).getDay(); i++) grid.append(el('span'));
            const days = new Date(y, m + 1, 0).getDate();
            for (let d = 1; d <= days; d++) {
                const date = new Date(y, m, d);
                const key = ymd(date);
                const off = blocked(date);
                grid.append(el('button', {
                    type: 'button', text: d, disabled: off, 'data-d': d, 'aria-pressed': String(Boolean(sel) && ymd(sel) === key),
                    'aria-label': `${m + 1}月${d}日（${WEEK[date.getDay()]}）${marks[key] ? ` ${marks[key]}` : ''}${key === today ? ' 今日' : ''}`,
                    class: `${key === today ? 'today ' : ''}${marks[key] ? 'has' : ''}`,
                    onclick: () => { sel = date; draw(d); onPick(date); }
                }));
            }
            grid.addEventListener('keydown', e => {
                const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
                const cur = Number(e.target.dataset.d);
                if (!step || !cur) return;
                e.preventDefault();
                let next = new Date(y, m, cur + step);
                for (let i = 0; i < 40 && blocked(next); i++) next = new Date(next.getFullYear(), next.getMonth(), next.getDate() + step);
                if (blocked(next)) return;
                view = new Date(next.getFullYear(), next.getMonth(), 1);
                draw(next.getDate());
            });
            box.replaceChildren(el('div', { class: 'month-head' }, nav(-1, '前の月', '‹'), el('span', { text: `${y}年${m + 1}月`, 'aria-live': 'polite' }), nav(1, '次の月', '›')), grid);
            if (focusDay) $(`[data-d="${focusDay}"]`, box).focus();
        }
        draw();
        return { set(d) { sel = d; if (d) view = new Date(d.getFullYear(), d.getMonth(), 1); draw(); }, focus() { const b = $('[aria-pressed="true"]', box) || $('.today:not(:disabled)', box) || $('.month-grid button:not(:disabled)', box); if (b) b.focus(); } };
    }

    function date(root) {
        const input = $('input', root);
        const btn = $('button', root);
        const help = $('.form-help', root.closest('.form-group') || root);
        const min = root.dataset.min ? parseDate(root.dataset.min) : null;
        const closed = (root.dataset.closed || '').split(',').filter(Boolean).map(Number);
        const pop = el('div', { class: 'month', hidden: true, role: 'dialog', 'aria-label': '日付を選ぶ' });
        const hint = help ? help.textContent : '';
        root.append(pop);
        const hide = back => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
        const cal = month(pop, { value: parseDate(input.value), min, closed, onPick: d => { input.value = ymd(d); check(); hide(true); fire(input); } });
        function check() {
            const d = parseDate(input.value);
            const bad = !input.value ? '' : !d ? '2027/01/08 の形で入力してください' : min && d < min ? `${ymd(min)}以降を選んでください` : closed.includes(d.getDay()) ? `${WEEK[d.getDay()]}曜日は選べません` : '';
            input.setAttribute('aria-invalid', String(Boolean(bad)));
            if (help) { help.textContent = bad || (d ? `${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）` : hint); help.classList.toggle('form-error', Boolean(bad)); }
            return d;
        }
        btn.setAttribute('aria-expanded', 'false');
        btn.addEventListener('click', () => {
            if (!pop.hidden) { hide(); return; }
            cal.set(parseDate(input.value));
            pop.hidden = false;
            btn.setAttribute('aria-expanded', 'true');
            cal.focus();
        });
        input.addEventListener('change', check);
        root.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); hide(true); } });
        document.addEventListener('pointerdown', e => { if (!root.contains(e.target)) hide(); });
        check();
    }

    /* ---------- File drop ---------- */
    /** Chosen files are in root.files (array); a change event fires on root */
    function drop(root) {
        const input = $('input[type="file"]', root);
        const maxMb = Number(root.dataset.maxMb || 0);
        const types = (input.accept || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        const list = el('ul', { class: 'file-list', 'aria-live': 'polite' });
        root.after(list);
        root.files = [];
        const size = n => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1048576).toFixed(1)}MB`);
        const why = f => {
            if (types.length && !types.some(t => (t.startsWith('.') ? f.name.toLowerCase().endsWith(t) : t.endsWith('*') ? f.type.startsWith(t.slice(0, -1)) : f.type === t))) return '対応していない形式です';
            return maxMb && f.size > maxMb * 1048576 ? `${maxMb}MBを超えています` : '';
        };
        const add = files => {
            [...files].forEach(f => {
                const bad = why(f);
                const li = el('li', {}, el('span', { text: f.name }), el('span', { class: bad ? 'bad' : '', text: bad || size(f.size) }), el('button', { class: 'btn sm', type: 'button', text: '外す', 'aria-label': `${f.name}を外す`, onclick: () => { li.remove(); root.files = root.files.filter(x => x !== f); fire(root); } }));
                list.append(li);
                if (!bad) root.files.push(f);
            });
            fire(root);
        };
        input.addEventListener('change', e => { e.stopPropagation(); add(input.files); input.value = ''; });
        ['dragenter', 'dragover'].forEach(t => root.addEventListener(t, e => { e.preventDefault(); root.classList.add('over'); }));
        ['dragleave', 'drop'].forEach(t => root.addEventListener(t, e => { e.preventDefault(); root.classList.remove('over'); }));
        root.addEventListener('drop', e => add(e.dataTransfer.files));
    }

    /* ---------- Line chart ---------- */
    /** line(el, { values, labels, unit }): simple line chart that follows the width of its box */
    function line(target, { values, labels = [], unit = '' }) {
        const box = typeof target === 'string' ? $(target) : target;
        const max = Math.max(...values, 1);
        const step = 10 ** Math.floor(Math.log10(max));
        const top = Math.ceil(max / step * 2) / 2 * step;
        const draw = () => {
            const W = box.clientWidth;
            const H = 180;
            if (!W) return;
            const x = i => 38 + i * (W - 52) / Math.max(1, values.length - 1);
            const y = v => H - 26 - v / top * (H - 48);
            const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
            const every = Math.ceil(values.length / Math.max(2, Math.floor(W / 70)));
            const last = values.length - 1;
            box.innerHTML = `<svg class="line-chart" viewBox="0 0 ${W} ${H}" aria-hidden="true">${[0, .5, 1].map(k => `<path class="g" d="M38 ${y(top * k)} H${W - 14}"></path><text x="32" y="${y(top * k) + 4}" text-anchor="end">${top * k}</text>`).join('')}<path class="a" d="M${x(0)} ${y(0)} L${pts.join(' L')} L${x(last)} ${y(0)} Z"></path><path class="l" d="M${pts.join(' L')}"></path><circle cx="${x(last)}" cy="${y(values[last])}" r="4.5"></circle></svg>`;
            const svg = box.firstChild;
            labels.forEach((t, i) => {
                if (i % every) return;
                const n = svg.querySelector('text').cloneNode();
                n.setAttribute('x', x(i));
                n.setAttribute('y', H - 6);
                n.setAttribute('text-anchor', 'middle');
                n.textContent = t;
                svg.append(n);
            });
        };
        box.setAttribute('role', 'img');
        box.setAttribute('aria-label', values.map((v, i) => `${labels[i] || i + 1} ${v}${unit}`).join('、'));
        new ResizeObserver(draw).observe(box);
        draw();
    }

    /* ---------- Typed confirmation ---------- */
    function confirmName(input) {
        const btn = $(input.dataset.target);
        const help = $('.form-help', input.closest('.form-group'));
        const sync = () => {
            const ok = input.value.trim() === input.dataset.confirmName;
            btn.disabled = !ok;
            if (help) help.textContent = !input.value ? '名前を入力すると削除できます' : ok ? '○ 一致しました' : '× まだ一致していません';
        };
        input.addEventListener('input', sync);
        sync();
    }

    /* ---------- Page-wide events ---------- */
    document.addEventListener('click', e => {
        const hit = s => e.target.closest(s);
        const m = hit('[data-menu]');
        if (m) { toggleMenu(m); return; }
        if (menu && (hit('.menu-item') || !menu.box.contains(e.target))) closeMenu(Boolean(hit('.menu-item')));
        const o = hit('[data-open]');
        if (o) open(o.dataset.open);
        const c = hit('[data-close]');
        if (c) close(c.closest('.show'));
        if (e.target.classList.contains('modal-overlay')) close(e.target);
        const cp = hit('[data-copy]');
        if (cp) { const t = $(cp.dataset.copy); copy('value' in t ? t.value : t.textContent); }
        const rv = hit('[data-reveal]');
        if (rv) {
            const f = $(rv.dataset.reveal);
            const show = f.type === 'password';
            f.type = show ? 'text' : 'password';
            rv.textContent = show ? '隠す' : '表示';
            rv.setAttribute('aria-pressed', String(show));
        }
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            if (tip) hideTip();
            if (menu) closeMenu(true); else if (opened.length) close(opened[opened.length - 1].box);
        }
        if (menu && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
            const items = $$('.menu-item', menu.box);
            const i = items.indexOf(document.activeElement);
            e.preventDefault();
            items[{ ArrowDown: (i + 1) % items.length, ArrowUp: (i + items.length - 1) % items.length, Home: 0, End: items.length - 1 }[e.key]].focus();
        }
        if (e.key === 'Tab' && menu) closeMenu();
        if (e.key === 'Tab' && opened.length) {
            const list = focusables(opened[opened.length - 1].box);
            const i = list.indexOf(document.activeElement);
            if (!list.length) return;
            if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === list.length - 1)) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus(); }
        }
    });
    const tipOwner = e => (e.target.closest ? e.target.closest('[data-tip]') : null);
    document.addEventListener('pointerover', e => { const t = tipOwner(e); if (t && (!tip || tip.owner !== t)) showTip(t); });
    document.addEventListener('pointerout', e => { const t = tipOwner(e); if (t && !t.contains(e.relatedTarget)) hideTip(); });
    document.addEventListener('focusin', e => { const t = tipOwner(e); if (t && t.matches(':focus-visible')) showTip(t); });
    document.addEventListener('focusout', hideTip);

    function init(root = document) {
        const each = (s, fn) => $$(s, root).forEach(n => { if (n.dsReady) return; n.dsReady = true; fn(n); });
        each('.num', num);
        each('.range', range);
        each('select[data-combo]', combo);
        each('.tags', tags);
        each('.date', date);
        each('.drop', drop);
        each('[data-confirm-name]', confirmName);
        each('[data-menu]', b => { b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-haspopup', 'true'); $(b.dataset.menu).hidden = true; });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => init()); else init();

    return { init, open, close, undo, copy, month, line, parseDate, norm };
})();
