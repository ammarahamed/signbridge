"""Turn the sculpted hand (right.glb, WebXR Input Profiles, MIT) into src/lib/hand/hand-mesh.json.

Usage: python -I training/hand_mesh.py right.glb   (needs numpy, run from the repo root)
Welds the mesh, swaps the capped wrist for a forearm, folds the palm bones into
the wrist and moves everything into the app's axes: x to the thumb side, y up the
fingers, z out of the palm, wrist at the origin, one unit = 45 mm.
"""
import base64, json, struct, sys
import numpy as np

b = open(sys.argv[1], 'rb').read()
n = struct.unpack('<I', b[12:16])[0]
j = json.loads(b[20:20 + n]); body = b[28 + n:]
TYPE = {5126: '<f4', 5121: 'u1', 5123: '<u2'}; SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = SIZE[a['type']]
    return np.frombuffer(body, TYPE[a['componentType']], a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
P, JI, W, F = acc(0), acc(3), acc(4), acc(5).reshape(-1, 3).astype(int)
_, ix, inv = np.unique(np.round(P * 1e5).astype(int), axis=0, return_index=True, return_inverse=True)
F = inv.ravel()[F]
D = np.zeros((len(ix), 25))
for k in range(4): np.add.at(D, (np.arange(len(ix)), JI[ix, k]), W[ix, k])
P = P[ix]
rest = np.array([x['translation'] for x in j['nodes'][:25]])
app = lambda p: np.stack([-(p[:, 2] - rest[0, 2]), -(p[:, 1] - rest[0, 1]), -(p[:, 0] - rest[0, 0])], 1) / .045
P, rest = app(P), app(rest)

# 21 joints in tracking order, 16 bones: wrist, then three for each finger.
joints = [0, 1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19, 21, 22, 23, 24]
B = np.zeros((len(P), 16)); bone = {0: 0, 5: 0, 10: 0, 15: 0, 20: 0, 1: 1, 2: 2, 3: 3, 4: 3}
for f, s in enumerate([6, 11, 16, 21]):
    for k in range(4): bone[s + k] = 4 + f * 3 + min(k, 2)
for a, c in bone.items(): B[:, c] += D[:, a]

# Wrist cap off, forearm on.
CUT = P[:, 1].min() + .30
F = F[(P[F][:, :, 1] > CUT).all(1)]
half = {}
for t in F:
    for a, c in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): half[(a, c)] = 1
edge = {a: c for (a, c) in half if (c, a) not in half}
loop = [next(iter(edge))]
while edge[loop[-1]] != loop[0]: loop.append(edge[loop[-1]])
assert len(loop) == len(edge), 'wrist is not one loop'
ring = np.array(loop); base = P[ring]; mid = base.mean(0)
for s, (dy, grow) in enumerate([(.30, 1.0), (.9, 1.03), (2, 1.13), (4, 1.28), (8, 1.42)]):
    q = mid + (base - mid) * grow; q[:, 1] = mid[1] + (base[:, 1] - mid[1]) * max(0, .5 - s * .25) - dy
    new = np.arange(len(q)) + len(P)
    P = np.vstack([P, q]); w = np.zeros((len(q), 16)); w[:, 0] = 1; B = np.vstack([B, w])
    a, c, d, e = ring, np.roll(ring, -1), new, np.roll(new, -1)
    F = np.vstack([F, np.stack([c, a, d], 1), np.stack([c, d, e], 1)]); ring = new
used = np.unique(F); remap = np.full(len(P), -1); remap[used] = np.arange(len(used))
P, B, F = P[used], B[used], remap[F]

top = np.argsort(-B, 1)[:, :4]; w = np.take_along_axis(B, top, 1); w = np.round(w / w.sum(1, keepdims=True) * 255)
enc = lambda a, t: base64.b64encode(a.astype(t).tobytes()).decode()
json.dump({'scale': 2500, 'pos': enc(np.round(P * 2500), '<i2'), 'tri': enc(F, '<u2'), 'bone': enc(top, 'u1'), 'weight': enc(w, 'u1'),
           'rest': np.round(rest[joints], 4).tolist()}, open('src/lib/hand/hand-mesh.json', 'w'), separators=(',', ':'))
print(len(P), 'points', len(F), 'triangles', 'box', P[P[:, 1] > -1].min(0), P.max(0))
for i, r in enumerate(rest[joints]): print(i, r.round(2), end='  ')
