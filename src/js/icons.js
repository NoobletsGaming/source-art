import { createElement } from 'lucide';
export {
  AudioLines,
  Box,
  BriefcaseBusiness,
  ChevronRight,
  Dice6,
  Download,
  EighthNote,
  FileText,
  Folder,
  Flower2,
  Image,
  LayoutGrid,
  Leaf,
  Lightbulb,
  List,
  ListFilter,
  Map,
  Maximize2,
  Menu,
  Moon,
  Mountain,
  Package,
  Pause,
  Play,
  Search,
  Smile,
  SquareMenu,
  Tag,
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
