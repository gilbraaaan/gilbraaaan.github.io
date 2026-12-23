// A compact orthographic assembly, drawn on demand. Distances are in model units.
(() => {
    const canvas = document.querySelector('#cabinet');
    const drawing = canvas.parentElement;
    const controls = document.querySelector('.view-controls');
    const poster = document.querySelector('.cabinet-poster');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (!window.THREE) return;
    const T = window.THREE;
    let renderer;
    try {
        renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch {
        return; // The static rendering stays visible.
    }
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-3.08, 3.08, 2.53, -2.53, .1, 40);
    const cabinet = new T.Group();
    scene.add(cabinet, new T.HemisphereLight(0xeaf7ff, 0xa8b7df, 2));
    const key = new T.DirectionalLight(0xffffff, 2.4);
    key.position.set(2, 6, 4);
    scene.add(key);

    // The second finish is opaque enamel. Keep the illuminated display in both modes.
    const finishes = [];
    const panels = [];
    function assembly(x, y, z) {
        const group = new T.Group();
        cabinet.add(group);
        panels.push({ group, offset: new T.Vector3(x, y, z) });
        return group;
    }
    const shell = assembly(0, -.34, -.14);
    const head = assembly(0, .72, -.06);
    const screen = assembly(0, .2, .68);
    const deck = assembly(0, -.04, 1.22);
    const base = assembly(0, -.95, -.14);
    const blue = [0x103b65, 0x21468b];
    const ink = [0x071e38, 0x111d34];
    const steel = [0x1a5682, 0x96adc2];
    const orange = [0xff792d, 0xff591c];
    const light = [0x65ddff, 0x11cdf8];
    const white = [0x173d61, 0xe0ecf3];

    function part(group, geo, at, colors, edge = 0x83dfff, tilt = 0) {
        const paint = new T.MeshBasicMaterial({ color: colors[0] });
        const enamel = new T.MeshStandardMaterial({ color: colors[1], metalness: .22, roughness: .45 });
        const mesh = new T.Mesh(geo, paint);
        mesh.position.set(...at);
        mesh.rotation.x = tilt;
        group.add(mesh);
        if (edge) {
            const wire = new T.LineSegments(new T.EdgesGeometry(geo, 26),
                new T.LineBasicMaterial({ color: edge }));
            mesh.add(wire);
        }
        mesh.userData.finishes = [paint, enamel];
        finishes.push(solid => {
            mesh.material = solid ? enamel : paint;
            if (mesh.children[0]) mesh.children[0].visible = !solid;
        });
        return mesh;
    }
    function box(group, size, at, colors = blue, edge, tilt) {
        return part(group, new T.BoxGeometry(...size), at, colors, edge, tilt);
    }
    function disk(group, radius, depth, at, colors, tilt = 0) {
        return part(group, new T.CylinderGeometry(radius, radius, depth, 24), at, colors, 0x94dfff, tilt);
    }
    function decal(group, w, h, at, rotation, width, height, paint) {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        paint(c.getContext('2d'));
        const texture = new T.CanvasTexture(c);
        texture.colorSpace = T.SRGBColorSpace;
        texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        const plane = new T.Mesh(new T.PlaneGeometry(w, h),
            new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
        plane.position.set(...at);
        plane.rotation.set(...rotation);
        group.add(plane);
    }

    // Side cheeks follow the stepped outline of the marquee, CRT and control deck.
    const profile = [
        [-.88, -1.96], [-.88, 1.89], [-.74, 2.07], [.7, 2.07], [.88, 1.97],
        [.88, 1.56], [.57, 1.46], [.78, .38], [1.18, .31], [1.18, .07],
        [.76, -.32], [.76, -1.96]
    ];
    for (const side of [-1, 1]) {
        const panel = assembly(1.24 * side, 0, 0);
        const path = new T.Shape(profile.map(([z, y]) => ({ x: -z, y })));
        const geo = new T.ExtrudeGeometry(path, { depth: .096, bevelEnabled: false });
        geo.translate(0, 0, -.048);
        const cheek = part(panel, geo, [side * 1.016, 0, 0], white, 0x9aeaff);
        cheek.rotation.y = Math.PI / 2;
        // Wiring channels, index marks, cut-line hatching and a large G badge.
        decal(panel, 2.12, 4.08, [side * 1.066, .06, .15], [0, side * Math.PI / 2, 0], 530, 1020, ctx => {
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#6cceff';
            const coord = (z, y) => [265 + (.15 - z) * side * 250, 510 + (.06 - y) * 250];
            ctx.beginPath();
            profile.forEach(([z, y]) => ctx.lineTo(...coord(z * .91, y * .965)));
            ctx.closePath();
            ctx.stroke();
            for (const [z, y] of profile) {
                ctx.beginPath();
                ctx.arc(...coord(z * .83, y * .93), 4, 0, 2 * Math.PI);
                ctx.stroke();
            }
            ctx.save();
            ctx.translate(...coord(-.04, .86));
            ctx.scale(5.2, 5.2);
            ctx.translate(-18, -19);
            ctx.fillStyle = '#58d4ff';
            ctx.fill(new Path2D(document.querySelector('.hud-brand path').getAttribute('d')));
            ctx.restore();
            ctx.fillStyle = '#89dbff';
            ctx.font = 'bold 27px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('A R C  —  0 1', ...coord(-.04, .21));
            for (let i = 0; i < 5; i++) {
                ctx.strokeStyle = i === 0 ? '#ff8b48' : '#39adef';
                ctx.lineWidth = i === 0 ? 15 : 4;
                ctx.beginPath();
                ctx.moveTo(...coord(.68, -1.28 - .09 * i));
                ctx.lineTo(...coord(-.8, -.23 - .09 * i));
                ctx.stroke();
            }
            for (let i = 0; i < 7; i++) {
                ctx.fillStyle = '#061b33';
                ctx.fillRect(...coord(-.58 + i * .09, -1.48), 10, 56);
            }
        });
    }

    box(base, [2.04, .16, 1.62], [0, -2.02, -.06], ink);
    box(base, [1.91, .06, 1.53], [0, -2.12, -.06], steel);
    box(shell, [1.91, 1.84, 1.46], [0, -1.03, -.06], blue);
    box(shell, [1.92, 3.91, .09], [0, 0, -.81], ink);
    box(shell, [1.92, 1.7, .08], [0, -1.07, .697], ink);
    box(shell, [1.77, 1.56, .024], [0, -1.07, .746], blue, 0x499fd7);
    box(shell, [1.91, .34, .12], [0, -.13, .871], steel, 0x80dfff, .83);
    box(shell, [1.9, .31, .07], [0, -.1, .94], ink, 0x66ceff, .83);
    // Coin mechanism and service hatch.
    box(shell, [.79, .91, .09], [0, -.93, .802], ink);
    box(shell, [.68, .8, .02], [0, -.93, .85], blue, 0x499fd7);
    for (const x of [-.15, .15]) {
        box(shell, [.21, .27, .07], [x, -.75, .9], ink);
        box(shell, [.145, .164, .04], [x, -.72, .94], orange, 0xffb27d);
        box(shell, [.023, .105, .01], [x, -.72, .966], ink, null);
        box(shell, [.15, .13, .025], [x, -1.11, .88], ink);
    }
    for (const x of [-.8, .8]) {
        for (const y of [-1.76, -.4]) disk(shell, .022, .018, [x, y, .765], light, Math.PI / 2);
    }
    for (let i = -5; i <= 5; i++) box(shell, [.043, .18, .018], [i * .105, -1.62, .766], ink, null);
    for (let i = 0; i < 7; i++) box(shell, [1.24, .04, .02], [0, 1.5 - .093 * i, -.862], blue, 0x4288ba);

    // Backlit marquee.
    box(head, [1.93, .46, 1.56], [0, 1.814, -.022], blue);
    box(head, [1.94, .39, .12], [0, 1.806, .811], ink);
    box(head, [1.8, .29, .02], [0, 1.806, .879], blue);
    decal(head, 1.77, .27, [0, 1.805, .892], [0, 0, 0], 900, 136, ctx => {
        ctx.fillStyle = '#aef3ff';
        ctx.font = 'italic 1000 110px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('ARCADE', 450, 108);
        for (const x of [32, 88, 738, 794]) {
            ctx.fillStyle = '#ff8c42';
            ctx.fill(new Path2D('M'+x+' 107l42 -78h33l-42 78z'));
        }
    });

    // Recessed CRT.
    const crt = new T.Group();
    screen.add(crt);
    crt.position.set(0, .959, .565);
    crt.rotation.x = -.18;
    box(crt, [1.93, 1.26, .22], [0, 0, -.093], ink);
    box(crt, [1.79, 1.12, .09], [0, 0, .052], steel);
    box(crt, [1.71, 1.04, .04], [0, 0, .106], ink);
    decal(crt, 1.61, .93, [0, 0, .129], [0, 0, 0], 490, 280, drawRace);

    // Controls are seated on the same tilted surface as the panel.
    const pad = new T.Group();
    deck.add(pad);
    pad.position.set(0, .204, .955);
    pad.rotation.x = .123;
    box(pad, [1.927, .24, .645], [0, 0, 0], blue);
    box(pad, [1.896, .055, .59], [0, .136, 0], steel);
    box(pad, [1.81, .023, .47], [0, .169, 0], ink);
    box(pad, [1.79, .035, .01], [0, .03, .326], light, null);
    disk(pad, .144, .038, [-.52, .195, .013], steel);
    disk(pad, .046, .27, [-.52, .328, .013], light);
    const ball = part(pad, new T.SphereGeometry(.132, 28, 22), [-.52, .5, .013], orange, null);
    ball.material = new T.MeshStandardMaterial({ color: 0xff6510, roughness: .23 });
    for (let i = 0; i < 6; i++) {
        const x = .125 + i % 3 * .235;
        const z = (i > 2 ? .117 : -.1) - i % 3 * .027;
        disk(pad, .099, .04, [x, .202, z], steel);
        disk(pad, .079, .06, [x, .238, z], i > 2 ? orange : light);
    }

    function drawRace(ctx) {
        const sky = ctx.createLinearGradient(0, 0, 0, 185);
        sky.addColorStop(0, '#032847');
        sky.addColorStop(1, '#008dd8');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 490, 280);
        ctx.fillStyle = '#cbf7ff';
        for (let i = 0; i < 50; i++) ctx.fillRect(i * 167 % 490, i * 89 % 120, 3, 3);
        ctx.save();
        ctx.beginPath();
        ctx.arc(245, 101, 75, 0, 2 * Math.PI);
        ctx.clip();
        const sun = ctx.createLinearGradient(0, 25, 0, 155);
        sun.addColorStop(0, '#ffdf87');
        sun.addColorStop(1, '#ff631c');
        ctx.fillStyle = sun;
        ctx.fillRect(165, 24, 160, 55);
        for (let i = 0; i < 7; i++) ctx.fillRect(166, 81 + i * 13, 160, 11 - i);
        ctx.restore();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#6aeeff';
        ctx.fillStyle = '#0a2040';
        const mountains = new Path2D('M0 94l44 -43 73 72 32 -34 83 65h65l83 -88 46 46 64 -63V280H0Z');
        ctx.fill(mountains);
        ctx.stroke(mountains);
        for (let i = -8; i <= 8; i++) {
            ctx.beginPath();
            ctx.moveTo(245 + i * 16, 155);
            ctx.lineTo(245 + i * 119, 280);
            ctx.stroke();
            if (i >= 0) ctx.fillStyle = '#27a7e6', ctx.fillRect(0, 156 + i * i * 2, 490, 2);
        }
        ctx.fillStyle = '#07182a';
        const car = new Path2D('M157 218l9 -13h13l21 -34h90l21 34h13l9 13v39h-31v-10H188v10h-31Z');
        ctx.fill(car);
        ctx.lineWidth = 5;
        ctx.stroke(car);
        ctx.fillStyle = '#47cbff';
        ctx.fillRect(173, 201, 144, 6);
        ctx.fillStyle = '#ff8045';
        for (const x of [168, 190, 282, 304]) ctx.fillRect(x, 217, 17, 14);
        ctx.fillStyle = '#fff4d8';
        ctx.fillRect(228, 225, 34, 11);
        ctx.fillStyle = '#001e4230';
        for (let y = 0; y < 280; y += 5) ctx.fillRect(0, y, 490, 2);
    }

    const parts = {
        display: [screen],
        input: [deck],
        chassis: cabinet.children.filter(g => g !== screen && g !== deck)
    };
    function highlight(name) {
        const selected = parts[name];
        for (const group of cabinet.children) {
            const on = !selected || selected.includes(group);
            group.traverse(object => {
                if (!object.material) return;
                for (const material of new Set([...(object.userData.finishes || []), object.material])) {
                    const base = material.userData.base ||= material.color.clone();
                    if (selected && on && object.isLineSegments) material.color.set(0xff9a56);
                    else material.color.copy(base).multiplyScalar(on ? 1 : .3);
                }
            });
        }
        render();
    }

    const explode = document.querySelector('#explode');
    const solid = document.querySelector('#solid');
    const reset = document.querySelector('#reset-view');
    const initial = -.59;
    let yaw = initial, elevation = .27, spread = 0, target = 0, frame = 0;
    function render() {
        camera.position.set(0, Math.sin(elevation) * 10, Math.cos(elevation) * 10);
        camera.lookAt(0, 0, 0);
        cabinet.rotation.y = yaw;
        cabinet.scale.setScalar(1 - .3 * spread);
        for (const { group, offset } of panels) group.position.copy(offset).multiplyScalar(spread);
        drawing.classList.toggle('adjusted', !!spread || yaw !== initial || elevation !== .27);
        renderer.render(scene, camera);
    }
    function resize() {
        const { width, height } = drawing.getBoundingClientRect();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.5, 2.5));
        renderer.setSize(width, height, false);
        render();
    }
    function assemble(value) {
        cancelAnimationFrame(frame);
        target = value;
        explode.setAttribute('aria-pressed', String(!!target));
        explode.lastChild.textContent = target ? 'Assemble' : 'Explode';
        const start = performance.now(), from = spread;
        function tick(time) {
            const t = reduced.matches ? 1 : Math.min(1, (time - start) / 480);
            spread = from + (target - from) * (1 - (1 - t) ** 3);
            render();
            if (t < 1) frame = requestAnimationFrame(tick);
        }
        tick(start);
    }
    function finish(on) {
        solid.setAttribute('aria-pressed', String(on));
        solid.lastChild.textContent = on ? 'Wire' : 'Solid';
        finishes.forEach(set => set(on));
        render();
    }
    function restore() {
        yaw = initial;
        elevation = .27;
        finish(false);
        assemble(0);
        document.dispatchEvent(new Event('cabinet:reset'));
    }
    document.addEventListener('cabinet:highlight', e => highlight(e.detail));
    explode.addEventListener('click', () => assemble(1 - target));
    solid.addEventListener('click', () => finish(solid.getAttribute('aria-pressed') === 'false'));
    reset.addEventListener('click', restore);
    function rotate(x, y) {
        yaw += x;
        elevation = Math.max(-.15, Math.min(.63, elevation + y));
        render();
    }
    let drag;
    canvas.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        canvas.setPointerCapture(e.pointerId);
        drag = e;
    });
    canvas.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        rotate((e.clientX - drag.clientX) * .012, (e.clientY - drag.clientY) * .005);
        drag = e;
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    canvas.addEventListener('keydown', e => {
        const turns = { ArrowLeft: [-.19, 0], ArrowRight: [.19, 0], ArrowUp: [0, .09], ArrowDown: [0, -.09] };
        if (e.key === 'Home') restore();
        else if (turns[e.key]) rotate(...turns[e.key]);
        else return;
        e.preventDefault();
    });
    function showCanvas(ready) {
        canvas.hidden = controls.hidden = !ready;
        poster.hidden = ready;
    }
    canvas.addEventListener('webglcontextlost', () => showCanvas(false));
    canvas.addEventListener('webglcontextrestored', () => {
        resize();
        showCanvas(true);
    });
    resize();
    showCanvas(true);
    new ResizeObserver(resize).observe(drawing);
})();
