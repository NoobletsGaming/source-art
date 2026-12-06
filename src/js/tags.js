import { createIcon, ListFilter, Smile, Tag } from './icons.js';

export function createTag(label) {
  const tag = document.createElement('span');
  const color = [...label].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 4;
  tag.className = `tag tag--${color}`;
  tag.textContent = label;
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
  const fieldset = document.createElement('fieldset');
  fieldset.className = 'tag-filter__options';
  const legend = document.createElement('legend');
  legend.textContent = 'Filter by tags';
  const description = document.createElement('p');
  description.className = 'tag-filter__description';
  description.textContent = 'Choose one or more tags.';
  const key = document.createElement('div');
  key.className = 'tag-filter__key';
  const summary = document.createElement('div');
  summary.className = 'tag-filter__summary';
  const selectedCount = document.createElement('span');
  selectedCount.setAttribute('aria-live', 'polite');
  const options = document.createElement('div');
  options.className = 'tag-filter__list';
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'tag-filter__clear';
  clear.textContent = 'Clear all';
  let selected = new Set();
  const notify = () => {
    trigger.classList.toggle('tag-filter__trigger--active', selected.size > 0);
    trigger.setAttribute('aria-label', selected.size ? `Filter by tags, ${selected.size} selected` : 'Filter by tags');
    clear.disabled = selected.size === 0;
    selectedCount.textContent = `${selected.size} selected`;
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
  summary.append(selectedCount, clear);
  fieldset.append(legend, description, key, summary, options);
  popup.append(fieldset);
  root.append(trigger, popup);
  return {
    element: root,
    setOptions(labels, { getKind = () => undefined } = {}) {
      selected = new Set();
      root.open = false;
      options.replaceChildren();
      const counts = new Map();
      for (const label of labels) counts.set(label, (counts.get(label) || 0) + 1);
      const uniqueLabels = [...counts.keys()].sort((a, b) => a.localeCompare(b));
      root.hidden = uniqueLabels.length === 0;
      key.replaceChildren();
      for (const kind of ['category', 'mood']) {
        if (!uniqueLabels.some(label => getKind(label) === kind)) continue;
        const item = document.createElement('span');
        item.append(createIcon(kind === 'mood' ? Smile : Tag), document.createTextNode(kind === 'mood' ? 'Mood' : 'Category'));
        key.append(item);
      }
      for (const label of uniqueLabels) {
        const option = document.createElement('label');
        option.className = 'tag-filter__option';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = label;
        const kind = getKind(label);
        const count = counts.get(label);
        checkbox.setAttribute('aria-label', `${label}${kind ? `, ${kind}` : ''}, ${count} ${count === 1 ? 'item' : 'items'}`);
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) selected.add(label);
          else selected.delete(label);
          notify();
        });
        option.append(checkbox);
        if (kind === 'mood' || kind === 'category') {
          option.append(createIcon(kind === 'mood' ? Smile : Tag, 'tag-filter__kind'));
        }
        option.append(createTag(label));
        const total = document.createElement('span');
        total.className = 'tag-filter__count';
        total.textContent = String(count);
        total.setAttribute('aria-hidden', 'true');
        option.append(total);
        options.append(option);
      }
      trigger.classList.remove('tag-filter__trigger--active');
      trigger.setAttribute('aria-label', 'Filter by tags');
      clear.disabled = true;
      selectedCount.textContent = '0 selected';
    },
  };
}
