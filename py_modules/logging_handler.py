import logging
import os
import subprocess

LOG = "/tmp/WM3FanControl_systemd.log"
LOG_TAG = "wm3fancontrol"


class SystemdHandler(logging.Handler):
    PRIORITY_MAP = {
        logging.DEBUG: "7",
        logging.INFO: "6",
        logging.WARNING: "4",
        logging.ERROR: "3",
        logging.CRITICAL: "2",
    }

    def emit(self, record):
        msg = self.format(record)
        priority = self.PRIORITY_MAP.get(record.levelno, "6")
        try:
            env = os.environ.copy()
            env["LD_LIBRARY_PATH"] = ""
            subprocess.run(
                ["systemd-cat", "-t", LOG_TAG, "-p", priority],
                input=msg,
                text=True,
                env=env,
            )
        except Exception as e:
            self.write_log(f"systemd-cat error: {e}")

    def write_log(self, msg):
        try:
            with open(LOG, "a") as f:
                f.write(msg)
                f.write("\n")
        except Exception as e:
            print(e)
