#!/usr/bin/env python3
# Copies of the pictures agents sent, for Lumify's cards: image() reads only from the
# Herdr home, so each picture gets a copy (<side> px on its long side, PNG) in a folder
# there, named by its path, size, modification time and side. sips makes them on macOS,
# System.Drawing (one PowerShell for all) on Windows; where neither works, the picture
# is copied whole. lumiherd-prompts/stage.py is the same for the Timeline, at one size.
#   pictures.py <folder> <side> <path>...
# prints JSON {path: file name in <folder>, or null when it can't be read}.
# Copies not used for two weeks go.
import hashlib, json, os, shutil, subprocess, sys, time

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
            subprocess.run(["sips", "-s", "format", "png", "-Z", str(SIDE), src, "--out", dst], capture_output=True)
    elif os.name == "nt":
        feed = "\n".join(f"{s}\t{d}" for s, d in jobs)
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", PS], input=feed, capture_output=True, text=True)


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
    json.dump(out, sys.stdout)


main()
