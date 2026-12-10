// Loaded only in the disposable API child launched with --soak.
process.on("message", (message) => {
  if (message === "memory") {
    global.gc();
    process.send(process.memoryUsage());
  }
});
