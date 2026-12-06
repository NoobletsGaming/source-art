export function assetURL(path) {
  return import.meta.env.BASE_URL + 'resources/' + path.split('/').map(encodeURIComponent).join('/');
}
