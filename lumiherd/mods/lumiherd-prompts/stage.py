#!/usr/bin/env python3
# Thumbnails for the Timeline's Pictures view: image() reads only from the Herdr
# home, so each picture is copied into a folder there, named by its path, size and
# modification time (a changed file gets a new copy).
#   stage.py <folder> <path>...
# prints JSON {path: file name in <folder>, or null when it can't be read}.
# Copies older than two weeks go.
import hashlib, json, os, shutil, sys, time

dest, paths = sys.argv[1], sys.argv[2:]
os.makedirs(dest, exist_ok=True)
out = {}
for p in paths:
    try:
        st = os.stat(p)
        ext = os.path.splitext(p)[1].lower()[:6] or ".img"
        name = hashlib.sha1(f"{p}\t{st.st_size}\t{st.st_mtime_ns}".encode("utf-8", "replace")).hexdigest()[:16] + ext
        target = os.path.join(dest, name)
        if not os.path.exists(target):
            shutil.copyfile(p, target + ".part")
            os.replace(target + ".part", target)
        else:
            os.utime(target)
        out[p] = name
    except OSError:
        out[p] = None
old = time.time() - 14 * 86400
for f in os.listdir(dest):
    try:
        if os.path.getmtime(os.path.join(dest, f)) < old:
            os.remove(os.path.join(dest, f))
    except OSError:
        pass
json.dump(out, sys.stdout)
