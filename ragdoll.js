// A limp version of the rabbit. Its joints become points held together by distance
// rules (position-based dynamics) and the bones follow the points. It all runs in
// the turntable's space, so the view can still rotate while the rabbit flies.
window.createRagdoll = (T, turntable, rabbit) => {
    const STEP = 1 / 240;
    const SWING = 11; // Fastest the hand can drag it, in units per second
    const LIGHT = 1.05; // Beyond this distance from the center the hologram loses its light
    // Height of the ground by distance from the center: two tapered discs on a floor
    const GROUND = [[0, -.05], [.6, -.05], [.74, -.15], [.82, -.15], [.9, -.25], [99, -.25]];
    const V = () => new T.Vector3(), Q = () => new T.Quaternion(), M = () => new T.Matrix4();
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const bone = name => rabbit.getObjectByName(name.replace(/ /g, '_'));
    const sides = [['L', 'R', 'Kiri', 1], ['R', 'L', 'Kanan', -1]];
    const heel = side => side === 'Kiri' ? 'Tumit Kiri ' : 'Tumit Kanan';

    // ----- Points: bone, how easily it moves, radius, rest position if not the bone's own -----
    const PARTS = {
        hip: ['Badan 1', .6, .17],
        chest: ['Badan 2', .6, .17],
        belly: ['Badan 2', .8, .04, [0, .58, .17]],
        neck: ['Kepala', .7, .12],
        head: ['Kepala', .4, .3, [0, 1.15, .02]],
        nose: ['Kepala', .8, .03, [0, 1.1, .3]]
    };
    for (const [S, , side, x] of sides) Object.assign(PARTS, {
        ['shoulder' + S]: [`Tangan ${side} 2`, 1, .08],
        ['elbow' + S]: [`Tangan ${side} 3`, 1.2, .06],
        ['hand' + S]: [`Pergelangan ${side}`, 1.2, .08],
        ['thigh' + S]: [`Kaki ${side} 2`, 1, .09],
        ['knee' + S]: [`Kaki ${side} 3`, 1.2, .08],
        ['foot' + S]: [heel(side), 1.2, .1],
        ['ear' + S]: [`Telinga ${side} 1`, 1, .05],
        ['earMid' + S]: [`Telinga ${side} 2`, 1.6, .05],
        ['earTip' + S]: [`Telinga ${side} 2`, 1.8, .04, [.31 * x, 1.84, -.07]]
    });
    rabbit.updateWorldMatrix(true, true);
    const points = {};
    for (const [name, [owner, give, radius, spot]] of Object.entries(PARTS)) {
        const joint = bone(owner);
        const rest = spot ? V().fromArray(spot) : joint.getWorldPosition(V());
        points[name] = { joint, give, radius, rest, local: joint.worldToLocal(rest.clone()), at: V(), before: V(), grounded: false };
    }
    const all = Object.values(points);

    // ----- Rules: rods keep their length, ranges limit a joint, springs remember the shape -----
    const rods = [], ranges = [], springs = [];
    const length = (a, b) => points[a].rest.distanceTo(points[b].rest);
    const rod = (a, b) => rods.push([points[a], points[b], length(a, b)]);
    const solid = (...names) => names.forEach((a, i) => names.slice(i + 1).forEach(b => rod(a, b)));
    const range = (a, b, min, max = 9) => ranges.push([points[a], points[b], min, max]);
    const spring = (a, b, pull) => springs.push([points[a], points[b], length(a, b), pull]);

    solid('chest', 'neck', 'belly', 'shoulderL', 'shoulderR');
    solid('hip', 'chest', 'thighL', 'thighR');
    solid('neck', 'head', 'nose', 'earL', 'earR');
    range('hip', 'neck', .38, .5);
    range('head', 'chest', .46);
    range('head', 'hip', .58);
    range('nose', 'belly', .3, .7); // Keeps the head from turning backwards
    range('handL', 'handR', .15);
    range('kneeL', 'kneeR', .15);
    range('footL', 'footR', .17);
    for (const [S, O] of sides) {
        rod('shoulder' + S, 'elbow' + S);
        rod('elbow' + S, 'hand' + S);
        rod('thigh' + S, 'knee' + S);
        rod('knee' + S, 'foot' + S);
        rod('ear' + S, 'earMid' + S);
        rod('earMid' + S, 'earTip' + S);
        range('shoulder' + S, 'thigh' + S, .32, .5);
        range('shoulder' + S, 'thigh' + O, .42, .62);
        range('shoulder' + S, 'hand' + S, .14);
        range('thigh' + S, 'foot' + S, .14);
        for (const [part, room] of [['elbow', .35], ['hand', .37], ['knee', .37], ['foot', .39], ['earMid', .32], ['earTip', .36]]) range('head', part + S, room);
        for (const [part, room] of [['hand', .25], ['knee', .25], ['foot', .27], ['earTip', .22]]) range('chest', part + S, room);
        range('hip', 'hand' + S, .24);
        spring('head', 'earMid' + S, .006);
        spring('head', 'earTip' + S, .005);
        spring('ear' + O, 'earTip' + S, .004);
        spring('hip', 'hand' + S, .001);
        spring('chest', 'hand' + S, .001);
        spring('hip', 'foot' + S, .002);
        spring('chest', 'foot' + S, .002);
    }

    // ----- Bones, parents first: the point each sits on and how it turns -----
    const rig = new Map();
    function attach(name, anchor, like, { basis, toward } = {}) {
        const joint = bone(name);
        rig.set(name, {
            joint, anchor: points[anchor], like: rig.get(like), toward: points[toward], basis: basis?.map(p => points[p]),
            parent: [...rig.values()].find(r => r.joint === joint.parent),
            offset: V(), pose: Q(), scale: V(), facing: V(), frame: Q(), turn: Q(), inverse: M()
        });
    }
    attach('Badan 1', 'hip', null, { basis: ['hip', 'chest', 'thighR', 'thighL'] });
    attach('Badan 2', 'chest', null, { basis: ['chest', 'neck', 'shoulderR', 'shoulderL'] });
    attach('Kepala', 'neck', null, { basis: ['neck', 'head', 'earR', 'earL'] });
    for (const [S, , side] of sides) {
        attach(`Telinga ${side} 1`, 'ear' + S, 'Kepala', { toward: 'earMid' + S });
        attach(`Telinga ${side} 2`, 'earMid' + S, `Telinga ${side} 1`, { toward: 'earTip' + S });
        attach(`Tangan ${side} 1`, 'shoulder' + S, 'Badan 2');
        attach(`Tangan ${side} 2`, 'shoulder' + S, 'Badan 2', { toward: 'elbow' + S });
        attach(`Tangan ${side} 3`, 'elbow' + S, `Tangan ${side} 2`, { toward: 'hand' + S });
        attach(`Pergelangan ${side}`, 'hand' + S, `Tangan ${side} 3`);
        attach(`Tangan ${side} 4`, 'hand' + S, `Tangan ${side} 3`);
        attach(`Kaki ${side} 1`, 'thigh' + S, 'Badan 1');
        attach(`Kaki ${side} 2`, 'thigh' + S, 'Badan 1', { toward: 'knee' + S });
        attach(`Kaki ${side} 3`, 'knee' + S, `Kaki ${side} 2`, { toward: 'foot' + S });
        attach(heel(side), 'foot' + S, `Kaki ${side} 3`);
        attach(`Kaki ${side} 4`, 'foot' + S, `Kaki ${side} 3`);
    }
    const root = bone('Bone');

    // ----- What the pointer can grab: two ends and a thickness -----
    const limbs = [['hip', 'neck', .22], ['head', 'head', .36]];
    for (const [S] of sides) limbs.push(
        ['shoulder' + S, 'elbow' + S, .1], ['elbow' + S, 'hand' + S, .11], ['thigh' + S, 'knee' + S, .13],
        ['knee' + S, 'foot' + S, .14], ['ear' + S, 'earMid' + S, .1], ['earMid' + S, 'earTip' + S, .1]
    );

    const x = V(), y = V(), z = V(), q = Q(), m = M();
    const eye = V(), ray = V(), ahead = V(), inward = M(), base = M();
    let hold = null, lost = false, rest = 0, clock = 0, pose = [];
    const doll = { active: false, finished: false, drift: V(), touch, grab, pull, release, step, stop, top };

    // ----- Pose in and out -----
    function locate() {
        inward.copy(turntable.matrixWorld).invert();
        for (const p of all) p.at.copy(p.local).applyMatrix4(p.joint.matrixWorld).applyMatrix4(inward);
    }
    function orient([from, to, right, left], out) {
        y.subVectors(to.at, from.at).normalize();
        x.subVectors(left.at, right.at);
        x.addScaledVector(y, -x.dot(y)).normalize();
        return out.setFromRotationMatrix(m.makeBasis(x, y, z.crossVectors(x, y)));
    }
    function begin() {
        turntable.updateMatrixWorld(true);
        locate();
        base.multiplyMatrices(inward, root.matrixWorld).invert();
        pose = [...rig.values()].map(({ joint: b }) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
        for (const r of rig.values()) {
            m.multiplyMatrices(inward, r.joint.matrixWorld).decompose(r.offset, r.pose, r.scale);
            r.offset.sub(r.anchor.at);
            if (r.basis) orient(r.basis, r.frame).invert();
            if (r.toward) r.facing.subVectors(r.toward.at, r.anchor.at).normalize();
        }
        for (let n = 0; n < 20; n++) settle(); // Meet the rules before moving, so nothing jumps
        for (const p of all) p.before.copy(p.at);
        doll.active = true;
        clock = 0;
    }
    function follow() {
        for (const r of rig.values()) {
            if (r.basis) orient(r.basis, r.turn).multiply(r.frame);
            else r.turn.copy(r.like.turn);
            if (r.toward) {
                x.copy(r.facing).applyQuaternion(r.turn);
                y.subVectors(r.toward.at, r.anchor.at).normalize();
                r.turn.premultiply(q.setFromUnitVectors(x, y));
            }
            x.copy(r.offset).applyQuaternion(r.turn).add(r.anchor.at);
            m.compose(x, q.multiplyQuaternions(r.turn, r.pose), r.scale);
            r.inverse.copy(m).invert();
            m.premultiply(r.parent ? r.parent.inverse : base).decompose(r.joint.position, r.joint.quaternion, r.joint.scale);
        }
    }

    // ----- Physics -----
    function tie(a, b, size, pull) {
        z.subVectors(b.at, a.at);
        const now = z.length() || 1e-6;
        z.multiplyScalar(pull * (now - size) / now / (a.give + b.give));
        a.at.addScaledVector(z, a.give);
        b.at.addScaledVector(z, -b.give);
    }
    function ground(reach) {
        const n = GROUND.findIndex(([r]) => reach < r);
        const [r0, y0] = GROUND[n - 1], [r1, y1] = GROUND[n];
        return y0 + (y1 - y0) * (reach - r0) / (r1 - r0);
    }
    function settle() {
        for (const [a, b, size] of rods) tie(a, b, size, 1);
        for (const [a, b, min, max] of ranges) {
            const now = a.at.distanceTo(b.at);
            if (now < min || now > max) tie(a, b, now < min ? min : max, 1);
        }
        for (const p of all) {
            const depth = ground(Math.hypot(p.at.x, p.at.z)) + p.radius - p.at.y;
            if (depth > 0) {
                p.at.y += depth;
                p.grounded = true;
            }
        }
    }
    function simulate() {
        const keep = lost ? .88 : all.some(p => p.grounded) ? .985 : .9985, fall = lost ? 0 : 7.5 * STEP * STEP;
        for (const p of all) {
            x.subVectors(p.at, p.before).multiplyScalar(keep).clampLength(0, SWING * STEP);
            p.before.copy(p.at);
            p.at.add(x);
            p.at.y -= fall;
            p.grounded = false;
        }
        for (const [a, b, size, pull] of springs) tie(a, b, size, pull);
        if (hold) hold.at.add(x.subVectors(hold.goal, hold.at).multiplyScalar(.12).clampLength(0, SWING * STEP));
        for (let n = 0; n < 14; n++) {
            if (hold) {
                const { a, b, share } = hold, rest = 1 - share;
                x.lerpVectors(a.at, b.at, share).sub(hold.at).multiplyScalar(-.5 / (rest * rest * a.give + share * share * b.give));
                a.at.addScaledVector(x, rest * a.give);
                b.at.addScaledVector(x, share * b.give);
            }
            settle();
        }
        for (const p of all) if (p.grounded) {
            p.before.x += (p.at.x - p.before.x) * .08;
            p.before.z += (p.at.z - p.before.z) * .08;
            p.before.y = Math.max(p.before.y, p.at.y - .2 * STEP); // Landing doesn't bounce
        }
    }
    function step(seconds) {
        clock += seconds;
        for (; clock >= STEP; clock -= STEP) simulate();
        follow();
        const { chest } = points;
        doll.drift.lerp(x.subVectors(chest.at, chest.before).divideScalar(STEP), .25);
        if (hold) return;
        rest += seconds;
        lost ||= Math.hypot(chest.at.x, chest.at.z) > LIGHT || chest.at.y > 2.1;
        doll.finished = lost || rest > 2.2;
    }

    // ----- Pointer: positions are -1 to 1 across the canvas -----
    function cast(at, camera) {
        q.copy(turntable.quaternion).invert();
        eye.copy(camera.position).applyQuaternion(q);
        ray.set(at.x, at.y, .5).unproject(camera).sub(camera.position).normalize().applyQuaternion(q);
        ahead.set(0, 0, -1).applyQuaternion(camera.quaternion).applyQuaternion(q);
    }
    function touch(at, camera) {
        if (!doll.active) locate();
        cast(at, camera);
        let found = null, closest = 1;
        for (const [from, to, radius] of limbs) for (const share of [0, .25, .5, .75, 1]) {
            const a = points[from], b = points[to];
            x.lerpVectors(a.at, b.at, share).sub(eye);
            const miss = x.addScaledVector(ray, -x.dot(ray)).length() / radius;
            if (miss < closest) {
                closest = miss;
                found = { a, b, share };
            }
        }
        return found;
    }
    function grab(limb, at, camera) {
        if (!doll.active) begin();
        cast(at, camera);
        const spot = V().lerpVectors(limb.a.at, limb.b.at, limb.share);
        const depth = x.subVectors(spot, eye).dot(ahead);
        hold = { ...limb, depth, at: spot, goal: V(), offset: V() };
        hold.offset.copy(spot).sub(eye).addScaledVector(ray, -depth / ray.dot(ahead));
        lost = doll.finished = false;
        pull(at, camera);
    }
    function pull(at, camera) {
        if (!hold) return;
        cast(at, camera);
        const { goal } = hold;
        goal.copy(eye).addScaledVector(ray, hold.depth / ray.dot(ahead)).add(hold.offset);
        const reach = Math.hypot(goal.x, goal.z);
        if (reach > LIGHT) {
            goal.x *= LIGHT / reach;
            goal.z *= LIGHT / reach;
        }
        goal.y = clamp(goal.y, .05, 2.2);
    }
    function release() {
        hold = null;
        rest = 0;
    }
    function stop() {
        if (!doll.active) return;
        for (const [b, position, quaternion, scale] of pose) {
            b.position.copy(position);
            b.quaternion.copy(quaternion);
            b.scale.copy(scale);
        }
        hold = null;
        lost = doll.active = doll.finished = false;
        doll.drift.set(0, 0, 0);
    }
    function top() {
        return Math.max(...all.map(p => p.at.y + p.radius));
    }
    return doll;
};
