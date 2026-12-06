export function createAssetDownload(url, filename, label, className, { iconOnly = false } = {}) {
  const link = document.createElement('a');
  link.className = className;
  link.href = url;
  link.download = filename;
  if (iconOnly) link.setAttribute('aria-label', label);
  else link.textContent = label;

  const extension = filename.split('.').at(-1).toLowerCase();
  if (extension === 'blend') {
    const logo = document.createElement('img');
    logo.className = 'asset-download__blender';
    logo.src = import.meta.env.BASE_URL + 'format-icons/blender.svg';
    logo.alt = '';
    link.classList.add('asset-download');
    link.prepend(logo);
  } else if (extension === 'fbx' || iconOnly) {
    const mark = document.createElement('span');
    mark.className = 'asset-download__format';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = extension.toUpperCase();
    link.classList.add('asset-download');
    link.prepend(mark);
  }
  return link;
}
