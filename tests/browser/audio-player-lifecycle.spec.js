import { expect, test } from '@playwright/test';

function silentWaveFile() {
  const sampleRate = 8_000;
  const sampleCount = 800;
  const sampleBytes = sampleCount * 2;
  const wav = Buffer.alloc(44 + sampleBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + sampleBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(sampleBytes, 40);
  return wav;
}

test('active audio handoff ignores stale play rejection and route cleanup clears its source', async ({ page }) => {
  const records = [
    { path: 'audio/sfx/Track A.wav', size: 1 },
    { path: 'audio/sfx/Track B.wav', size: 1 },
  ];
  await page.route(
    url => decodeURIComponent(url.pathname).includes('virtual:asset-inventory'),
    route => route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: `export const folderMetadata = ${JSON.stringify({
        audio: { title: 'Audio' },
        'audio/sfx': { title: 'Sound Effects' },
      })};
export const structuredAssets = [];
export default ${JSON.stringify(records)};`,
    }),
  );
  await page.route('**/resources/audio/sfx/*.wav', route => route.fulfill({
    status: 200,
    contentType: 'audio/wav',
    body: silentWaveFile(),
  }));
  await page.addInitScript(() => {
    const states = new WeakMap();
    const requests = [];
    const stateFor = audio => {
      let state = states.get(audio);
      if (!state) {
        state = { paused: true, ended: false, currentTime: 0, duration: 0, pauseCalls: 0, loadCalls: 0 };
        states.set(audio, state);
      }
      return state;
    };

    Object.defineProperties(HTMLMediaElement.prototype, {
      paused: { configurable: true, get() { return stateFor(this).paused; } },
      ended: { configurable: true, get() { return stateFor(this).ended; } },
      currentTime: {
        configurable: true,
        get() { return stateFor(this).currentTime; },
        set(value) { stateFor(this).currentTime = Number(value); },
      },
      duration: { configurable: true, get() { return stateFor(this).duration; } },
    });

    HTMLMediaElement.prototype.play = function play() {
      const audio = this;
      const state = stateFor(audio);
      return new Promise((resolve, reject) => {
        requests.push({
          audio,
          resolve() {
            state.paused = false;
            state.ended = false;
            audio.dispatchEvent(new Event('play'));
            resolve();
          },
          reject() {
            reject(new DOMException('Playback was interrupted.', 'AbortError'));
          },
        });
      });
    };
    HTMLMediaElement.prototype.pause = function pause() {
      const state = stateFor(this);
      state.pauseCalls += 1;
      if (state.paused) return;
      state.paused = true;
      this.dispatchEvent(new Event('pause'));
    };
    HTMLMediaElement.prototype.load = function load() {
      stateFor(this).loadCalls += 1;
    };

    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: class TestAudioContext {
        decodeAudioData() {
          return Promise.resolve({
            numberOfChannels: 1,
            getChannelData: () => new Float32Array([0.25, 0.5, 0.25]),
          });
        }
        close() { return Promise.resolve(); }
      },
    });

    window.__audioTest = {
      requests,
      resolve(index) { requests[index].resolve(); },
      reject(index) { requests[index].reject(); },
      stateFor,
    };
  });

  await page.goto('/#audio%2Fsfx');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sound Effects');
  const playA = page.getByRole('button', { name: 'Play Track A.wav' });
  const playB = page.getByRole('button', { name: 'Play Track B.wav' });
  await expect(playA).toBeVisible();
  await expect(playB).toBeVisible();

  await playA.click();
  await expect.poll(() => page.evaluate(() => window.__audioTest.requests.length)).toBe(1);
  await playB.click();
  await expect.poll(() => page.evaluate(() => window.__audioTest.requests.length)).toBe(2);

  await page.evaluate(() => window.__audioTest.reject(0));
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
  await expect(page.getByRole('alert')).toHaveCount(0);

  await page.evaluate(() => window.__audioTest.resolve(1));
  const pauseB = page.getByRole('button', { name: 'Pause Track B.wav' });
  await expect(pauseB).toBeVisible();
  await expect.poll(() => page.evaluate(() => (
    window.__audioTest.requests[1].audio.getAttribute('src')
  ))).toContain('/resources/audio/sfx/Track%20B.wav');

  await page.evaluate(() => { window.location.hash = '#audio'; });
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#audio');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Audio');
  await expect.poll(() => page.evaluate(() => (
    window.__audioTest.requests[1].audio.getAttribute('src')
  ))).toBeNull();
  await expect.poll(() => page.evaluate(() => (
    window.__audioTest.stateFor(window.__audioTest.requests[1].audio).loadCalls
  ))).toBeGreaterThan(0);
});
