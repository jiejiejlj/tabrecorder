"""Refresh the pinned, offline sherpa-onnx runtime. Not part of normal builds."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import sys
import tarfile

VENDOR = Path(__file__).resolve().parents[1] / "extension/asr/vendor"
ASSET = "sherpa-onnx-wasm-simd-v1.12.20-zh-en-asr-zipformer"
SHA256 = "e889207cd6a84973cbc028c05115cdd778ae8e277867b83169644be5b3a63c53"


def vendor(archive):
    with archive.open("rb") as src:
        digest = hashlib.sha256()
        for block in iter(lambda: src.read(1024 * 1024), b""):
            digest.update(block)
    if digest.hexdigest() != SHA256:
        raise ValueError(f"Expected {ASSET}.tar.bz2 from k2-fsa/sherpa-onnx v1.12.20")
    files = {}
    with tarfile.open(archive, "r|bz2") as src:
        for member in src:
            path = Path(member.name)
            if member.isfile() and path.parent == Path(ASSET) and path.suffix in {".wasm", ".js"}:
                files[path.name] = src.extractfile(member).read()
    bindings = files["sherpa-onnx-asr.js"].decode()
    bindings = bindings.replace("debug: 1,", "debug: 0,").replace(
        "decodingMethod: 'greedy_search'", "decodingMethod: 'modified_beam_search'")
    loader = files["sherpa-onnx-wasm-main-asr.js"].decode()
    # Replace only Emscripten's file offsets. No model bytes are bundled.
    start = loader.index('loadPackage({"files":') + len("loadPackage(")
    _, length = json.JSONDecoder().raw_decode(loader[start:])
    loader = loader[:start] + "modelIndex" + loader[start + length:]
    wasm = files["sherpa-onnx-wasm-main-asr.wasm"]
    data = base64.b64encode(gzip.compress(wasm, mtime=0)).decode()
    js = ("// sherpa-onnx v1.12.20. Modified by tools/vendor_asr.py. See NOTICES.txt.\n"
          + bindings + "\nfunction startSherpa(Module, modelIndex) {\n" + loader +
          "\n}\nconst sherpaGzip = '" + data + "';\n")
    VENDOR.mkdir(exist_ok=True)
    (VENDOR / "sherpa.js").write_text(js, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    vendor(Path(sys.argv[1]))
