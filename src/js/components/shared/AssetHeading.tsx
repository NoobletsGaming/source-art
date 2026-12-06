import type { ReactNode, Ref } from 'react';

export type AssetHeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export interface AssetHeadingProps {
  title?: ReactNode;
  downloads?: ReactNode;
  controls?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  headingLevel?: AssetHeadingLevel;
  titleId?: string;
  titleClassName?: string;
}

export function AssetHeading({
  title,
  downloads,
  controls,
  headingRef,
  headingLevel = 'h1',
  titleId = 'title',
  titleClassName = 'asset-title',
}: AssetHeadingProps) {
  const Heading = headingLevel;

  return (
    <div className="content-heading">
      <Heading ref={headingRef} id={titleId} className={titleClassName}>{title}</Heading>
      <div className="content-heading__downloads" data-heading-downloads hidden={!downloads}>
        {downloads}
      </div>
      {controls}
    </div>
  );
}
