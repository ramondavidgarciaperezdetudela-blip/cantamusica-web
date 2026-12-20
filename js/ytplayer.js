// Reproductor oficial de YouTube incrustado (IFrame API). Es la forma permitida de oír YouTube en otra app.
export class YTPlayer {
  constructor(box, handlers) { this.box = box; this.h = handlers; this.p = null; this.videoId = null; }

  load() {
    if (window.YT?.Player) return Promise.resolve();
    if (this._loading) return this._loading;
    this._loading = new Promise((res, rej) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); res(); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => rej(new Error('No se pudo cargar el reproductor de YouTube'));
      document.head.append(s);
    });
    return this._loading;
  }

  async open(videoId) {
    await this.load();
    this.videoId = videoId;
    this.box.hidden = false;
    if (!this.p) {
      const el = document.createElement('div'); this.box.append(el);
      await new Promise(res => {
        this.p = new YT.Player(el, {
          width: '100%', height: '100%', videoId,
          playerVars: { playsinline: 1, autoplay: 1, rel: 0, modestbranding: 1 },
          events: {
            onReady: () => { res(); },
            onStateChange: e => this.state(e.data),
            onError: () => this.h.onError?.(),
          },
        });
      });
      this.p.playVideo();
    } else this.p.loadVideoById(videoId);
  }

  state(s) {
    if (s === 1) this.h.onPlay?.();
    if (s === 2) this.h.onPause?.();
    if (s === 0) this.h.onEnded?.();
  }

  stop() { try { this.p?.stopVideo(); } catch {} this.videoId = null; this.box.hidden = true; }
  play() { this.p?.playVideo(); return Promise.resolve(); }
  pause() { this.p?.pauseVideo(); }
  get paused() { return !this.p || this.p.getPlayerState?.() !== 1; }
  get currentTime() { return this.p?.getCurrentTime?.() || 0; }
  set currentTime(v) { this.p?.seekTo?.(v, true); }
  get duration() { return this.p?.getDuration?.() || 0; }
  set volume(v) { this.p?.setVolume?.(Math.round(v * 100)); }
}
