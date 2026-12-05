import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Mic, MicOff, Phone, PhoneOff, Video, Volume2 } from 'lucide-react';
import { apiUrl } from '../lib/api.js';

function callId() { return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`; }

export default function CallManager({ socket, token, user }) {
  const [call, setCall] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const localVideo = useRef(null); const remoteVideo = useRef(null); const remoteAudio = useRef(null);
  const callRef = useRef(call); const pcRef = useRef(null); const streamRef = useRef(null); const candidates = useRef([]); const endTimer = useRef(null); const manager = useRef({});
  callRef.current = call;
  function updateCall(update) { setCall((current) => { const next = typeof update === 'function' ? update(current) : update; callRef.current = next; return next; }); }

  async function iceServers() {
    try { const response = await fetch(apiUrl('/api/calls/ice-servers'), { headers: { Authorization: `Bearer ${token}` } }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.message || 'Could not load call network settings.'); return data.iceServers; }
    catch { return [{ urls: 'stun:stun.l.google.com:19302' }]; }
  }
  function closeMedia() {
    clearTimeout(endTimer.current); endTimer.current = null;
    if (pcRef.current) { pcRef.current.ontrack = null; pcRef.current.onicecandidate = null; pcRef.current.onconnectionstatechange = null; pcRef.current.close(); pcRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach((track) => track.stop()); streamRef.current = null; }
    candidates.current = []; setMuted(false); setCameraOff(false); setPlaybackBlocked(false);
  }
  function finish(reason, shouldNotify = true) {
    const current = callRef.current;
    if (shouldNotify && current?.callId) socket.emit(current.direction === 'incoming' && current.status === 'incoming' ? 'call:reject' : 'call:end', { callId: current.callId });
    closeMedia(); updateCall(null);
    if (reason && !['ended', 'declined', 'no-answer', 'disconnected'].includes(reason)) updateCall({ status: 'error', error: reason, direction: 'error' });
  }
  async function createPeer(current) {
    if (pcRef.current) return pcRef.current;
    const configuration = await iceServers();
    if (callRef.current?.callId !== current.callId) return null;
    const pc = new RTCPeerConnection({ iceServers: configuration }); pcRef.current = pc;
    streamRef.current?.getTracks().forEach((track) => pc.addTrack(track, streamRef.current));
    pc.ontrack = (event) => {
      const remoteStream = event.streams?.[0] || new MediaStream([event.track]);
      updateCall((old) => old ? { ...old, remoteStream, status: 'connected' } : old);
    };
    pc.onicecandidate = (event) => { if (event.candidate) socket.emit('call:ice-candidate', { callId: current.callId, payload: event.candidate }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') { clearTimeout(endTimer.current); updateCall((old) => old ? { ...old, status: 'connected' } : old); }
      else if (pc.connectionState === 'failed') updateCall((old) => old ? { ...old, status: 'error', error: 'The call connection failed. Check the network or try again.' } : old);
      else if (pc.connectionState === 'disconnected') { updateCall((old) => old ? { ...old, status: 'reconnecting' } : old); endTimer.current = setTimeout(() => finish('The call connection was lost.'), 8000); }
    };
    return pc;
  }
  async function prepareMedia(type) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Calling requires HTTPS or localhost and a browser with media support.');
    try { streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' }); }
    catch (error) {
      if (error.name === 'NotAllowedError' || error.name === 'SecurityError') throw new Error('Allow PingSpace to use your microphone and camera, then try again.');
      if (error.name === 'NotFoundError') throw new Error(type === 'video' ? 'No microphone or camera was found.' : 'No microphone was found.');
      throw new Error('Could not access your microphone or camera. Check the device and try again.');
    }
    if (localVideo.current) localVideo.current.srcObject = streamRef.current;
  }
  async function startCall({ callType, conversation }) {
    if (callRef.current) return;
    const peer = conversation?.participants?.find((participant) => participant._id !== user._id);
    if (!peer || conversation.isGroup) { updateCall({ status: 'error', direction: 'error', error: 'Audio and video calls are available in direct conversations.' }); return; }
    const current = { callId: callId(), conversationId: conversation._id, peerId: peer._id, peerName: peer.name, type: callType, direction: 'outgoing', status: 'requesting' };
    updateCall(current);
    try {
      await prepareMedia(callType);
      if (callRef.current?.callId !== current.callId) { closeMedia(); return; }
      const response = await new Promise((resolve, reject) => socket.timeout(10000).emit('call:request', { callId: current.callId, conversationId: current.conversationId, toUserId: peer._id, type: callType }, (error, result) => error ? reject(new Error('Could not reach PingSpace call signaling. Try again.')) : resolve(result)));
      if (!response?.ok) throw new Error(response?.message || 'Could not start the call.');
      updateCall((old) => old ? { ...old, status: 'ringing' } : old);
    } catch (error) { closeMedia(); updateCall({ ...current, status: 'error', direction: 'error', error: error.message || 'Could not start the call.' }); }
  }
  async function acceptIncoming() {
    const current = callRef.current; if (!current || current.direction !== 'incoming') return;
    updateCall({ ...current, status: 'connecting' });
    try { await prepareMedia(current.type); if (callRef.current?.callId !== current.callId) { closeMedia(); return; } await createPeer(current); if (callRef.current?.callId === current.callId) socket.emit('call:accept', { callId: current.callId }); }
    catch (error) { socket.emit('call:reject', { callId: current.callId }); closeMedia(); updateCall({ ...current, status: 'error', direction: 'error', error: error.message || 'Could not access the microphone or camera.' }); }
  }
  async function answerOffer({ callId: incomingId, payload }) {
    const current = callRef.current; if (!current || current.callId !== incomingId) return;
    try {
      const pc = await createPeer(current); await pc.setRemoteDescription(new RTCSessionDescription(payload));
      for (const candidate of candidates.current.splice(0)) await pc.addIceCandidate(new RTCIceCandidate(candidate));
      const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); socket.emit('call:answer', { callId: incomingId, payload: answer });
    } catch { finish('Could not establish the call connection.'); }
  }
  async function answerRemote({ callId: incomingId, payload }) {
    const current = callRef.current; if (!current || current.callId !== incomingId || !pcRef.current) return;
    try { await pcRef.current.setRemoteDescription(new RTCSessionDescription(payload)); for (const candidate of candidates.current.splice(0)) await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)); }
    catch { finish('Could not establish the call connection.'); }
  }
  async function startOffer() {
    const current = callRef.current; if (!current) return;
    try { const pc = await createPeer(current); const offer = await pc.createOffer(); await pc.setLocalDescription(offer); socket.emit('call:offer', { callId: current.callId, payload: offer }); updateCall((old) => old ? { ...old, status: 'connecting' } : old); }
    catch { finish('Could not start the call connection.'); }
  }
  function receiveCandidate({ callId: incomingId, payload }) {
    if (callRef.current?.callId !== incomingId) return;
    if (pcRef.current?.remoteDescription) pcRef.current.addIceCandidate(new RTCIceCandidate(payload)).catch(() => {});
    else candidates.current.push(payload);
  }

  manager.current = { startCall, acceptIncoming, answerOffer, answerRemote, startOffer, receiveCandidate };
  useEffect(() => {
    const incoming = (data) => {
      if (callRef.current) { socket.emit('call:reject', { callId: data.callId }); return; }
      updateCall({ ...data, peerId: data.fromUserId, peerName: data.fromName, type: data.type, direction: 'incoming', status: 'incoming' });
    };
    const accepted = () => manager.current.startOffer();
    const ended = ({ callId: endedId, reason }) => { if (callRef.current?.callId !== endedId) return; closeMedia(); updateCall(null); if (reason === 'declined') updateCall({ status: 'error', direction: 'error', error: 'The call was declined.' }); else if (reason === 'no-answer') updateCall({ status: 'error', direction: 'error', error: 'There was no answer.' }); else if (reason === 'disconnected') updateCall({ status: 'error', direction: 'error', error: 'The other person disconnected.' }); };
    const offer = (data) => manager.current.answerOffer(data); const answer = (data) => manager.current.answerRemote(data); const candidate = (data) => manager.current.receiveCandidate(data);
    const start = (event) => manager.current.startCall(event.detail);
    socket.on('call:incoming', incoming); socket.on('call:accepted', accepted); socket.on('call:ended', ended); socket.on('call:offer', offer); socket.on('call:answer', answer); socket.on('call:ice-candidate', candidate); window.addEventListener('pingspace:start-call', start);
    return () => { socket.off('call:incoming', incoming); socket.off('call:accepted', accepted); socket.off('call:ended', ended); socket.off('call:offer', offer); socket.off('call:answer', answer); socket.off('call:ice-candidate', candidate); window.removeEventListener('pingspace:start-call', start); closeMedia(); };
  }, [socket]);
  useEffect(() => { if (localVideo.current && streamRef.current) localVideo.current.srcObject = streamRef.current; }, [call?.status]);
  useEffect(() => {
    const output = call?.type === 'audio' ? remoteAudio.current : remoteVideo.current;
    if (!output || !call?.remoteStream) return;
    output.srcObject = call.remoteStream;
    output.muted = false;
    output.volume = 1;
    output.play().then(() => setPlaybackBlocked(false)).catch(() => setPlaybackBlocked(true));
  }, [call?.remoteStream, call?.type]);

  async function enableRemoteAudio() {
    const output = call?.type === 'audio' ? remoteAudio.current : remoteVideo.current;
    try {
      if (output && call?.remoteStream) { output.srcObject = call.remoteStream; output.muted = false; output.volume = 1; await output.play(); }
      setPlaybackBlocked(false);
    } catch { setPlaybackBlocked(true); }
  }

  function toggleMic() { const enabled = !muted; streamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !enabled; }); setMuted(enabled); }
  function toggleCamera() { const disabled = !cameraOff; streamRef.current?.getVideoTracks().forEach((track) => { track.enabled = !disabled; }); setCameraOff(disabled); }
  if (!call) return null;
  const label = call.status === 'ringing' ? 'Calling…' : call.status === 'incoming' ? 'Incoming call' : call.status === 'connected' ? 'Connected' : call.status === 'reconnecting' ? 'Reconnecting…' : call.status === 'error' ? 'Call issue' : 'Connecting…';
  return <div className="call-backdrop"><section className={`call-panel ${call.type === 'video' ? 'video-call' : ''}`} role="dialog" aria-modal="true" aria-label={`${call.type} call`}>
    <div className="call-heading"><div className="call-type-icon">{call.type === 'video' ? <Video/> : <Phone/>}</div><div><b>{call.peerName || 'PingSpace contact'}</b><small>{label}</small></div></div>
    {call.type === 'video' && <div className="call-videos">{call.remoteStream ? <video ref={remoteVideo} autoPlay playsInline/> : <div className="call-remote-placeholder">Waiting for {call.peerName || 'the other person'}…</div>}<video className="call-local-video" ref={localVideo} autoPlay muted playsInline/></div>}
    {call.type === 'audio' && <><div className="audio-call-avatar">{(call.peerName || 'P').slice(0,1).toUpperCase()}</div><audio ref={remoteAudio} autoPlay playsInline/></>}
    {playbackBlocked && call.remoteStream && <div className="call-error" role="alert">Audio playback was blocked by the browser. Tap “Enable audio” to hear the call.</div>}
    {call.error && <div className="call-error" role="alert">{call.error}</div>}
    <div className="call-controls">{call.direction === 'incoming' && call.status === 'incoming' ? <><button className="call-accept" onClick={acceptIncoming} aria-label="Accept call"><Phone/></button><button className="call-reject" onClick={() => finish('declined')} aria-label="Decline call"><PhoneOff/></button></> : call.direction !== 'error' && <>{playbackBlocked && <button className="call-enable-audio" onClick={enableRemoteAudio} aria-label="Enable audio"><Volume2/><span>Enable audio</span></button>}<button onClick={toggleMic} aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}>{muted ? <MicOff/> : <Mic/>}</button>{call.type === 'video' && <button onClick={toggleCamera} aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}>{cameraOff ? <CameraOff/> : <Camera/>}</button>}<button className="call-reject" onClick={() => finish('ended')} aria-label="End call"><PhoneOff/></button></>}{call.direction === 'error' && <button className="call-reject" onClick={() => finish()} aria-label="Close call message"><PhoneOff/></button>}</div>
  </section></div>;
}
