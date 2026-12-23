// Page controls (theme, menu, terminal, cabinet labels), the reaction test and
// the project blueprints. The 3D cabinet itself lives in cabinet.js.
(() => {
    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
    const root = document.documentElement;
    const store = {
        get(key) { try { return localStorage.getItem(key); } catch { return null; } },
        set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } }
    };

    // ===== THEME =====
    const themeToggle = $('.theme-toggle');
    const themes = $('#themes');
    const THEMES = $$('button', themes).map(b => b.dataset.theme);

    function setTheme(name) {
        if (name === 'blueprint') delete root.dataset.theme;
        else root.dataset.theme = name;
        store.set('gilbran-theme', name);
        markTheme();
        document.dispatchEvent(new Event('theme:change'));
    }
    function markTheme() {
        const active = root.dataset.theme || 'blueprint';
        $$('button', themes).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === active)));
    }
    markTheme();

    // ===== DROPDOWNS (theme list, mobile menu) =====
    const menuToggle = $('.menu-toggle');
    const nav = $('.hud-nav');

    function showThemes(open) {
        themes.hidden = !open;
        themeToggle.setAttribute('aria-expanded', String(open));
    }
    function showMenu(open) {
        nav.classList.toggle('open', open);
        menuToggle.setAttribute('aria-expanded', String(open));
    }
    themeToggle.addEventListener('click', () => { showMenu(false); showThemes(themes.hidden); });
    menuToggle.addEventListener('click', () => { showThemes(false); showMenu(!nav.classList.contains('open')); });
    themes.addEventListener('click', e => {
        const button = e.target.closest('button');
        if (!button) return;
        setTheme(button.dataset.theme);
        showThemes(false);
        themeToggle.focus();
    });
    nav.addEventListener('click', e => { if (e.target.closest('a')) showMenu(false); });
    document.addEventListener('click', e => {
        if (!e.target.closest('.theme-picker')) showThemes(false);
        if (!e.target.closest('.hud-nav, .menu-toggle')) showMenu(false);
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (!themes.hidden) { showThemes(false); themeToggle.focus(); }
        if (nav.classList.contains('open')) { showMenu(false); menuToggle.focus(); }
    });

    // Mark the section being read in the navigation
    const links = $$('a', nav);
    const spy = new IntersectionObserver(entries => {
        for (const entry of entries) {
            const link = links.find(a => a.hash === '#' + entry.target.id);
            if (!link) continue;
            if (entry.isIntersecting) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        }
    }, { rootMargin: '-45% 0px -54% 0px' });
    links.forEach(a => { const section = $(a.hash); if (section) spy.observe(section); });

    // ===== PREVIEW VIDEOS: play only while on screen =====
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const previews = new IntersectionObserver(entries => {
            for (const { target, isIntersecting } of entries) {
                if (isIntersecting) target.play().catch(() => { });
                else target.pause();
            }
        }, { threshold: .35 });
        $$('video.preview').forEach(video => previews.observe(video));
    } else {
        $$('.carousel-slide video.preview').forEach(video => { video.controls = true; });
    }

    // ===== CABINET LABELS =====
    const partButtons = $$('.parts button');
    const partInfo = $('#part-info');
    const partHint = partInfo.textContent;

    function selectPart(name) {
        const active = partButtons.find(b => b.dataset.part === name);
        partButtons.forEach(b => b.setAttribute('aria-pressed', String(b === active)));
        partInfo.textContent = active ? active.dataset.info : partHint;
        partInfo.classList.toggle('active', !!active);
        document.dispatchEvent(new CustomEvent('cabinet:highlight', { detail: active ? name : null }));
    }
    partButtons.forEach(b => b.addEventListener('click', () => {
        selectPart(b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.part);
    }));
    document.addEventListener('cabinet:reset', () => selectPart(null));

    // ===== TERMINAL =====
    const terminal = $('#terminal');
    const command = $('#command');
    const output = $('output', terminal);
    const chips = $('.commands', terminal);

    const goTo = selector => () => {
        terminal.close();
        $(selector).scrollIntoView();
    };
    const press = selector => () => {
        terminal.close();
        $(selector).click();
    };
    const COMMANDS = {
        work: ['Featured work', goTo('#projects')],
        archive: ['All projects', goTo('#archive')],
        stack: ['Tools I use', goTo('#skills')],
        contact: ['Get in touch', goTo('#contact')],
        timer: ['Play the reaction test', press('[data-open-modal="reaction-modal"]')],
        chess: ['Play Holo Chess', press('[data-open-modal="chess-modal"]')],
        lab: ['Open the body tracking lab', press('[data-open-modal="lab-modal"]')],
        theme: ['Change theme: ' + THEMES.join(', '), name => {
            if (!THEMES.includes(name)) return 'Usage: theme ' + THEMES.join(' | ');
            setTheme(name);
            return 'Theme set to ' + name + '.';
        }],
        help: ['List commands', () => Object.entries(COMMANDS)
            .map(([name, [about]]) => name.padEnd(10) + about).join('\n')]
    };

    function run(line) {
        const [name, argument] = line.trim().toLowerCase().split(/\s+/);
        if (!name) return;
        const entry = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
        command.value = '';
        output.textContent = entry
            ? entry[1](argument) || ''
            : `Unknown command: ${name}. Type help to see the list.`;
    }
    function openTerminal() {
        if (terminal.open || document.body.classList.contains('cv-open')) return;
        showMenu(false);
        showThemes(false);
        output.textContent = '';
        command.value = '';
        terminal.showModal();
        command.focus();
    }
    for (const name of Object.keys(COMMANDS)) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = name;
        chip.addEventListener('click', () => run(name));
        chips.append(chip);
    }
    $('.terminal-trigger').addEventListener('click', openTerminal);
    $('.terminal-top button', terminal).addEventListener('click', () => terminal.close());
    terminal.addEventListener('click', e => { if (e.target === terminal) terminal.close(); });
    $('form', terminal).addEventListener('submit', e => { e.preventDefault(); run(command.value); });
    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (terminal.open) terminal.close();
            else openTerminal();
        }
    });

    // ===== REACTION TEST =====
    // Five lights come on one by one, then go out after a random pause.
    // Takes the mounted element and returns a clean-up function.
    function reactionDemo(el) {
        const pad = $('.reaction-pad', el);
        const lamps = $$('.lamps i', el);
        const title = $('strong', el);
        const cue = $('.cue', el);
        const best = $('.best', el);
        let state = 'idle', timer = 0, frame = 0, start = 0;

        function showBest() {
            const value = Number(store.get('gilbran-reaction-best'));
            best.textContent = value ? `Best ${value} ms` : '';
        }
        function set(next, heading, text) {
            state = pad.dataset.state = next;
            title.textContent = heading;
            cue.textContent = text;
        }
        function light(count) {
            lamps.forEach((lamp, i) => lamp.classList.toggle('on', i < count));
        }
        function arm() {
            set('armed', 'Get ready', 'Wait for the lights to go out');
            light(0);
            let lit = 0;
            const next = () => {
                light(++lit);
                timer = lit < 5
                    ? setTimeout(next, 650)
                    : setTimeout(lightsOut, 900 + Math.random() * 2200);
            };
            timer = setTimeout(next, 500);
        }
        function lightsOut() {
            // Start the clock on the frame that actually shows the change
            frame = requestAnimationFrame(time => {
                light(0);
                set('go', 'Go!', 'Tap now');
                start = time;
            });
        }
        function hit(time) {
            if (state === 'armed') {
                clearTimeout(timer);
                cancelAnimationFrame(frame);
                light(0);
                set('foul', 'False start', 'Tap to try again');
            } else if (state === 'go') {
                const ms = Math.max(1, Math.round(time - start));
                const record = Number(store.get('gilbran-reaction-best'));
                const beaten = !record || ms < record;
                if (beaten) store.set('gilbran-reaction-best', ms);
                showBest();
                set('done', `${ms} ms`, beaten ? 'New best. Tap to go again' : 'Tap to go again');
            } else {
                arm();
            }
        }
        const isKey = e => e.code === 'Space' || (e.key === 'Enter' && e.target === pad);
        const ours = e => e.target === pad || !e.target.closest('button, a, input');
        function keydown(e) {
            if (!isKey(e) || !ours(e)) return;
            e.preventDefault();
            if (!e.repeat) hit(e.timeStamp);
        }
        // Without this, releasing Space would also fire a click on the pad
        function keyup(e) { if (isKey(e) && ours(e)) e.preventDefault(); }

        pad.addEventListener('pointerdown', e => { if (e.isPrimary && e.button === 0) hit(e.timeStamp); });
        // Clicks with no pointer behind them come from assistive technology
        pad.addEventListener('click', e => { if (e.detail === 0) hit(e.timeStamp); });
        document.addEventListener('keydown', keydown);
        document.addEventListener('keyup', keyup);
        showBest();
        pad.dataset.state = state;
        return () => {
            clearTimeout(timer);
            cancelAnimationFrame(frame);
            document.removeEventListener('keydown', keydown);
            document.removeEventListener('keyup', keyup);
        };
    }

    const reactionModal = $('#reaction-modal');
    let stopReaction = null;
    reactionModal.addEventListener('modal:open', () => {
        const body = $('.app-modal-body', reactionModal);
        body.replaceChildren($('#reaction').content.cloneNode(true));
        stopReaction = reactionDemo(body);
        // The popup focuses its close button first; Space should hit the pad
        queueMicrotask(() => $('.reaction-pad', body).focus());
    });
    reactionModal.addEventListener('modal:close', () => stopReaction());

    // ===== PROJECT BLUEPRINTS =====
    const BLUEPRINTS = {
        runner: [
            ['Input', 'Kinect body tracking', 'Keyboard', 'Step pad'],
            ['Software', 'Unity + C#', 'Run, dodge and collect coins'],
            ['Data', 'Firebase'],
            ['Display', 'Vertical kiosk']
        ],
        reaction: [
            ['Input', 'Arcade buttons'],
            ['Software', 'Unity + C#', 'Beat the Clock timer'],
            ['Display', 'Live top-3 leaderboard'],
            ['Chassis', 'Physical arcade cabinet']
        ],
        wall: [
            ['Input', 'Touchscreen kiosk'],
            ['Software', 'HTML, CSS and JS', 'PHP'],
            ['Data', 'Firebase'],
            ['Display', 'Large-format LED wall']
        ]
    };

    function blueprint(rows) {
        const list = document.createElement('ol');
        list.className = 'schematic';
        for (const [name, ...items] of rows) {
            const row = document.createElement('li');
            const label = document.createElement('b');
            label.textContent = name;
            row.append(label, ...items.map(text => {
                const node = document.createElement('span');
                node.textContent = text;
                return node;
            }));
            list.append(row);
        }
        return list;
    }

    const modal = $('#project-modal');
    const modes = $('.project-modes', modal);
    const stage = $('.project-media-main', modal);
    const thumbs = $('.project-media-thumbs', modal);
    let rows = null, showReality = null;

    function show(view) {
        $$('button', modes).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
        thumbs.hidden = view !== 'reality';
        stage.dataset.view = view;
        if (view === 'reality') {
            $$('button', thumbs).forEach((b, i) => b.classList.toggle('active', i === 0));
            showReality();
        } else {
            stage.replaceChildren(blueprint(rows));
        }
    }
    modal.addEventListener('project:open', ({ detail }) => {
        rows = BLUEPRINTS[detail.item.dataset.project];
        showReality = detail.showReality;
        modes.hidden = !rows;
        thumbs.hidden = false;
        stage.dataset.view = 'reality';
        if (rows) show('reality');
    });
    modes.addEventListener('click', e => {
        const button = e.target.closest('button');
        if (button) show(button.dataset.view);
    });
})();
