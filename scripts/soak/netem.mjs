import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";

export async function startNetem(apiPort, listenPort) {
  if (!process.env.SOAK_SSH_CONFIG || !process.env.SOAK_SSH_HOST) {
    throw new Error("Set SOAK_SSH_CONFIG and SOAK_SSH_HOST for the disposable network-shaping guest.");
  }
  const dir = "/tmp/pop-soak-" + randomUUID();
  const args = [
    "-F",
    process.env.SOAK_SSH_CONFIG,
    "-o",
    "ExitOnForwardFailure=yes",
    "-o",
    "BatchMode=yes",
    "-L",
    `127.0.0.1:${listenPort}:${dir}.in`,
    "-R",
    `${dir}.out:127.0.0.1:${apiPort}`,
    process.env.SOAK_SSH_HOST,
    `sudo -n unshare --net python3 -u - ${dir}.in ${dir}.out`,
  ];
  const ssh = spawn("ssh", args, { stdio: ["pipe", "pipe", "inherit"] });
  const closed = once(ssh, "close");
  ssh.stdin.end(readFileSync(new URL("./netem.py", import.meta.url)));
  await Promise.race([
    once(ssh.stdout, "data").then(([v]) => {
      if (!v.toString().includes("NETEM_READY")) throw Error("netem setup failed");
    }),
    closed.then(() => {
      throw Error("Shaper exited during startup");
    }),
  ]);
  ssh.stdout.on("data", (chunk) => console.log("NETEM", chunk.toString().trim()));
  return async () => {
    ssh.kill();
    await closed;
  };
}
