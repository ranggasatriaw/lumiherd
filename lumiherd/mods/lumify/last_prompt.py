# The last prompt of a Claude Code transcript, as lumiherd-prompts/prompts.py reads it,
# as JSON, or null. A transcript can be gigabytes, so prompts.py gets its last few MB,
# and more only while the last prompt isn't in them.
#   python -c <this file> <prompts.py's text> <transcript>
import contextlib, io, json, os, sys
src = compile(sys.argv.pop(1), "prompts.py", "exec")
path, size, tail = sys.argv[1], os.path.getsize(sys.argv[1]), 4_000_000


def end_of(name, *_args, **how):
    f = open(name, "rb")
    if tail < size:
        f.seek(size - tail)
        f.readline()
    return io.TextIOWrapper(f, **how)


while True:
    sys.argv[1], out = path, io.StringIO()
    with contextlib.redirect_stdout(out):
        exec(src, {"__name__": "__main__", "open": end_of})
    prompts = json.loads(out.getvalue()).get("prompts") or []
    # Claude Code adds notes of its own as user entries ("<tag> The conversation was
    # summarized"): after the reply they would hide it.
    while prompts and not prompts[-1]["reply"] and prompts[-1]["text"].startswith("<"):
        prompts.pop()
    # The first one read may be a message queued during a prompt that began before it.
    if len(prompts) > 1 or tail >= size:
        break
    tail *= 4
print(json.dumps(prompts[-1] if prompts else None))
