"""Copy a GLB without its animations (and without the accessors and buffer views only they used).

Used for the five people of the simulated live view (public/models/people/, meta/ASSETS.md):
    python3 web/scripts/strip_glb_animations.py <in.glb> <out.glb>
No third-party packages; the meshes, skins and materials are copied unchanged."""
import json, struct, sys

def read(path):
    d = open(path, 'rb').read()
    assert d[:4] == b'glTF'
    n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n])
    o = 20 + n
    blen = struct.unpack('<I', d[o:o + 4])[0]
    return j, d[o + 8:o + 8 + blen]

def main(src, dst):
    j, bin_ = read(src)
    j.pop('animations', None)
    used_acc = set()
    for m in j.get('meshes', []):
        for p in m['primitives']:
            used_acc.update(p['attributes'].values())
            if 'indices' in p: used_acc.add(p['indices'])
            for t in p.get('targets', []): used_acc.update(t.values())
    for s in j.get('skins', []):
        if 'inverseBindMatrices' in s: used_acc.add(s['inverseBindMatrices'])
    used_bv = {j['accessors'][a]['bufferView'] for a in used_acc if 'bufferView' in j['accessors'][a]}
    used_bv |= {im['bufferView'] for im in j.get('images', []) if 'bufferView' in im}
    acc_map = {a: i for i, a in enumerate(sorted(used_acc))}
    bv_map = {b: i for i, b in enumerate(sorted(used_bv))}
    out = bytearray(); views = []
    for b in sorted(used_bv):
        v = dict(j['bufferViews'][b])
        while len(out) % 4: out.append(0)
        start = v.get('byteOffset', 0)
        chunk = bin_[start:start + v['byteLength']]
        v['byteOffset'] = len(out); v['buffer'] = 0
        out += chunk; views.append(v)
    accs = []
    for a in sorted(used_acc):
        x = dict(j['accessors'][a])
        if 'bufferView' in x: x['bufferView'] = bv_map[x['bufferView']]
        accs.append(x)
    for m in j.get('meshes', []):
        for p in m['primitives']:
            p['attributes'] = {k: acc_map[v] for k, v in p['attributes'].items()}
            if 'indices' in p: p['indices'] = acc_map[p['indices']]
            for t in p.get('targets', []):
                for k in t: t[k] = acc_map[t[k]]
    for s in j.get('skins', []):
        if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = acc_map[s['inverseBindMatrices']]
    for im in j.get('images', []):
        if 'bufferView' in im: im['bufferView'] = bv_map[im['bufferView']]
    j['accessors'] = accs; j['bufferViews'] = views
    while len(out) % 4: out.append(0)
    j['buffers'] = [{'byteLength': len(out)}]
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total))
        f.write(struct.pack('<I', len(js)) + b'JSON' + js)
        f.write(struct.pack('<I', len(out)) + b'BIN\x00' + bytes(out))
    print(f'{dst}: {total} bytes (was {len(open(src, "rb").read())})')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
