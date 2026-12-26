"""The same public faces, in the same order, wherever it runs: everybody with ten or more frontal photos and
5,600 photos of the rest. `pack2.py` keeps them in memory; here they go to a folder that is erased afterwards.

    python library.py <folder with lfw/*.tar and cplfw/*.tar> <output folder>     0000000.jpg, 0000001.jpg …
Without an output folder it only prints a sum of the choice, to compare two machines.
"""
import hashlib
import os
import re
import sys
import tarfile

import numpy as np


def members(folder):
    for kind, name in enumerate(("lfw", "cplfw")):
        for shard in sorted(os.listdir(os.path.join(folder, name))):
            with tarfile.open(os.path.join(folder, name, shard)) as archive:
                for member in archive:
                    if member.isfile() and member.name.endswith(".jpg"):
                        yield kind, member.name, archive.extractfile(member).read()


def person(path):
    base = os.path.basename(path).rsplit(".", 1)[0]
    found = re.match(r"(.+)_(\d+)$", base)
    return found.group(1) if found else base


def choice(names, kinds):
    who, count = np.unique(names[kinds == 0], return_counts=True)
    big = np.isin(names, who[count >= 10])
    return np.sort(np.r_[np.flatnonzero(big), np.random.default_rng(1).permutation(np.flatnonzero(~big))[:5600]])


if __name__ == "__main__":
    listed = [(kind, person(path)) for kind, path, _ in members(sys.argv[1])]
    kinds, names = np.array([k for k, _ in listed]), np.array([n for _, n in listed])
    keep = choice(names, kinds)
    print(len(keep), hashlib.sha256(keep.astype(np.int64).tobytes()).hexdigest()[:16])
    if len(sys.argv) > 2:
        place = {int(at): i for i, at in enumerate(keep)}
        os.makedirs(sys.argv[2], exist_ok=True)
        for at, (_, _, data) in enumerate(members(sys.argv[1])):
            if at in place:
                with open(os.path.join(sys.argv[2], f"{place[at]:07d}.jpg"), "wb") as f:
                    f.write(data)
        # Five frontal examples of each person, for the second test of apple/main.swift.
        who, people = names[keep], kinds[keep] == 0
        rng, rows = np.random.default_rng(5), []
        for one in np.unique(who[people]):
            own = np.flatnonzero((who == one) & people)
            if len(own) >= 10:
                rows += [int(x) for x in rng.permutation(own)[:5]]
        with open(os.path.join(sys.argv[2], "examples.txt"), "w") as f:
            f.write("\n".join(map(str, rows)))
