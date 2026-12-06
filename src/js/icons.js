import { createElement } from 'lucide';
export {
  AudioLines,
  Box,
  BriefcaseBusiness,
  ChevronRight,
  EighthNote,
  FileText,
  Folder,
  Flower2,
  Image,
  LayoutGrid,
  Leaf,
  Lightbulb,
  List,
  Menu,
  Moon,
  Mountain,
  Package,
  Search,
  Sun,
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
