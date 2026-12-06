# Asset browser metadata

A collection can include an optional `metainfo.yaml` or `metainfo.yml` in its
folder. The browser reads it for display settings and omits it from listings,
search, and the published download files.

```yaml
title: Woodland
icon: trees
cover_image: root/ValleyRoot_Preview.png
heading_image: illustrations/sprig.png
entries:
  clover_bank:
    title: Clover Bank
  export-layout.json:
    title: Export Layout
```

`title` labels the collection; `icon` chooses a browser icon. `cover_image`
selects the image shown on this folder's card in its parent, while
`heading_image` optionally decorates the folder heading. Image paths are
relative to the metadata file and must name an image inside the collection.
A cover can reference a descendant, so the artwork stays with its asset.

`entries` uses exact immediate child names and can supply a `title` for a
file or folder. A child folder's own title takes precedence over its parent's
entry; a file's explicit entry title takes precedence over an asset-record
name. Filenames and URLs do not change. Missing metadata falls back to existing
names and icons. Folders without a valid cover use their icon on the shared
folder cover.

Available icons: `folder`, `trees`, `audio`, `characters`, `concepts`,
`environment`, `gear`, `items`, `flower`, `leaf`, and `mountain`. Invalid
metadata is reported in the Vite console and the browser uses its fallbacks.

## Structured assets

An existing `.asset.json` record can opt into **Asset contents** with a
`contents` object. Its existing `models` mapping supplies the **Models** group.
Add relative file paths to `contents.textures` and `contents.sources` to list
textures and editable masters. The inspector lists files found in the library
inventory. A source file can belong to more than one asset.

For a dedicated asset folder, set `contents.folder` to its path relative to the
record. Use `"."` when the record is inside the folder itself. Opening the folder
previews the first available model from `models`. The Bellflower Arch opens from
its existing FBX link and lists the shared Forest Kit master as its source.
