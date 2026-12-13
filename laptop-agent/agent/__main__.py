"""deskos-agent CLI.

  python -m agent pair --server https://deskos.example.com --token da_...
  python -m agent run            # foreground; what the scheduled task runs
  python -m agent status         # print what would be sent, without sending
  python -m agent unpair
"""
import argparse
import asyncio
import json
import logging
import sys
from logging.handlers import RotatingFileHandler

from collectors import Collector
from communication.client import Unauthorized, run_forever
from config import store


def _logging(verbose: bool) -> None:
    handlers: list[logging.Handler] = [logging.StreamHandler()]
    log_file = store.config_path().parent / "agent.log"
    log_file.parent.mkdir(parents=True, exist_ok=True)
    handlers.append(RotatingFileHandler(log_file, maxBytes=512_000, backupCount=2))
    logging.basicConfig(level=logging.DEBUG if verbose else logging.INFO, handlers=handlers,
                        format="%(asctime)s %(levelname)s %(name)s %(message)s")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="deskos-agent")
    sub = p.add_subparsers(dest="cmd", required=True)
    pair = sub.add_parser("pair", help="save server URL and device token")
    pair.add_argument("--server", required=True)
    pair.add_argument("--token", required=True)
    run = sub.add_parser("run", help="connect and report telemetry")
    run.add_argument("-v", "--verbose", action="store_true")
    sub.add_parser("status", help="print one local snapshot")
    sub.add_parser("unpair", help="delete saved credentials")
    a = p.parse_args(argv)

    if a.cmd == "pair":
        if not a.server.startswith(("http://", "https://")):
            p.error("--server must start with http:// or https://")
        if a.server.startswith("http://") and not any(h in a.server for h in ("localhost", "127.0.0.1", "192.168.", "10.", ".local")):
            print("warning: plain http to a non-local server sends your token unencrypted; use https", file=sys.stderr)
        print(f"saved to {store.save(a.server, a.token)}")
        return 0
    if a.cmd == "unpair":
        path = store.config_path()
        path.unlink(missing_ok=True)
        print("credentials removed")
        return 0
    if a.cmd == "status":
        print(json.dumps(Collector().snapshot(track_apps=True, titles=False), indent=2))
        return 0

    _logging(a.verbose)
    creds = store.load()
    if not creds:
        print("not paired: run `deskos-agent pair --server URL --token TOKEN` first", file=sys.stderr)
        return 2
    server, token = creds
    collector = Collector()
    try:
        asyncio.run(run_forever(server, token, lambda cfg: collector.snapshot(cfg.track_active_apps, cfg.store_window_titles)))
    except Unauthorized as e:
        logging.error("%s", e)
        return 3
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
