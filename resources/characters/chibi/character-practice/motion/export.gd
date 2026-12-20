extends SceneTree
const DIR="res://assets/characters/animations/practice/"
func _initialize():
	var clips=JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir().path_join("clips.json")))
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(DIR))
	for key in clips:
		# Optional filter, e.g. if key != "Walk_Fwd":continue
		var frames=clips[key]
		var animation=Animation.new()
		animation.resource_name=key
		animation.length=(frames.size()-1)/80.0
		if key.get_slice("_",0) in ["Run","Walk","Jog"]:animation.loop_mode=Animation.LOOP_LINEAR
		for bone in frames[0]:
			var pos=bone=="pos"
			var track=animation.add_track(Animation.TYPE_POSITION_3D if pos else Animation.TYPE_ROTATION_3D)
			animation.track_set_path(track,NodePath("Armature/Skeleton3D:"+("pelvis" if pos else bone)))
			for i in frames.size():
				var v=frames[i][bone]
				if pos:animation.position_track_insert_key(track,i/80.0,Vector3(v[0],v[1],v[2]))
				else:animation.rotation_track_insert_key(track,i/80.0,Quaternion(v[0],v[1],v[2],v[3]).normalized())
		assert(ResourceSaver.save(animation,DIR+key+".res",ResourceSaver.FLAG_COMPRESS)==OK)
		print("SAVED ",key)
	quit()
