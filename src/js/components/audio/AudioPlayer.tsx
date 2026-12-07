import { useEffect, useRef, useState } from 'react';
import { formatAudioDuration } from './audio-duration.js';
import type { BrowserFile } from '../../domain/asset-index';
import { isSoundEffectsDescendant } from '../../domain/collection-paths';
import { claimActiveAudio, ownsActiveAudio, releaseAudio } from './audio-playback';
import { soundTagKind } from './audio-tags';
import { LucideIcon } from '../LucideIcon';
import { AssetDownloadLink } from '../shared/AssetDownloadLink';
import { TagBadge } from '../shared/TagBadge';
import {
  Download,
  EighthNote,
  Pause,
  Play,
} from '../../icons.js';
import type { IconNode } from 'lucide';
import { loadWaveform } from './audio-waveforms.js';

type AudioDisplay = 'row' | 'card';

export interface AudioPlayerProps {
  file: BrowserFile;
  display: AudioDisplay;
  assetURL: (path: string) => string;
}

export function AudioPlayer({ file, display, assetURL }: AudioPlayerProps) {
  const isCard = display === 'card';
  const isSoundEffect = isSoundEffectsDescendant(file.path);
  const classPrefix = isCard ? 'audio-card' : 'file-row';
  const rowClass = isCard
    ? `audio-card${isSoundEffect ? ' audio-card--sfx' : ''}`
    : `file-row file-row--audio${isSoundEffect ? ' file-row--sfx' : ''}`;
  const [playing, setPlaying] = useState(false);
  const [playbackError, setPlaybackError] = useState('');
  const root = useRef<HTMLElement>(null);
  const togglePlayback = useRef<(() => void) | null>(null);
  const seek = useRef<HTMLInputElement>(null);
  const waveform = useRef<HTMLCanvasElement>(null);
  const duration = useRef<HTMLTimeElement>(null);

  useEffect(() => {
    setPlaying(false);
    setPlaybackError('');
    const row = root.current;
    const seekInput = seek.current;
    const canvas = waveform.current;
    const durationElement = duration.current;
    if (!row || !seekInput || !canvas || !durationElement) return undefined;

    const controller = new AbortController();
    const { signal } = controller;
    let active = true;
    let playbackAttempt = 0;
    let waveformLoaded = false;
    let waveformPeaks: Float32Array | undefined;
    let progressFrame: number | undefined;
    const audio = new Audio(assetURL(file.path));
    audio.preload = 'metadata';

    const drawWaveform = () => {
      const peaks = waveformPeaks;
      if (!peaks) return;
      const context = canvas.getContext('2d');
      if (!context) return;
      const progress = Number.isFinite(audio.duration) && audio.duration > 0
        ? Math.min(1, Math.max(0, audio.currentTime / audio.duration))
        : 0;
      let loudestPeak = 0;
      for (const peak of peaks) loudestPeak = Math.max(loudestPeak, peak);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = getComputedStyle(canvas).color;
      peaks.forEach((peak, index) => {
        const relativePeak = loudestPeak > 0 ? peak / loudestPeak : 0;
        const height = Math.max(1, Math.sqrt(relativePeak) * canvas.height);
        context.globalAlpha = index / peaks.length < progress ? 1 : 0.25;
        context.fillRect(index * 2, (canvas.height - height) / 2, 1, height);
      });
      context.globalAlpha = 1;
    };

    const showWaveform = () => {
      if (waveformLoaded) return;
      waveformLoaded = true;
      loadWaveform(assetURL(file.path), { signal }).then(peaks => {
        if (!active) return;
        waveformPeaks = peaks;
        drawWaveform();
      }).catch(() => {
        if (active) waveformLoaded = false;
      });
    };

    const updateProgress = () => {
      seekInput.value = String(audio.currentTime);
      drawWaveform();
    };
    const stopAnimation = () => {
      if (progressFrame !== undefined) cancelAnimationFrame(progressFrame);
      progressFrame = undefined;
    };
    const animateProgress = () => {
      updateProgress();
      if (!audio.paused && !audio.ended) progressFrame = requestAnimationFrame(animateProgress);
    };
    const reportPlaybackFailure = () => {
      setPlaying(!audio.paused && !audio.ended);
      stopAnimation();
      setPlaybackError('Unable to play this audio. Try again or download the file.');
    };
    const handlePlayRejection = (attempt: number) => {
      if (!active || attempt !== playbackAttempt || !ownsActiveAudio(audio)) return;
      reportPlaybackFailure();
    };
    const startPlayback = () => {
      claimActiveAudio(audio);
      if (audio.paused) {
        const attempt = ++playbackAttempt;
        let playRequest: Promise<void>;
        try {
          playRequest = audio.play();
        } catch {
          handlePlayRejection(attempt);
          return;
        }
        void playRequest.then(() => {
          if (active && attempt === playbackAttempt && ownsActiveAudio(audio)) {
            setPlaybackError('');
          }
        }, () => handlePlayRejection(attempt));
      }
    };
    const pausePlayback = () => {
      playbackAttempt += 1;
      audio.pause();
    };
    const onTogglePlayback = () => {
      if (!audio.paused) pausePlayback();
      else {
        if (audio.ended) audio.currentTime = 0;
        startPlayback();
      }
    };
    const updatePlaying = () => {
      if (active) setPlaying(!audio.paused && !audio.ended);
    };
    const onLoadedMetadata = () => {
      if (!Number.isFinite(audio.duration)) return;
      const milliseconds = Math.round(audio.duration * 1000);
      durationElement.textContent = formatAudioDuration(milliseconds);
      durationElement.dateTime = `PT${milliseconds / 1000}S`;
      seekInput.max = String(audio.duration);
      seekInput.disabled = audio.duration <= 0;
    };
    const onPlay = () => {
      updatePlaying();
      stopAnimation();
      animateProgress();
    };
    const onPauseOrEnd = () => {
      updatePlaying();
      stopAnimation();
      updateProgress();
    };
    const onMediaError = () => {
      if (!active || (playbackAttempt > 0 && !ownsActiveAudio(audio))) return;
      playbackAttempt += 1;
      reportPlaybackFailure();
    };
    const onSeekInput = () => {
      audio.currentTime = Number(seekInput.value);
      drawWaveform();
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata, { signal });
    audio.addEventListener('play', onPlay, { signal });
    audio.addEventListener('pause', onPauseOrEnd, { signal });
    audio.addEventListener('ended', onPauseOrEnd, { signal });
    audio.addEventListener('error', onMediaError, { signal });
    audio.addEventListener('timeupdate', updateProgress, { signal });
    togglePlayback.current = onTogglePlayback;
    seekInput.addEventListener('pointerdown', pausePlayback, { signal });
    seekInput.addEventListener('input', onSeekInput, { signal });
    seekInput.addEventListener('change', startPlayback, { signal });
    seekInput.addEventListener('pointerup', startPlayback, { signal });

    if (isCard) showWaveform();
    else {
      row.addEventListener('pointerenter', showWaveform, { signal });
      row.addEventListener('focusin', showWaveform, { signal });
      row.addEventListener('pointerdown', showWaveform, { signal });
    }

    return () => {
      active = false;
      controller.abort();
      stopAnimation();
      if (togglePlayback.current === onTogglePlayback) togglePlayback.current = null;
      releaseAudio(audio);
    };
  }, [assetURL, file, isCard]);

  const buttonIcon = (definition: IconNode, className: string) => (
    <LucideIcon definition={definition} className={className} />
  );
  const soundTags = (file.tags || []).map(tag => (
    <TagBadge key={tag} label={tag} kind={isSoundEffect ? soundTagKind(tag) : undefined} />
  ));
  const button = (
    <button
      className={`${classPrefix}__play`}
      type="button"
      aria-label={`${playing ? 'Pause' : 'Play'} ${file.name}`}
      onClick={() => togglePlayback.current?.()}
    >
      {isCard
        ? playing
          ? buttonIcon(Pause, 'audio-card__pause-icon')
          : <>{buttonIcon(EighthNote, 'audio-card__note')}{buttonIcon(Play, 'audio-card__play-icon')}</>
        : <>{buttonIcon(playing ? Pause : EighthNote, 'file-row__note')}{buttonIcon(playing ? Pause : Play, 'file-row__play-icon')}</>}
    </button>
  );

  return (
    <>
      {isCard
        ? <article ref={node => { root.current = node; }} className={`${rowClass}${playing ? ' audio-card--playing' : ''}`}>
          <div className="audio-card__top">
            {button}
            <span className="audio-card__text">
              <span className="audio-card__heading"><h2 className="audio-card__name">{file.name}</h2>{soundTags}</span>
              {file.name !== file.filename && <small className="audio-card__filename">{file.filename}</small>}
              {playbackError && <small className="audio-card__filename" role="alert">{playbackError}</small>}
            </span>
          </div>
          <span className="audio-card__timeline">
            <canvas ref={waveform} className="audio-card__waveform" width="400" height="64" aria-hidden="true" />
            <input ref={seek} className="audio-card__seek" type="range" min="0" max="0" step="any" defaultValue="0" disabled aria-label={`Seek within ${file.name}`} />
          </span>
          <div className="audio-card__footer">
            <time ref={duration} className="audio-card__duration" />
            <AssetDownloadLink
              className="audio-card__download"
              href={assetURL(file.path)}
              filename={file.filename}
              label={`Download ${file.name}`}
              title={`Download ${file.filename}`}
              iconOnly
              showFormat={false}
            >
              {buttonIcon(Download, '')}
            </AssetDownloadLink>
          </div>
        </article>
        : <div ref={node => { root.current = node; }} className={`${rowClass}${playing ? ' file-row--playing' : ''}`}>
          {button}
          <span className="file-row__text">
            <span className="file-row__heading"><strong className="file-row__name">{file.name}</strong>{soundTags}</span>
            {file.name !== file.filename && <small className="file-row__filename">{file.filename}</small>}
            {playbackError && <small className="file-row__filename" role="alert">{playbackError}</small>}
          </span>
          <time ref={duration} className="file-row__duration" />
          <AssetDownloadLink
            className="file-row__download"
            href={assetURL(file.path)}
            filename={file.filename}
            label={`Download ${file.name}`}
            title={`Download ${file.filename}`}
            iconOnly
            showFormat={false}
          >
            {buttonIcon(Download, '')}
          </AssetDownloadLink>
          <span className="file-row__timeline">
            <canvas ref={waveform} className="file-row__waveform" width="400" height="28" aria-hidden="true" />
            <input ref={seek} className="file-row__seek" type="range" min="0" max="0" step="any" defaultValue="0" disabled aria-label={`Seek within ${file.name}`} />
          </span>
        </div>}
    </>
  );
}
