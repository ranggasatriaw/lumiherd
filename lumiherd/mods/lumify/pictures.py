#!/usr/bin/env python3
# Copies of the pictures agents sent, for Lumify's cards: image() reads only from the
# Herdr home, so each picture gets a copy (<side> px on its long side, PNG) in a folder
# there, named by its path, size, modification time and side. sips makes them on macOS,
# System.Drawing (one PowerShell for all) on Windows; where neither works, the picture
# is copied whole. lumiherd-prompts/stage.py is the same for the Timeline, at one size.
#   pictures.py <folder> <side> <path>...
# prints JSON {path: {name: file name in <folder>, width, height}, or null when it can't be
# read}; width and height are null for one copied whole that isn't a PNG.
# Copies not used for two weeks go.
import hashlib, json, os, re, shutil, struct, subprocess, sys, time

SIDE = int(sys.argv[2])
PS = r"""
Add-Type -AssemblyName System.Drawing
foreach ($line in [Console]::In.ReadToEnd() -split "`n") {
  $p = $line.TrimEnd("`r") -split "`t"
  if ($p.Count -ne 2) { continue }
  try {
    $img = [System.Drawing.Image]::FromFile($p[0])
    $k = [Math]::Min(1.0, %d / [Math]::Max($img.Width, $img.Height))
    $w = [Math]::Max(1, [int]($img.Width * $k)); $h = [Math]::Max(1, [int]($img.Height * $k))
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($img, 0, 0, $w, $h)
    $bmp.Save($p[1], [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose(); $img.Dispose()
  } catch {}
}
""" % SIDE


def shrink(jobs):
    """Small PNGs for [(source, target)]; a target left missing wasn't made."""
    if not jobs:
        return
    if sys.platform == "darwin":
        for src, dst in jobs:
            # -Z enlarges a smaller picture too.
            told = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", src], capture_output=True, text=True, errors="replace").stdout
            long = max([int(n) for n in re.findall(r"pixel(?:Width|Height): (\d+)", told)] or [SIDE])
            subprocess.run(["sips", "-s", "format", "png", "-Z", str(min(SIDE, long)), src, "--out", dst], capture_output=True)
    elif os.name == "nt":
        feed = "\n".join(f"{s}\t{d}" for s, d in jobs)
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", PS], input=feed, capture_output=True, text=True)


def size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    png = head[:8] == b"\x89PNG\r\n\x1a\n" and len(head) == 24
    return struct.unpack(">II", head[16:24]) if png else (None, None)


def main():
    dest, paths = sys.argv[1], sys.argv[3:]
    os.makedirs(dest, exist_ok=True)
    out, jobs = {}, []
    for p in paths:
        try:
            st = os.stat(p)
        except OSError:
            out[p] = None
            continue
        base = hashlib.sha1(f"{p}\t{st.st_size}\t{st.st_mtime_ns}\t{SIDE}".encode("utf-8", "replace")).hexdigest()[:16]
        whole = base + (os.path.splitext(p)[1].lower()[:6] or ".img")
        have = next((n for n in (base + ".png", whole) if os.path.exists(os.path.join(dest, n))), None)
        if have:
            os.utime(os.path.join(dest, have))
            out[p] = have
        else:
            jobs.append((p, os.path.join(dest, base + ".png"), whole))
    shrink([(src, dst) for src, dst, _ in jobs])
    for src, dst, whole in jobs:
        if os.path.exists(dst) and os.path.getsize(dst) > 0:
            out[src] = os.path.basename(dst)
            continue
        try:
            shutil.copyfile(src, os.path.join(dest, whole) + ".part")
            os.replace(os.path.join(dest, whole) + ".part", os.path.join(dest, whole))
            out[src] = whole
        except OSError:
            out[src] = None
    old = time.time() - 14 * 86400
    for f in os.listdir(dest):
        try:
            if os.path.getmtime(os.path.join(dest, f)) < old:
                os.remove(os.path.join(dest, f))
        except OSError:
            pass
    found = {}
    for p, name in out.items():
        width, height = size(os.path.join(dest, name)) if name else (None, None)
        found[p] = {"name": name, "width": width, "height": height} if name else None
    json.dump(found, sys.stdout)


main()
