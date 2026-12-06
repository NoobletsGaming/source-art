import { createElement } from 'react';
import type { SVGAttributes } from 'react';
import type { IconNode } from 'lucide';

export interface LucideIconProps {
  definition: IconNode;
  className?: string;
}

function reactAttributeName(name: string): string {
  return name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export function LucideIcon({ definition, className }: LucideIconProps) {
  const children = definition.map(([tag, attributes], index) => {
    const props = Object.fromEntries(
      Object.entries(attributes).map(([name, value]) => [reactAttributeName(name), value]),
    );
    return createElement(tag, { ...props, key: index } as SVGAttributes<SVGElement> & { key: number });
  });

  return createElement(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width: 24,
      height: 24,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      className: ['icon', className].filter(Boolean).join(' '),
      'aria-hidden': true,
      focusable: false,
    },
    children,
  );
}
