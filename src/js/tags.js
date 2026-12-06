import { createIcon, ListFilter } from './icons.js';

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
  const options = document.createElement('div');
  options.className = 'tag-filter__list';
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'tag-filter__clear';
  clear.textContent = 'Clear tags';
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
  fieldset.append(legend, options);
  popup.append(fieldset, clear);
  root.append(trigger, popup);
  return {
    element: root,
    setOptions(labels) {
      selected = new Set();
      root.open = false;
      options.replaceChildren();
      const uniqueLabels = [...new Set(labels)].sort((a, b) => a.localeCompare(b));
      root.hidden = uniqueLabels.length === 0;
      for (const label of uniqueLabels) {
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
        option.append(checkbox, createTag(label));
        options.append(option);
      }
      trigger.classList.remove('tag-filter__trigger--active');
      trigger.setAttribute('aria-label', 'Filter by tags');
      clear.disabled = true;
    },
  };
}
