'use strict';
class GaplessAudio {
  constructor(context, input, resolveSource, nextIndex, onTransition, onEnd) {
    this.context = context;
    this.input = input;
    this.resolveSource = resolveSource;
    this.nextIndex = nextIndex;
    this.onTransition = onTransition;
    this.onEnd = onEnd;
    this.cache = new Map();
    this.active = null;
    this.pending = null;
    this.revision = 0;
  }
  async buffer(index) {
    const url = this.resolveSource(index);
    if (!url) return null;
    if (!this.cache.has(url)) {
      const decode = async () => {
        const head = await fetch(url,{method:'HEAD'});
        const bytes = Number(head.headers.get('content-length'));
        if (!head.ok || bytes < 1 || bytes > 32*1024*1024) return null;
        const response = await fetch(url);
        if (!response.ok) return null;
        const raw = await response.arrayBuffer();
        if (raw.byteLength > 32*1024*1024) return null;
        const decoded = await this.context.decodeAudioData(raw);
        return decoded.duration > 0 && decoded.duration <= 600 && decoded.numberOfChannels <= 2 ? decoded : null;
      };
      this.cache.set(url,decode().catch(() => null));
      if (this.cache.size > 3) this.cache.delete(this.cache.keys().next().value);
    }
    return this.cache.get(url);
  }
  node(buffer,index,when,offset) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.input);
    const playback = {source,buffer,index,when,offset,end:when+buffer.duration-offset};
    source.onended = () => this.ended(playback);
    source.start(when,offset);
    return playback;
  }
  async start(index,offset) {
    this.stop();
    const ticket = this.revision;
    const buffer = await this.buffer(index);
    if (ticket !== this.revision || !buffer || offset >= buffer.duration) return false;
    this.active = this.node(buffer,index,this.context.currentTime+.03,Math.max(0,offset));
    this.schedule();
    return true;
  }
  async schedule() {
    this.clearPending();
    const {active} = this;
    if (!active) return;
    const ticket = ++this.revision;
    const next = this.nextIndex(active.index);
    if (next < 0) return;
    const buffer = await this.buffer(next);
    if (this.active !== active || this.revision !== ticket || !buffer || this.context.currentTime >= active.end-.025) return;
    this.pending = this.node(buffer,next,active.end,0);
  }
  clearPending() {
    if (!this.pending) return;
    this.cancel(this.pending);
    this.pending = null;
  }
  cancel(playback) {
    playback.source.onended = null;
    playback.source.stop();
    playback.source.disconnect();
  }
  stop() {
    this.revision++;
    this.clearPending();
    if (this.active) this.cancel(this.active);
    this.active = null;
  }
  ended(playback) {
    if (playback !== this.active) return;
    playback.source.disconnect();
    const oldIndex = playback.index;
    if (!this.pending) {
      this.active = null;
      this.onEnd(oldIndex);
      return;
    }
    this.active = this.pending;
    this.pending = null;
    this.onTransition(this.active.index,oldIndex);
    this.schedule();
  }
  get position() {
    const item = this.active;
    return item ? Math.min(item.buffer.duration,Math.max(item.offset,item.offset+this.context.currentTime-item.when)) : 0;
  }
  get duration() { return this.active?.buffer.duration || 0; }
}
