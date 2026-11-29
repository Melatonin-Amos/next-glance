"""Pack the verified BodyParts3D subset into an offline browser asset.

Input directory holds OrganUI's brain.glb and model-manifest.json, and the seven
selected OBJ files from the DBCLS archive. Only left hemisphere structures
are included. Coordinate and attribution notes are in assets/ATTRIBUTION.md.
"""

import argparse
import base64
import hashlib
import json
from pathlib import Path
import struct

import numpy as np


GLB_SHA256 = "1e8d62f8579c195a85cf81790cd74b7d1d158e182f418767668089e209f0c478"
ATLAS_MESHES = ("left-frontal", "left-parietal", "left-temporal", "left-occipital", "left-hippocampus")
REGIONS = {"dlpfc": "FJ1787", "ag": "FJ1732", "ifg": "FJ1744", "mtg": "FJ1789", "amy": "FJ1753"}
QUANTIZATION = 10000


def load_glb(path):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != GLB_SHA256:
        raise ValueError("Unexpected brain.glb release")
    magic, version, expected_size = struct.unpack_from("<4sII", data, 0)
    if (magic, version, expected_size) != (b"glTF", 2, len(data)):
        raise ValueError("Invalid glTF container")
    length, kind = struct.unpack_from("<I4s", data, 12)
    if kind != b"JSON" or struct.unpack_from("<4s", data, 24 + length)[0] != b"BIN\x00":
        raise ValueError("Unexpected chunk layout")
    return json.loads(data[20:20 + length]), memoryview(data)[28 + length:]


def glb_array(document, binary, index):
    accessor = document["accessors"][index]
    view = document["bufferViews"][accessor["bufferView"]]
    dtype = np.dtype({5126: "<f4", 5125: "<u4", 5123: "<u2"}[accessor["componentType"]])
    count = accessor["count"]
    width = {"VEC3": 3, "SCALAR": 1}[accessor["type"]]
    stride = view.get("byteStride", width * dtype.itemsize)
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    return np.ndarray((count, width), dtype, buffer=binary, offset=start, strides=(stride, dtype.itemsize))


def read_obj(path, center, scale):
    vertices, faces = [], []
    for row in path.read_text().splitlines():
        parts = row.split()
        if not parts:
            continue
        if parts[0] == "v":
            vertices.append([float(value) for value in parts[1:4]])
        if parts[0] == "f":
            polygon = [int(value.split("/", 1)[0]) - 1 for value in parts[1:]]
            for index in range(1, len(polygon) - 1):
                faces.extend((polygon[0], polygon[index], polygon[index+1]))
    verts = (np.array(vertices) - center) * scale
    return np.column_stack((verts[:, 0], verts[:, 2], -verts[:, 1])), np.array(faces)


def bundle(positions, indices, name):
    if len(positions) >= 65536 or not np.isfinite(positions).all():
        raise ValueError(f"Unexpected coordinate count for {name}")
    quantized = np.rint(positions * QUANTIZATION)
    if np.abs(quantized).max() >= 32768 or indices.min() < 0 or indices.max() >= len(positions):
        raise ValueError(f"Unexpected mesh bounds for {name}")
    return {
        "name": name,
        "vertices": base64.b64encode(quantized.astype("<i2").tobytes()).decode(),
        "faces": base64.b64encode(indices.astype("<u2").tobytes()).decode(),
    }


def pack(source):
    model, binary = load_glb(source / "brain.glb")
    manifest = json.loads((source / "model-manifest.json").read_text())
    transform = manifest["transform"]
    meshes = []
    for mesh in model["meshes"]:
        if mesh["name"] not in ATLAS_MESHES:
            continue
        primitive = mesh["primitives"][0]
        pos = glb_array(model, binary, primitive["attributes"]["POSITION"])
        indices = glb_array(model, binary, primitive["indices"]).flatten()
        meshes.append(bundle(pos, indices, mesh["name"]))
    for name, element in (("left-insula", "FJ1748"), ("left-white-matter", "FJ1758")):
        pos, indices = read_obj(source / (element + ".obj"), np.array(transform["centerMm"]), transform["scale"])
        meshes.append(bundle(pos, indices, name))
    anchors = {}
    for key, part in REGIONS.items():
        pos, indices = read_obj(source / (part + ".obj"), np.array(transform["centerMm"]), transform["scale"])
        if key == "amy":
            meshes.append(bundle(pos, indices, "left-amygdala"))
            pin = pos.mean(axis=0)
        else:
            # Move the mean of each selected cortical region to its lateral surface.
            x = np.quantile(pos[:, 0], .77)
            lateral = pos[pos[:, 0] >= x]
            pin = lateral.mean(axis=0)
        anchors[key] = [round(float(value), 4) for value in pin]
    return {"scale": QUANTIZATION, "pins": anchors, "meshes": meshes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    arguments = parser.parse_args()
    data = pack(arguments.source)
    arguments.output.write_text("/* CC BY 4.0 anatomy subset. See ATTRIBUTION.md. */\nwindow.RethinkBrainAsset = " +
                                json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(len(data["meshes"]), "structures", data["pins"])


if __name__ == "__main__":
    main()
