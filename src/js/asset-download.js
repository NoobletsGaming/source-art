export function createAssetDownload(url, filename, label, className) {
  const link = document.createElement('a');
  link.className = className;
  link.href = url;
  link.download = filename;
  link.textContent = label;

  const extension = filename.split('.').at(-1).toLowerCase();
  if (extension === 'blend') {
    const logo = document.createElement('img');
    logo.className = 'asset-download__blender';
    logo.src = import.meta.env.BASE_URL + 'format-icons/blender.svg';
    logo.alt = '';
    link.classList.add('asset-download');
    link.prepend(logo);
  } else if (extension === 'fbx') {
    const mark = document.createElement('span');
    mark.className = 'asset-download__fbx';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = 'FBX';
    link.classList.add('asset-download');
    link.prepend(mark);
  }
  return link;
}
