document.addEventListener('DOMContentLoaded', () => {
    // 0. Blueprint interactive layer (pointer effects on mouse devices only)
    initBlueprint(
        window.matchMedia('(hover: hover) and (pointer: fine)').matches,
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    initChess();
    initPoseLab();
    initAppModals();
    initCvViewer();
    initProjectGalleries();

    // 1. Smooth Scrolling for navbar links
    document.querySelectorAll('.pixel-link').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const targetId = this.getAttribute('href');
            if (targetId && targetId.startsWith('#')) {
                e.preventDefault();
                const targetEl = document.querySelector(targetId);
                if (targetEl) {
                    targetEl.scrollIntoView({
                        behavior: 'smooth'
                    });
                }
            }
        });
    });

    // 2. Typing Effect for Dialog Box
    const dialogText = document.getElementById('dialog-typing');
    if (dialogText) {
        const originalText = dialogText.innerHTML;
        dialogText.innerHTML = '';
        let i = 0;

        // Trigger typing when section is in view
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) {
                typeWriter();
                observer.disconnect();
            }
        }, { threshold: 0.5 });

        // Observe the dialog box parent
        const dialogParent = document.querySelector('.dialog-box');
        if (dialogParent) observer.observe(dialogParent);

        function typeWriter() {
            if (i < originalText.length) {
                dialogText.innerHTML += originalText.charAt(i);
                i++;
                setTimeout(typeWriter, 30); // Speed of typing
            }
        }
    }

    // 3. Advanced Animations using Motion (Framer Motion API for Vanilla JS)
    if (typeof Motion !== 'undefined') {
        const { animate, inView, stagger } = Motion;

        // Section Entry animations (Pop Up)
        inView('.pop-anim', (info) => {
            animate(info.target,
                { opacity: [0, 1], y: [30, 0] },
                { duration: 0.5, easing: "ease-out" }
            );
        });

        // Health Bar Loading Effect
        inView('.health-bar', (info) => {
            const el = info.target;
            const targetWidth = el.style.width;
            el.style.width = '0%';
            animate(el,
                { width: targetWidth },
                { duration: 1.2, delay: 0.3, easing: "ease-out" }
            );
        });

        // Staggered Inventory Items Entry
        inView('.inventory-grid', (info) => {
            const items = info.target.querySelectorAll('.item-slot');
            if (items.length > 0) {
                animate(
                    items,
                    { opacity: [0, 1], scale: [0.5, 1] },
                    { delay: stagger(0.1), duration: 0.4 }
                );
            }
        });

    } else {
        // CSS Fallback: Use IntersectionObserver + CSS transitions
        // Set initial hidden state for pop-anim elements
        document.querySelectorAll('.pop-anim').forEach(el => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(30px)';
            el.style.transition = 'opacity 0.5s ease-out, transform 0.5s ease-out';
        });

        const popObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.style.opacity = '1';
                    entry.target.style.transform = 'translateY(0)';
                    popObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });

        document.querySelectorAll('.pop-anim').forEach(el => popObserver.observe(el));

        // CSS Fallback: Health bar animation
        const barObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const el = entry.target;
                    const targetWidth = el.style.width;
                    el.style.width = '0%';
                    el.style.transition = 'width 1.2s ease-out 0.3s';
                    requestAnimationFrame(() => {
                        el.style.width = targetWidth;
                    });
                    barObserver.unobserve(el);
                }
            });
        }, { threshold: 0.3 });

        document.querySelectorAll('.health-bar').forEach(el => barObserver.observe(el));

        // CSS Fallback: Staggered inventory items
        const gridObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const items = entry.target.querySelectorAll('.item-slot');
                    items.forEach((item, idx) => {
                        item.style.opacity = '0';
                        item.style.transform = 'scale(0.5)';
                        item.style.transition = `opacity 0.4s ease-out ${idx * 0.1}s, transform 0.4s ease-out ${idx * 0.1}s`;
                        requestAnimationFrame(() => {
                            item.style.opacity = '1';
                            item.style.transform = 'scale(1)';
                        });
                    });
                    gridObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.3 });

        document.querySelectorAll('.inventory-grid').forEach(el => gridObserver.observe(el));
    }
});

// Image Protection
document.addEventListener('contextmenu', function (e) {
    if (e.target.matches('img')) {
        e.preventDefault();
    }
});

document.addEventListener('dragstart', function (e) {
    if (e.target.matches('img')) {
        e.preventDefault();
    }
});

// Carousel Logic
window.moveSlide = function (carouselId, step) {
    const container = document.getElementById(carouselId);
    if (!container) return;

    const slides = container.querySelectorAll('.carousel-slide');
    if (slides.length === 0) return;

    let activeIndex = 0;
    slides.forEach((slide, idx) => {
        if (slide.classList.contains('active')) {
            activeIndex = idx;
            slide.classList.remove('active');
        }
    });

    let newIndex = activeIndex + step;
    if (newIndex >= slides.length) newIndex = 0;
    if (newIndex < 0) newIndex = slides.length - 1;

    // Pause any video in the slide we're leaving
    slides[activeIndex].querySelectorAll('video').forEach(v => v.pause());

    slides[newIndex].classList.add('active');
};

// ===== BLUEPRINT =====
// Interactive drafting layer for the blueprint theme:
//  - crosshair guides + highlighted grid cell behind the content (#bp-bg)
//  - rulers, cursor coordinates, live W × H dimension lines on hovered
//    elements and click "survey points" above the content (#bp-fx)
//  - HUD readouts (X / Y, local time, scroll progress)
//  - magnetic buttons, 3D tilt on gallery cards, scramble-decode headings
function initBlueprint(withPointer, reduceMotion) {
    const GRID = 24;           // must match the minor grid in Homepage.css
    const MAJOR = 120;         // must match the major grid in Homepage.css
    const RULER = 16;          // ruler thickness (px)
    const POINT_LIFE = 1400;   // ms a click marker stays visible
    const MEASURE = '.gallery-item, .web-card, .card, .item-slot, .title-block, .contact-box, .launcher, .pixel-btn';

    // Drawing colours come from the active theme (see Homepage.css), as "r, g, b"
    let ACCENT, MARK, PAPER;
    function readTheme() {
        const css = getComputedStyle(document.documentElement);
        const rgb = name => {
            const hex = css.getPropertyValue(name).trim().slice(1);
            return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ');
        };
        ACCENT = rgb('--accent');
        MARK = rgb('--mark');
        PAPER = rgb('--bp-bg');
    }
    readTheme();
    const FONT = '10px "IBM Plex Mono", Consolas, ui-monospace, monospace';

    const hudX = document.getElementById('hud-x');
    const hudY = document.getElementById('hud-y');
    const hudTime = document.getElementById('hud-time');
    const hudProgress = document.getElementById('hud-progress');
    const hud = document.querySelector('.hud-bar');

    // --- HUD: local time (Tasikmalaya / WIB) and scroll progress ---
    function updateTime() {
        if (!hudTime) return;
        hudTime.textContent = new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta'
        });
    }
    updateTime();
    setInterval(updateTime, 30000);

    function updateProgress() {
        if (!hudProgress) return;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        hudProgress.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
    }
    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();

    initScramble(reduceMotion);

    if (!withPointer) return;

    // --- Canvases ---
    function makeCanvas(id) {
        const c = document.createElement('canvas');
        c.id = id;
        document.body.prepend(c);
        return c;
    }
    const bg = makeCanvas('bp-bg');
    const fx = makeCanvas('bp-fx');
    const bctx = bg.getContext('2d');
    const fctx = fx.getContext('2d');

    let w = 0, h = 0;
    let mouse = null;          // { x, y } in viewport px, null when outside
    let target = null;         // element currently being measured
    const points = [];         // click survey points
    let pointCount = 0;
    let queued = false;

    function resize() {
        const dpr = window.devicePixelRatio || 1;
        w = window.innerWidth;
        h = window.innerHeight;
        [bg, fx].forEach(c => {
            c.width = w * dpr;
            c.height = h * dpr;
            c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
        });
        draw();
    }

    function request() {
        if (queued) return;
        queued = true;
        requestAnimationFrame(draw);
    }

    function label(ctx, text, x, y, color, align) {
        ctx.font = FONT;
        const tw = ctx.measureText(text).width;
        const bx = align === 'center' ? x - tw / 2 - 4 : x;
        ctx.fillStyle = `rgba(${PAPER}, 0.92)`;
        ctx.fillRect(bx, y - 8, tw + 8, 15);
        ctx.fillStyle = `rgb(${color})`;
        ctx.fillText(text, bx + 4, y + 3);
    }

    function drawRulers(top) {
        fctx.fillStyle = `rgba(${PAPER}, 0.78)`;
        fctx.fillRect(0, top, w, RULER);
        fctx.fillRect(0, top, RULER, h - top);
        fctx.strokeStyle = `rgba(${ACCENT}, 0.35)`;
        fctx.lineWidth = 1;
        fctx.font = '9px "IBM Plex Mono", Consolas, ui-monospace, monospace';
        fctx.fillStyle = `rgba(${ACCENT}, 0.55)`;
        fctx.beginPath();
        for (let x = 0; x < w; x += GRID) {
            const major = x % MAJOR === 0;
            fctx.moveTo(x + 0.5, top + RULER);
            fctx.lineTo(x + 0.5, top + RULER - (major ? 10 : 4));
            if (major && x > 0) fctx.fillText(String(x), x + 3, top + 9);
        }
        for (let y = 0; y < h; y += GRID) {
            if (y < top + RULER) continue;
            const major = y % MAJOR === 0;
            fctx.moveTo(RULER, y + 0.5);
            fctx.lineTo(RULER - (major ? 10 : 4), y + 0.5);
        }
        fctx.stroke();
        fctx.strokeStyle = `rgba(${ACCENT}, 0.25)`;
        fctx.strokeRect(0.5, top + 0.5, w, RULER);
        fctx.strokeRect(0.5, top + 0.5, RULER, h);

        if (!mouse) return;
        // Cursor markers on both rulers
        fctx.fillStyle = `rgb(${MARK})`;
        fctx.beginPath();
        fctx.moveTo(mouse.x, top + RULER);
        fctx.lineTo(mouse.x - 4, top + RULER - 7);
        fctx.lineTo(mouse.x + 4, top + RULER - 7);
        fctx.fill();
        fctx.beginPath();
        fctx.moveTo(RULER, mouse.y);
        fctx.lineTo(RULER - 7, mouse.y - 4);
        fctx.lineTo(RULER - 7, mouse.y + 4);
        fctx.fill();
    }

    function drawDimensions(el) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.bottom < 0 || r.top > h) return;
        const c = `rgba(${MARK}, 0.9)`;
        fctx.strokeStyle = c;
        fctx.lineWidth = 1;

        // Dashed outline
        fctx.setLineDash([3, 3]);
        fctx.strokeRect(Math.round(r.left) - 3.5, Math.round(r.top) - 3.5, Math.round(r.width) + 7, Math.round(r.height) + 7);
        fctx.setLineDash([]);

        // Width dimension line above the element
        const y = Math.round(r.top) - 14.5;
        fctx.beginPath();
        fctx.moveTo(r.left, y); fctx.lineTo(r.right, y);
        fctx.moveTo(r.left + 0.5, y - 5); fctx.lineTo(r.left + 0.5, y + 5);
        fctx.moveTo(r.right - 0.5, y - 5); fctx.lineTo(r.right - 0.5, y + 5);
        fctx.stroke();
        label(fctx, Math.round(r.width) + ' px', r.left + r.width / 2, y, MARK, 'center');

        // Height dimension line on the right
        const x = Math.round(r.right) + 14.5;
        fctx.beginPath();
        fctx.moveTo(x, r.top); fctx.lineTo(x, r.bottom);
        fctx.moveTo(x - 5, r.top + 0.5); fctx.lineTo(x + 5, r.top + 0.5);
        fctx.moveTo(x - 5, r.bottom - 0.5); fctx.lineTo(x + 5, r.bottom - 0.5);
        fctx.stroke();
        fctx.save();
        fctx.translate(x, r.top + r.height / 2);
        fctx.rotate(-Math.PI / 2);
        label(fctx, Math.round(r.height) + ' px', 0, 0, MARK, 'center');
        fctx.restore();
    }

    function drawPoints(now) {
        while (points.length && now - points[0].t > POINT_LIFE) points.shift();
        points.forEach(p => {
            const k = (now - p.t) / POINT_LIFE;
            const a = 1 - k;
            const s = 6 + k * 26;
            fctx.strokeStyle = `rgba(${MARK}, ${a})`;
            fctx.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
            fctx.beginPath();
            fctx.moveTo(p.x - 10, p.y); fctx.lineTo(p.x + 10, p.y);
            fctx.moveTo(p.x, p.y - 10); fctx.lineTo(p.x, p.y + 10);
            fctx.stroke();
            fctx.globalAlpha = a;
            label(fctx, `PT.${String(p.n).padStart(2, '0')}  ${p.x}, ${p.y + Math.round(p.sy)}`, p.x + 12, p.y - 16, MARK);
            fctx.globalAlpha = 1;
        });
    }

    function draw(now = performance.now()) {
        queued = false;
        bctx.clearRect(0, 0, w, h);
        fctx.clearRect(0, 0, w, h);
        const top = hud ? hud.offsetHeight : 0;

        if (mouse) {
            // Grid cell + major cell under the cursor
            const cx = Math.floor(mouse.x / GRID) * GRID;
            const cy = Math.floor(mouse.y / GRID) * GRID;
            bctx.fillStyle = `rgba(${ACCENT}, 0.07)`;
            bctx.fillRect(cx, cy, GRID, GRID);
            bctx.strokeStyle = `rgba(${ACCENT}, 0.18)`;
            bctx.strokeRect(Math.floor(mouse.x / MAJOR) * MAJOR + 0.5, Math.floor(mouse.y / MAJOR) * MAJOR + 0.5, MAJOR, MAJOR);

            // Crosshair guides
            bctx.strokeStyle = `rgba(${ACCENT}, 0.22)`;
            bctx.setLineDash([4, 6]);
            bctx.beginPath();
            bctx.moveTo(0, mouse.y + 0.5); bctx.lineTo(w, mouse.y + 0.5);
            bctx.moveTo(mouse.x + 0.5, 0); bctx.lineTo(mouse.x + 0.5, h);
            bctx.stroke();
            bctx.setLineDash([]);
        }

        if (target && target.isConnected) drawDimensions(target);
        drawPoints(now);
        drawRulers(top);

        if (mouse && !target) {
            label(fctx, `${mouse.x}, ${mouse.y + Math.round(window.scrollY)}`, mouse.x + 14, mouse.y + 20, ACCENT);
        }

        if (points.length) request();
    }

    document.addEventListener('mousemove', (e) => {
        mouse = { x: e.clientX, y: e.clientY };
        const t = e.target.closest ? e.target.closest(MEASURE) : null;
        // Skip elements inside open popups
        target = t && !t.closest('.project-modal, .cv-modal, .app-modal, dialog') ? t : null;
        if (hudX) hudX.textContent = String(e.clientX).padStart(4, '0');
        if (hudY) hudY.textContent = String(Math.round(e.clientY + window.scrollY)).padStart(4, '0');
        request();
    });

    document.addEventListener('mousedown', (e) => {
        if (e.target.closest('.project-modal, .cv-modal, .app-modal, dialog, #hologram')) return;
        points.push({ x: e.clientX, y: e.clientY, sy: window.scrollY, t: performance.now(), n: ++pointCount });
        request();
    });

    document.documentElement.addEventListener('mouseleave', () => {
        mouse = null;
        target = null;
        request();
    });

    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', resize);
    document.addEventListener('theme:change', () => { readTheme(); request(); });
    resize();

    if (reduceMotion) return;

    // --- Magnetic buttons ---
    document.querySelectorAll('.pixel-btn').forEach(btn => {
        btn.addEventListener('mousemove', (e) => {
            const r = btn.getBoundingClientRect();
            const dx = e.clientX - (r.left + r.width / 2);
            const dy = e.clientY - (r.top + r.height / 2);
            btn.style.transform = `translate(${dx * 0.18}px, ${dy * 0.3}px)`;
        });
        btn.addEventListener('mouseleave', () => { btn.style.transform = ''; });
    });

    // --- 3D tilt on gallery cards ---
    document.querySelectorAll('.gallery-item').forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const r = card.getBoundingClientRect();
            const px = (e.clientX - r.left) / r.width - 0.5;
            const py = (e.clientY - r.top) / r.height - 0.5;
            card.style.transform = `perspective(700px) rotateX(${-py * 8}deg) rotateY(${px * 8}deg) translateY(-3px)`;
        });
        card.addEventListener('mouseleave', () => { card.style.transform = ''; });
    });
}

// Decodes text from random glyphs when it scrolls into view
// ([data-scramble] and the FIG headings in the portfolio panel).
function initScramble(reduceMotion) {
    const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const els = document.querySelectorAll('[data-scramble], .level-select .pixel-heading, .items-panel .pixel-heading');
    if (reduceMotion || !('IntersectionObserver' in window)) return;

    function run(el) {
        const text = el.textContent;
        const start = performance.now();
        const duration = Math.min(1400, 400 + text.length * 35);
        function frame(now) {
            const p = Math.min(1, (now - start) / duration);
            const reveal = Math.floor(p * text.length);
            let out = text.slice(0, reveal);
            for (let i = reveal; i < text.length; i++) {
                out += text[i] === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            }
            el.textContent = out;
            if (p < 1) requestAnimationFrame(frame);
            else el.textContent = text;
        }
        requestAnimationFrame(frame);
    }

    const io = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            run(entry.target);
            io.unobserve(entry.target);
        });
    }, { threshold: 0.6 });
    els.forEach(el => io.observe(el));
}

// ===== HOLO CHESS =====
// Full rules (castling, en passant, promotion to queen, check / mate /
// stalemate), a small alpha-beta CPU, and futuristic vector pieces: light
// glass with a cyan glow for White, dark glass with an orange glow for Black.
// The canvas is rendered at device-pixel resolution so it stays sharp.
function initChess() {
    const canvas = document.getElementById('chess-board');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const statusEl = document.getElementById('chess-status');
    const playersEl = document.getElementById('chess-players');
    const logEl = document.getElementById('chess-log');
    const capW = document.getElementById('chess-cap-w');
    const capB = document.getElementById('chess-cap-b');
    const levelBtn = document.getElementById('chess-level');
    const undoBtn = document.getElementById('chess-undo');
    const newBtn = document.getElementById('chess-new');
    const modeBtns = document.querySelectorAll('[data-chess-mode]');

    const ANIM_MS = 160;
    const COLORS = {
        light: '#14305c', dark: '#0c1f40',
        grid: 'rgba(111, 211, 255, 0.12)',
        accent: '#6fd3ff', mark: '#ff8a3d', check: '#ff4d5e',
        coord: 'rgba(159, 180, 214, 0.65)'
    };

    // Piece silhouettes in a 100 x 100 box (SVG path syntax). Every piece
    // also gets the shared base. The knight's eye is a hole (evenodd).
    const BASE = 'M24 80 H76 Q80 80 80 84 V90 Q80 94 76 94 H24 Q20 94 20 90 V84 Q20 80 24 80 Z';
    const SHAPES = {
        p: 'M38 32 A12 12 0 1 0 62 32 A12 12 0 1 0 38 32 Z M41 46 H59 L66 80 H34 Z',
        r: 'M30 16 H40 V24 H45 V16 H55 V24 H60 V16 H70 V32 L66 36 V68 L72 80 H28 L34 68 V36 L30 32 Z',
        n: 'M30 80 C30 64 38 56 46 50 L34 50 C28 50 24 44 27 38 L42 22 L44 12 L52 20 C64 22 74 36 72 56 L70 80 Z ' +
            'M49 31 A3.5 3.5 0 1 0 56 31 A3.5 3.5 0 1 0 49 31 Z',
        b: 'M45 9 A5 5 0 1 0 55 9 A5 5 0 1 0 45 9 Z M50 16 C62 26 66 40 60 54 H40 C34 40 38 26 50 16 Z ' +
            'M38 58 H62 V64 H38 Z M40 64 H60 L66 80 H34 Z',
        q: 'M18 28 A4 4 0 1 0 26 28 A4 4 0 1 0 18 28 Z M34 24 A4 4 0 1 0 42 24 A4 4 0 1 0 34 24 Z ' +
            'M46 18 A4 4 0 1 0 54 18 A4 4 0 1 0 46 18 Z M58 24 A4 4 0 1 0 66 24 A4 4 0 1 0 58 24 Z ' +
            'M74 28 A4 4 0 1 0 82 28 A4 4 0 1 0 74 28 Z ' +
            'M22 31 L34 58 L38 27 L46 56 L50 22 L54 56 L62 27 L66 58 L78 31 L70 66 H30 Z M32 66 H68 L72 80 H28 Z',
        k: 'M46 4 H54 V12 H62 V20 H54 V28 H46 V20 H38 V12 H46 Z M30 34 C36 29 64 29 70 34 L64 66 H36 Z ' +
            'M32 66 H68 V71 H32 Z M34 71 H66 L72 80 H28 Z'
    };
    const DETAIL = { b: 'M55 27 L45 41' };   // bishop mitre slit
    const paths = {};
    function path(kind) {
        if (!paths[kind]) {
            paths[kind] = {
                body: new Path2D(SHAPES[kind] + ' ' + BASE),
                detail: DETAIL[kind] ? new Path2D(DETAIL[kind]) : null
            };
        }
        return paths[kind];
    }

    const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

    const isWhite = p => p && p === p.toUpperCase();
    const colorOf = p => (p ? (isWhite(p) ? 'w' : 'b') : null);
    const onBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const name = sq => 'abcdefgh'[sq % 8] + (8 - Math.floor(sq / 8));

    // --- Rules ---
    function initialState() {
        const back = 'rnbqkbnr';
        const b = new Array(64).fill('');
        for (let c = 0; c < 8; c++) {
            b[c] = back[c];
            b[8 + c] = 'p';
            b[48 + c] = 'P';
            b[56 + c] = back[c].toUpperCase();
        }
        return { b, turn: 'w', castle: { K: true, Q: true, k: true, q: true }, ep: -1 };
    }

    function attacked(b, sq, by) {
        const r = Math.floor(sq / 8), c = sq % 8;
        const own = p => p && colorOf(p) === by;
        // Pawns
        const pr = by === 'w' ? r + 1 : r - 1;
        for (const dc of [-1, 1]) {
            if (onBoard(pr, c + dc)) {
                const p = b[pr * 8 + c + dc];
                if (own(p) && p.toLowerCase() === 'p') return true;
            }
        }
        for (const [dr, dc] of KNIGHT) {
            if (onBoard(r + dr, c + dc)) {
                const p = b[(r + dr) * 8 + c + dc];
                if (own(p) && p.toLowerCase() === 'n') return true;
            }
        }
        for (const [dr, dc] of KING) {
            if (onBoard(r + dr, c + dc)) {
                const p = b[(r + dr) * 8 + c + dc];
                if (own(p) && p.toLowerCase() === 'k') return true;
            }
        }
        const slide = (dirs, kinds) => dirs.some(([dr, dc]) => {
            let rr = r + dr, cc = c + dc;
            while (onBoard(rr, cc)) {
                const p = b[rr * 8 + cc];
                if (p) return own(p) && kinds.includes(p.toLowerCase());
                rr += dr; cc += dc;
            }
            return false;
        });
        return slide(ROOK_DIRS, 'rq') || slide(BISHOP_DIRS, 'bq');
    }

    function kingSq(b, color) {
        return b.indexOf(color === 'w' ? 'K' : 'k');
    }

    function inCheck(s, color) {
        return attacked(s.b, kingSq(s.b, color), color === 'w' ? 'b' : 'w');
    }

    function pseudoMoves(s) {
        const { b, turn } = s;
        const enemy = turn === 'w' ? 'b' : 'w';
        const moves = [];
        const add = (from, to, extra) => moves.push(Object.assign({ from, to, piece: b[from], capture: b[to] }, extra));

        for (let sq = 0; sq < 64; sq++) {
            const p = b[sq];
            if (!p || colorOf(p) !== turn) continue;
            const r = Math.floor(sq / 8), c = sq % 8;
            const kind = p.toLowerCase();

            if (kind === 'p') {
                const dir = turn === 'w' ? -1 : 1;
                const startRow = turn === 'w' ? 6 : 1;
                const lastRow = turn === 'w' ? 0 : 7;
                const one = (r + dir) * 8 + c;
                if (onBoard(r + dir, c) && !b[one]) {
                    add(sq, one, r + dir === lastRow ? { promo: true } : {});
                    const two = (r + 2 * dir) * 8 + c;
                    if (r === startRow && !b[two]) add(sq, two, { double: true });
                }
                for (const dc of [-1, 1]) {
                    if (!onBoard(r + dir, c + dc)) continue;
                    const t = (r + dir) * 8 + c + dc;
                    if (b[t] && colorOf(b[t]) === enemy) add(sq, t, r + dir === lastRow ? { promo: true } : {});
                    else if (t === s.ep) add(sq, t, { enPassant: true, capture: turn === 'w' ? 'p' : 'P' });
                }
            } else if (kind === 'n' || kind === 'k') {
                for (const [dr, dc] of kind === 'n' ? KNIGHT : KING) {
                    if (!onBoard(r + dr, c + dc)) continue;
                    const t = (r + dr) * 8 + c + dc;
                    if (!b[t] || colorOf(b[t]) === enemy) add(sq, t);
                }
                if (kind === 'k') {
                    const home = turn === 'w' ? 60 : 4;
                    const K = turn === 'w' ? 'K' : 'k', Q = turn === 'w' ? 'Q' : 'q';
                    if (sq === home && !attacked(b, home, enemy)) {
                        if (s.castle[K] && !b[home + 1] && !b[home + 2] &&
                            !attacked(b, home + 1, enemy) && !attacked(b, home + 2, enemy)) {
                            add(sq, home + 2, { castle: 'K' });
                        }
                        if (s.castle[Q] && !b[home - 1] && !b[home - 2] && !b[home - 3] &&
                            !attacked(b, home - 1, enemy) && !attacked(b, home - 2, enemy)) {
                            add(sq, home - 2, { castle: 'Q' });
                        }
                    }
                }
            } else {
                const dirs = kind === 'r' ? ROOK_DIRS : kind === 'b' ? BISHOP_DIRS : ROOK_DIRS.concat(BISHOP_DIRS);
                for (const [dr, dc] of dirs) {
                    let rr = r + dr, cc = c + dc;
                    while (onBoard(rr, cc)) {
                        const t = rr * 8 + cc;
                        if (b[t]) {
                            if (colorOf(b[t]) === enemy) add(sq, t);
                            break;
                        }
                        add(sq, t);
                        rr += dr; cc += dc;
                    }
                }
            }
        }
        return moves;
    }

    function makeMove(s, m) {
        const b = s.b.slice();
        const castle = Object.assign({}, s.castle);
        const white = s.turn === 'w';
        b[m.to] = m.promo ? (white ? 'Q' : 'q') : b[m.from];
        b[m.from] = '';
        if (m.enPassant) b[m.to + (white ? 8 : -8)] = '';
        if (m.castle === 'K') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = ''; }
        if (m.castle === 'Q') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = ''; }

        if (m.piece === 'K') { castle.K = false; castle.Q = false; }
        if (m.piece === 'k') { castle.k = false; castle.q = false; }
        [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']].forEach(([sq, right]) => {
            if (m.from === sq || m.to === sq) castle[right] = false;
        });

        return {
            b, castle,
            turn: white ? 'b' : 'w',
            ep: m.double ? (m.from + m.to) / 2 : -1
        };
    }

    function legalMoves(s) {
        return pseudoMoves(s).filter(m => !inCheck(makeMove(s, m), s.turn));
    }

    // --- CPU (negamax + alpha-beta) ---
    function evaluate(b) {
        let score = 0;
        for (let sq = 0; sq < 64; sq++) {
            const p = b[sq];
            if (!p) continue;
            const kind = p.toLowerCase();
            const r = Math.floor(sq / 8), c = sq % 8;
            let v = VALUE[kind];
            // Small positional bonuses: centre control and pawn advancement
            const centre = 3.5 - Math.max(Math.abs(3.5 - r), Math.abs(3.5 - c));
            if (kind === 'n' || kind === 'b') v += centre * 8;
            if (kind === 'p') v += (isWhite(p) ? 6 - r : r - 1) * 6 + (c > 1 && c < 6 ? centre * 3 : 0);
            score += isWhite(p) ? v : -v;
        }
        return score;
    }

    function ordered(moves) {
        return moves.sort((a, b) => (b.capture ? VALUE[b.capture.toLowerCase()] : 0) - (a.capture ? VALUE[a.capture.toLowerCase()] : 0));
    }

    function negamax(s, depth, alpha, beta, ply) {
        const sign = s.turn === 'w' ? 1 : -1;
        if (depth === 0) return sign * evaluate(s.b);
        const moves = legalMoves(s);
        if (!moves.length) return inCheck(s, s.turn) ? -100000 + ply : 0;
        let best = -Infinity;
        for (const m of ordered(moves)) {
            const v = -negamax(makeMove(s, m), depth - 1, -beta, -alpha, ply + 1);
            if (v > best) best = v;
            if (v > alpha) alpha = v;
            if (alpha >= beta) break;
        }
        return best;
    }

    function cpuPick(s) {
        const moves = ordered(legalMoves(s));
        const depth = level === 'easy' ? 1 : 3;
        let scored = moves.map(m => ({ m, v: -negamax(makeMove(s, m), depth - 1, -Infinity, Infinity, 1) }));
        scored.sort((a, b) => b.v - a.v);
        // Easy level: pick randomly among the decent moves
        if (level === 'easy') scored = scored.filter(x => x.v >= scored[0].v - 120);
        else scored = scored.filter(x => x.v === scored[0].v);
        return scored[Math.floor(Math.random() * scored.length)].m;
    }

    // --- Piece rendering ---
    function drawPieceAt(g, p, x, y, size) {
        const white = isWhite(p);
        const kind = p.toLowerCase();
        const { body, detail } = path(kind);
        const k = size / 100;
        g.save();
        g.translate(x, y);
        g.scale(k, k);

        const grad = g.createLinearGradient(0, 10, 0, 94);
        if (white) {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(1, '#a9c3e8');
        } else {
            grad.addColorStop(0, '#3a1e0c');
            grad.addColorStop(1, '#120904');
        }
        g.shadowColor = white ? 'rgba(111, 211, 255, 0.85)' : 'rgba(255, 138, 61, 0.9)';
        g.shadowBlur = 14 * k * 4;
        g.fillStyle = grad;
        g.fill(body, kind === 'n' ? 'evenodd' : 'nonzero');
        g.shadowBlur = 0;

        g.lineJoin = 'round';
        g.lineWidth = white ? 2.4 : 3;
        g.strokeStyle = white ? COLORS.accent : COLORS.mark;
        g.stroke(body);

        if (detail) {
            g.lineWidth = 3;
            g.strokeStyle = white ? '#14305c' : COLORS.mark;
            g.stroke(detail);
        }

        // Thin highlight line across the base ("hologram" sheen)
        g.strokeStyle = white ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 180, 120, 0.6)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(28, 85);
        g.lineTo(72, 85);
        g.stroke();
        g.restore();
    }

    // Small images for the captured-pieces list
    const icons = {};
    'prnbqkPRNBQK'.split('').forEach(p => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        if (g && g.translate) drawPieceAt(g, p, 4, 2, 56);
        icons[p] = c.toDataURL();
    });

    // --- Game state ---
    let state, history, log, selected, targets, lastMove, mode = 'cpu', level = 'normal';
    let anim = null, thinking = false, over = false;
    let size = 0, SQ = 0;

    function resize() {
        const dpr = window.devicePixelRatio || 1;
        size = canvas.clientWidth || 448;
        SQ = size / 8;
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (state) draw();
    }

    function reset() {
        state = initialState();
        history = [];
        log = [];
        selected = -1;
        targets = [];
        lastMove = null;
        anim = null;
        over = false;
        thinking = false;
        updateUI();
        draw();
    }

    function notation(s, m, next) {
        let t;
        if (m.castle) t = m.castle === 'K' ? 'O-O' : 'O-O-O';
        else {
            const kind = m.piece.toUpperCase();
            const cap = m.capture ? 'x' : '';
            t = kind === 'P' ? (cap ? 'abcdefgh'[m.from % 8] + 'x' : '') + name(m.to) : kind + cap + name(m.to);
            if (m.promo) t += '=Q';
        }
        if (inCheck(next, next.turn)) t += legalMoves(next).length ? '+' : '#';
        return t;
    }

    function play(m) {
        const next = makeMove(state, m);
        history.push({ state, lastMove, logLen: log.length });
        log.push({ san: notation(state, m, next), capture: m.capture });
        state = next;
        lastMove = m;
        selected = -1;
        targets = [];
        anim = { piece: next.b[m.to], from: m.from, to: m.to, t0: performance.now() };
        if (m.castle) {
            const rookTo = m.castle === 'K' ? m.to - 1 : m.to + 1;
            anim.rook = { piece: next.b[rookTo], from: m.castle === 'K' ? m.to + 1 : m.to - 2, to: rookTo };
        }
        if (!legalMoves(state).length) over = true;
        updateUI();
        requestAnimationFrame(draw);
        if (!over && mode === 'cpu' && state.turn === 'b') {
            thinking = true;
            updateUI();
            setTimeout(() => {
                const reply = cpuPick(state);
                thinking = false;
                play(reply);
            }, 350);
        }
    }

    function undo() {
        if (thinking || !history.length) return;
        const steps = mode === 'cpu' && state.turn === 'w' && history.length >= 2 ? 2 : 1;
        let h;
        for (let i = 0; i < steps; i++) h = history.pop();
        state = h.state;
        lastMove = h.lastMove;
        log.length = h.logLen;
        selected = -1;
        targets = [];
        anim = null;
        over = false;
        updateUI();
        draw();
    }

    // --- UI ---
    function updateUI() {
        const moves = legalMoves(state);
        const check = inCheck(state, state.turn);
        const side = state.turn === 'w' ? 'WHITE' : 'ORANGE';
        let text;
        if (!moves.length) text = check ? `CHECKMATE — ${state.turn === 'w' ? 'ORANGE' : 'WHITE'} WINS` : 'STALEMATE — DRAW';
        else if (thinking) text = 'CPU IS THINKING';
        else if (mode === 'cpu') text = check ? 'CHECK — YOUR MOVE' : 'YOUR MOVE';
        else text = `${side} TO MOVE${check ? ' — CHECK' : ''}`;
        statusEl.textContent = text;
        statusEl.classList.toggle('thinking', thinking);

        playersEl.textContent = mode === 'cpu' ? 'P1 (WHITE) VS CPU (ORANGE)' : 'P1 (WHITE) VS P2 (ORANGE)';
        modeBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.chessMode === mode));
        levelBtn.textContent = 'LEVEL: ' + level.toUpperCase();
        levelBtn.disabled = mode !== 'cpu';
        undoBtn.disabled = !history.length || thinking;

        // Move list, two plies per row
        logEl.innerHTML = '';
        for (let i = 0; i < log.length; i += 2) {
            const li = document.createElement('li');
            [log[i], log[i + 1]].forEach(entry => {
                const span = document.createElement('span');
                span.textContent = entry ? entry.san : '';
                li.appendChild(span);
            });
            logEl.appendChild(li);
        }
        logEl.scrollTop = logEl.scrollHeight;

        // Captured pieces: taken by White (orange pieces) / by Orange (white pieces)
        [capW, capB].forEach(el => { el.innerHTML = ''; });
        log.forEach(entry => {
            if (!entry.capture) return;
            const img = document.createElement('img');
            img.src = icons[entry.capture];
            img.alt = entry.capture;
            (isWhite(entry.capture) ? capB : capW).appendChild(img);
        });
    }

    function squareXY(sq) {
        return [(sq % 8) * SQ, Math.floor(sq / 8) * SQ];
    }

    function drawPiece(p, x, y) {
        const pad = SQ * 0.08;
        drawPieceAt(ctx, p, x + pad, y + pad * 0.6, SQ - pad * 2);
    }

    function draw(now = performance.now()) {
        if (!SQ) return;
        const checkSq = inCheck(state, state.turn) ? kingSq(state.b, state.turn) : -1;
        ctx.clearRect(0, 0, size, size);

        // Squares
        for (let sq = 0; sq < 64; sq++) {
            const [x, y] = squareXY(sq);
            const r = Math.floor(sq / 8), c = sq % 8;
            ctx.fillStyle = (r + c) % 2 ? COLORS.dark : COLORS.light;
            ctx.fillRect(x, y, SQ, SQ);
        }

        // Holographic grid lines
        ctx.strokeStyle = COLORS.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 1; i < 8; i++) {
            ctx.moveTo(i * SQ + 0.5, 0); ctx.lineTo(i * SQ + 0.5, size);
            ctx.moveTo(0, i * SQ + 0.5); ctx.lineTo(size, i * SQ + 0.5);
        }
        ctx.stroke();

        // Last move
        if (lastMove) {
            [lastMove.from, lastMove.to].forEach(sq => {
                const [x, y] = squareXY(sq);
                ctx.fillStyle = 'rgba(111, 211, 255, 0.14)';
                ctx.fillRect(x, y, SQ, SQ);
                ctx.strokeStyle = 'rgba(111, 211, 255, 0.45)';
                ctx.strokeRect(x + 1.5, y + 1.5, SQ - 3, SQ - 3);
            });
        }

        // Selected square: glowing frame
        if (selected >= 0) {
            const [x, y] = squareXY(selected);
            ctx.save();
            ctx.fillStyle = 'rgba(111, 211, 255, 0.2)';
            ctx.fillRect(x, y, SQ, SQ);
            ctx.shadowColor = COLORS.accent;
            ctx.shadowBlur = 12;
            ctx.strokeStyle = COLORS.accent;
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 2, y + 2, SQ - 4, SQ - 4);
            ctx.restore();
        }

        // King in check: pulsing red glow under the king
        if (checkSq >= 0) {
            const [x, y] = squareXY(checkSq);
            const pulse = 0.55 + 0.35 * Math.sin(now / 180);
            const g = ctx.createRadialGradient(x + SQ / 2, y + SQ / 2, 2, x + SQ / 2, y + SQ / 2, SQ * 0.7);
            g.addColorStop(0, `rgba(255, 77, 94, ${pulse})`);
            g.addColorStop(1, 'rgba(255, 77, 94, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(x, y, SQ, SQ);
        }

        // Coordinates
        ctx.fillStyle = COLORS.coord;
        ctx.font = `500 ${Math.max(9, Math.round(SQ * 0.17))}px "IBM Plex Mono", Consolas, monospace`;
        for (let i = 0; i < 8; i++) {
            ctx.fillText('abcdefgh'[i], i * SQ + SQ - SQ * 0.2, size - SQ * 0.07);
            ctx.fillText(String(8 - i), SQ * 0.06, i * SQ + SQ * 0.22);
        }

        // Pieces (moving ones are drawn last, tweened)
        const t = anim ? Math.min(1, (now - anim.t0) / ANIM_MS) : 1;
        const moving = new Set();
        if (anim && t < 1) {
            moving.add(anim.to);
            if (anim.rook) moving.add(anim.rook.to);
        }
        for (let sq = 0; sq < 64; sq++) {
            const p = state.b[sq];
            if (p && !moving.has(sq)) drawPiece(p, ...squareXY(sq));
        }

        // Legal move markers: glowing dot, or a ring around a capturable piece
        ctx.save();
        targets.forEach(m => {
            const [x, y] = squareXY(m.to);
            const cx = x + SQ / 2, cy = y + SQ / 2;
            ctx.beginPath();
            if (state.b[m.to] || m.enPassant) {
                ctx.shadowColor = COLORS.mark;
                ctx.shadowBlur = 10;
                ctx.strokeStyle = COLORS.mark;
                ctx.lineWidth = 3;
                ctx.arc(cx, cy, SQ * 0.44, 0, Math.PI * 2);
                ctx.stroke();
            } else {
                ctx.shadowColor = COLORS.accent;
                ctx.shadowBlur = 10;
                ctx.fillStyle = 'rgba(111, 211, 255, 0.75)';
                ctx.arc(cx, cy, SQ * 0.11, 0, Math.PI * 2);
                ctx.fill();
            }
        });
        ctx.restore();

        if (anim && t < 1) {
            const ease = 1 - Math.pow(1 - t, 3);
            [anim, anim.rook].forEach(a => {
                if (!a) return;
                const [fx, fy] = squareXY(a.from);
                const [tx, ty] = squareXY(a.to);
                drawPiece(a.piece, fx + (tx - fx) * ease, fy + (ty - fy) * ease);
            });
        }

        // Outer frame
        ctx.strokeStyle = 'rgba(111, 211, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, size - 1, size - 1);

        if (over) {
            const mate = inCheck(state, state.turn);
            const h = SQ * 1.8, y0 = size / 2 - h / 2;
            ctx.fillStyle = 'rgba(5, 13, 26, 0.82)';
            ctx.fillRect(0, y0, size, h);
            ctx.fillStyle = mate ? COLORS.mark : COLORS.accent;
            ctx.fillRect(0, y0, size, 2);
            ctx.fillRect(0, y0 + h - 2, size, 2);
            ctx.textAlign = 'center';
            ctx.font = `700 ${Math.round(SQ * 0.5)}px Inter, "Segoe UI", sans-serif`;
            ctx.fillText(mate ? 'CHECKMATE' : 'STALEMATE', size / 2, y0 + h * 0.5);
            ctx.font = `500 ${Math.max(10, Math.round(SQ * 0.2))}px "IBM Plex Mono", Consolas, monospace`;
            ctx.fillStyle = '#e8f0ff';
            ctx.fillText(mate ? `${state.turn === 'w' ? 'ORANGE' : 'WHITE'} WINS — PRESS NEW GAME` : 'DRAW — PRESS NEW GAME',
                size / 2, y0 + h * 0.78);
            ctx.textAlign = 'left';
        }

        // Keep animating while a piece moves or a king is in check (pulse)
        if ((anim && t < 1) || (checkSq >= 0 && !over)) requestAnimationFrame(draw);
    }

    // --- Input ---
    canvas.addEventListener('click', (e) => {
        if (over || thinking) return;
        if (mode === 'cpu' && state.turn !== 'w') return;
        const rect = canvas.getBoundingClientRect();
        const c = Math.floor((e.clientX - rect.left) / rect.width * 8);
        const r = Math.floor((e.clientY - rect.top) / rect.height * 8);
        if (!onBoard(r, c)) return;
        const sq = r * 8 + c;

        const move = targets.find(m => m.to === sq);
        if (move) {
            play(move);
            return;
        }
        if (state.b[sq] && colorOf(state.b[sq]) === state.turn) {
            selected = sq;
            targets = legalMoves(state).filter(m => m.from === sq);
        } else {
            selected = -1;
            targets = [];
        }
        draw();
    });

    modeBtns.forEach(btn => btn.addEventListener('click', () => {
        if (thinking || mode === btn.dataset.chessMode) return;
        mode = btn.dataset.chessMode;
        reset();
    }));
    levelBtn.addEventListener('click', () => {
        level = level === 'normal' ? 'easy' : 'normal';
        updateUI();
    });
    undoBtn.addEventListener('click', undo);
    newBtn.addEventListener('click', () => { if (!thinking) reset(); });

    // The board lives in a popup: its size is only known once the popup is open
    const chessModal = document.getElementById('chess-modal');
    if (chessModal) chessModal.addEventListener('modal:open', resize);

    window.addEventListener('resize', resize);
    resize();
    reset();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw());
}

// ===== LIVE LAB: POSE TRACKING =====
// Demo skeleton until the visitor enables the camera, then MediaPipe Pose
// Landmarker (loaded on demand) tracks 33 landmarks in the browser. Draws
// bones, joint angles, a bounding box and detects a few simple gestures.
function initPoseLab() {
    const stage = document.getElementById('lab-stage');
    const canvas = document.getElementById('lab-canvas');
    const video = document.getElementById('lab-video');
    const startBtn = document.getElementById('lab-start');
    const stopBtn = document.getElementById('lab-stop');
    const overlay = document.getElementById('lab-overlay');
    const status = document.getElementById('lab-status');
    const labModal = document.getElementById('lab-modal');
    if (!stage || !canvas || !video) return;

    const VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
    const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
    const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

    const ACCENT = '111, 211, 255';
    const MARK = '255, 138, 61';
    const FONT = '11px "IBM Plex Mono", Consolas, monospace';

    // Same skeleton as MediaPipe POSE_CONNECTIONS
    const BONES = [
        [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8], [9, 10],
        [11, 12], [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
        [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
        [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28],
        [27, 29], [28, 30], [29, 31], [30, 32], [27, 31], [28, 32]
    ];
    const ANGLES = { lelbow: [11, 13, 15], relbow: [12, 14, 16], lknee: [23, 25, 27], rknee: [24, 26, 28] };

    const ctx = canvas.getContext('2d');
    // Some MediaPipe builds omit visibility; treat that as visible
    const seen = l => !!l && (l.visibility === undefined || l.visibility > 0.5);
    const out = {};
    ['mode', 'fps', 'points', 'lelbow', 'relbow', 'lknee', 'rknee', 'gesture'].forEach(k => {
        out[k] = document.getElementById('lab-' + k);
    });

    let cw = 0, ch = 0;
    let mode = 'demo';          // 'demo' | 'loading' | 'live'
    let landmarker = null;
    let stream = null;
    let lastVideoTime = -1;
    let landmarks = null;       // latest live result (normalized to the video frame)
    let visible = false;
    let running = false;
    let fps = 0, lastFrame = 0, lastReadout = 0;

    function resize() {
        const dpr = window.devicePixelRatio || 1;
        cw = stage.clientWidth;
        ch = stage.clientHeight;
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // --- Demo: procedural figure that waves, normalized to a 1 x 1 box ---
    function demoPose(t) {
        const p = new Array(33);
        const sway = Math.sin(t * 0.8) * 0.02;
        const bob = Math.sin(t * 1.6) * 0.006;
        const pt = (x, y) => ({ x: x + sway, y: y + bob, visibility: 1 });
        const from = (a, len, ang) => ({ x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len, visibility: 1 });

        p[0] = pt(0.5, 0.17);
        [[1, -0.012, -0.012], [2, -0.02, -0.012], [3, -0.028, -0.012], [4, 0.012, -0.012], [5, 0.02, -0.012],
        [6, 0.028, -0.012], [7, -0.045, -0.004], [8, 0.045, -0.004], [9, -0.012, 0.02], [10, 0.012, 0.02]]
            .forEach(([i, dx, dy]) => { p[i] = pt(0.5 + dx, 0.17 + dy); });

        p[11] = pt(0.42, 0.3);
        p[12] = pt(0.58, 0.3);
        p[23] = pt(0.45, 0.56);
        p[24] = pt(0.55, 0.56);

        // Screen-left arm waves up and down, screen-right arm swings gently
        const upL = Math.PI * (0.62 + 0.62 * (0.5 + 0.5 * Math.sin(t * 1.2)));
        p[13] = from(p[11], 0.13, upL);
        p[15] = from(p[13], 0.12, upL - 0.45 - 0.45 * Math.sin(t * 2.6));
        const upR = Math.PI * (0.38 - 0.12 * (0.5 + 0.5 * Math.sin(t * 0.9 + 1)));
        p[14] = from(p[12], 0.13, upR);
        p[16] = from(p[14], 0.12, upR - 0.3 - 0.25 * Math.sin(t * 1.4));

        p[25] = from(p[23], 0.18, Math.PI * 0.53 + Math.sin(t * 0.8) * 0.05);
        p[27] = from(p[25], 0.17, Math.PI * 0.5 - Math.sin(t * 0.8) * 0.06);
        p[26] = from(p[24], 0.18, Math.PI * 0.47 + Math.sin(t * 0.8) * 0.05);
        p[28] = from(p[26], 0.17, Math.PI * 0.5 + Math.sin(t * 0.8) * 0.06);

        // Hands and feet
        [[15, 13, [17, 19, 21]], [16, 14, [18, 20, 22]]].forEach(([w, e, ids]) => {
            const a = Math.atan2(p[w].y - p[e].y, p[w].x - p[e].x);
            p[ids[0]] = from(p[w], 0.03, a - 0.4);
            p[ids[1]] = from(p[w], 0.035, a + 0.1);
            p[ids[2]] = from(p[w], 0.022, a + 0.7);
        });
        p[29] = from(p[27], 0.02, Math.PI * 0.6);
        p[31] = from(p[27], 0.045, Math.PI * 0.85);
        p[30] = from(p[28], 0.02, Math.PI * 0.4);
        p[32] = from(p[28], 0.045, Math.PI * 0.15);
        return p;
    }

    // --- Geometry helpers ---
    function angleAt(a, b, c) {
        const v1 = Math.atan2(a.y - b.y, a.x - b.x);
        const v2 = Math.atan2(c.y - b.y, c.x - b.x);
        let d = Math.abs(v1 - v2) * 180 / Math.PI;
        return d > 180 ? 360 - d : d;
    }

    function gesture(p) {
        const ok = i => seen(p[i]);
        if (![0, 11, 12, 15, 16].every(ok)) return 'NO BODY';
        const noseY = p[0].y;
        const lUp = p[15].y < noseY, rUp = p[16].y < noseY;
        if (lUp && rUp) return 'HANDS UP';
        const shoulderW = Math.abs(p[11].x - p[12].x);
        if (Math.abs(p[15].y - p[11].y) < 0.08 && Math.abs(p[16].y - p[12].y) < 0.08 &&
            Math.abs(p[15].x - p[16].x) > shoulderW * 2.4) return 'T-POSE';
        if (lUp) return 'LEFT HAND UP';
        if (rUp) return 'RIGHT HAND UP';
        return 'IDLE';
    }

    // --- Drawing ---
    function label(text, x, y, color) {
        ctx.font = FONT;
        const w = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(8, 20, 40, 0.9)';
        ctx.fillRect(x - 3, y - 11, w + 6, 16);
        ctx.fillStyle = `rgb(${color})`;
        ctx.fillText(text, x, y);
    }

    function drawGrid() {
        ctx.strokeStyle = 'rgba(140, 180, 255, 0.07)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x < cw; x += 24) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, ch); }
        for (let y = 0; y < ch; y += 24) { ctx.moveTo(0, y + 0.5); ctx.lineTo(cw, y + 0.5); }
        ctx.stroke();
    }

    function drawSkeleton(p, map) {
        const pts = p.map(l => (seen(l) ? map(l) : null));

        // Bounding box
        const vis = pts.filter(Boolean);
        if (vis.length) {
            const xs = vis.map(q => q.x), ys = vis.map(q => q.y);
            const x0 = Math.min(...xs) - 14, x1 = Math.max(...xs) + 14;
            const y0 = Math.min(...ys) - 14, y1 = Math.max(...ys) + 14;
            ctx.strokeStyle = `rgba(${MARK}, 0.8)`;
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
            ctx.setLineDash([]);
            label(`BODY ${Math.round(x1 - x0)} x ${Math.round(y1 - y0)}`, x0, y0 - 6, MARK);
        }

        // Bones
        ctx.strokeStyle = `rgba(${ACCENT}, 0.95)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        BONES.forEach(([a, b]) => {
            if (!pts[a] || !pts[b]) return;
            ctx.moveTo(pts[a].x, pts[a].y);
            ctx.lineTo(pts[b].x, pts[b].y);
        });
        ctx.stroke();

        // Joints
        pts.forEach((q, i) => {
            if (!q) return;
            const end = i === 15 || i === 16 || i === 27 || i === 28;
            ctx.fillStyle = end ? `rgb(${MARK})` : '#e8f0ff';
            const s = end ? 6 : 4;
            ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
        });

        // Nose crosshair
        if (pts[0]) {
            ctx.strokeStyle = `rgba(${MARK}, 0.9)`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(pts[0].x - 12, pts[0].y); ctx.lineTo(pts[0].x + 12, pts[0].y);
            ctx.moveTo(pts[0].x, pts[0].y - 12); ctx.lineTo(pts[0].x, pts[0].y + 12);
            ctx.stroke();
        }

        // Joint angle annotations
        Object.values(ANGLES).forEach(([a, b, c]) => {
            if (!pts[a] || !pts[b] || !pts[c]) return;
            const deg = Math.round(angleAt(pts[a], pts[b], pts[c]));
            const a1 = Math.atan2(pts[a].y - pts[b].y, pts[a].x - pts[b].x);
            const a2 = Math.atan2(pts[c].y - pts[b].y, pts[c].x - pts[b].x);
            let diff = a2 - a1;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            ctx.strokeStyle = `rgba(${MARK}, 0.8)`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(pts[b].x, pts[b].y, 16, a1, a1 + diff, diff < 0);
            ctx.stroke();
            label(deg + '°', pts[b].x + 12, pts[b].y - 12, MARK);
        });
    }

    function updateReadout(p, now) {
        if (now - lastReadout < 150) return;
        lastReadout = now;
        out.mode.textContent = mode === 'live' ? 'LIVE CAMERA' : mode === 'loading' ? 'LOADING…' : 'DEMO';
        out.fps.textContent = fps ? Math.round(fps) : '--';
        if (!p) {
            ['points', 'lelbow', 'relbow', 'lknee', 'rknee'].forEach(k => { out[k].textContent = '--'; });
            out.gesture.textContent = mode === 'live' ? 'NO BODY' : '--';
            return;
        }
        out.points.textContent = p.filter(seen).length + ' / 33';
        Object.entries(ANGLES).forEach(([k, [a, b, c]]) => {
            out[k].textContent = p[a] && p[b] && p[c] ? Math.round(angleAt(p[a], p[b], p[c])) + '°' : '--';
        });
        out.gesture.textContent = gesture(p);
    }

    function frame(now) {
        if (!visible) { running = false; return; }
        requestAnimationFrame(frame);

        const dt = now - lastFrame;
        lastFrame = now;
        if (dt > 0 && dt < 1000) fps = fps ? fps * 0.9 + (1000 / dt) * 0.1 : 1000 / dt;

        ctx.clearRect(0, 0, cw, ch);

        if (mode === 'live' && video.readyState >= 2) {
            const vw = video.videoWidth, vh = video.videoHeight;
            const s = Math.max(cw / vw, ch / vh);
            const dw = vw * s, dh = vh * s;
            const ox = (cw - dw) / 2, oy = (ch - dh) / 2;

            // Mirrored, cover-fit video with a blueprint tint
            ctx.save();
            ctx.translate(cw, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(video, ox, oy, dw, dh);
            ctx.restore();
            ctx.fillStyle = 'rgba(8, 24, 48, 0.45)';
            ctx.fillRect(0, 0, cw, ch);
            drawGrid();

            if (landmarker && video.currentTime !== lastVideoTime) {
                lastVideoTime = video.currentTime;
                const result = landmarker.detectForVideo(video, now);
                landmarks = result.landmarks && result.landmarks[0] ? result.landmarks[0] : null;
            }
            if (landmarks) {
                drawSkeleton(landmarks, l => ({ x: cw - (ox + l.x * dw), y: oy + l.y * dh }));
            }
            label('LIVE  •  POSE LANDMARKER', 12, 22, ACCENT);
            updateReadout(landmarks, now);
        } else {
            drawGrid();
            const p = demoPose(now / 1000);
            const size = ch * 0.92;
            const ox = (cw - size) / 2, oy = ch * 0.04;
            drawSkeleton(p, l => ({ x: ox + l.x * size, y: oy + l.y * size }));
            label(mode === 'loading' ? 'LOADING MODEL…' : 'DEMO  •  SIMULATED POSE', 12, 22, ACCENT);
            updateReadout(p, now);
        }
    }

    function start() {
        if (running || !visible) return;
        running = true;
        lastFrame = performance.now();
        requestAnimationFrame(frame);
    }

    // --- Camera + model ---
    async function enableCamera() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            status.textContent = 'CAMERA NOT SUPPORTED (NEEDS HTTPS OR LOCALHOST).';
            return;
        }
        startBtn.disabled = true;
        status.textContent = 'REQUESTING CAMERA…';
        mode = 'loading';
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
                audio: false
            });
            video.srcObject = stream;
            await video.play();

            if (!landmarker) {
                status.textContent = 'LOADING MEDIAPIPE MODEL…';
                const { FilesetResolver, PoseLandmarker } = await import(VISION_URL);
                const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
                const options = delegate => ({
                    baseOptions: { modelAssetPath: MODEL_URL, delegate },
                    runningMode: 'VIDEO',
                    numPoses: 1
                });
                try {
                    landmarker = await PoseLandmarker.createFromOptions(fileset, options('GPU'));
                } catch (gpuErr) {
                    landmarker = await PoseLandmarker.createFromOptions(fileset, options('CPU'));
                }
            }

            // Popup closed while the camera/model was loading: release the camera
            if (labModal && labModal.hidden) {
                stopCamera();
                status.textContent = '';
                return;
            }

            mode = 'live';
            fps = 0;
            overlay.hidden = true;
            stopBtn.hidden = false;
            status.textContent = '';
        } catch (err) {
            console.error('Pose lab:', err);
            stopCamera();
            status.textContent = err && err.name === 'NotAllowedError'
                ? 'CAMERA PERMISSION DENIED.'
                : 'COULD NOT START TRACKING. PLEASE TRY AGAIN.';
        } finally {
            startBtn.disabled = false;
        }
    }

    function stopCamera() {
        if (stream) stream.getTracks().forEach(t => t.stop());
        stream = null;
        video.srcObject = null;
        landmarks = null;
        lastVideoTime = -1;
        mode = 'demo';
        fps = 0;
        overlay.hidden = false;
        stopBtn.hidden = true;
    }

    startBtn.addEventListener('click', enableCamera);
    stopBtn.addEventListener('click', stopCamera);

    // Only animate while the lab is on screen
    new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (visible) start();
    }, { threshold: 0.05 }).observe(stage);

    // Lives in a popup: size the canvas when it opens, free the camera when it closes
    if (labModal) {
        labModal.addEventListener('modal:open', resize);
        labModal.addEventListener('modal:close', () => {
            stopCamera();
            status.textContent = '';
        });
    }

    window.addEventListener('resize', resize);
    resize();
}

// ===== APP MODALS (Holo Chess / Live Lab) =====
// Buttons with data-open-modal="<id>" open the matching .app-modal. The modal
// element receives 'modal:open' / 'modal:close' events so each app can resize
// its canvas or release the camera.
function initAppModals() {
    let current = null;
    let opener = null;

    function open(modal, trigger) {
        if (current) close();
        current = modal;
        opener = trigger || null;
        modal.hidden = false;
        document.body.classList.add('cv-open');
        modal.dispatchEvent(new Event('modal:open'));
        const closeBtn = modal.querySelector('.cv-modal-header [data-close-modal]');
        if (closeBtn) closeBtn.focus({ preventScroll: true });
    }

    function close() {
        if (!current) return;
        const modal = current;
        current = null;
        modal.hidden = true;
        document.body.classList.remove('cv-open');
        modal.dispatchEvent(new Event('modal:close'));
        if (opener) opener.focus({ preventScroll: true });
        opener = null;
    }

    document.querySelectorAll('[data-open-modal]').forEach(btn => {
        const modal = document.getElementById(btn.dataset.openModal);
        if (modal) btn.addEventListener('click', () => open(modal, btn));
    });
    document.querySelectorAll('.app-modal [data-close-modal]').forEach(el => {
        el.addEventListener('click', close);
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && current) close();
    });
}

// ===== CV VIEWER =====
// Shows the CV in a popup, rendered page by page onto canvases with PDF.js,
// so there is no browser PDF toolbar (download / print buttons).
function initCvViewer() {
    const CV_URL = './CV/' + encodeURIComponent('CV_M Gilbran Eka Pawitra-_1 Page.pdf');
    const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    const WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const openBtn = document.getElementById('cv-open');
    const modal = document.getElementById('cv-modal');
    const pages = document.getElementById('cv-pages');
    if (!openBtn || !modal || !pages) return;

    let rendered = false;

    function loadPdfJs() {
        if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = PDFJS_URL;
            s.onload = () => {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER_URL;
                resolve(window.pdfjsLib);
            };
            s.onerror = reject;
            document.head.appendChild(s);
        });
    }

    async function renderCv() {
        try {
            const pdfjsLib = await loadPdfJs();
            const pdf = await pdfjsLib.getDocument(CV_URL).promise;
            pages.innerHTML = '';
            // Render sharp enough for the modal width on high-DPI screens
            const targetWidth = Math.min(pages.clientWidth || 800, 860) * (window.devicePixelRatio || 1);

            for (let n = 1; n <= pdf.numPages; n++) {
                const page = await pdf.getPage(n);
                const base = page.getViewport({ scale: 1 });
                const viewport = page.getViewport({ scale: targetWidth / base.width });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                canvas.setAttribute('aria-label', 'CV page ' + n);
                pages.appendChild(canvas);
                await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            }
            rendered = true;
        } catch (err) {
            console.error('CV viewer:', err);
            pages.innerHTML = '<p class="cv-loading">FAILED TO LOAD CV. PLEASE TRY AGAIN.</p>';
        }
    }

    function open() {
        modal.hidden = false;
        document.body.classList.add('cv-open');
        if (!rendered) renderCv();
    }

    function close() {
        modal.hidden = true;
        document.body.classList.remove('cv-open');
        openBtn.focus();
    }

    openBtn.addEventListener('click', open);
    modal.querySelectorAll('[data-cv-close]').forEach(el => el.addEventListener('click', close));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.hidden) close();
    });

    // View only: block the right-click "Save image as..." menu on the pages
    pages.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ===== PROJECT GALLERIES =====
// Shows .gallery-item cards a page at a time (data-per-page, default 4) with
// PREV / NEXT, and opens a detail popup for the clicked project.
function initProjectGalleries() {
    const modal = document.getElementById('project-modal');
    if (!modal) return;

    const mediaMain = modal.querySelector('.project-media-main');
    const mediaThumbs = modal.querySelector('.project-media-thumbs');
    const titleEl = modal.querySelector('#project-modal-title');
    const descEl = modal.querySelector('.project-modal-desc');
    const toolsEl = modal.querySelector('.project-modal-tools');
    let lastTrigger = null;

    // --- Pagination ---
    document.querySelectorAll('.project-gallery').forEach(gallery => {
        const items = Array.from(gallery.querySelectorAll('.gallery-item'));
        const perPage = parseInt(gallery.dataset.perPage, 10) || 4;
        const pageCount = Math.ceil(items.length / perPage);
        const controls = gallery.querySelector('.gallery-controls');
        const prev = gallery.querySelector('.gallery-prev');
        const next = gallery.querySelector('.gallery-next');
        const label = gallery.querySelector('.gallery-page');
        let page = 0;

        function show(p) {
            page = (p + pageCount) % pageCount;
            items.forEach((item, i) => {
                item.hidden = Math.floor(i / perPage) !== page;
            });
            if (label) label.textContent = (page + 1) + ' / ' + pageCount;
        }

        if (controls) controls.hidden = pageCount <= 1;
        if (prev) prev.addEventListener('click', () => show(page - 1));
        if (next) next.addEventListener('click', () => show(page + 1));
        show(0);

        items.forEach((item, i) => {
            item.dataset.index = String(i + 1).padStart(2, '0');
            item.addEventListener('click', () => openProject(item));
            item.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openProject(item);
                }
            });
        });
    });

    // --- Detail popup ---
    function showMedia(source) {
        mediaMain.innerHTML = '';
        const el = source.cloneNode(true);
        el.removeAttribute('loading');
        if (el.tagName === 'VIDEO') {
            el.src = el.src.split('#')[0];
            el.controls = true;
            el.playsInline = true;
            el.autoplay = true;
            el.loop = true;
            el.muted = true;
        }
        mediaMain.appendChild(el);
    }

    function openProject(item) {
        lastTrigger = item;
        const detail = item.querySelector('.gallery-detail');
        const detailMedia = detail && detail.querySelector('.detail-media');
        // Use the detail media list if given, otherwise the card thumbnail
        const media = detailMedia
            ? Array.from(detailMedia.children)
            : Array.from(item.querySelectorAll('.gallery-thumb img, .gallery-thumb video'));

        titleEl.textContent = item.querySelector('.gallery-title').textContent;
        descEl.textContent = detail ? detail.querySelector('.detail-desc').textContent.replace(/\s+/g, ' ').trim() : '';
        toolsEl.innerHTML = '';
        const tools = detail && detail.querySelector('.web-card-tools');
        if (tools) toolsEl.append(...Array.from(tools.children).map(t => t.cloneNode(true)));

        mediaThumbs.innerHTML = '';
        if (media.length > 1) {
            media.forEach((m, i) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.setAttribute('aria-label', 'Show media ' + (i + 1));
                const thumb = m.cloneNode(true);
                if (thumb.tagName === 'VIDEO') {
                    thumb.src = thumb.src.split('#')[0] + '#t=0.5';
                    thumb.muted = true;
                    thumb.preload = 'metadata';
                }
                btn.appendChild(thumb);
                btn.addEventListener('click', () => {
                    mediaThumbs.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    showMedia(m);
                });
                if (i === 0) btn.classList.add('active');
                mediaThumbs.appendChild(btn);
            });
        }
        if (media[0]) showMedia(media[0]);

        modal.hidden = false;
        document.body.classList.add('cv-open');
        modal.querySelector('.project-close-btn').focus();
        modal.dispatchEvent(new CustomEvent('project:open', {
            detail: { item, showReality: () => { if (media[0]) showMedia(media[0]); } }
        }));
    }

    function closeProject() {
        modal.hidden = true;
        mediaMain.innerHTML = '';   // stops any playing video
        mediaThumbs.innerHTML = '';
        document.body.classList.remove('cv-open');
        if (lastTrigger) lastTrigger.focus({ preventScroll: true });
    }

    modal.querySelectorAll('[data-project-close]').forEach(el => el.addEventListener('click', closeProject));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.hidden) closeProject();
    });
}
