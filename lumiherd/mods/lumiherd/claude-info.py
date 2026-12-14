#!/usr/bin/env python3
# What the sidebar shows under each Claude Code agent, read from Claude Code's
# own files (no status line involved):
#   ~/.claude/sessions/<pid>.json   each running Claude Code: its session and folder,
#                                   and whether Remote Control is on (bridgeSessionId)
#   the process's HC_TERMINAL_ID    which Herdr terminal it runs in
#   ~/.claude/projects/<folder>/<session>.jsonl   its conversation: model, effort
#                                   (the last API request), context (the last reply's
#                                   input tokens, as a share of the window Claude
#                                   Code compacts at), when the prompt cache runs out,
#                                   when it last replied, ultracode, the folder
#                                   it works in now (a worktree it entered: its
#                                   process stays where it started), your last
#                                   prompt to it and when, and the pictures it sent
#                                   you (SendUserFile) since that prompt
#   ~/.claude/settings.json         autoCompactWindow, when set: that window (400k
#                                   otherwise)
# Writes ~/.cache/lumiherd/agents/<terminal>.json for each (only when it changed) and
# prints them all as one JSON object keyed by terminal. Python 3, standard library.
import glob, json, os, re, subprocess, sys, time
from datetime import datetime

HOME = os.path.expanduser("~")
OUT = os.path.join(HOME, ".cache", "lumiherd", "agents")
TAIL = 4 * 1024 * 1024  # enough of the conversation's end for the last reply and request


WINDOWS = os.name == "nt"


def win_process(pid, access):
    import ctypes
    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.OpenProcess.restype = ctypes.c_void_p
    h = k.OpenProcess(access, False, pid)
    return k, h


def alive(pid):
    if WINDOWS:
        # os.kill(pid, 0) is a Ctrl+C on Windows (CTRL_C_EVENT is 0).
        import ctypes
        k, h = win_process(pid, 0x1000)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return False
        code = ctypes.c_ulong()
        ok = k.GetExitCodeProcess(ctypes.c_void_p(h), ctypes.byref(code))
        k.CloseHandle(ctypes.c_void_p(h))
        return bool(ok) and code.value == 259  # STILL_ACTIVE
    try:
        os.kill(pid, 0)
        return True
    except PermissionError:
        return True
    except (OSError, ValueError):
        return False


def windows_environ(pid):
    # Windows has no ps and no /proc: the environment block is read from the
    # process's memory (PEB -> RTL_USER_PROCESS_PARAMETERS), 64-bit offsets.
    import ctypes
    k, h = win_process(pid, 0x1000 | 0x0010)  # QUERY_LIMITED_INFORMATION | VM_READ
    if not h:
        return b""
    h = ctypes.c_void_p(h)
    try:
        info = (ctypes.c_void_p * 6)()  # PROCESS_BASIC_INFORMATION; [1] is PebBaseAddress
        if ctypes.WinDLL("ntdll").NtQueryInformationProcess(h, 0, info, ctypes.sizeof(info), None) != 0:
            return b""

        def mem(addr, size):
            buf = ctypes.create_string_buffer(size)
            n = ctypes.c_size_t()
            if not k.ReadProcessMemory(h, ctypes.c_void_p(addr), buf, size, ctypes.byref(n)):
                raise OSError(ctypes.get_last_error())
            return buf.raw[:n.value]

        ptr = lambda addr: int.from_bytes(mem(addr, 8), "little")
        params = ptr(info[1] + 0x20)
        env, size = ptr(params + 0x80), ptr(params + 0x3F0)
        return mem(env, min(size, 1 << 20)).decode("utf-16-le", "replace").encode()
    except Exception:
        return b""
    finally:
        k.CloseHandle(h)


def terminal_of(pid):
    # Linux: the process's environment; macOS: ps shows it for your own processes.
    if WINDOWS:
        for kv in windows_environ(pid).split(b"\0"):
            if kv.startswith(b"HC_TERMINAL_ID="):
                return kv.split(b"=", 1)[1].decode()
        return None
    try:
        with open(f"/proc/{pid}/environ", "rb") as f:
            for kv in f.read().split(b"\0"):
                if kv.startswith(b"HC_TERMINAL_ID="):
                    return kv.split(b"=", 1)[1].decode()
        return None
    except FileNotFoundError:
        pass
    except OSError:
        return None
    try:
        out = subprocess.run(["ps", "-wwE", "-p", str(pid), "-o", "command="], capture_output=True, text=True, timeout=3).stdout
        m = re.search(r"(?:^|\s)HC_TERMINAL_ID=(\S+)", out)
        return m.group(1) if m else None
    except Exception:
        return None


def transcript_of(session, cwd):
    if not session:
        return None
    if cwd:
        p = os.path.join(HOME, ".claude", "projects", re.sub(r"[^A-Za-z0-9]", "-", cwd), f"{session}.jsonl")
        if os.path.isfile(p):
            return p
    found = glob.glob(os.path.join(HOME, ".claude", "projects", "*", f"{session}.jsonl"))
    if found:
        return found[0]
    # A new conversation (just after /clear) has no file until its first message:
    # its path still says which one it is.
    return os.path.join(HOME, ".claude", "projects", re.sub(r"[^A-Za-z0-9]", "-", cwd), f"{session}.jsonl") if cwd else None


def seconds(ts):
    try:
        return int(datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp())
    except Exception:
        return None


def model_name(mid):
    # "claude-opus-5-5" -> "Opus 5.5"; Bedrock's "us.anthropic.claude-opus-5-5-v1:0" too.
    if not mid:
        return None
    m = re.search(r"claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?![\d])", mid)
    if not m:
        return mid
    return f"{m.group(1).capitalize()} {m.group(2)}{'.' + m.group(3) if m.group(3) else ''}"


COMPACT = 400_000  # Claude Code's auto-compact window unless a setting says otherwise


def compact_window():
    # autoCompactWindow in settings.json, when it's a size (not "auto").
    try:
        w = json.load(open(os.path.join(HOME, ".claude", "settings.json"), encoding="utf-8-sig")).get("autoCompactWindow")
    except Exception:
        w = None
    return w if type(w) is int and w >= 100_000 else COMPACT


def window(mid, used):
    # What the context is measured against: where Claude Code compacts the
    # conversation on its own, when that comes before the model's window (1M for
    # [1m] models and the 5 family on; 200k before). A conversation past that point
    # runs with a wider one this can't read (/autocompact saves it per model, an
    # environment variable can set it): then the model's window.
    m = re.search(r"claude-[a-z]+-(\d+)", mid or "")
    full = 1_000_000 if (mid and "[1m]" in mid) or (m and int(m.group(1)) >= 5) else 200_000
    if used > full:
        full = 1_000_000
    w = min(full, compact_window())
    return full if used > w else w


def said(j):
    """What the person typed, for a user entry that is a prompt: not a tool's result,
    a command's output, a reminder Claude Code added, or a subagent's."""
    if j.get("type") != "user" or j.get("isSidechain") or j.get("isMeta"):
        return None
    content = (j.get("message") or {}).get("content")
    if isinstance(content, list):
        if any(isinstance(b, dict) and b.get("type") == "tool_result" for b in content):
            return None
        content = " ".join(b.get("text", "") for b in content if isinstance(b, dict) and b.get("type") == "text")
    if not isinstance(content, str):
        return None
    text = content.strip()
    return None if not text or text.startswith("<") else text


def read(path):
    with open(path, "rb") as f:
        f.seek(0, 2)
        size = f.tell()
        f.seek(max(0, size - TAIL))
        data = f.read()
    lines = data.split(b"\n")
    if size > TAIL:
        lines = lines[1:]
    reply = request = prompt = None
    ultra = None
    cwd = None
    images = []
    for raw in reversed(lines):
        if reply and request and prompt and ultra is not None and cwd is not None:
            break
        if not raw.strip():
            continue
        if cwd is None and b'"cwd":"' in raw:
            # The session's folder as of its last entry (not a subagent's own).
            try:
                j = json.loads(raw)
            except Exception:
                j = {}
            if isinstance(j.get("cwd"), str) and j["cwd"] and not j.get("isSidechain"):
                cwd = j["cwd"]
        if ultra is None and b"Ultracode o" in raw and b'"content":"<local-command-stdout>' in raw:
            # Only /effort's own output counts: a user entry whose content is
            # the command's stdout as a plain string. The same words inside a
            # tool result (a file that quotes it) or assistant text don't.
            try:
                j = json.loads(raw)
            except Exception:
                j = {}
            text = (j.get("message") or {}).get("content") if j.get("type") == "user" and not j.get("isSidechain") else None
            if isinstance(text, str) and text.startswith("<local-command-stdout>"):
                hit = re.findall(r"Ultracode o(n|ff)", text)
                if hit:
                    ultra = hit[-1] == "n"
        if prompt is None and b'"isImage":true' in raw and b'"toolUseResult"' in raw:
            # Read newest first, so until the prompt is reached these came after it.
            try:
                j = json.loads(raw)
            except Exception:
                j = {}
            r = j.get("toolUseResult") if not j.get("isSidechain") else None
            files = r.get("attachments") if isinstance(r, dict) else None
            for f in reversed(files if isinstance(files, list) else []):
                if isinstance(f, dict) and f.get("isImage") and isinstance(f.get("path"), str) and len(images) < 8:
                    images.append({"path": f["path"], "at": seconds(j.get("timestamp") or "")})
        if prompt is None and b'"type":"user"' in raw:
            try:
                j = json.loads(raw)
            except Exception:
                j = {}
            text = said(j)
            if text:
                prompt = (text[:400], seconds(j.get("timestamp") or ""))
        if (reply is None and b'"type":"assistant"' in raw) or (request is None and b'"type":"api-request"' in raw):
            try:
                j = json.loads(raw)
            except Exception:
                continue
            if j.get("type") == "assistant" and reply is None and (j.get("message") or {}).get("usage") and not j.get("isSidechain"):
                reply = j
            elif j.get("type") == "api-request" and request is None and j.get("querySource", "repl_main_thread") == "repl_main_thread":
                request = j
    info = {"model": None, "id": None, "effort": None, "ultracode": bool(ultra), "lastAt": None, "context": None, "cacheUntil": None, "transcript": path, "cwd": cwd,
            "prompt": prompt[0] if prompt else None, "promptAt": prompt[1] if prompt else None, "images": images}
    params = (request or {}).get("params") or {}
    mid = params.get("model") or ((reply or {}).get("message") or {}).get("model")
    info["id"] = mid
    info["model"] = model_name(mid)
    effort = (params.get("output_config") or {}).get("effort") or (params.get("effort") or {}).get("effort")
    info["effort"] = effort if isinstance(effort, str) else None
    if reply:
        u = reply["message"]["usage"]
        used = (u.get("input_tokens") or 0) + (u.get("cache_creation_input_tokens") or 0) + (u.get("cache_read_input_tokens") or 0)
        info["context"] = round(used * 100 / window(mid, used))
        at = seconds(reply.get("timestamp") or "")
        info["lastAt"] = at
        cc = u.get("cache_creation") or {}
        ttl = 3600 if (cc.get("ephemeral_1h_input_tokens") or 0) > 0 else 300
        info["cacheUntil"] = at + ttl if at else None
    return info


def main():
    os.makedirs(OUT, exist_ok=True)
    found = {}
    for f in glob.glob(os.path.join(HOME, ".claude", "sessions", "*.json")):
        try:
            s = json.load(open(f))
            pid = int(s.get("pid"))
        except Exception:
            continue
        if not alive(pid):
            continue
        term = terminal_of(pid)
        if not term or not re.fullmatch(r"[A-Za-z0-9_.-]+", term):
            continue
        path = transcript_of(s.get("sessionId"), s.get("cwd"))
        if not path:
            continue
        try:
            found[term] = read(path) if os.path.isfile(path) else {"model": None, "id": None, "effort": None, "ultracode": False,
                "lastAt": None, "context": None, "cacheUntil": None, "transcript": path}
        except Exception:
            continue
        found[term]["remote"] = bool(s.get("bridgeSessionId"))
    for term, info in found.items():
        dest = os.path.join(OUT, f"{term}.json")
        text = json.dumps(info, separators=(",", ":"))
        try:
            if open(dest).read() == text:
                continue
        except OSError:
            pass
        tmp = dest + ".tmp"
        with open(tmp, "w") as f:
            f.write(text)
        os.replace(tmp, dest)
    # Terminals no Claude Code runs in any more: their file goes (only this
    # script's: Antigravity's status line keeps its own here too).
    for dest in glob.glob(os.path.join(OUT, "*.json")):
        if os.path.basename(dest)[:-5] in found or time.time() - os.path.getmtime(dest) <= 60:
            continue
        try:
            mine = "/.claude/projects/" in (json.load(open(dest)).get("transcript") or "").replace(os.sep, "/")
        except Exception:
            mine = False
        if mine:
            try:
                os.remove(dest)
            except OSError:
                pass
    json.dump(found, sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    main()
