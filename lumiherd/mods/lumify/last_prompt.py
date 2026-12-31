# The last prompt of a Claude Code transcript, as lumiherd-prompts/prompts.py reads it:
# a session's prompts can be megabytes, so only this one comes back (as JSON, or null).
#   python -c <this file> <prompts.py's text> <transcript>
import contextlib, io, json, sys
src = sys.argv.pop(1)
out = io.StringIO()
with contextlib.redirect_stdout(out):
    exec(compile(src, "prompts.py", "exec"), {"__name__": "__main__"})
prompts = json.loads(out.getvalue()).get("prompts") or []
# Claude Code adds notes of its own as user entries ("<tag> The conversation was
# summarized"): after the reply they would hide it.
while prompts and not prompts[-1]["reply"] and prompts[-1]["text"].startswith("<"):
    prompts.pop()
print(json.dumps(prompts[-1] if prompts else None))
