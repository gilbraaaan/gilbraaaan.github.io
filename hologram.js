// The hero hologram: an original rabbit character projected from a small emitter.
// It dances, watches the pointer, goes limp when grabbed (ragdoll.js) and bursts
// into particles that build it up again (particles.js). Everything loads after the
// page itself; the poster stays if it can't.
addEventListener('load', () => {
    const canvas = document.querySelector('#hologram');
    const stage = canvas.parentElement;
    const poster = document.querySelector('.hologram-poster');
    const controls = document.querySelector('.view-controls');
    const pause = document.querySelector('#hologram-pause');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const phone = matchMedia('(pointer: coarse)').matches;
    if (navigator.connection?.saveData) return; // Data saver is on: the poster is enough

    const idle = window.requestIdleCallback || (run => setTimeout(run, 200));
    const load = src => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src + '?v=8';
        script.onload = resolve;
        script.onerror = () => reject(new Error(src));
        document.head.append(script);
    });
    idle(() => Promise.all(['vendor/three-187.min.js', 'models/rabbit/rabbit.js', 'ragdoll.js', 'particles.js'].map(load))
        .then(() => start(window.THREE))
        .catch(error => console.warn('Hologram unavailable:', error)));

    // Colors are mixed in display space and written premultiplied, so one blend
    // mode covers glowing light (dark themes) and ink (draft paper).
    const VERTEX = `
        #include <common>
        #include <skinning_pars_vertex>
        uniform float uTime, uGlitch;
        varying vec2 vUv;
        varying vec3 vNormal, vView;
        varying float vHeight;
        void main() {
            vUv = uv;
            #include <beginnormal_vertex>
            #include <skinbase_vertex>
            #include <skinnormal_vertex>
            #include <defaultnormal_vertex>
            #include <begin_vertex>
            #include <skinning_vertex>
            vec4 world = modelMatrix * vec4(transformed, 1.);
            vec4 view = viewMatrix * world;
            float slice = floor(world.y * 9.);
            view.x += uGlitch * step(.55, rand(vec2(slice, floor(uTime * 24.)))) * (rand(vec2(slice, 7.)) - .5) * .16;
            vNormal = transformedNormal;
            vView = -view.xyz;
            vHeight = world.y;
            gl_Position = projectionMatrix * view;
        }`;
    // The surface exists below uFront and breaks up into texture pixels around it
    const FRONT = `
        #include <common>
        uniform float uFront;
        float formed(vec2 uv, float height) {
            return uFront - height - (rand(floor(uv * 96.)) - .5) * .3;
        }`;
    const MASK = `${FRONT}
        varying vec2 vUv;
        varying float vHeight;
        void main() {
            if (formed(vUv, vHeight) < 0.) discard;
            gl_FragColor = vec4(0.);
        }`;
    const RABBIT = `${FRONT}
        uniform sampler2D uMap;
        uniform vec3 uTint, uPaper;
        uniform float uTime, uInk, uPixel, uGlitch;
        varying vec2 vUv;
        varying vec3 vNormal, vView;
        varying float vHeight;
        void main() {
            float edge = formed(vUv, vHeight);
            if (edge < 0.) discard;
            float ignite = 1. - smoothstep(0., .24, edge);
            vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
            vec3 paint = texture2D(uMap, vUv).rgb;
            float value = dot(paint, vec3(.3, .59, .11));
            float shade = .42 + .58 * max(dot(n, normalize(vec3(-.35, .75, .6))), 0.);
            float rim = pow(1. - clamp(dot(n, normalize(vView)), 0., 1.), 2.4);
            float line = .8 + .2 * step(.5, fract(gl_FragCoord.y / (uPixel * 4.)));
            float sweep = 1. - smoothstep(0., .16, abs(vHeight - mod(uTime * .7, 4.2) + .4));
            float feet = smoothstep(-.3, .35, vHeight);
            vec3 color;
            float alpha;
            if (uInk > .5) {
                float ink = 1.15 * (1. - smoothstep(.1, .85, value)) + .75 * (1. - shade) + rim * .7 + sweep * .12 + ignite * .7;
                alpha = .55 + .4 * feet;
                color = mix(uPaper, uTint * .8, clamp(.06 + ink * (.6 + .4 * line), 0., 1.)) * alpha;
            } else {
                vec3 light = mix(vec3(value), paint, .3) * mix(uTint, vec3(1.), .25) * shade;
                color = light * 1.05 + uTint * (rim * .95 + sweep * .22 * value + uGlitch * .15) + mix(uTint, vec3(1.), .4) * ignite * .8;
                alpha = .5 + .45 * feet;
                color = (color * line + uPaper * .35) * (.5 + .5 * feet);
            }
            // Fade out before the edges of the canvas (half the view is .281 by .231 per unit of depth)
            vec2 span = abs(vView.xy) / (vView.z * vec2(.281, .231));
            gl_FragColor = vec4(color, alpha) * clamp((1. - max(span.x, span.y)) * 9., 0., 1.);
        }`;
    const BEAM = `
        uniform vec3 uTint;
        uniform float uTime, uInk;
        varying vec3 vNormal, vView;
        varying vec2 vUv;
        void main() {
            float facing = abs(dot(normalize(vNormal), normalize(vView)));
            float ring = 1. - smoothstep(0., .035, abs(fract(vUv.y * 1.6 - uTime * .32) - .5));
            float a = pow(1. - vUv.y, 1.7) * (.08 + .24 * facing + .3 * ring) * (.94 + .06 * sin(uTime * 9.));
            gl_FragColor = vec4(uTint * a * .8, a * .8 * uInk);
        }`;
    const PARTICLE_VERTEX = `
        attribute vec4 spot;
        attribute vec2 grain;
        varying float vAlpha, vTone;
        void main() {
            vAlpha = spot.w;
            vTone = grain.y;
            vec4 view = viewMatrix * vec4(spot.xyz, 1.);
            view.xy += position.xy * grain.x;
            gl_Position = projectionMatrix * view;
        }`;
    const PARTICLE = `
        uniform vec3 uTint;
        uniform float uInk;
        varying float vAlpha, vTone;
        void main() { gl_FragColor = vec4(mix(uTint, vec3(1.), (.1 + .5 * vTone) * (1. - uInk)), 1.) * vAlpha; }`;

    async function start(T) {
        const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
        const gltf = await new T.GLTFLoader().parseAsync(
            Uint8Array.from(atob(window.RABBIT_GLB), c => c.charCodeAt(0)).buffer, ''
        );
        delete window.RABBIT_GLB;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(26, 1, .1, 30);
        const uniforms = {
            uTime: { value: 0 }, uGlitch: { value: 0 }, uFront: { value: 0 }, uInk: { value: 0 }, uPixel: { value: 1 },
            uTint: { value: new T.Color() }, uPaper: { value: new T.Color() }, uMap: { value: null }
        };
        const glow = (vertexShader, fragmentShader, options) => new T.ShaderMaterial({
            uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
            blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, ...options
        });
        const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

        // ----- Rabbit: a depth-only copy first, so only its front surface glows -----
        const rabbit = gltf.scene;
        const body = rabbit.getObjectByProperty('isSkinnedMesh', true);
        const map = body.material.map;
        map.colorSpace = T.NoColorSpace;
        map.anisotropy = 4;
        uniforms.uMap.value = map;
        body.material = glow(VERTEX, RABBIT, { side: T.DoubleSide });
        body.renderOrder = 2;
        const mask = new T.SkinnedMesh(body.geometry, glow(VERTEX, MASK, {
            side: T.DoubleSide, colorWrite: false, depthWrite: true
        }));
        mask.bind(body.skeleton, body.bindMatrix);
        mask.renderOrder = 1;
        body.parent.add(mask);
        body.frustumCulled = mask.frustumCulled = false;
        const turntable = new T.Group();
        turntable.add(rabbit);
        scene.add(turntable);

        const doll = window.createRagdoll(T, turntable, rabbit); // Measures the rest pose, so before any animation
        const swarm = window.createSwarm(T, body, phone ? 2600 : 5200);
        const particles = new T.Mesh(swarm.geometry, glow(PARTICLE_VERTEX, PARTICLE));
        particles.renderOrder = 3;
        particles.frustumCulled = false;
        scene.add(particles);

        // ----- Dance, with the head turning toward the pointer -----
        const mixer = new T.AnimationMixer(rabbit);
        mixer.clipAction(gltf.animations[0]).play();
        const head = rabbit.getObjectByName('Kepala');
        const nod = head.quaternion.clone(); // The head as animated, before it looks around
        const gaze = { x: 0, y: 0, goalX: 0, goalY: 0 };
        const turn = new T.Quaternion(), neck = new T.Quaternion(), tilt = new T.Euler(0, 0, 0, 'YXZ');
        function dance(step, restart) {
            head.quaternion.copy(nod);
            if (restart) mixer.setTime(0);
            else mixer.update(step);
            nod.copy(head.quaternion);
        }
        function watch() {
            const around = gaze.x - turntable.rotation.y;
            const yaw = Math.atan2(Math.sin(around), Math.cos(around));
            const reach = clamp(2.2 - Math.abs(yaw), 0, 1); // A neck can't look behind itself
            tilt.set(gaze.y * reach, clamp(yaw, -.8, .8) * reach, 0);
            head.parent.getWorldQuaternion(neck).premultiply(turn.copy(turntable.quaternion).invert());
            head.quaternion.copy(nod).premultiply(neck).premultiply(turn.setFromEuler(tilt)).premultiply(neck.invert());
        }

        // ----- Projector -----
        const shell = new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
        const edge = new T.LineBasicMaterial();
        const lens = new T.MeshBasicMaterial();
        function drum(top, bottom, height, y) {
            const geometry = new T.CylinderGeometry(top, bottom, height, 72);
            const mesh = new T.Mesh(geometry, shell);
            mesh.position.y = y;
            mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry, 30), edge));
            scene.add(mesh);
        }
        drum(.82, .9, .1, -.2);
        drum(.6, .74, .1, -.1);
        for (const [inner, outer] of [[.4, .43], [.5, .508]]) {
            const ring = new T.Mesh(new T.RingGeometry(inner, outer, 72), lens);
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = -.045;
            scene.add(ring);
        }
        const beam = new T.Mesh(
            new T.CylinderGeometry(1.12, .42, 2.5, 72, 1, true),
            glow(VERTEX, BEAM, { side: T.DoubleSide })
        );
        beam.position.y = 1.2;
        scene.add(beam);

        // ----- Life cycle: whole, then burst from the top down, then forming from the feet up -----
        const WHOLE = 3, GONE = -1.7; // Heights of the front when the rabbit is complete and fully gone
        let phase = 'whole', front = WHOLE, calm = 10.5, nextGlitch = 4;
        function burst() {
            phase = 'burst';
            front = doll.active ? doll.top() + .35 : WHOLE - .4;
            nextGlitch = uniforms.uTime.value;
        }
        function advance(step) {
            if (phase === 'whole') {
                calm += step;
                if (doll.active ? doll.finished : calm > 14) burst();
            } else if (phase === 'burst') {
                front -= 3 * step;
                if (front > GONE) return;
                phase = 'forming';
                front = GONE;
                doll.stop();
                dance(0, true);
            } else {
                front = Math.min(WHOLE, front + 2.2 * step);
                if (front < WHOLE) return;
                phase = 'whole';
                calm = 0;
            }
        }

        // ----- View -----
        const HOME = { yaw: -.32, lift: .13 }, DISTANCE = 6.9, CENTER = .97;
        const HALF = Math.tan(camera.fov * Math.PI / 360) * DISTANCE; // Half the visible height
        const drift = doll.drift.clone();
        const wind = { x: 9, y: 9, vx: 0, vy: 0, toX: 9, toY: 9 };
        let { yaw, lift } = HOME;
        let playing = !reduced.matches, visible = true, frame = 0, last = 0, spin = 0, drag = null;
        let sharpness = 2, late = 0; // Pixels per CSS pixel at most, and how long it has been struggling

        function draw() {
            const time = uniforms.uTime.value;
            uniforms.uFront.value = front;
            turntable.rotation.y = yaw + Math.sin(time * .55) * .2;
            if (!doll.active) {
                rabbit.position.y = .1 + Math.sin(time * 1.3) * .025;
                watch();
            }
            camera.position.set(0, CENTER + Math.sin(lift) * DISTANCE, Math.cos(lift) * DISTANCE);
            camera.lookAt(0, CENTER, 0);
            renderer.render(scene, camera);
        }
        function tick(now) {
            frame = requestAnimationFrame(tick);
            if (phone && now - last < 10) return; // Every other frame is plenty on 120 Hz phones
            late = Math.max(0, late + (now - last > 40 ? 1 : -1));
            if (late > 45 && sharpness > 1) { // Under 25 frames a second: draw fewer pixels and particles
                late = 0;
                sharpness = Math.max(1, sharpness * .7);
                swarm.thin();
                resize();
            }
            const step = clamp((now - last) / 1000, .001, .05);
            last = now;
            const time = uniforms.uTime.value += step;
            if (time > nextGlitch + .2) nextGlitch = time + 5 + Math.random() * 5;
            uniforms.uGlitch.value = time > nextGlitch ? 1 : 0;
            advance(step);
            if (!drag) yaw += spin * step;
            spin *= Math.exp(-3 * step);
            if (doll.active) {
                if (drag?.mode === 'hold') doll.pull(drag.at, camera);
                doll.step(step);
            } else {
                // It holds still while it breaks up and forms, so the particles aren't dragged along
                mixer.timeScale += ((phase === 'whole' ? .85 : 0) - mixer.timeScale) * Math.min(1, step * 5);
                dance(step);
            }
            gaze.x += (gaze.goalX - gaze.x) * Math.min(1, step * 6);
            gaze.y += (gaze.goalY - gaze.y) * Math.min(1, step * 6);
            wind.vx += (clamp((wind.toX - wind.x) / step, -8, 8) - wind.vx) * .3;
            wind.vy += (clamp((wind.toY - wind.y) / step, -8, 8) - wind.vy) * .3;
            wind.x = wind.toX;
            wind.y = wind.toY;
            drift.copy(doll.drift).applyQuaternion(turntable.quaternion);
            swarm.update(step, time, { phase, front, drift, wind });
            draw();
        }
        function run() {
            cancelAnimationFrame(frame);
            if (playing && visible) {
                last = performance.now();
                frame = requestAnimationFrame(tick);
            } else {
                uniforms.uGlitch.value = 0;
                draw();
            }
        }
        function setPlaying(on) {
            playing = on;
            spin = 0;
            if (!on) { // Always rest on the complete rabbit
                doll.stop();
                swarm.clear();
                phase = 'whole';
                front = WHOLE;
                calm = 0;
            }
            pause.setAttribute('aria-pressed', String(!on));
            pause.lastChild.textContent = on ? 'Pause' : 'Play';
            run();
        }
        function paint() {
            const css = getComputedStyle(document.documentElement);
            const color = name => css.getPropertyValue(name).trim();
            uniforms.uTint.value.setStyle(color('--accent'), T.LinearSRGBColorSpace);
            uniforms.uPaper.value.setStyle(color('--bp-bg'), T.LinearSRGBColorSpace);
            uniforms.uInk.value = css.colorScheme.includes('light') ? 1 : 0;
            shell.color.set(color('--bp-panel-solid'));
            edge.color.set(color('--accent'));
            lens.color.set(color('--accent'));
            draw();
        }
        function resize() {
            const { width, height } = stage.getBoundingClientRect();
            if (!width || !height) return;
            const ratio = Math.min(window.devicePixelRatio, sharpness);
            uniforms.uPixel.value = ratio;
            renderer.setPixelRatio(ratio);
            renderer.setSize(width, height, false);
            camera.aspect = width / height;
            camera.updateProjectionMatrix();
            draw();
        }
        function show(ready) {
            canvas.hidden = controls.hidden = !ready;
            poster.hidden = ready;
        }

        // ----- Controls: throw the rabbit, drag beside it to rotate, tap to scatter -----
        function scatter() {
            if (!playing) setPlaying(true);
            if (phase === 'whole') burst();
        }
        function rotate(x, y) {
            yaw += x;
            lift = clamp(lift + y, -.05, .6);
            if (!playing) draw();
        }
        function restore() {
            ({ yaw, lift } = HOME);
            spin = 0;
            if (!playing) draw();
        }
        const aim = e => { // -1 to 1 across the canvas
            const box = stage.getBoundingClientRect();
            return { x: (e.clientX - box.left) / box.width * 2 - 1, y: 1 - (e.clientY - box.top) / box.height * 2 };
        };
        const reachable = at => phase === 'whole' ? doll.touch(at, camera) : null;

        canvas.addEventListener('pointerdown', e => {
            if (!e.isPrimary || e.button !== 0) return;
            canvas.setPointerCapture(e.pointerId);
            const at = aim(e);
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, moved: 0, at, limb: reachable(at), mode: '' };
            spin = 0;
        });
        canvas.addEventListener('pointermove', e => {
            if (!drag) {
                if (e.pointerType === 'mouse') canvas.classList.toggle('over', !!reachable(aim(e)));
                return;
            }
            if (e.pointerId !== drag.id) return;
            const x = e.clientX - drag.x, y = e.clientY - drag.y;
            const seconds = Math.max(.008, (e.timeStamp - drag.time) / 1000);
            drag.moved += Math.abs(x) + Math.abs(y);
            if (!drag.mode && drag.moved > 3) {
                // On touch screens an upward or downward swipe is the page scrolling
                const grabs = drag.limb && phase === 'whole' && (e.pointerType !== 'touch' || Math.abs(x) >= Math.abs(y));
                drag.mode = grabs ? 'hold' : 'turn';
                if (grabs) {
                    if (!playing) setPlaying(true);
                    doll.grab(drag.limb, drag.at, camera);
                    nextGlitch = uniforms.uTime.value;
                    canvas.classList.add('holding');
                }
            }
            if (drag.mode === 'turn') {
                spin = clamp(x * .012 / seconds, -6, 6);
                rotate(x * .012, y * .005);
            }
            Object.assign(drag, { x: e.clientX, y: e.clientY, time: e.timeStamp, at: aim(e) });
        });
        canvas.addEventListener('pointerup', e => {
            if (!drag || e.pointerId !== drag.id) return;
            if (!drag.mode) scatter();
            if (e.timeStamp - drag.time > 80) spin = 0; // Held still before letting go
        });
        canvas.addEventListener('lostpointercapture', () => {
            if (drag?.mode === 'hold') doll.release();
            canvas.classList.remove('holding');
            drag = null;
        });
        canvas.addEventListener('keydown', e => {
            const turns = { ArrowLeft: [-.19, 0], ArrowRight: [.19, 0], ArrowUp: [0, .09], ArrowDown: [0, -.09] };
            if (e.key === 'Home') restore();
            else if (e.key === 'Enter' || e.key === ' ') scatter();
            else if (turns[e.key]) rotate(...turns[e.key]);
            else return;
            e.preventDefault();
        });
        addEventListener('pointermove', e => {
            const at = aim(e);
            wind.toX = at.x * HALF * camera.aspect;
            wind.toY = CENTER + at.y * HALF;
            if (e.pointerType !== 'mouse') return;
            gaze.goalX = clamp(at.x * .5, -.9, .9);
            gaze.goalY = clamp((.35 - at.y) * .3, -.35, .35);
        }, { passive: true });
        document.documentElement.addEventListener('mouseleave', () => { gaze.goalX = gaze.goalY = 0; });
        pause.addEventListener('click', () => setPlaying(!playing));
        document.querySelector('#reset-view').addEventListener('click', restore);
        document.addEventListener('theme:change', paint);
        reduced.addEventListener('change', () => setPlaying(!reduced.matches));
        canvas.addEventListener('webglcontextlost', () => show(false));
        canvas.addEventListener('webglcontextrestored', () => { resize(); show(true); });

        dance(0);
        resize();
        paint();
        show(true);
        new ResizeObserver(resize).observe(stage);
        new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); }).observe(stage);
        setPlaying(playing);
    }
});
