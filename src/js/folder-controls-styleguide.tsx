import { createRoot } from 'react-dom/client';
import { StyleguideApp } from './styleguide/StyleguideApp';
import '../scss/styleguide.scss';

const mount = document.querySelector<HTMLElement>('[data-styleguide-app]');
if (mount) createRoot(mount).render(<StyleguideApp />);
