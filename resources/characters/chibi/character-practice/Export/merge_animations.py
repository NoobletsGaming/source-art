#!/usr/bin/env python3
"""Append original animation buffer payloads to a static candidate GLB."""
import copy
import json
import struct
import sys
from pathlib import Path

MAGIC = 0x46546C67
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942

def read_glb(path):
    data = Path(path).read_bytes()
    magic, version, total = struct.unpack_from('<III', data, 0)
    if magic != MAGIC or version != 2 or total != len(data):
        raise ValueError(f'Invalid GLB header in {path}')
    offset = 12
    doc, bins = None, []
    while offset < len(data):
        length, kind = struct.unpack_from('<II', data, offset)
        offset += 8
        chunk = data[offset:offset + length]
        offset += length
        if len(chunk) != length:
            raise ValueError(f'Truncated chunk in {path}')
        if kind == JSON_CHUNK:
            if doc is not None:
                raise ValueError('Multiple JSON chunks')
            doc = json.loads(chunk.decode('utf8').rstrip(' \t\r\n\0'))
        elif kind == BIN_CHUNK:
            bins.append(chunk)
    if doc is None:
        raise ValueError(f'No JSON chunk in {path}')
    if len(bins) != 1:
        raise ValueError(f'Expected exactly one BIN chunk in {path}, found {len(bins)}')
    return doc, bins[0]

def write_glb(path, doc, binary):
    doc = copy.deepcopy(doc)
    doc['buffers'][0]['byteLength'] = len(binary)
    json_bytes = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode('utf8')
    json_bytes += b' ' * ((-len(json_bytes)) % 4)
    bin_bytes = binary + b'\0' * ((-len(binary)) % 4)
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', MAGIC, 2, total))
        f.write(struct.pack('<II', len(json_bytes), JSON_CHUNK))
        f.write(json_bytes)
        f.write(struct.pack('<II', len(bin_bytes), BIN_CHUNK))
        f.write(bin_bytes)

def node_map(doc, label):
    result = {}
    for i, n in enumerate(doc.get('nodes', [])):
        name = n.get('name')
        if name is not None:
            if name in result:
                raise ValueError(f'{label} has duplicate node name {name!r}')
            result[name] = i
    return result

def merge(source_path, candidate_path, output_path):
    src, src_bin = read_glb(source_path)
    dst, dst_bin = read_glb(candidate_path)
    if not dst.get('buffers') or len(dst['buffers']) != 1 or dst['buffers'][0].get('uri'):
        raise ValueError('Candidate must have one embedded GLB buffer')
    if len(dst.get('animations', [])):
        raise ValueError('Candidate must be a static GLB with no animations')
    src_nodes = node_map(src, 'Source')
    dst_nodes = node_map(dst, 'Candidate')
    if len(dst.get('skins', [])) != 1:
        raise ValueError(f'Candidate must have one skin, got {len(dst.get("skins", []))}')
    if len(src.get('skins', [])) != 1:
        raise ValueError(f'Source must have one skin, got {len(src.get("skins", []))}')
    source_joint_names = {
        src['nodes'][i].get('name') for i in src['skins'][0].get('joints', [])
    }
    candidate_joint_names = {
        dst['nodes'][i].get('name') for i in dst['skins'][0].get('joints', [])
    }
    if len(candidate_joint_names) != 64:
        raise ValueError(f'Candidate skin must have 64 named joints, got {len(candidate_joint_names)}')
    missing_joints = source_joint_names - candidate_joint_names
    added_joints = candidate_joint_names - source_joint_names
    if missing_joints or added_joints != {'belly'}:
        raise ValueError(f'Candidate joint set mismatch: missing={sorted(missing_joints)} added={sorted(added_joints)}')

    # Append only source bufferViews reached by original animation samplers.
    view_map = {}
    accessor_map = {}
    binary = bytearray(dst_bin)

    def copy_view(source_view_index):
        if source_view_index in view_map:
            return view_map[source_view_index]
        source_view = src['bufferViews'][source_view_index]
        if source_view.get('buffer', 0) != 0:
            raise ValueError('Source animation view references a nonzero buffer')
        offset = source_view.get('byteOffset', 0)
        length = source_view['byteLength']
        payload = src_bin[offset:offset + length]
        if len(payload) != length:
            raise ValueError(f'Truncated source bufferView {source_view_index}')
        binary.extend(b'\0' * ((-len(binary)) % 4))
        dest_index = len(dst['bufferViews'])
        view = copy.deepcopy(source_view)
        view['buffer'] = 0
        view['byteOffset'] = len(binary)
        dst['bufferViews'].append(view)
        binary.extend(payload)
        view_map[source_view_index] = dest_index
        return dest_index

    def copy_accessor(source_accessor_index):
        if source_accessor_index in accessor_map:
            return accessor_map[source_accessor_index]
        source_accessor = copy.deepcopy(src['accessors'][source_accessor_index])
        if 'bufferView' in source_accessor:
            source_accessor['bufferView'] = copy_view(source_accessor['bufferView'])
        if 'sparse' in source_accessor:
            sparse = source_accessor['sparse']
            for key in ('indices', 'values'):
                if 'bufferView' in sparse[key]:
                    sparse[key]['bufferView'] = copy_view(sparse[key]['bufferView'])
        dest_index = len(dst['accessors'])
        dst['accessors'].append(source_accessor)
        accessor_map[source_accessor_index] = dest_index
        return dest_index

    new_animations = []
    target_names = set()
    for animation in src['animations']:
        out = copy.deepcopy(animation)
        for sampler in out.get('samplers', []):
            old_in, old_out = sampler['input'], sampler['output']
            sampler['input'] = copy_accessor(old_in)
            sampler['output'] = copy_accessor(old_out)
        for channel in out.get('channels', []):
            target = channel['target']
            source_node_index = target['node']
            name = src['nodes'][source_node_index].get('name')
            if name is None or name not in dst_nodes:
                raise ValueError(f'Candidate has no target node named {name!r}')
            if name not in candidate_joint_names:
                raise ValueError(f'Candidate target node {name!r} is not a skin joint')
            target_names.add(name)
            target['node'] = dst_nodes[name]
        new_animations.append(out)

    dst['animations'] = new_animations
    write_glb(output_path, dst, bytes(binary))

    # Reopen and enforce structural and byte-payload preservation.
    merged, merged_bin = read_glb(output_path)
    if len(merged['animations']) != 36 or len(src['animations']) != 36:
        raise AssertionError('Expected exactly the 36 original animations')
    if [a.get('name') for a in merged['animations']] != [a.get('name') for a in src['animations']]:
        raise AssertionError('Animation names or order changed')
    expected_targets = {
        src['nodes'][c['target']['node']].get('name')
        for a in src['animations'] for c in a['channels']
    }
    if len(expected_targets) != 35:
        raise AssertionError(f'Expected 35 animated bones, got {len(expected_targets)}')
    for old_animation, new_animation in zip(src['animations'], merged['animations']):
        if len(old_animation['samplers']) != 105 or len(old_animation['channels']) != 105:
            raise AssertionError(f'{old_animation.get("name")} did not have the expected 105 tracks')
        if len(old_animation['samplers']) != len(new_animation['samplers']) or len(old_animation['channels']) != len(new_animation['channels']):
            raise AssertionError(f'{old_animation.get("name")} sampler/channel counts changed')
        for old_sampler, new_sampler in zip(old_animation['samplers'], new_animation['samplers']):
            for key, old_index in (('input', old_sampler['input']), ('output', old_sampler['output'])):
                if new_sampler.get(key) != accessor_map[old_index]:
                    raise AssertionError(f'{old_animation.get("name")} sampler {key} remap mismatch')
            for key in old_sampler:
                if key not in ('input', 'output') and old_sampler.get(key) != new_sampler.get(key):
                    raise AssertionError(f'{old_animation.get("name")} sampler metadata changed at {key}')
        for old_channel, new_channel in zip(old_animation['channels'], new_animation['channels']):
            if old_channel['sampler'] != new_channel['sampler']:
                raise AssertionError(f'{old_animation.get("name")} channel sampler mapping changed')
            if old_channel['target']['path'] != new_channel['target']['path']:
                raise AssertionError(f'{old_animation.get("name")} channel path changed')
            old_name = src['nodes'][old_channel['target']['node']].get('name')
            new_name = merged['nodes'][new_channel['target']['node']].get('name')
            if old_name != new_name:
                raise AssertionError(f'{old_animation.get("name")} target remap {old_name!r} -> {new_name!r}')
    for old_index, new_index in accessor_map.items():
        old = src['accessors'][old_index]
        new = merged['accessors'][new_index]
        for key in ('componentType', 'count', 'type', 'normalized', 'min', 'max'):
            if old.get(key) != new.get(key):
                raise AssertionError(f'Accessor {old_index} metadata mismatch at {key}')
        if 'bufferView' in old:
            ov = src['bufferViews'][old['bufferView']]
            nv = merged['bufferViews'][new['bufferView']]
            old_off, new_off = ov.get('byteOffset', 0), nv.get('byteOffset', 0)
            old_bytes = src_bin[old_off:old_off + ov['byteLength']]
            new_bytes = merged_bin[new_off:new_off + nv['byteLength']]
            if old_bytes != new_bytes:
                raise AssertionError(f'Accessor {old_index} bufferView bytes differ')
    for animation in merged['animations']:
        for sampler in animation['samplers']:
            for key in ('input', 'output'):
                if sampler[key] not in accessor_map.values():
                    raise AssertionError(f'Animation references non-copied {key} accessor')
        for channel in animation['channels']:
            name = merged['nodes'][channel['target']['node']].get('name')
            if name not in target_names:
                raise AssertionError(f'Unexpected remapped target {name!r}')

    print(f'Wrote {output_path}')
    print(f'Animations: {len(new_animations)}; channels: {sum(len(a["channels"]) for a in new_animations)}; samplers: {sum(len(a["samplers"]) for a in new_animations)}')
    print(f'Copied {len(accessor_map)} accessors and {len(view_map)} bufferViews; source animation bytes preserved exactly')
    print(f'Animation target nodes: {len(target_names)}')

if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit('usage: merge_animations.py BASELINE.glb STATIC_CANDIDATE.glb OUTPUT.glb')
    merge(*sys.argv[1:])
