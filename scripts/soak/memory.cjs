// Loaded only in the disposable API child launched with --soak.
process.on("message", (message) => {
  if (message === "memory") {
    global.gc();
    process.send(process.memoryUsage());
  }
});

// Test-only subscribers. Store the first observation per direction change.
const trace = {};
let probe, receiver;
const diagnostics = require("node:diagnostics_channel");
for (const stage of ["received", "applied", "snapshot"]) {
  diagnostics.subscribe("pune.room." + stage, (message) => {
    if (stage === "snapshot" && message.receiver !== receiver) return;
    const player = stage === "snapshot" ? message.players.find((p) => p.id === probe) : message;
    if (!player || player.id !== probe) return;
    const key = Math.round(player.yaw * 10000);
    trace[key] ??= {};
    trace[key][stage] ??= Date.now();
  });
}
process.on("message", (message) => {
  if (message?.probe) {
    probe = message.probe;
    receiver = message.receiver;
  }
  if (message === "trace") process.send(trace);
});
