import { createIcon, ListFilter, Smile, Tag } from './icons.js';

export function createTag(label, kind) {
  const tag = document.createElement('span');
  const color = [...label].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 4;
  tag.className = `tag tag--${color}`;
  tag.append(createIcon(kind === 'mood' ? Smile : Tag, 'tag__icon'), document.createTextNode(label));
  return tag;
}

export function createTagFilter({ onChange }) {
  const root = document.createElement('details');
  root.className = 'tag-filter';
  root.hidden = true;
  const trigger = document.createElement('summary');
  trigger.className = 'tag-filter__trigger';
  trigger.setAttribute('aria-label', 'Filter by tags');
  trigger.title = 'Filter by tags';
  trigger.append(createIcon(ListFilter));
  const popup = document.createElement('div');
  popup.className = 'tag-filter__popup';
  const header = document.createElement('div');
  header.className = 'tag-filter__header';
  const title = document.createElement('span');
  title.className = 'tag-filter__title';
  title.textContent = 'Filter by tags';
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'tag-filter__clear';
  clear.textContent = 'Clear all';
  const options = document.createElement('div');
  options.className = 'tag-filter__groups';
  let selected = new Set();
  const notify = () => {
    trigger.classList.toggle('tag-filter__trigger--active', selected.size > 0);
    trigger.setAttribute('aria-label', selected.size ? `Filter by tags, ${selected.size} selected` : 'Filter by tags');
    clear.disabled = selected.size === 0;
    onChange(new Set(selected));
  };
  clear.addEventListener('click', () => {
    selected.clear();
    options.querySelectorAll('input').forEach(input => { input.checked = false; });
    notify();
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && root.open) {
      root.open = false;
      trigger.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!root.contains(event.target)) root.open = false;
  });
  header.append(title, clear);
  popup.append(header, options);
  root.append(trigger, popup);
  return {
    element: root,
    setOptions(labels, { getKind = () => undefined } = {}) {
      selected = new Set();
      root.open = false;
      options.replaceChildren();
      const uniqueLabels = [...new Set(labels)].sort((a, b) => a.localeCompare(b));
      root.hidden = uniqueLabels.length === 0;
      for (const [kind, heading] of [['category', 'Category'], ['mood', 'Mood'], ['other', 'Tags']]) {
        const groupLabels = uniqueLabels.filter(label => (getKind(label) || 'other') === kind);
        if (!groupLabels.length) continue;
        const group = document.createElement('fieldset');
        group.className = 'tag-filter__group';
        const legend = document.createElement('legend');
        legend.textContent = heading;
        const list = document.createElement('div');
        list.className = 'tag-filter__list';
        for (const label of groupLabels) {
          const option = document.createElement('label');
          option.className = 'tag-filter__option';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.value = label;
          checkbox.setAttribute('aria-label', label);
          checkbox.addEventListener('change', () => {
            if (checkbox.checked) selected.add(label);
            else selected.delete(label);
            notify();
          });
          option.append(checkbox, createTag(label, kind));
          list.append(option);
        }
        group.append(legend, list);
        options.append(group);
      }
      trigger.classList.remove('tag-filter__trigger--active');
      trigger.setAttribute('aria-label', 'Filter by tags');
      clear.disabled = true;
    },
  };
}
