#!/usr/bin/env python3
"""Pick one sample per media format from the Public folder into samples.json.

Read-only on Drive. Uses api() from ~/.claude/bin/gdrive.
"""
import importlib.machinery
import importlib.util
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

DRIVE_ID = "0ADoepFM5yEXtUk9PVA"
PUBLIC_ID = "11UtL96J_VNquozEXiqGXbsvCG5dSN-QY"
FOLDER = "application/vnd.google-apps.folder"
OUT = Path(__file__).with_name("samples.json")
MB = 1024 * 1024

VIDEO = {"MP4": (".mp4",), "AVI": (".avi",), "MPEG": (".mpg", ".mpeg"),
         "TS": (".ts", ".mts", ".m2ts"), "MOV": (".mov",)}
AUDIO = {"MP3": (".mp3",), "M4A": (".m4a",), "WAV": (".wav",),
         "AAC": (".aac",), "OGG": (".ogg",)}
PHOTO = {"JPEG": (".jpg", ".jpeg"), "TIFF": (".tif", ".tiff"), "NEF": (".nef",)}


def load_gdrive():
    sys.dont_write_bytecode = True
    path = str(Path.home() / ".claude/bin/gdrive")
    loader = importlib.machinery.SourceFileLoader("gdrive", path)
    module = importlib.util.module_from_spec(
        importlib.util.spec_from_loader("gdrive", loader))
    loader.exec_module(module)
    return module


def list_drive(api):
    params = {
        "corpora": "drive", "driveId": DRIVE_ID, "q": "trashed=false",
        "includeItemsFromAllDrives": "true", "supportsAllDrives": "true",
        "pageSize": "1000",
        "fields": "nextPageToken,incompleteSearch,"
                  "files(id,name,mimeType,size,parents)",
    }
    items = []
    while True:
        page = api("files", params)
        if page.get("incompleteSearch"):
            sys.exit("Drive returned an incomplete listing")
        items += page.get("files", [])
        print(f"\rlisted {len(items)}", end="", file=sys.stderr, flush=True)
        if "nextPageToken" not in page:
            print(file=sys.stderr)
            return items
        params["pageToken"] = page["nextPageToken"]


def public_files(items):
    children = defaultdict(list)
    for item in items:
        for parent in item.get("parents", []):
            children[parent].append(item)
    paths = {PUBLIC_ID: "Public"}
    queue, files = [PUBLIC_ID], []
    while queue:
        folder = queue.pop()
        for item in children[folder]:
            if item["mimeType"] == FOLDER:
                if item["id"] not in paths:
                    paths[item["id"]] = f"{paths[folder]}/{item['name']}"
                    queue.append(item["id"])
            elif not item["name"].startswith("._") and "size" in item:
                files.append({"id": item["id"], "name": item["name"],
                              "size": int(item["size"]),
                              "mimeType": item["mimeType"],
                              "folderId": folder, "folder": paths[folder]})
    return files


def of_type(files, extensions):
    return [f for f in files if f["name"].lower().endswith(extensions)]


def closest(files, target):
    """The file whose size is nearest a typical one, not an empty stub or a giant."""
    return min(files, key=lambda f: (abs(f["size"] - target), f["id"]), default=None)


def pick(files):
    result = {"video": [], "audio": [], "photo": [], "playlist": [],
              "missing": [], "counts": {}}
    for group, formats, target in (("video", VIDEO, 50 * MB),
                                   ("audio", AUDIO, 8 * MB),
                                   ("photo", PHOTO, 8 * MB)):
        for label, extensions in formats.items():
            found = of_type(files, extensions)
            result["counts"][label] = len(found)
            if found:
                result[group].append({"format": label, **closest(found, target)})
            else:
                result["missing"].append(label)

    audio_all = of_type(files, sum(AUDIO.values(), ()))
    big = closest([f for f in audio_all if f["size"] > 100 * MB], 120 * MB)
    if big:
        label = big["name"].rsplit(".", 1)[1].upper()
        result["audio"].append({"format": f"{label} over 100 MB", **big})
    else:
        result["missing"].append("audio over 100 MB")

    folders = defaultdict(list)
    for f in of_type(files, AUDIO["MP3"]):
        if MB <= f["size"] <= 20 * MB:
            folders[f["folderId"]].append(f)
    eligible = [sorted(v, key=lambda f: f["name"]) for v in folders.values()
                if len(v) >= 3]
    if eligible:
        best = min(eligible, key=lambda v: (sum(f["size"] for f in v[:3]), v[0]["id"]))
        result["playlist"] = [{"format": "MP3", **f} for f in best[:3]]
    else:
        result["missing"].append("three MP3 in one folder")
    return result


def main():
    api = load_gdrive().api
    files = public_files(list_drive(api))
    result = pick(files)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2))
    print(f"files under Public: {len(files)}")
    print("counts:", result["counts"])
    print("missing:", result["missing"] or "none")
    print("extensions:", Counter(
        f["name"].rsplit(".", 1)[-1].lower() for f in files if "." in f["name"]
    ).most_common(25))
    for group in ("video", "audio", "playlist", "photo"):
        for f in result[group]:
            print(f"{group:8} {f['format']:18} {f['size'] / MB:9.1f} MB  "
                  f"{f['id']}  {f['folder']}/{f['name']}")


if __name__ == "__main__":
    main()
