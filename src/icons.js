import { createElement } from 'lucide';
export {
  AudioLines,
  BriefcaseBusiness,
  ChevronRight,
  Folder,
  Lightbulb,
  Menu,
  Package,
  Search,
  Trees,
  UsersRound,
  X,
} from 'lucide';

const decorativeAttributes = {
  'aria-hidden': 'true',
  focusable: 'false',
  stroke: 'currentColor',
};

export function createIcon(iconDefinition, className) {
  const classes = ['icon'];
  if (className) classes.push(className);

  return createElement(iconDefinition, {
    ...decorativeAttributes,
    class: classes.join(' '),
  });
}
