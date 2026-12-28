#!/usr/bin/env python3
import json, math, struct, sys
from collections import Counter, defaultdict
from pathlib import Path

def read_glb(path):
    data=Path(path).read_bytes(); magic, ver, total=struct.unpack_from('<III',data)
    if magic!=0x46546c67 or ver!=2 or total!=len(data): raise ValueError(f'bad GLB {path}')
    pos=12; doc=None; binary=None
    while pos<len(data):
        n,t=struct.unpack_from('<II',data,pos);pos+=8;chunk=data[pos:pos+n];pos+=n
        if t==0x4e4f534a: doc=json.loads(chunk.rstrip(b' \t\r\n\0'))
        elif t==0x004e4942: binary=chunk
    return doc,binary

def accessor_values(doc,binary,index):
    ac=doc['accessors'][index]; view=doc['bufferViews'][ac['bufferView']]
    component=ac['componentType']; count=ac['count']; typ=ac['type']
    widths={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT2':4,'MAT3':9,'MAT4':16}
    fmts={5120:('b',1),5121:('B',1),5122:('h',2),5123:('H',2),5125:('I',4),5126:('f',4)}
    fmt,size=fmts[component]; width=widths[typ]; stride=view.get('byteStride',width*size)
    start=view.get('byteOffset',0)+ac.get('byteOffset',0)
    rows=[]
    for i in range(count):
        vals=struct.unpack_from('<'+fmt*width,binary,start+i*stride)
        rows.append(vals)
    return rows

def name_map(doc):
    d=defaultdict(list)
    for i,n in enumerate(doc['nodes']):
        if n.get('name'):d[n['name']].append(i)
    return d

def matmul(a,b):
    return [sum(a[k*4+r]*b[c*4+k] for k in range(4)) for c in range(4) for r in range(4)]

def local_matrix(n):
    if 'matrix' in n:return list(n['matrix'])
    t=n.get('translation',[0,0,0]); x,y,z,w=n.get('rotation',[0,0,0,1]); sx,sy,sz=n.get('scale',[1,1,1])
    # column-major matrix for T * R * S
    return [
      (1-2*y*y-2*z*z)*sx, (2*x*y+2*z*w)*sx, (2*x*z-2*y*w)*sx, 0,
      (2*x*y-2*z*w)*sy, (1-2*x*x-2*z*z)*sy, (2*y*z+2*x*w)*sy, 0,
      (2*x*z+2*y*w)*sz, (2*y*z-2*x*w)*sz, (1-2*x*x-2*y*y)*sz, 0,
      t[0],t[1],t[2],1]

def transforms(doc):
    parents={}
    for i,n in enumerate(doc['nodes']):
        for ch in n.get('children',[]):
            if ch in parents: raise ValueError(f'node {ch} has multiple parents')
            parents[ch]=i
    worlds={}
    def world(i,active=()):
        if i in worlds:return worlds[i]
        if i in active:raise ValueError('node cycle')
        local=local_matrix(doc['nodes'][i]); p=parents.get(i)
        worlds[i]=matmul(world(p,active+(i,)),local) if p is not None else local
        return worlds[i]
    for i in range(len(doc['nodes'])):world(i)
    return parents,worlds

def joint_names(doc):
    if len(doc.get('skins',[]))!=1:return set()
    return {doc['nodes'][i].get('name') for i in doc['skins'][0]['joints']}

def parent_name(doc, parents, i):
    p=parents.get(i)
    return doc['nodes'][p].get('name') if p is not None else None

def report(a_path,b_path):
    a,abin=read_glb(a_path); b,bbin=read_glb(b_path)
    am,bm=name_map(a),name_map(b)
    if any(len(v)!=1 for v in am.values()): print('SOURCE_DUPLICATE_NODE_NAMES', {k:v for k,v in am.items() if len(v)>1})
    if any(len(v)!=1 for v in bm.values()): print('CANDIDATE_DUPLICATE_NODE_NAMES', {k:v for k,v in bm.items() if len(v)>1})
    ap,aw=transforms(a); bp,bw=transforms(b)
    aj,bj=joint_names(a),joint_names(b)
    print(f'skins: source joints={len(aj)} candidate joints={len(bj)} missing={sorted(aj-bj)} extra={sorted(bj-aj)}')
    changed_parents=[]
    for name in sorted(aj & bj):
        ai,bi=am[name][0],bm[name][0]
        pa,pb=parent_name(a,ap,ai),parent_name(b,bp,bi)
        if pa!=pb:changed_parents.append((name,pa,pb))
    print('parent changes:',changed_parents or 'none')
    if a.get('skins') and b.get('skins'):
        ask,bsk=a['skins'][0],b['skins'][0]
        if 'inverseBindMatrices' in ask and 'inverseBindMatrices' in bsk:
            abind=accessor_values(a,abin,ask['inverseBindMatrices'])
            bbind=accessor_values(b,bbin,bsk['inverseBindMatrices'])
            ajorder=[a['nodes'][i].get('name') for i in ask['joints']]
            bjorder=[b['nodes'][i].get('name') for i in bsk['joints']]
            ai_by_name={n:i for i,n in enumerate(ajorder)}
            bi_by_name={n:i for i,n in enumerate(bjorder)}
            bind_deltas=[]
            for name in sorted(set(ai_by_name)&set(bi_by_name)):
                x=abind[ai_by_name[name]]; y=bbind[bi_by_name[name]]
                delta=max(abs(q-r) for q,r in zip(x,y))
                if delta>1e-5:bind_deltas.append((name,delta))
            print('inverse bind matrix deltas >1e-5:',bind_deltas or 'none')
        else:
            print('inverse bind matrix comparison unavailable')
    anim_targets={a['nodes'][c['target']['node']].get('name') for an in a.get('animations',[]) for c in an.get('channels',[])}
    deltas=[]
    local_deltas=[]
    for name in sorted(aj & bj):
        ai,bi=am[name][0],bm[name][0]
        dm=max(abs(x-y) for x,y in zip(aw[ai],bw[bi]))
        dl=max(abs(x-y) for x,y in zip(local_matrix(a['nodes'][ai]),local_matrix(b['nodes'][bi])))
        if dm>1e-5:deltas.append((name,dm))
        if dl>1e-5:local_deltas.append((name,dl))
    print('world rest matrix deltas >1e-5:',deltas or 'none')
    print('local rest matrix deltas >1e-5:',local_deltas or 'none')
    target_deltas=[]
    for name in sorted(anim_targets):
        if len(am.get(name,[]))!=1 or len(bm.get(name,[]))!=1:
            target_deltas.append((name,'missing-or-duplicate'));continue
        ai,bi=am[name][0],bm[name][0]
        d=max(abs(x-y) for x,y in zip(aw[ai],bw[bi]))
        if d>1e-5:target_deltas.append((name,d))
    print(f'animation target nodes: {len(anim_targets)}; world rest changes:',target_deltas or 'none')
    print('source animations:',len(a.get('animations',[])),'candidate animations:',len(b.get('animations',[])))
    if a.get('animations'):
        print('source clip channel/sampler counts:',Counter((len(x['channels']),len(x['samplers'])) for x in a['animations']))
    if b.get('animations'):
        print('candidate clip channel/sampler counts:',Counter((len(x['channels']),len(x['samplers'])) for x in b['animations']))

if __name__=='__main__':report(*sys.argv[1:])
