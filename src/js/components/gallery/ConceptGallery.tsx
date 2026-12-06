import { useLayoutEffect, useRef, useState } from 'react';
import { imageTypes } from '../../domain/asset-index';
import type { BrowserFile, BrowserFolder } from '../../domain/asset-index';
import { createViewerLifecycleScope } from '../viewer/viewer-lifecycle';
import { LucideIcon } from '../LucideIcon';
import { AssetDownloadLink } from '../shared/AssetDownloadLink';
import { ChevronRight, Download, Maximize2, X } from '../../icons.js';

export interface ConceptGalleryProps {
  folder: BrowserFolder;
  initialFile?: BrowserFile;
  assetURL: (path: string) => string;
  routeSignal: AbortSignal;
  onUserSelectionChange?: (file: BrowserFile) => void;
}

export function ConceptGallery({
  folder,
  initialFile,
  assetURL,
  routeSignal,
  onUserSelectionChange,
}: ConceptGalleryProps) {
  const images = folder.files.filter(file => imageTypes.has(file.type));
  const [selectedIndex, setSelectedIndex] = useState(() => {
    const initialIndex = initialFile ? images.findIndex(file => file.path === initialFile.path) : -1;
    return Math.max(0, initialIndex);
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const stripFrame = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const thumbnails = useRef<Array<HTMLButtonElement | null>>([]);
  const lifecycleScope = useRef<ReturnType<typeof createViewerLifecycleScope> | null>(null);
  const userSelection = useRef(false);
  const showControls = useRef<() => void>(() => {});
  const updateShadows = useRef<() => void>(() => {});
  const selectedFile = images[selectedIndex];

  const select = (index: number) => {
    if (!images.length) return;
    userSelection.current = true;
    setSelectedIndex((index + images.length) % images.length);
    showControls.current();
  };

  useLayoutEffect(() => {
    const scope = createViewerLifecycleScope(routeSignal);
    const stageElement = stage.current;
    const stripElement = strip.current;
    const frameElement = stripFrame.current;
    if (!stageElement || !stripElement || !frameElement || !scope.isActive()) {
      scope.dispose();
      return undefined;
    }

    lifecycleScope.current = scope;
    scope.registerCleanup(() => {
      if (lifecycleScope.current === scope) lifecycleScope.current = null;
    });
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    const updateStripShadows = () => {
      if (!scope.isActive()) return;
      const horizontal = getComputedStyle(stripElement).flexDirection === 'row';
      const position = horizontal ? stripElement.scrollLeft : stripElement.scrollTop;
      const remaining = horizontal
        ? stripElement.scrollWidth - stripElement.clientWidth - position
        : stripElement.scrollHeight - stripElement.clientHeight - position;
      frameElement.classList.toggle('has-scroll-start', position > 1);
      frameElement.classList.toggle('has-scroll-end', remaining > 1);
    };
    const observer = new ResizeObserver(updateStripShadows);

    const showStageControls = () => {
      if (!scope.isActive()) return;
      stageElement.classList.remove('is-idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleTimer = undefined;
        if (scope.isActive()) stageElement.classList.add('is-idle');
      }, 2500);
    };

    const onKeydown = (event: KeyboardEvent) => {
      if (!scope.isActive()) return;
      if (event.key === 'Escape' && document.fullscreenElement === stageElement) {
        event.preventDefault();
        document.exitFullscreen().catch(() => {});
        return;
      }
      const target = event.target;
      if (event.altKey || event.ctrlKey || event.metaKey
        || (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"], dialog[open]'))) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        selectSelected(event.key === 'ArrowRight' ? 1 : -1);
      }
    };

    const onFullscreenChange = () => {
      if (!scope.isActive()) return;
      setIsFullscreen(document.fullscreenElement === stageElement);
      showStageControls();
    };

    function selectSelected(offset: number) {
      if (!scope.isActive() || !images.length) return;
      userSelection.current = true;
      setSelectedIndex(current => (current + offset + images.length) % images.length);
      showStageControls();
    }

    showControls.current = showStageControls;
    updateShadows.current = updateStripShadows;
    scope.registerCleanup(() => clearTimeout(idleTimer));
    scope.registerCleanup(() => observer.disconnect());
    scope.registerCleanup(() => {
      if (showControls.current === showStageControls) showControls.current = () => {};
      if (updateShadows.current === updateStripShadows) updateShadows.current = () => {};
    });
    scope.registerCleanup(() => {
      if (document.fullscreenElement === stageElement) document.exitFullscreen().catch(() => {});
    });
    stripElement.addEventListener('scroll', updateStripShadows, { passive: true, signal: scope.signal });
    window.addEventListener('pointermove', showStageControls, { signal: scope.signal });
    window.addEventListener('keydown', onKeydown, { signal: scope.signal });
    document.addEventListener('fullscreenchange', onFullscreenChange, { signal: scope.signal });
    observer.observe(stripElement);
    thumbnails.current.forEach(thumbnail => {
      if (thumbnail) observer.observe(thumbnail);
    });
    if (scope.isActive()) showStageControls();

    return scope.dispose;
  }, [images.length, routeSignal]);

  useLayoutEffect(() => {
    const stripElement = strip.current;
    const thumbnail = thumbnails.current[selectedIndex];
    if (!stripElement || !thumbnail) return;
    const stripRect = stripElement.getBoundingClientRect();
    const thumbnailRect = thumbnail.getBoundingClientRect();
    if (stripElement.scrollHeight > stripElement.clientHeight) {
      if (thumbnailRect.top < stripRect.top) stripElement.scrollTop += thumbnailRect.top - stripRect.top;
      else if (thumbnailRect.bottom > stripRect.bottom) stripElement.scrollTop += thumbnailRect.bottom - stripRect.bottom;
    } else if (thumbnailRect.left < stripRect.left) {
      stripElement.scrollLeft += thumbnailRect.left - stripRect.left;
    } else if (thumbnailRect.right > stripRect.right) {
      stripElement.scrollLeft += thumbnailRect.right - stripRect.right;
    }
    updateShadows.current();
  }, [selectedIndex]);

  useLayoutEffect(() => {
    if (!userSelection.current) return;
    userSelection.current = false;
    if (selectedFile) onUserSelectionChange?.(selectedFile);
  }, [onUserSelectionChange, selectedFile]);

  const requestFullscreen = async () => {
    const stageElement = stage.current;
    const scope = lifecycleScope.current;
    if (!stageElement || !scope?.isActive()) return;
    try {
      if (document.fullscreenElement === stageElement) await document.exitFullscreen();
      else {
        await stageElement.requestFullscreen();
        if (!scope.isActive() && document.fullscreenElement === stageElement) {
          await document.exitFullscreen();
        }
      }
    } catch (error) {
      if (scope.isActive()) console.warn('Unable to change fullscreen mode', error);
    }
  };

  if (!selectedFile) return null;

  return (
    <section className="concept-gallery" aria-label={`${folder.name} image collection`}>
      <div ref={stage} className="concept-gallery__stage">
        <button
          className="concept-gallery__arrow concept-gallery__arrow--previous"
          type="button"
          aria-label="Previous image"
          hidden={images.length < 2}
          onClick={() => select(selectedIndex - 1)}
        >
          <LucideIcon definition={ChevronRight} />
        </button>
        <img className="concept-gallery__image" src={assetURL(selectedFile.path)} alt={selectedFile.name} />
        <button
          className="concept-gallery__arrow"
          type="button"
          aria-label="Next image"
          hidden={images.length < 2}
          onClick={() => select(selectedIndex + 1)}
        >
          <LucideIcon definition={ChevronRight} />
        </button>
        <div className="concept-gallery__caption">
          <span className="concept-gallery__caption-copy" aria-live="polite">
            <strong className="concept-gallery__caption-title">{selectedFile.name}</strong>
            <span className="concept-gallery__caption-description" hidden={!selectedFile.description}>
              {selectedFile.description || ''}
            </span>
          </span>
          <AssetDownloadLink
            className="concept-gallery__control"
            href={assetURL(selectedFile.path)}
            filename={selectedFile.filename}
            label="Download source"
            title="Download source"
            iconOnly
            showFormat={false}
          >
            <LucideIcon definition={Download} />
          </AssetDownloadLink>
        </div>
        <div className="concept-gallery__controls">
          <button
            className="concept-gallery__control"
            type="button"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            hidden={!document.fullscreenEnabled}
            onClick={() => void requestFullscreen()}
          >
            <LucideIcon definition={isFullscreen ? X : Maximize2} />
          </button>
        </div>
      </div>
      <div ref={stripFrame} className="concept-gallery__strip-frame">
        <div ref={strip} className="concept-gallery__strip" role="group" aria-label="Choose an image">
          {images.map((file, index) => (
            <button
              key={file.path}
              ref={node => { thumbnails.current[index] = node; }}
              className="concept-gallery__thumbnail"
              type="button"
              aria-label={`Show ${file.name}`}
              aria-pressed={index === selectedIndex}
              onClick={() => select(index)}
            >
              <img className="concept-gallery__thumbnail-image" src={assetURL(file.path)} alt="" loading="lazy" />
              <span className="concept-gallery__thumbnail-title">{file.filename}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
