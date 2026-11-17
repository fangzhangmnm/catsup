# test/file-format/official-check.py —— 官方 safetensors 库读 lib/file-format 写的工程文件（第 2 集刀 3 第二段甲；手动跑）。
# created 2026-11-17 by Claude Opus 5.5（Catsup小弟）；第二段乙后一半加 I64（edited by Claude Opus 5.5 2026-11-17）
# 用法：先 node test/file-format/official-check.ts <文件夹>，再 ~/venvs/pytorch/bin/python -I test/file-format/official-check.py <文件夹>
# 每个 .safetensors：① safetensors.numpy.load（整段字节）读得开；② 每个数组的 sha256 和我们自己的读法一样；
# ③ 数有几个数组没对齐在自己的宽度上（名单排最前的代价）；④ 拆出来存成文件，safe_open 走内存映射：numpy、torch 各读一遍、比哈希。
import hashlib, json, os, sys, tempfile, zipfile
from safetensors.numpy import load
from safetensors import safe_open

WIDTH = {"F64": 8, "I64": 8, "I32": 4, "U8": 1, "BOOL": 1}   # I64：第二段乙（64 位整数格）

def main(folder: str) -> int:
    ours = json.load(open(os.path.join(folder, "ours.json")))
    bad = 0; arrays = 0; misaligned = 0; blocks = 0
    try:
        import torch  # noqa: F401
        have_torch = True
    except Exception:  # noqa: BLE001
        have_torch = False
    for name, entries in sorted(ours.items()):
        with zipfile.ZipFile(os.path.join(folder, name)) as z:
            for path, hashes in sorted(entries.items()):
                b = z.read(path); blocks += 1
                n = int.from_bytes(b[:8], "little")
                h = json.loads(b[8:8 + n]); h.pop("__metadata__", None)
                for k, v in h.items():
                    if v["data_offsets"][0] % WIDTH[v["dtype"]] or (8 + n) % 8:
                        misaligned += 1
                try:
                    got = load(b)
                except Exception as e:  # noqa: BLE001
                    print(f"✗ {name} {path}: numpy.load: {e}"); bad += 1; continue
                for k, a in got.items():
                    arrays += 1
                    if hashlib.sha256(a.tobytes()).hexdigest() != hashes.get(k):
                        print(f"✗ {name} {path} {k}: hash differs (numpy.load)"); bad += 1
                with tempfile.NamedTemporaryFile(suffix=".safetensors", delete=False) as t:
                    t.write(b); tp = t.name
                try:
                    for fw in (["numpy", "pt"] if have_torch else ["numpy"]):
                        try:
                            with safe_open(tp, framework=fw) as f:
                                for k in f.keys():
                                    x = f.get_tensor(k)
                                    raw = x.numpy().tobytes() if fw == "pt" else x.tobytes()
                                    if hashlib.sha256(raw).hexdigest() != hashes.get(k):
                                        print(f"✗ {name} {path} {k}: hash differs (safe_open {fw})"); bad += 1
                        except Exception as e:  # noqa: BLE001
                            print(f"✗ {name} {path}: safe_open {fw}: {e}"); bad += 1
                finally:
                    os.unlink(tp)
    print(f"{blocks} blocks, {arrays} arrays read by the official library; {misaligned} arrays not aligned to their width; torch {'yes' if have_torch else 'not installed'}; {bad} problems")
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
