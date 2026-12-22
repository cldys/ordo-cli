"""Run a CLI in a controlling terminal and send keys after prompts appear."""

import errno
import fcntl
import json
import os
import select
import signal
import struct
import sys
import termios
import time


def interact(pid, terminal, steps):
    deadline = time.monotonic() + 45
    pending = bytearray()
    while True:
        remaining = deadline - time.monotonic()
        if remaining <= 0 or not select.select([terminal], [], [], remaining)[0]:
            raise TimeoutError("terminal did not finish")
        try:
            data = os.read(terminal, 65536)
        except OSError as exc:
            if exc.errno != errno.EIO:
                raise
            break
        if not data:
            break
        sys.stdout.buffer.write(data)
        sys.stdout.buffer.flush()
        if steps:
            pending.extend(data)
            prompt, keys = steps[0]
            if prompt.encode() in pending:
                os.write(terminal, keys.encode())
                pending.clear()
                steps.pop(0)
    _, status = os.waitpid(pid, 0)
    if steps:
        raise AssertionError("missing prompt " + steps[0][0])
    return os.waitstatus_to_exitcode(status)


steps = json.loads(sys.argv[1])
pid, terminal = os.forkpty()
if pid == 0:
    fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack("HHHH", 48, 160, 0, 0))
    os.execv(sys.argv[2], sys.argv[2:])

try:
    code = interact(pid, terminal, steps)
except TimeoutError:
    os.killpg(pid, signal.SIGKILL)
    os.waitpid(pid, 0)
    raise
finally:
    os.close(terminal)
sys.exit(128 - code if code < 0 else code)
