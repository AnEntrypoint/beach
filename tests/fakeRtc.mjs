const connections = new Map();
let serial = 0;

class Channel {
  constructor(label, options) { this.label = label; this.options = options; this.readyState = 'connecting'; this.other = null; }
  send(data) { const copy = data.slice().buffer ?? data; setTimeout(() => this.other?.onmessage?.({ data: copy }), 2); }
  close() { this.readyState = 'closed'; }
  open(other) { this.other = other; this.readyState = 'open'; this.onopen?.(); }
}

export class Connection {
  constructor() {
    this.id = 'pc' + ++serial;
    this.channels = [];
    this.signalingState = 'stable';
    this.connectionState = 'new';
    connections.set(this.id, this);
  }
  createDataChannel(label, options) { const channel = new Channel(label, options); this.channels.push(channel); return channel; }
  async createOffer() { return { type: 'offer', sdp: 'from=' + this.id }; }
  async createAnswer() { return { type: 'answer', sdp: 'from=' + this.id }; }
  async setLocalDescription(d) {
    this.localDescription = d;
    this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable';
  }
  async setRemoteDescription(d) {
    this.remoteDescription = d;
    const other = connections.get(d.sdp.slice(5));
    this.signalingState = d.type === 'offer' ? 'have-remote-offer' : 'stable';
    if (d.type === 'answer') setTimeout(() => {
      for (const channel of this.channels) {
        const twin = new Channel(channel.label, channel.options);
        other.channels.push(twin);
        other.ondatachannel?.({ channel: twin });
        twin.open(channel);
        channel.open(twin);
      }
      for (const end of [this, other]) { end.connectionState = 'connected'; end.onconnectionstatechange?.(); }
    }, 5);
  }
  async addIceCandidate() {}
  async getStats() { return new Map(); }
  restartIce() {}
  close() { this.connectionState = 'closed'; }
}

export function installRtcGlobals() {
  globalThis.RTCPeerConnection = Connection;
  globalThis.RTCSessionDescription = class { constructor(d) { Object.assign(this, d); } };
  globalThis.RTCIceCandidate = class { constructor(d) { Object.assign(this, d); } };
}
