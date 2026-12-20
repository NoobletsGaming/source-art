"""Rebuild clips.json after edits in Practice.blend. Invoke in Blender with the practice rig open."""
import bpy, json, os, struct
from mathutils import Vector as V,Quaternion as Q
from math import radians as rad
rig=bpy.data.objects['Armature']
scene=bpy.context.scene
scene.render.fps=80
out=os.path.dirname(bpy.data.filepath)+'/'
path=os.path.abspath('assets/characters/chibi_runner.glb')
with open(path,'rb') as f:
 f.seek(12); n=struct.unpack('<I',f.read(4))[0]; f.read(4); data=json.loads(f.read(n))['nodes']
R={};parent={}
def visit(i,p):
 node=data[i]; name=node['name']; q=node.get('rotation',[0,0,0,1])
 R[name]=R.get(p,Q())@Q((q[3],*q[:3]));parent[name]=p
 for child in node.get('children',[]):visit(child,name)
visit(next(i for i,node in enumerate(data) if node['name']=='root'),None)
conversion=Q((1,0,0),rad(90))
clips={}
names=['pelvis','spine_01','spine_02','neck_01','head']+[b+'_'+s for b in ['thigh','calf','foot','clavicle','upperarm','lowerarm','hand'] for s in 'lr']
for action in bpy.data.actions:
 if action.name.split('_')[0] not in ['Walk','Jog','Run','Brake','Push','Plant']:continue
 rig.animation_data.action=action
 frames=[]
 for frame in range(int(action.frame_range.y)+1):
  scene.frame_set(frame)
  poses={'pos':list(conversion.inverted()@rig.pose.bones['pelvis'].head)}
  for b in names:
   bone=rig.pose.bones[b]
   rest=rig.matrix_world.to_quaternion()@bone.bone.matrix_local.to_quaternion()
   axis=rest.inverted()@conversion@R[parent[b]]
   q=axis.inverted()@bone.rotation_quaternion@axis@R[parent[b]].inverted()@R[b]
   poses[b]=[q.x,q.y,q.z,q.w]
  frames.append(poses)
 clips[action.name]=frames
json.dump(clips,open(out+'edited.json','w'))
