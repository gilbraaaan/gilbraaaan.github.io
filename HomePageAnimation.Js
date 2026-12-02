document.addEventListener('DOMContentLoaded', () => {
    // 0. Blueprint interactive layer (pointer effects on mouse devices only)
    initBlueprint(
        window.matchMedia('(hover: hover) and (pointer: fine)').matches,
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    initPoseLab();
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
        console.warn("Motion library not loaded, animations fallbacked to CSS.");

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
    const MEASURE = '.gallery-item, .web-card, .card, .item-slot, .title-block, .contact-box, .pixel-btn';

    const ACCENT = '111, 211, 255';
    const MARK = '255, 138, 61';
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
        ctx.fillStyle = 'rgba(8, 20, 40, 0.92)';
        ctx.fillRect(bx, y - 8, tw + 8, 15);
        ctx.fillStyle = `rgb(${color})`;
        ctx.fillText(text, bx + 4, y + 3);
    }

    function drawRulers(top) {
        fctx.fillStyle = 'rgba(8, 20, 40, 0.78)';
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
        target = t && !t.closest('.project-modal, .cv-modal') ? t : null;
        if (hudX) hudX.textContent = String(e.clientX).padStart(4, '0');
        if (hudY) hudY.textContent = String(Math.round(e.clientY + window.scrollY)).padStart(4, '0');
        request();
    });

    document.addEventListener('mousedown', (e) => {
        if (e.target.closest('.project-modal, .cv-modal')) return;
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

    window.addEventListener('resize', resize);
    resize();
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
    }

    function closeProject() {
        modal.hidden = true;
        mediaMain.innerHTML = '';   // stops any playing video
        mediaThumbs.innerHTML = '';
        document.body.classList.remove('cv-open');
        if (lastTrigger) lastTrigger.focus();
    }

    modal.querySelectorAll('[data-project-close]').forEach(el => el.addEventListener('click', closeProject));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.hidden) closeProject();
    });
}
