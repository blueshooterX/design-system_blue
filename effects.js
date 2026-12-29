/*
  design-system_blue  Effects (JS)
  Copyright (c) 2026 blueshooterX
  Licensed under the MIT License.

  Requires tokens.css, components.css, effects.css.
  settings, theme, sortable and onKeyRepeat are adapted from design-system_sf.

  The global is MVFX, as in design-system_sf, so load only one of the two.
  Effects that belong to the SF look are mapped to a quiet equivalent or do
  nothing (see "Compatibility"), so existing calls keep working.

  Google Apps Script: HtmlService strips a double slash even inside strings.
  This file contains none; keep it that way.
*/

const MVFX = (() => {
    'use strict';

    const EASE = 'cubic-bezier(.3,.8,.2,1)';
    const NO_DRAG = 'a, button, input, select, textarea, label, [contenteditable="true"], [role="checkbox"], .check, .link-chip';

    const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isShown = el => Boolean(el) && el.getBoundingClientRect().width > 0;
    const toEl = target => (typeof target === 'string' ? document.querySelector(target) : target);
    const toList = items => (typeof items === 'string' ? [...document.querySelectorAll(items)] : [...items]);

    /** Run fn once when anim finishes, or shortly after its duration (animations stall in background tabs) */
    function afterAnim(anim, fn, margin = 120) {
        let done = false;
        const once = () => { if (!done) { done = true; fn(); } };
        anim.onfinish = once;
        const t = anim.effect && anim.effect.getComputedTiming();
        setTimeout(once, (t ? t.endTime : 0) + margin);
    }

    const storage = {
        get(key, fallback) {
            try {
                const v = localStorage.getItem(key);
                return v === null ? fallback : v;
            } catch (err) {
                return fallback;
            }
        },
        set(key, value) {
            try { localStorage.setItem(key, value); } catch (err) { console.warn(`MVFX: 設定を保存できませんでした（${key}）:`, err); }
        }
    };

    const EFFECTS = [
        { id: 'flow', group: 'background', name: '背景の線', desc: '見出しの帯や空の画面に細い線を敷く' },
        { id: 'pulse', group: 'background', name: '線の波', desc: '完了や保存をすると背景の線が一度波打つ' },
        { id: 'flip', group: 'motion', name: '滑らかな並べ替え', desc: '並び順が変わると新しい位置へ滑って移動する' },
        { id: 'drag', group: 'motion', name: 'ドラッグの動き', desc: '離すと置き場所へ滑り込む' },
        { id: 'reveal', group: 'motion', name: '順に表示', desc: '項目が上から順に現れる' },
        { id: 'count', group: 'feedback', name: '数字の変化', desc: '数値が途中の値を通って変わる' },
        { id: 'flash', group: 'feedback', name: '変更の合図', desc: '変更した項目が淡く色づいて戻る' }
    ];
    const EFFECT_GROUPS = { background: '背景', motion: '動き', feedback: '反応' };

    /* ---------- Settings ---------- */
    const settings = (() => {
        let key = 'mvfx';
        let defaults = {};
        let state = {};
        const listeners = new Set();

        const known = () => [...new Set([...EFFECTS.map(e => e.id), ...Object.keys(defaults), ...Object.keys(state)])];

        /** true when the effect should run */
        function on(id) {
            if (id in state) return state[id];
            if (reducedMotion()) return false;
            return id in defaults ? defaults[id] : true;
        }

        function apply() {
            const root = document.documentElement;
            [...root.classList].filter(c => c.startsWith('fx-no-')).forEach(c => root.classList.remove(c));
            known().forEach(id => { if (!on(id)) root.classList.add(`fx-no-${id}`); });
            listeners.forEach(fn => fn(all()));
        }

        function all() {
            return Object.fromEntries(known().map(id => [id, on(id)]));
        }

        /** key: localStorage key, defaults: { id: boolean } for effects that should start off/on */
        function init({ key: k = key, defaults: d = {} } = {}) {
            key = k;
            defaults = { ...d };
            state = {};
            const raw = storage.get(key, null);
            if (raw !== null) {
                try {
                    const saved = JSON.parse(raw);
                    if (saved && typeof saved === 'object') {
                        Object.entries(saved).forEach(([id, v]) => { state[id] = Boolean(v); });
                    }
                } catch (err) {
                    console.warn(`MVFX: 保存された演出設定を読み込めなかったため初期値を使います（${key}）:`, err);
                }
            }
            apply();
        }

        function set(id, value) {
            state[id] = Boolean(value);
            storage.set(key, JSON.stringify(state));
            apply();
        }

        function setAll(value, ids = known()) {
            ids.forEach(id => { state[id] = Boolean(value); });
            storage.set(key, JSON.stringify(state));
            apply();
        }

        /** fn(all) runs after every change. Returns an unsubscribe function. */
        function onChange(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        }

        /**
         * Render .setting-row switches (components.css) into container.
         * defs defaults to EFFECTS; pass a subset to show only what the app uses.
         */
        function renderList(container, defs = EFFECTS) {
            const host = toEl(container);
            if (!host) throw new Error('MVFX.settings.renderList: 表示先の要素が見つかりません');
            const groups = [...new Set(defs.map(d => d.group || ''))];
            groups.forEach(g => {
                const sec = document.createElement('section');
                if (g) {
                    const h = document.createElement('p');
                    h.className = 'eyebrow';
                    h.style.marginBottom = 'var(--space-3)';
                    h.textContent = EFFECT_GROUPS[g] || g;
                    sec.appendChild(h);
                }
                defs.filter(d => (d.group || '') === g).forEach(d => {
                    const row = document.createElement('label');
                    row.className = 'setting-row';
                    row.htmlFor = `mvfx-${d.id}`;
                    row.innerHTML = '<span class="tag accent"></span><span><span class="setting-name"></span><span class="setting-desc"></span></span><input class="switch" type="checkbox">';
                    row.querySelector('.tag').textContent = d.id;
                    row.querySelector('.setting-name').textContent = d.name;
                    row.querySelector('.setting-desc').textContent = d.desc || '';
                    const input = row.querySelector('input');
                    input.id = `mvfx-${d.id}`;
                    input.checked = on(d.id);
                    input.addEventListener('change', () => { set(d.id, input.checked); });
                    sec.appendChild(row);
                });
                host.appendChild(sec);
            });
            return onChange(state => {
                defs.forEach(d => {
                    const input = host.querySelector(`#mvfx-${CSS.escape(d.id)}`);
                    if (input) input.checked = state[d.id];
                });
            });
        }

        return { init, on, set, setAll, all, onChange, renderList };
    })();

    const on = id => settings.on(id);
    const live = id => on(id) && !reducedMotion();

    /* ---------- Theme ---------- */
    const theme = (() => {
        let key = 'mvfx-theme';
        const MODES = ['auto', 'light', 'dark'];
        const listeners = new Set();

        const mode = () => {
            const m = storage.get(key, 'auto');
            return MODES.includes(m) ? m : 'auto';
        };
        const resolve = m => (m === 'auto'
            ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
            : m);

        function apply(m) {
            const resolved = resolve(m);
            document.documentElement.setAttribute('data-ui', resolved);
            listeners.forEach(fn => fn(m, resolved));
        }

        /** Applies the saved mode and follows OS changes while in auto */
        function init({ key: k = key } = {}) {
            key = k;
            apply(mode());
            window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
                if (mode() === 'auto') apply('auto');
            });
        }

        /** originEl: the wipe grows from its center (View Transitions API) */
        function set(m, originEl) {
            if (!MODES.includes(m)) throw new Error(`MVFX.theme.set: 未対応の配色です（${m}）`);
            storage.set(key, m);
            if (!document.startViewTransition || reducedMotion() || !originEl) { apply(m); return; }
            const { x, y } = center(originEl.getBoundingClientRect());
            const vt = document.startViewTransition(() => apply(m));
            vt.ready.then(() => {
                const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
                document.documentElement.animate(
                    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
                    { duration: 560, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
                );
            }).catch(err => console.warn('MVFX: 配色の切り替えアニメーションを実行できませんでした:', err));
        }

        function cycle(originEl) {
            const next = MODES[(MODES.indexOf(mode()) + 1) % MODES.length];
            set(next, originEl);
            return next;
        }

        function onChange(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        }

        return { MODES, init, mode, resolve, set, cycle, onChange };
    })();

    /* ---------- Background flow ---------- */
    const flows = new Set();

    /**
     * Draw thin lines behind the content of el (needs position: relative).
     * Elements with data-flow are set up automatically. Returns { pulse, redraw, destroy }.
     */
    function flow(target, { lines = 22 } = {}) {
        const el = toEl(target);
        if (!el) throw new Error('MVFX.flow: 対象の要素が見つかりません');
        const existing = [...flows].find(f => f.el === el);
        if (existing) return existing;
        const canvas = document.createElement('canvas');
        canvas.className = 'fx-flow-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        el.prepend(canvas);
        const ctx = canvas.getContext('2d');
        let raf = 0;

        function draw(ph = 0) {
            const W = el.clientWidth;
            const H = el.clientHeight;
            if (!W || !H || !on('flow')) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
                canvas.width = Math.round(W * dpr);
                canvas.height = Math.round(H * dpr);
            }
            const css = getComputedStyle(el);
            const colors = ['--flow-1', '--flow-2', '--flow-3'].map(n => css.getPropertyValue(n).trim());
            const amp = Math.sin(ph * Math.PI) * 16;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);
            ctx.lineWidth = 1;
            for (let i = 0; i < lines; i++) {
                const u = i / (lines - 1);
                ctx.beginPath();
                for (let k = 0; k <= 60; k++) {
                    const v = k / 60;
                    const y = H * (1.02 - v * .62) - u * H * .8 * (.25 + v) + Math.sin(v * 4.4 + u * 2 + ph * 2 * Math.PI) * H * .13 + amp * Math.sin(v * 11 - ph * 12 + u * 3);
                    if (k) ctx.lineTo(v * W, y); else ctx.moveTo(0, y);
                }
                ctx.strokeStyle = colors[i % 3];
                ctx.stroke();
            }
        }

        function pulseOne() {
            cancelAnimationFrame(raf);
            if (!live('flow') || !live('pulse') || !isShown(el)) return;
            let t0 = 0;
            const step = t => {
                t0 = t0 || t;
                const p = Math.min(1, (t - t0) / 1800);
                draw(p < 1 ? p : 0);
                if (p < 1) raf = requestAnimationFrame(step);
            };
            raf = requestAnimationFrame(step);
        }

        const ro = new ResizeObserver(() => draw());
        ro.observe(el);
        const self = {
            el,
            redraw: () => draw(),
            pulse: pulseOne,
            destroy() {
                cancelAnimationFrame(raf);
                ro.disconnect();
                canvas.remove();
                flows.delete(self);
            }
        };
        flows.add(self);
        draw();
        return self;
    }

    /** Send one wave through every visible flow, e.g. after saving */
    function pulse() { flows.forEach(f => f.pulse()); }

    const redrawFlows = () => flows.forEach(f => f.redraw());
    settings.onChange(redrawFlows);
    theme.onChange(redrawFlows);

    /* ---------- Feedback ---------- */
    /** Tint el briefly */
    function flash(target, color = 'var(--accent)') {
        const el = toEl(target);
        if (!el || !live('flash')) return;
        el.animate([
            { boxShadow: `inset 0 0 0 200px color-mix(in srgb, ${color} 28%, transparent)` },
            { boxShadow: 'inset 0 0 0 200px transparent' }
        ], { duration: 900, easing: 'ease-out' });
    }

    /** Animate the number shown in el to value. format: number => string */
    function count(target, value, { format = String, duration = 700 } = {}) {
        const el = toEl(target);
        if (!el) return;
        const from = Number(el.dataset.value ?? parseFloat(el.textContent)) || 0;
        el.dataset.value = value;
        if (!live('count') || from === value) { el.textContent = format(value); return; }
        let t0 = 0;
        const step = t => {
            if (Number(el.dataset.value) !== value) return;
            t0 = t0 || t;
            const p = Math.min(1, (t - t0) / duration);
            el.textContent = format(Math.round(from + (value - from) * (1 - (1 - p) ** 3)));
            if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }

    /** Show a message at the bottom. type: '' | 'ok' | 'warn' | 'danger' */
    function toast(message, { type = '', duration = 3400 } = {}) {
        let stack = document.querySelector('.toast-stack');
        if (!stack) {
            stack = document.createElement('div');
            stack.className = 'toast-stack';
            stack.setAttribute('role', 'status');
            document.body.appendChild(stack);
        }
        const el = document.createElement('div');
        el.className = `toast ${type}`.trim();
        el.textContent = message;
        stack.appendChild(el);
        setTimeout(() => el.classList.add('leaving'), duration);
        setTimeout(() => el.remove(), duration + 320);
        return el;
    }

    /* ---------- Motion ---------- */
    function reveal(items, step = 40) {
        if (!live('reveal')) return;
        toList(items).forEach((el, i) => el.animate(
            [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
            { duration: 320, delay: Math.min(i * step, 600), easing: EASE, fill: 'backwards' }
        ));
    }

    const defaultKey = el => el.dataset.id;

    function flipCapture(root, { items = '[data-id]', key = defaultKey } = {}) {
        const snapshot = new Map();
        toEl(root).querySelectorAll(items).forEach(el => {
            const r = el.getBoundingClientRect();
            const k = key(el);
            if (r.width && k != null) snapshot.set(String(k), { rect: r, el });
        });
        return snapshot;
    }

    function flipPlay(snapshot, root, { items = '[data-id]', key = defaultKey, skip = [] } = {}) {
        if (!snapshot.size || !live('flip')) return;
        const skipSet = new Set(skip.map(String));
        toEl(root).querySelectorAll(items).forEach(el => {
            const id = String(key(el));
            if (skipSet.has(id)) return;
            const prev = snapshot.get(id);
            if (!prev) { reveal([el]); return; }
            const now = el.getBoundingClientRect();
            const dx = prev.rect.left - now.left;
            const dy = prev.rect.top - now.top;
            if (!now.width || Math.abs(dx) + Math.abs(dy) < 1) return;
            el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 380, easing: EASE });
        });
    }

    /** flip(root, mutate): run mutate() and slide items (matched by data-id) to their new places */
    function flip(root, mutate, opts = {}) {
        const snapshot = flipCapture(root, opts);
        mutate();
        flipPlay(snapshot, root, opts);
    }
    flip.capture = flipCapture;
    flip.play = flipPlay;

    /* ---------- Sortable ---------- */
    /** Drag items between lists. Same options as design-system_sf; Alt + arrow keys also move the focused item. */
    function sortable(root, {
        lists = '.column-body',
        items = '.card',
        ignore = NO_DRAG,
        zone = list => list.closest('.column') || list,
        placeholderClass = 'placeholder',
        liftedClass = 'lifted',
        landColor = () => 'var(--accent)',
        onDrop = null,
        disabled = () => false
    } = {}) {
        const host = toEl(root);
        if (!host) throw new Error('MVFX.sortable: ルート要素が見つかりません');
        let press = null;
        let drag = null;
        let endedAt = 0;

        const allLists = () => [...host.querySelectorAll(lists)].filter(isShown);

        const down = e => {
            const item = e.target.closest(items);
            if (!item || !host.contains(item) || e.button !== 0 || drag || e.target.closest(ignore) || disabled()) return;
            press = { item, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, type: e.pointerType, timer: 0 };
            if (e.pointerType === 'mouse') e.preventDefault();
            if (e.pointerType === 'touch') {
                press.timer = setTimeout(() => { if (press && !drag) begin(press.lastX, press.lastY); }, 300);
            }
        };
        const touchMove = e => { if (drag) e.preventDefault(); };
        const move = e => {
            if (!press) return;
            press.lastX = e.clientX;
            press.lastY = e.clientY;
            if (!drag) {
                const d = Math.hypot(e.clientX - press.x, e.clientY - press.y);
                if (press.type === 'touch') {
                    if (d > 10) { clearTimeout(press.timer); press = null; }
                } else if (d > 6) {
                    begin(e.clientX, e.clientY);
                }
                return;
            }
            drag.px = e.clientX;
            drag.py = e.clientY;
            place(drag.px, drag.py);
        };
        const up = () => {
            if (!press) return;
            clearTimeout(press.timer);
            press = null;
            if (drag) end();
        };

        function begin(x, y) {
            const { item } = press;
            const r = item.getBoundingClientRect();
            const ph = document.createElement('div');
            ph.className = placeholderClass;
            ph.style.height = `${r.height}px`;
            const fromList = item.parentElement;
            const fromIndex = [...fromList.children].indexOf(item);
            fromList.insertBefore(ph, item);
            document.body.appendChild(item);
            item.classList.add('fx-dragging');
            if (liftedClass) item.classList.add(liftedClass);
            item.style.width = `${r.width}px`;
            item.style.height = `${r.height}px`;
            document.body.classList.add('fx-sorting');
            drag = { item, ph, fromList, fromIndex, offX: x - r.left, offY: y - r.top, px: x, py: y, raf: 0 };
            loop();
        }

        function loop() {
            const d = drag;
            const tx = d.px - d.offX;
            const ty = d.py - d.offY;
            d.item.style.transform = `translate(${tx}px, ${ty}px)`;
            place(d.px, d.py);
            d.raf = requestAnimationFrame(loop);
        }

        function place(px, py) {
            const ls = allLists();
            let best = null;
            let bestDist = Infinity;
            ls.forEach(list => {
                const r = zone(list).getBoundingClientRect();
                const dx = px < r.left ? r.left - px : px > r.right ? px - r.right : 0;
                const dy = py < r.top ? r.top - py : py > r.bottom ? py - r.bottom : 0;
                const dist = Math.hypot(dx, dy);
                if (dist < bestDist) { bestDist = dist; best = list; }
            });
            ls.forEach(list => zone(list).classList.toggle('drop-target', list === best));
            if (!best) return;
            const lr = best.getBoundingClientRect();
            if (py > lr.bottom - 40) best.scrollTop += 12;
            else if (py < lr.top + 40) best.scrollTop -= 12;
            const x = px - lr.left + best.scrollLeft;
            const y = py - lr.top + best.scrollTop;
            const its = [...best.children].filter(c => c.matches(items));
            const perRow = its.filter(c => c.offsetTop === its[0].offsetTop).length;
            const before = its.find(c => (perRow <= 1
                ? y < c.offsetTop + c.offsetHeight / 2
                : y < c.offsetTop || (y <= c.offsetTop + c.offsetHeight && x < c.offsetLeft + c.offsetWidth / 2))) || null;
            const { ph } = drag;
            if (ph.parentNode === best && ph.nextElementSibling === before) return;
            shift(() => best.insertBefore(ph, before));
        }

        /** Neighbours slide out of the way while the placeholder moves */
        function shift(fn) {
            if ((!on('drag') && !on('flip')) || reducedMotion()) { fn(); return; }
            const its = allLists().flatMap(l => [...l.children].filter(c => c.matches(items)));
            const first = its.map(c => c.getBoundingClientRect());
            fn();
            its.forEach((c, i) => {
                const l = c.getBoundingClientRect();
                const dx = first[i].left - l.left;
                const dy = first[i].top - l.top;
                if (Math.abs(dx) + Math.abs(dy) < 1) return;
                c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 240, easing: EASE });
            });
        }

        function end() {
            const d = drag;
            cancelAnimationFrame(d.raf);
            drag = null;
            document.body.classList.remove('fx-sorting');
            allLists().forEach(list => zone(list).classList.remove('drop-target'));
            const pr = d.ph.getBoundingClientRect();
            const finish = () => {
                const to = d.ph.parentElement;
                const toIndex = [...to.children].indexOf(d.ph);
                d.ph.replaceWith(d.item);
                d.item.classList.remove('fx-dragging');
                if (liftedClass) d.item.classList.remove(liftedClass);
                d.item.style.width = d.item.style.height = d.item.style.transform = '';
                endedAt = performance.now();
                if (to === d.fromList && toIndex === d.fromIndex) return;
                land(d.item, d.fromList, to);
                if (onDrop) onDrop({ item: d.item, from: d.fromList, to, fromIndex: d.fromIndex, toIndex });
            };
            if (!live('drag')) { finish(); return; }
            const cur = d.item.style.transform;
            const target = `translate(${pr.left}px, ${pr.top}px)`;
            d.item.style.transform = target;
            afterAnim(d.item.animate([{ transform: cur }, { transform: target }], { duration: 200, easing: EASE }), finish);
        }

        function land(item, from, to) {
            if (from !== to) flash(item, landColor(to));
        }

        /* Keyboard: Alt + arrow keys move the focused item (up/down within a list, left/right between lists) */
        const keydown = e => {
            const item = e.target.closest(items);
            if (!e.altKey || !item || e.target !== item || !host.contains(item) || disabled()) return;
            const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
            if (!step) return;
            e.preventDefault();
            const from = item.parentElement;
            const fromIndex = [...from.children].indexOf(item);
            const ls = allLists();
            const to = step[0] ? ls[ls.indexOf(from) + step[0]] : from;
            if (!to) return;
            const toIndex = step[0] ? to.children.length : fromIndex + step[1];
            if (toIndex < 0 || (to === from && toIndex >= from.children.length)) return;
            shift(() => {
                item.remove();
                to.insertBefore(item, to.children[toIndex] || null);
            });
            item.focus();
            land(item, from, to);
            if (onDrop) onDrop({ item, from, to, fromIndex, toIndex });
        };

        host.addEventListener('keydown', keydown);
        host.addEventListener('pointerdown', down);
        host.addEventListener('touchmove', touchMove, { passive: false });
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);

        return {
            /** True right after a drag, so a click handler can ignore the synthetic click */
            consumeClick: () => performance.now() - endedAt < 400,
            active: () => Boolean(drag),
            destroy() {
                host.removeEventListener('pointerdown', down);
                host.removeEventListener('keydown', keydown);
                host.removeEventListener('touchmove', touchMove);
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
                window.removeEventListener('pointercancel', up);
            }
        };
    }

    /* ---------- Key combo ---------- */
    function onKeyRepeat(key, fn, { count = 3, within = 900 } = {}) {
        let presses = [];
        const handler = e => {
            if (e.key.toLowerCase() !== key.toLowerCase() || e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
            const now = performance.now();
            presses = [...presses.filter(ts => now - ts < within), now];
            if (presses.length < count) return;
            presses = [];
            fn(e);
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }

    /* ---------- Compatibility with design-system_sf ---------- */
    const noop = () => {};
    const compat = {
        materialize: el => reveal([el]),
        lockOn: (el, { color } = {}) => { flash(el, color || 'var(--ok)'); pulse(); },
        glitch: el => flash(el, 'var(--danger)'),
        edgeGlow: el => flash(el),
        roll: (el, next) => { el.textContent = next; flash(el); },
        log: (kicker, name) => toast(name || kicker),
        pop: (x, y, text) => toast(text, { duration: 1800 }),
        transfer: (source, { target, mutate } = {}) => {
            if (mutate) mutate();
            const dest = typeof target === 'function' ? target() : toEl(target);
            flash(dest || source);
        },
        expandFrom: panel => reveal([panel]),
        collapseTo: (panel, target, done) => { if (done) done(); },
        ghost: noop, beam: noop, ring: noop, sweep: noop, packets: noop, aim: noop,
        holo: () => false,
        gravity: { start: () => false, stop: noop, toggle: () => false, active: () => false },
        boot: { start: () => null },
        sound: { names: [], unlock: noop, play: noop }
    };

    const autoFlow = () => document.querySelectorAll('[data-flow]').forEach(el => flow(el));
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoFlow); else autoFlow();

    return {
        ...compat,
        EFFECTS, EFFECT_GROUPS,
        settings, theme, reducedMotion,
        flow, pulse, flash, count, toast, reveal, flip, sortable, onKeyRepeat
    };
})();
