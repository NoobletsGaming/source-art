export function isWavFile(child) {
  return child.filename?.toLowerCase().endsWith('.wav') ?? false;
}

export function countValidChildren(folder, isValidChild = child => 'filename' in child) {
  let count = 0;
  for (const file of folder.files) {
    if (isValidChild(file)) count++;
  }
  for (const child of folder.folders) {
    if (isValidChild(child)) count++;
    count += countValidChildren(child, isValidChild);
  }
  return count;
}
