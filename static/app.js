import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const { url: SUPABASE_URL, key: SUPABASE_KEY } = window.__SUPABASE_CONFIG__;
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const id = crypto.randomUUID();
const $ = (s) => document.querySelector(s);
const chat = $("#chat"), statusEl = $("#status");
let lobby, pairChannel, pc, data, partnerId = null, pairKey = null;
let active = false, paired = false, pairingTimer;

function status(s) { statusEl.textContent = s; }
function addMessage(text, mine) {
  $("#welcome")?.remove();
  const el = document.createElement("div");
  el.className = "msg " + (mine ? "mine" : "theirs");
  el.textContent = text;
  chat.append(el); chat.scrollTop = chat.scrollHeight;
}
function controls() {
  $("#start").disabled = active;
  $("#startSide").disabled = active;
  $("#stop").disabled = !active;
  $("#next").disabled = !active;
  $("#text").disabled = !data || data.readyState !== "open";
  $("#send").disabled = !data || data.readyState !== "open";
}
function closePeer() {
  if (pairChannel) supabase.removeChannel(pairChannel);
  pairChannel = null;
  if (pc) pc.close();
  pc = null; data = null; partnerId = null; pairKey = null; paired = false;
  controls();
}

async function stop() {
  active = false; clearTimeout(pairingTimer); closePeer();
  if (lobby) { await supabase.removeChannel(lobby); lobby = null; }
  status("Not connected"); controls();
}

async function start() {
  if (active) return;
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    status("Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to your .env file.");
    return;
  }
  active = true; controls(); status("Looking for someone…");
  lobby = supabase.channel("stranger-chat-lobby", {
    config: { presence: { key: id }, broadcast: { self: false } }
  });
  lobby.on("presence", { event: "sync" }, choosePair);
  await lobby.subscribe(async (s) => {
    if (s === "SUBSCRIBED") {
      await lobby.track({ joined: Date.now() });
      choosePair();
    }
  });
  pairingTimer = setTimeout(() => {
    if (!paired && active) status("Still looking…");
  }, 10000);
}

function choosePair() {
  if (!active || paired || !lobby) return;
  const ids = Object.keys(lobby.presenceState()).sort();
  const index = ids.indexOf(id);
  if (index < 0) return;
  // Pair adjacent users in the sorted lobby list.
  const other = index % 2 === 0 ? ids[index + 1] : ids[index - 1];
  if (!other) { status("Looking for someone…"); return; }
  connectTo(other);
}

async function connectTo(other) {
  if (!active || paired || partnerId) return;
  partnerId = other;
  pairKey = [id, other].sort().join("-");
  status("Connecting…");

  pairChannel = supabase.channel("stranger-pair-" + pairKey, {
    config: { broadcast: { self: false } }
  });
  pairChannel.on("broadcast", { event: "signal" }, async ({ payload }) => {
    if (!active || payload.from === id || payload.to !== id) return;
    try {
      if (payload.description) {
        await pc.setRemoteDescription(payload.description);
        if (payload.description.type === "offer") {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          signal({ description: pc.localDescription });
        }
      } else if (payload.candidate) {
        await pc.addIceCandidate(payload.candidate);
      }
    } catch (e) { console.warn("Signaling error", e); }
  });
  await pairChannel.subscribe(async (s) => {
    if (s !== "SUBSCRIBED" || !active) return;
    pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });
    pc.onicecandidate = e => {
      if (e.candidate) signal({ candidate: e.candidate });
    };
    pc.onconnectionstatechange = () => {
      if (pc?.connectionState === "connected") {
        paired = true; clearTimeout(pairingTimer); status("Connected");
        controls();
      } else if (["failed", "disconnected", "closed"].includes(pc?.connectionState)) {
        if (active) status("Connection lost — press Next to try again.");
        controls();
      }
    };
    pc.ondatachannel = e => setupData(e.channel);
    if (id < other) {
      setupData(pc.createDataChannel("chat"));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      signal({ description: pc.localDescription });
    }
  });
}

function signal(payload) {
  if (!pairChannel || !partnerId) return;
  pairChannel.send({
    type: "broadcast", event: "signal",
    payload: { ...payload, from: id, to: partnerId }
  });
}

function setupData(channel) {
  data = channel;
  data.onopen = () => { status("Connected"); controls(); };
  data.onclose = () => { controls(); };
  data.onmessage = e => {
    try {
      const msg = JSON.parse(e.data);
      if (typeof msg.text === "string") addMessage(msg.text, false);
    } catch {}
  };
  controls();
}

$("#form").addEventListener("submit", e => {
  e.preventDefault();
  const text = $("#text").value.trim();
  if (!text || !data || data.readyState !== "open") return;
  data.send(JSON.stringify({ text }));
  addMessage(text, true); $("#text").value = "";
});
$("#start").onclick = $("#startSide").onclick = start;
$("#stop").onclick = stop;
$("#next").onclick = async () => {
  await stop(); chat.innerHTML = "";
  await start();
};
window.addEventListener("beforeunload", () => {
  if (lobby) supabase.removeChannel(lobby);
  if (pairChannel) supabase.removeChannel(pairChannel);
  if (pc) pc.close();
});