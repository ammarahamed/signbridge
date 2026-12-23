"""Finish the hands we draw. Run after poses.py and hand_mesh.py, from the repo root.

A single camera guesses depth badly when fingers fold or the thumb crosses them.
The open fingers and the direction of the palm stay as recorded; folded fingers
and tucked thumbs are bent here the way joints bend. Drawing only: the letter
recogniser is neither trained nor checked on these.

Reads training/recorded-poses.json (from poses.py), writes src/lib/hand/hand-poses.json.
"""
import json
import numpy as np
PATH = "src/lib/hand/hand-poses.json"
R = np.array(json.load(open("src/lib/hand/hand-mesh.json"))["rest"])
P = json.load(open("training/recorded-poses.json"))
unit = lambda v: v / np.linalg.norm(v)

def frame(j):
    y = unit(j[[5, 9, 13, 17]].mean(0) - j[0]); a = j[5] - j[17]; x = unit(a - y * a.dot(y))
    return np.stack([x, y, np.cross(x, y)], 1)
size = lambda j: np.linalg.norm(j[[5, 9, 13, 17]] - j[0], axis=1).sum()
# Work in the resting palm: x to the thumb side, y up, z out of the palm.
F0 = frame(R); REST = (R - R[0]) @ F0
LEN = [[np.linalg.norm(REST[1 + f * 4 + s + 1] - REST[1 + f * 4 + s]) for s in range(3)] for f in range(5)]

def finger(q, f, bends, lean=0.0):
    """bends: degrees at the knuckle, middle joint and end joint."""
    i, t = 1 + f * 4, 0
    q[i] = REST[i]
    for s in range(3):
        t += np.radians(bends[s])
        q[i + s + 1] = q[i + s] + unit(np.array([lean, np.cos(t), np.sin(t)])) * LEN[f][s]

def thumb(q, tip, end, knuckle=(1.15, 1.25, .85)):
    """tip: where the thumb tip goes. end: direction the last bone points. knuckle: rough place."""
    q[1] = REST[1]; a, b, c = LEN[0]
    tip = np.array(tip, float); end = unit(np.array(end, float))
    p3 = tip - end * c
    d = p3 - q[1]; L = np.linalg.norm(d)
    if L > (a + b) * .995: p3 = q[1] + d / L * (a + b) * .995; d = p3 - q[1]; L = np.linalg.norm(d)
    n = d / L; h = (a * a - b * b + L * L) / (2 * L); r = np.sqrt(max(a * a - h * h, 0))
    k = np.array(knuckle) - q[1]; k = unit(k - n * k.dot(n))
    q[2] = q[1] + n * h + k * r; q[3] = p3; q[4] = p3 + end * c

FIST = {1: (84, 98, 62), 2: (86, 100, 62), 3: (86, 100, 62), 4: (84, 98, 62)}
LEAN = {1: -.02, 2: .01, 3: .05, 4: .10}
def fold(q, fingers, bends=None):
    for f in fingers: finger(q, f, bends or FIST[f], LEAN[f])
mid = lambda q, a, b: (q[a] + q[b]) / 2
front = lambda q, f, up=0.5, out=.40: q[2 + f * 4] * (1 - up) + q[3 + f * 4] * up + [0, 0, out]

def across(q, f=2, out=.42, up=.45):   # thumb laid over the folded fingers
    t = front(q, f, up, out); thumb(q, t, (-.95, .12, .12))
def A(q): fold(q, [1, 2, 3, 4]); thumb(q, q[6] + [.38, .16, -.10], (-.10, 1, .12), (1.5, 1.2, .5))
def S(q): fold(q, [1, 2, 3, 4]); thumb(q, front(q, 2, .62, .40) + [-.10, 0, 0], (-1, .02, -.05), (1.3, 1.2, 1.2))
def E(q):
    for f in (1, 2, 3, 4): finger(q, f, (28, 108, 58), LEAN[f])
    t = mid(q, 12, 16) + [-.10, -.36, .06]; thumb(q, t, (-.95, .30, .0), (.85, .9, 1.5))
def tuck(q, over, tipx):               # thumb under the folded fingers, tip showing past them
    for f in (1, 2, 3, 4): finger(q, f, (72, 88, 40) if f in over else FIST[f], LEAN[f])
    thumb(q, tipx, (-.55, .62, .55), (1.2, 1.2, .5))
def T(q): fold(q, [2, 3, 4]); finger(q, 1, (66, 92, 50), .02); thumb(q, mid(q, 6, 10) + [.0, .02, .05], (-.35, .75, .55), (1.25, 1.2, .5))
def N(q): fold(q, [3, 4]); [finger(q, f, (66, 92, 46), LEAN[f]) for f in (1, 2)]; thumb(q, mid(q, 10, 14) + [.0, -.05, .02], (-.6, .6, .5), (1.2, 1.2, .5))
def M(q): fold(q, [4]); [finger(q, f, (66, 92, 46), LEAN[f]) for f in (1, 2, 3)]; thumb(q, mid(q, 14, 18) + [.05, -.12, -.02], (-.75, .5, .4), (1.1, 1.2, .5))
def I(q): fold(q, [1, 2, 3]); finger(q, 4, (3, 5, 3), -.12); across(q, 2)
def L(q): fold(q, [2, 3, 4])
def V(q): fold(q, [3, 4]); across(q, 3, .40, .35)
def pair(q): finger(q, 1, (3, 3, 2), -.075); finger(q, 2, (3, 3, 2), .045)   # side by side, touching
def U(q): V(q); pair(q)
def H(q): fold(q, [3, 4]); pair(q)
def palmed(q): thumb(q, (-.36, 1.74, .62), (-.80, .58, -.12), (.80, 1.0, 1.5))   # thumb folded over the palm
def B(q):
    for f, l in ((1, -.10), (2, -.02), (3, .06), (4, .15)): finger(q, f, (4, 4, 2), l)
    palmed(q)
def Rr(q):
    fold(q, [3, 4]); finger(q, 1, (9, 5, 3), -.10); finger(q, 2, (-7, 9, 6), .30); across(q, 3, .40, .35)
def X(q): fold(q, [2, 3, 4]); finger(q, 1, (12, 88, 48), -.02); across(q, 2)
def one(q): fold(q, [2, 3, 4]); across(q, 2)
def Y(q): fold(q, [1, 2, 3])
def D(q):                             # three fingertips meet the thumb, index up
    finger(q, 1, (3, 4, 3), -.02)
    for f, b in ((2, (58, 66, 40)), (3, (66, 66, 36)), (4, (72, 70, 38))): finger(q, f, b, LEAN[f] + .05)
    thumb(q, q[12] + [.10, -.14, .10], (-.7, .5, .5), (1.3, 1.1, 1.0))
def W(q):                             # thumb holds the little finger down
    finger(q, 4, (70, 84, 40), .22); thumb(q, q[19] + [.16, -.02, .22], (-.95, .25, -.1), (.8, .9, 1.6))
def four(q): palmed(q)
def three(q): fold(q, [3, 4])
DO = dict(A=A, S=S, E=E, T=T, N=N, M=M, I=I, L=L, U=U, V=V, B=B, R=Rr, X=X, Y=Y, K=three, G=L, H=H, P=three, Q=L)
DO.update({"1": one, "3": three, "4": four, "D": D, "W": W})
CLOSE = {"F": {3: [1.46, 1.93, 0.62], 4: [1.16, 2.40, 0.80], 8: [0.90, 2.44, 1.03]}}   # recorded tips that should meet

TILT = {"U": -17, "H": -14}              # degrees, so the fingers point straight up or across
def turn(d): c, n = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[c, -n, 0], [n, c, 0], [0, 0, 1]])
for k, joints in CLOSE.items():
    for j, v in joints.items(): P[k][j] = v
for k, fn in DO.items():
    j = np.array(P[k], float); s = size(j) / size(R); f = frame(j)
    q = (j - j[0]) @ f / s
    # Fingers left alone keep their recorded directions, from the resting knuckle.
    for i in range(5):
        a = 1 + i * 4; d = [unit(q[a + n + 1] - q[a + n]) for n in range(3)]; q[a] = REST[a]
        for n in range(3): q[a + n + 1] = q[a + n] + d[n] * LEN[i][n]
    fn(q)
    f = turn(TILT.get(k, 0)) @ f
    P[k] = (q @ f.T * s + j[0]).round(3).tolist()
json.dump(P, open(PATH, "w"), separators=(",", ":"))
