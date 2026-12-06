import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { FolderControls, type FolderView } from './components/FolderControls';
import { mountTheme } from './theme.js';
import '../scss/styleguide.scss';

interface FixtureItem {
  id: string;
  name: string;
  kind: string;
  tags: string[];
}

const fixtures: FixtureItem[] = [
  { id: 'clover-bank', name: 'Clover Bank', kind: 'Folder', tags: ['Woodland', 'Green'] },
  { id: 'bellflower-arch', name: 'Bellflower Arch', kind: 'GLB', tags: ['Woodland', 'Flora'] },
  { id: 'first-steps', name: 'First Steps', kind: 'Folder', tags: ['Map', 'Valley'] },
  { id: 'flow-chime', name: 'Flow Chime', kind: 'WAV', tags: ['Audio', 'Curious'] },
];

function FolderControlsStyleguide() {
  const [view, setView] = useState<FolderView>('grid');
  const [filter, setFilter] = useState('');
  const query = filter.trim().toLocaleLowerCase();
  const results = fixtures.filter(item =>
    [item.id, item.name, item.kind, ...item.tags]
      .some(value => value.toLocaleLowerCase().includes(query)));
  const status = query
    ? `${results.length} ${results.length === 1 ? 'result' : 'results'} in this folder`
    : '';

  return (
    <section className="folder-controls-guide__demo" aria-labelledby="fixture-heading">
      <div className="folder-controls-guide__toolbar">
        <FolderControls
          view={view}
          filter={filter}
          onViewChange={setView}
          onFilterChange={setFilter}
        />
      </div>
      <h2 id="fixture-heading" className="folder-controls-guide__heading">Local fixture items</h2>
      <p className="folder-controls__status" role="status" aria-live="polite">{status}</p>
      {results.length ? (
        <div className={`folder-controls-guide__results folder-controls-guide__results--${view}`}>
          {results.map(item => (
            <article className="folder-controls-guide__item" key={item.id}>
              <span className="folder-controls-guide__kind">{item.kind}</span>
              <div>
                <h3>{item.name}</h3>
                <p>{item.tags.join(' · ')}</p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="folder-empty">No items match this filter.</p>
      )}
      <p className="folder-controls-guide__keyboard-help">
        Use Tab to reach the controls. Press Enter or Space to change the view, then type to filter.
      </p>
    </section>
  );
}

const themeToggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
if (themeToggle) mountTheme(themeToggle);

const mount = document.querySelector<HTMLElement>('[data-folder-controls-styleguide]');
if (mount) createRoot(mount).render(<FolderControlsStyleguide />);
