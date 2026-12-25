// Free particles around the rabbit. Each one belongs to a point on its skin, but once
// it breaks off it is on its own: it keeps a little of the rabbit's speed, then drifts
// on slow air currents and the wind of the pointer. It never follows the dance.
window.createSwarm = (T, body, count) => {
    const RESTING = 0, FREE = 1, GATHERING = 2;
    const { position, normal, skinIndex, skinWeight } = body.geometry.attributes;
    const index = body.geometry.index;
    const skin = new Float32Array(count * 3), outward = new Float32Array(count * 3);
    const bones = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
    const state = new Uint8Array(count), age = new Float32Array(count), life = new Float32Array(count);
    const at = new Float32Array(count * 3), speed = new Float32Array(count * 3);
    const seed = Float32Array.from({ length: count * 3 }, Math.random);
    const clamp = value => Math.max(0, Math.min(1, value));

    // ----- Spread the points evenly over the mesh; each follows its nearest corner's bones -----
    const corner = new T.Vector3(), point = new T.Vector3();
    const areas = [];
    let total = 0;
    for (let f = 0; f < index.count; f += 3) {
        const [a, b, c] = [0, 1, 2].map(k => new T.Vector3().fromBufferAttribute(position, index.getX(f + k)));
        total += b.sub(a).cross(c.sub(a)).length();
        areas.push(total);
    }
    for (let i = 0, f = 0; i < count; i++) {
        while (f < areas.length - 1 && areas[f] < (i + .5) / count * total) f++;
        const ids = [0, 1, 2].map(k => index.getX(f * 3 + k));
        let u = Math.random(), v = Math.random();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const share = [1 - u - v, u, v];
        const near = ids[share.indexOf(Math.max(...share))];
        point.set(0, 0, 0);
        ids.forEach((id, k) => point.addScaledVector(corner.fromBufferAttribute(position, id), share[k]));
        point.applyMatrix4(body.bindMatrix).toArray(skin, i * 3);
        corner.fromBufferAttribute(normal, near).toArray(outward, i * 3);
        for (let k = 0; k < 4; k++) {
            bones[i * 4 + k] = skinIndex.getComponent(near, k);
            weights[i * 4 + k] = skinWeight.getComponent(near, k);
        }
    }

    // ----- One small square per visible particle -----
    const geometry = new T.InstancedBufferGeometry();
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
    const spots = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage); // Place, opacity
    const grains = new T.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(T.DynamicDrawUsage); // Size, tone
    geometry.setAttribute('spot', spots);
    geometry.setAttribute('grain', grains);
    geometry.instanceCount = 0;

    // Where a point on the skin is right now, and which way is out
    const home = new T.Vector3(), away = new T.Vector3();
    function locate(i) {
        const m = body.skeleton.boneMatrices;
        const x = skin[i * 3], y = skin[i * 3 + 1], z = skin[i * 3 + 2];
        const nx = outward[i * 3], ny = outward[i * 3 + 1], nz = outward[i * 3 + 2];
        home.set(0, 0, 0);
        away.set(0, 0, 0);
        for (let k = i * 4; k < i * 4 + 4; k++) {
            const w = weights[k], o = bones[k] * 16;
            if (!w) continue;
            home.x += w * (m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12]);
            home.y += w * (m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13]);
            home.z += w * (m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]);
            away.x += w * (m[o] * nx + m[o + 4] * ny + m[o + 8] * nz);
            away.y += w * (m[o + 1] * nx + m[o + 5] * ny + m[o + 9] * nz);
            away.z += w * (m[o + 2] * nx + m[o + 6] * ny + m[o + 10] * nz);
        }
    }
    function launch(i, push, drift, seconds) {
        const j = i * 3, force = push * (.25 + seed[j]);
        home.toArray(at, j);
        speed[j] = away.x * force + drift.x * .3 + (Math.random() - .5) * push;
        speed[j + 1] = away.y * force + drift.y * .3 + (Math.random() - .3) * push;
        speed[j + 2] = away.z * force + drift.z * .3 + (Math.random() - .5) * push;
        state[i] = FREE;
        age[i] = 0;
        life[i] = seconds * (.6 + .8 * seed[j + 1]);
    }

    let owed = 0, stride = 1;
    function update(step, time, { phase, front, drift, wind }) {
        if (phase === 'whole') {
            // A quiet trickle off the skin and the lens; a trail when the rabbit is thrown
            owed += step * (60 + 1300 * clamp(drift.length() / 4));
            for (; owed >= 1; owed--) {
                const i = Math.floor(Math.random() * count / stride) * stride;
                if (state[i] !== RESTING) continue;
                if (Math.random() < .2 && drift.length() < .5) {
                    const turn = Math.random() * Math.PI * 2, r = .4 * Math.sqrt(Math.random());
                    home.set(Math.cos(turn) * r, 0, Math.sin(turn) * r);
                    away.set(0, 1, 0);
                } else locate(i);
                launch(i, .22, drift, 2.6);
            }
        }
        const calm = Math.exp(-1.5 * step);
        let shown = 0;
        for (let i = 0; i < count; i += stride) {
            const j = i * 3;
            let alpha;
            if (state[i] === RESTING && phase === 'burst') {
                locate(i);
                if (home.y + (seed[j] - .5) * .3 < front) continue;
                launch(i, 1.1, drift, 1.7);
            }
            if (state[i] === FREE) {
                age[i] += step;
                if (age[i] >= life[i]) {
                    state[i] = RESTING;
                    continue;
                }
                const x = at[j], y = at[j + 1], z = at[j + 2];
                speed[j] = speed[j] * calm + Math.sin(y * 2.6 + time * .9 + seed[j] * 5) * .75 * step;
                speed[j + 1] = speed[j + 1] * calm + (.35 + Math.sin(x * 2.4 + z * 2.1 + time * .6 + seed[j + 1] * 5) * .45) * step;
                speed[j + 2] = speed[j + 2] * calm + Math.cos(y * 2.2 - time * .7 + seed[j + 2] * 5) * .75 * step;
                const gust = 1 - ((x - wind.x) ** 2 + (y - wind.y) ** 2) / .3;
                if (gust > 0) {
                    speed[j] += wind.vx * gust * 5 * step;
                    speed[j + 1] += wind.vy * gust * 5 * step;
                }
                at[j] += speed[j] * step;
                at[j + 1] += speed[j + 1] * step;
                at[j + 2] += speed[j + 2] * step;
                alpha = Math.min(1, age[i] / .12) * (1 - age[i] / life[i]) ** .8;
            } else if (phase === 'forming') {
                // Spiral up from the lens to its place, arriving as the front passes
                locate(i);
                const t = clamp(1 - (home.y + seed[j + 1] * .3 - front) / 1.3);
                if (t === 1) {
                    state[i] = RESTING;
                    continue;
                }
                if (state[i] === RESTING) age[i] = 0;
                state[i] = GATHERING;
                age[i] += step;
                const e = t * t * (3 - 2 * t);
                const turn = Math.atan2(home.z, home.x) + (1 - e) * (3.5 + 2 * seed[j + 2]);
                const r = (.36 + .08 * seed[j + 2]) * (1 - e) + Math.hypot(home.x, home.z) * e + Math.sin(e * Math.PI) * (.1 + .45 * seed[j]);
                at[j] = Math.cos(turn) * r;
                at[j + 1] = -.04 * (1 - e) + home.y * e;
                at[j + 2] = Math.sin(turn) * r;
                alpha = clamp(t * 4) * clamp(age[i] * 5) * .85;
            } else {
                state[i] = RESTING;
                continue;
            }
            // Fade before the edges of the canvas
            alpha *= clamp((2.5 - at[j + 1]) * 4) * clamp((1.85 - Math.abs(at[j])) * 5);
            if (alpha < .01) continue;
            spots.setXYZW(shown, at[j], at[j + 1], at[j + 2], alpha);
            grains.setXY(shown++, .005 + .008 * seed[j + 2], seed[j + 1]);
        }
        geometry.instanceCount = shown;
        for (const attribute of [spots, grains]) {
            attribute.clearUpdateRanges();
            attribute.addUpdateRange(0, shown * attribute.itemSize);
            attribute.needsUpdate = shown > 0;
        }
    }
    function clear() {
        state.fill(RESTING);
        geometry.instanceCount = 0;
    }
    // Keep only every other one, for devices that can't keep up
    function thin() {
        stride = Math.min(4, stride * 2);
    }
    return { geometry, update, clear, thin };
};
