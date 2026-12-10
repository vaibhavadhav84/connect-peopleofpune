"""Run as root in a fresh Linux network namespace. No host interfaces are touched."""
import asyncio
import json
import os
import subprocess
import sys

async def bridge(reader, writer, connect):
    try:
        remote, target = await connect()
        async def copy(src, dst):
            while data := await src.read(65536):
                dst.write(data)
                await dst.drain()
            dst.write_eof()
        try:
            await asyncio.gather(copy(reader, target), copy(remote, writer))
        finally:
            target.close()
    except (ConnectionError, OSError):
        pass
    finally:
        writer.close()

async def main():
    inp, out = sys.argv[1:]
    subprocess.run(['ip','link','set','lo','up'],check=True)
    subprocess.run(['tc','qdisc','add','dev','lo','root','netem','delay','40ms','loss','1%'],check=True)
    tcp = await asyncio.start_server(lambda r,w:bridge(r,w,lambda:asyncio.open_unix_connection(out)), '127.0.0.1', 8123)
    unix = await asyncio.start_unix_server(lambda r,w:bridge(r,w,lambda:asyncio.open_connection('127.0.0.1',8123)), inp)
    os.chown(inp,int(os.environ["SUDO_UID"]),int(os.environ["SUDO_GID"]))
    os.chmod(inp,0o600)
    print('NETEM_READY',flush=True)
    async def counters():
        while True:
            await asyncio.sleep(15)
            stats=json.loads(subprocess.check_output(['tc','-s','-j','qdisc','show','dev','lo']))[0]
            print(json.dumps({key:stats.get(key) for key in ('kind','packets','drops','bytes')}),flush=True)
    async with tcp,unix: await asyncio.gather(tcp.serve_forever(),unix.serve_forever(),counters())
asyncio.run(main())
