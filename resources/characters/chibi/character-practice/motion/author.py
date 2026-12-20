import bpy, json, os, struct
from mathutils import Quaternion as Q, Vector as V, Matrix
from math import sin, cos, pi, sqrt, radians as rad
out=os.path.dirname(os.path.abspath(__file__)) + os.sep
path=os.path.abspath('assets/characters/chibi_runner.glb')
with open(path,'rb') as f:
 f.seek(12); n=struct.unpack('<I',f.read(4))[0]; f.read(4); data=json.loads(f.read(n))['nodes']
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
def pitch(deg): return Q(X,rad(deg))
def yaw(deg): return Q(Y,rad(deg))
def roll(deg): return Q(Z,rad(deg))
P={};R={};parent={}
def visit(i,p):
 node=data[i]; name=node['name']; q=node.get('rotation',[0,0,0,1])
 P[name]=P.get(p,V())+R.get(p,Q())@V(node.get('translation',[0,0,0]))
 R[name]=R.get(p,Q())@Q((q[3],*q[:3]));parent[name]=p
 for child in node.get('children',[]): visit(child,name)
visit(next(i for i,node in enumerate(data) if node['name']=='root'),None)
def solve(t,dx,dz,kind,leg):
 run=kind in ('Run','Walk','Jog')
 walk=kind=='Walk'
 jog=kind=='Jog'
 a=2*pi*t; wave=cos(a); pulse=sin(pi*(t+.12*sin(pi*t) if kind=='Brake' else t-.12*sin(pi*t) if kind=='Push' else t))**2
 load=1 if run else pulse
 sway=.012*wave if run else leg*.022*pulse
 lift=.056*sin(a)**2 if run else 0
 h=.269+lift if run else .30-(.055 if kind=='Plant' else .043)*pulse
 if walk:
  h=.301-.033*sin(a)**2
  sway=.021*wave
  load=.38
 if jog:
  h=.275+.039*sin(a)**2
  sway=.015*wave
  load=.75
 H=V((sway,h,0))
 twist=wave if run else leg*pulse
 lean=5*dz if run else {'Brake':-7,'Push':11,'Plant':-10}[kind]*pulse
 if walk:
  twist=-.56*sin(a)
  lean*=.45
 D={'root' :Q(),'pelvis':yaw(-5*twist*dz)@roll(-2*twist)}
 D['spine_01']=roll(-4*dx*load)@pitch(lean*.62)@yaw(3*twist)
 D['spine_02']=roll(-6*dx*load)@pitch(lean)@yaw(9*twist)
 if kind=='Plant':
  D['spine_02']=roll(-leg*9*pulse)@pitch(lean)@yaw(leg*26*pulse)
  D['spine_01']=roll(-leg*6*pulse)@pitch(lean*.55)@yaw(leg*12*pulse)
  D['pelvis']=yaw(-leg*11*pulse)
 D['neck_01']=roll(-3*dx*load)@pitch(.55*lean)@yaw(4*twist)
 D['head']=roll(-2*dx*load)@pitch(.32*lean+load*cos(2*a-.4))@yaw(1.5*twist)
 for side,s in [('l',1),('r',-1)]:
  thigh,calf,foot,upper,lower,clav,hand=[b+'_'+side for b in ['thigh','calf','foot','upperarm','lowerarm','clavicle','hand']]
  hip=H+D['pelvis']@(P[thigh]-P['pelvis'])
  if run:
   u=(t+(0 if s==1 else .5))%1
   v=2*pi*u
   # Fast ground sweep, slower tucked recovery. Keep moving feet apart in side travel.
   sweep=-.128*sin(v)-.061*sin(2*v)-.018*sin(3*v)
   rise=.088*sin(pi*u)**2+.037*max(0,sin(v))**2
   x=s*(.092+.035*abs(dx))+dx*sweep
   if x*s<.049:x=s*(.049+(x*s-.049)*.16)
   z=-.005+dz*sweep+.05*abs(dx)*sin(v)**3
   ankle=V((x,.094+rise,z))
   toe=18*max(0,sin(v))**2+6*sin(pi*u)**2
   arm=s*(.85*wave-.55*sin(a))*dz+.65*s*wave*abs(dx)
   if walk or jog:
    if walk:
     sweep=-.148*sin(v)-.044*sin(2*v)
     rise=.063*min(1, max(0, (.915-cos(v))/.95))**1.3
     toe=21*max(0,sin(v)*(1 if dz>=0 else -1))**4-9*max(0,-sin(v)*(1 if dz>=0 else -1))**4
     rise+=max(.00042*toe,-.00075*toe)
     arm=-.51*sin(v-.18)*dz+.22*cos(v)*abs(dx)
    else:
     sweep=-.119*sin(v)-.055*sin(2*v)-.012*sin(3*v)
     rise=.086*sin(pi*u)**2+.066*sin(v)**2*(.6+.4*cos(v))
     toe=11*max(0,sin(v))**2+4*sin(pi*u)**2
     arm=.47*s*wave
    x=s*(.092+.045*abs(dx))+dx*sweep
    if x*s<.054:x=s*(.054+(x*s-.054)*.1)
    z=-.005+dz*sweep+.04*abs(dx)*sin(v)**3
    ankle=V((x,.094+rise,z))
  else:
   support=s==leg
   anchor={'Push':-.075,'Brake':.104,'Plant':.112}[kind]
   ankle=V((s*(.092+.028*pulse),.094+(0 if support else .045*pulse),-.005+pulse*anchor*(1 if support else -.74)))
   toe=0 if support else 15*pulse
   arm=leg*s*pulse*(1 if kind!='Push' else -1)
  vec=ankle-hip
  length1=(P[calf]-P[thigh]).length;length2=(P[foot]-P[calf]).length
  length=min(vec.length,length1+length2-.0004);d=vec.normalized()
  pole=Z+s*.20*X
  f=(length1**2-length2**2+length**2)/(2*length)
  knee=hip+d*f+(pole-d*d.dot(pole)).normalized()*sqrt(max(0,length1**2-f*f))
  D[thigh]=(P[calf]-P[thigh]).rotation_difference(knee-hip)
  D[calf]=(P[foot]-P[calf]).rotation_difference(hip+length*d-knee)
  D[foot]=yaw(s*5*load+dx*9*load)@pitch(toe)
  D[clav]=D['spine_02']
  spread=19*pulse if kind=="Plant" else 0
  D[upper]=D[clav]@pitch(38*arm+9*load)@roll(s*(-12+9*load+abs(dx)*7+spread))
  D[lower]=D[upper]@pitch(-42*load-8)
  D[hand]=D[lower]
 result={'pos':list(H)}
 for b,q in D.items():
  if b=='root':continue
  local=(D[parent[b]]@R[parent[b]]).inverted()@q@R[b]
  result[b]=[local.x,local.y,local.z,local.w]
 return result
clips={}
for key,x,z in [('Back',0,-1),('Left',1,0),('Right',-1,0),('FL',1,1),('FR',-1,1),('BL',1,-1),('BR',-1,-1)]:
 l=sqrt(x*x+z*z)
 clips['Run_'+key]=[solve(i/32,x/l,z/l,'Run',1) for i in range(33)]
for key,x,z in [('Fwd',0,1),('Back',0,-1),('Left',1,0),('Right',-1,0),('FL',1,1),('FR',-1,1),('BL',1,-1),('BR',-1,-1)]:
 l=sqrt(x*x+z*z)
 clips['Walk_'+key]=[solve(i/52,x/l,z/l,'Walk',1) for i in range(53)]
 if not z:clips['Jog_'+key]=[solve(i/40,x/l,z/l,'Jog',1) for i in range(41)]
for kind in ['Brake' ,'Push','Plant']:
 for side,s in [('L',1),('R',-1)]:clips[kind+'_'+side]=[solve(i/16,0,1,kind,s) for i in range(17)]
json.dump(clips,open(out+'clips.json','w'))
# A working copy with editable actions on the runtime rig, preserving its exact proportions.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
print('Rig',rig.name,rig.matrix_world,rig.data.bones['pelvis'].head_local)
rig.animation_data_clear()
for a in list(bpy.data.actions):bpy.data.actions.remove(a)
rig.animation_data_create()
bpy.context.scene.render.fps=80
bpy.context.scene.frame_start=0
bpy.context.scene.frame_end=52
conversion=pitch(90)
for key,frames in clips.items():
 action=bpy.data.actions.new(key);action.use_fake_user=True
 rig.animation_data.action=action
 prev={}
 for frame,poses in enumerate(frames):
  for b,v in poses.items():
   bone=rig.pose.bones['pelvis' if b=='pos' else b]
   rest=rig.matrix_world.to_quaternion()@bone.bone.matrix_local.to_quaternion()
   if b=='pos':
    bone.location=rest.inverted()@conversion@(V(v)-P['pelvis'])
    bone.keyframe_insert(data_path='location',frame=frame)
   else:
    q=Q((v[3],*v[:3]))
    axis=rest.inverted()@conversion@R[parent[b]]
    delta=axis@q@R[b].inverted()@R[parent[b]]@axis.inverted()
    if b in prev and prev[b].dot(delta)<0:delta.negate()
    prev[b]=delta
    bone.rotation_mode='QUATERNION'
    bone.rotation_quaternion=delta
    bone.keyframe_insert(data_path='rotation_quaternion',frame=frame)
 rig.animation_data.action=None
rig.animation_data.action=bpy.data.actions['Walk_Fwd']
bpy.context.scene.frame_set(0)
bpy.ops.wm.save_as_mainfile(filepath=out+'Practice.blend',compress=True)
