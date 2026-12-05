# Working on Chibi source art

Edit the master and its supporting files in the matching asset family. Keep Blender links relative to the art checkout and reopen moved masters before handing them off.

Keep stable asset IDs across renames and folder moves. Record the current source files and display name on each asset record. Catalog original artwork as Chibi artwork and track game placement separately.

Keep Godot import scripts, integration exporters, runtime assets, Scene Builder entries, and level placements in the game checkout. Run the Woodland exporter from the game checkout with the art checkout as its source root and a disposable output directory. Test approved outputs in a game copy before replacing shipped files. Preserve Godot resource paths and UID sidecars for existing assets.

Record the source-art commit and the game changes together when handing off a tested export. Keep local test outputs outside the source tree.

For character work, keep the editable assets in the art checkout and use the runner, Pip, gear, and wardrobe tools in the game checkout. Send all new exports to a disposable output folder before testing them in Godot. When a replacement runner or wardrobe GLB changes a mesh used by the face transition library, regenerate the expression bake in the game copy and test face transitions before replacing the approved runtime files.

