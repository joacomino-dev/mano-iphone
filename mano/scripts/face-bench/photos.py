"""Public photos as they come, with the whole head, to try the app's own code on them (whole/main.swift).

    python photos.py <output folder>      writes 000000.jpg …, people.txt (index, person, kind) and a curl list

Everybody with ten or more frontal photos (up to twelve of them), their photos from the side (CPLFW) and of
other years (CALFW), and strangers. LFW, CPLFW and CALFW, prepared by marcelohaps. Erase them afterwards.
"""
import json
import os
import random
import re
import sys
import urllib.request

HOST = "https://huggingface.co"


def files(name, only=""):
    with urllib.request.urlopen(f"{HOST}/api/datasets/marcelohaps/{name}") as answer:
        listed = [x["rfilename"] for x in json.load(answer)["siblings"]]
    return sorted(x for x in listed if x.endswith(".jpg") and x.startswith(only))


def person(path):
    return re.sub(r"_\d+$", "", os.path.basename(path)[:-4])


out, dice = sys.argv[1], random.Random(5)
sets = [("lfw", files("lfw")), ("cplfw", files("cplfw")), ("calfw", files("calfw", "raw/"))]
own = [{} for _ in sets]
for kind, (_, paths) in enumerate(sets):
    for path in paths:
        own[kind].setdefault(person(path), []).append(path)
known = sorted(p for p, paths in own[0].items() if len(paths) >= 10)
others = dice.sample(sorted(set(own[0]) & set(own[1]) - set(known)), 600)
number, rows = {p: i for i, p in enumerate(known + others)}, []
for p in known + others:
    for kind, (name, _) in enumerate(sets):
        paths = own[kind].get(p, [])
        if p in known:
            paths = dice.sample(paths, min(12, len(paths)))
        elif kind == 2:
            paths = []
        rows += [(number[p], kind, f"{HOST}/datasets/marcelohaps/{name}/resolve/main/{path}") for path in paths]
dice.shuffle(rows)
os.makedirs(out, exist_ok=True)
with open(f"{out}/people.txt", "w") as f:
    f.write("\n".join(f"{i} {who} {kind}" for i, (who, kind, _) in enumerate(rows)))
with open(f"{out}/curl.txt", "w") as f:
    f.write("\n".join(f'url = "{url}"\noutput = "{out}/{i:06d}.jpg"' for i, (_, _, url) in enumerate(rows)))
print(len(known), "people,", len(others), "strangers,", len(rows), "photos")
