# Builds the embedded data for UvozProstora / ProstorZidovi from fixtures/rooms (DXF + JSON).
import json, os, re
import os
D = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../fixtures/rooms')) + '/'

def parse(p):
    L = [x.strip() for x in open(p, encoding='cp1250').read().split('\n')]
    pr = [(int(L[i]), L[i + 1]) for i in range(0, len(L) - 1, 2)]
    lay = [v for i, (c, v) in enumerate(pr) if c == 2 and i > 0 and pr[i - 1] == (0, 'LAYER')]
    col = {}
    for i, (c, v) in enumerate(pr):
        if c == 2 and i > 0 and pr[i - 1] == (0, 'LAYER'):
            j = i + 1
            while pr[j][0] != 0:
                if pr[j][0] == 62: col[v] = int(pr[j][1])
                j += 1
    st = [i for i, (c, v) in enumerate(pr) if c == 2 and v == 'ENTITIES'][0]
    ents, cur = [], None
    for c, v in pr[st + 1:]:
        if c == 0:
            if cur: ents.append(cur)
            cur = {'t': v, 'g': []}
        else: cur['g'].append((c, v))
    segs, texts, cnt, pts = [], [], {}, 0
    poly = None
    import math
    for e in ents:
        g = e['g']; f = lambda c: [float(v) for k, v in g if k == c]; ly = ([v for k, v in g if k == 8] or ['0'])[0]
        if e['t'] in ('LINE', 'POLYLINE', 'ARC', 'TEXT', 'CIRCLE'): cnt[ly] = cnt.get(ly, 0) + 1
        if e['t'] == 'LINE': segs.append([f(10)[0], -f(20)[0], f(11)[0], -f(21)[0], ly])
        elif e['t'] == 'POLYLINE': poly = {'p': [], 'c': int(f(70)[0]) & 1, 'l': ly}
        elif e['t'] == 'VERTEX': poly['p'].append((f(10)[0], -f(20)[0])); pts += 1
        elif e['t'] == 'SEQEND':
            p = poly['p'] + ([poly['p'][0]] if poly['c'] else [])
            for a, b in zip(p, p[1:]): segs.append([a[0], a[1], b[0], b[1], poly['l']])
        elif e['t'] == 'ARC':
            c = (f(10)[0], -f(20)[0]); r = f(40)[0]; a0, a1 = f(50)[0], f(51)[0]
            if a1 < a0: a1 += 360
            n = max(2, int((a1 - a0) / 10))
            q = [(c[0] + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), c[1] - r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
            for a, b in zip(q, q[1:]): segs.append([a[0], a[1], b[0], b[1], ly])
        elif e['t'] == 'TEXT': texts.append([f(10)[0], -f(20)[0], f(40)[0], [v for k, v in g if k == 1][0], ly])
    used = [l for l in lay if cnt.get(l)]
    li = {l: i for i, l in enumerate(used)}
    R = lambda v: round(v)
    return {'layers': [{'n': l, 'c': col.get(l, 7), 'cnt': cnt[l]} for l in used],
            'segs': [[R(s[0]), R(s[1]), R(s[2]), R(s[3]), li[s[4]]] for s in segs],
            'texts': [[R(t[0]), R(t[1]), t[2], t[3], li[t[4]]] for t in texts], 'points': pts,
            'ents': sum(cnt.values())}

def role(n):
    u = n.upper()
    if re.search(r'KOTE|DIM|TEKST|TEXT|NAMES|FURN|HATCH', u): return 'ne'
    if re.search(r'PROZOR|VRATA|OTVOR|DOOR|WIN', u): return 'otvor'
    if re.search(r'ZID|WALL|SCAN|MUR', u) or u == '0': return 'zid'
    return 'ne'

def build():
    idx = json.load(open(D + 'index.json'))
    out = {}
    for it in idx:
        j = json.load(open(D + it['id'] + '.json'))
        raw = parse(D + it['id'] + '.dxf')
        for l in raw['layers']: l['role'] = role(l['n'])
        xs = [v for s in raw['segs'] for v in (s[0], s[2])]; ys = [v for s in raw['segs'] for v in (s[1], s[3])]
        out[it['id']] = {
            'name': j['name'], 'about': j['about'], 'style': j['style'], 'size': os.path.getsize(D + it['id'] + '.dxf'),
            'walls': [{'id': w['id'], 'a': [w['a'][0], -w['a'][1]], 'b': [w['b'][0], -w['b'][1]], 'len': w['length'], 'ang': w['angleAtStart'],
                       'flat': w['flatness'], 'plumb': w['plumb'], 'th': w['thickness'], 'prof': [[p['at'], p['dev']] for p in w['profile']]} for w in j['walls']],
            'openings': j['openings'], 'runs': j['runs'], 'exp': j['expected'], 'floor': j['floor'], 'detect': j['detect'],
            'raw': raw, 'bbox': [min(xs), min(ys), max(xs), max(ys)],
        }
    return out

if __name__ == '__main__':
    d = build(); print({k: (len(v['raw']['segs']), v['raw']['layers']) for k, v in d.items()})
