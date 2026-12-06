export function mountSpotlight({ dialog, trigger, folders, files, href, beforeOpen, isHidden = () => false }) {
  const input = dialog.querySelector('input');
  const status = dialog.querySelector('[role="status"]');
  const list = dialog.querySelector('ul');
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const entries = [...folders.values(), ...files.values()].filter(item => item.path && !isHidden(item));
  let opener;

  function update() {
    const query = input.value.trim().toLowerCase();
    list.replaceChildren();
    if (!query) {
      status.textContent = 'Type a name, path or asset ID.';
      return;
    }

    const matches = entries.filter(item =>
      [item.path, item.name, item.id].some(value => String(value ?? '').toLowerCase().includes(query))
    );
    matches.sort((first, second) => {
      const firstPrefix = first.name.toLowerCase().startsWith(query);
      const secondPrefix = second.name.toLowerCase().startsWith(query);
      return Number(secondPrefix) - Number(firstPrefix) || first.path.localeCompare(second.path, undefined, { numeric: true });
    });

    for (const item of matches.slice(0, 40)) {
      const row = document.createElement('li');
      const result = document.createElement('a');
      result.href = href(item.path);
      result.append(document.createTextNode(item.name));
      const path = document.createElement('small');
      path.textContent = item.path;
      result.append(path);
      row.append(result);
      list.append(row);
    }

    status.textContent = matches.length > 40
      ? 'Showing 40 of ' + matches.length + ' matches. Refine your search.'
      : matches.length
        ? matches.length + (matches.length === 1 ? ' match' : ' matches')
        : 'No matches. Try a shorter name or path.';
  }

  function open() {
    if (dialog.open) return;
    beforeOpen?.();
    opener = document.activeElement === document.body ? trigger : document.activeElement;
    input.value = '';
    update();
    dialog.showModal();
    input.focus();
  }

  trigger.addEventListener('click', open, options);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.repeat || event.key !== '/' ||
        event.ctrlKey || event.metaKey || event.altKey || dialog.open ||
        document.querySelector('dialog[open]')) return;
    if (event.composedPath().some(node => node instanceof HTMLElement &&
        (node.isContentEditable || node.matches('input, textarea, select, [role="textbox"]')))) return;
    event.preventDefault();
    open();
  }, options);
  input.addEventListener('input', update, options);
  dialog.addEventListener('keydown', event => {
    if (event.isComposing || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const links = [...list.querySelectorAll('a')];
    if (!links.length) return;
    const activeIndex = links.indexOf(document.activeElement);
    if (document.activeElement !== input && activeIndex < 0) return;

    event.preventDefault();
    if (document.activeElement === input) {
      (event.key === 'ArrowDown' ? links[0] : links.at(-1)).focus();
    } else if (event.key === 'ArrowDown') {
      if (activeIndex < links.length - 1) links[activeIndex + 1].focus();
    } else if (activeIndex === 0) {
      input.focus();
    } else {
      links[activeIndex - 1].focus();
    }
  }, options);
  dialog.addEventListener('keydown', event => {
    if (event.isComposing || event.key !== 'Enter' || document.activeElement !== input) return;
    const first = list.querySelector('a');
    if (!first) return;
    event.preventDefault();
    first.click();
  }, options);
  list.addEventListener('click', event => {
    if (event.target.closest('a')) dialog.close();
  }, options);
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close(), options);
  dialog.addEventListener('close', () => {
    (opener?.isConnected && opener !== document.body ? opener : trigger).focus();
  }, options);

  return () => {
    if (dialog.open) dialog.close();
    controller.abort();
  };
}
