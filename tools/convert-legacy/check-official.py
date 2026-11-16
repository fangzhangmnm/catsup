# tools/convert-legacy/check-official.py —— 验收第 4 条：新包拿别人的工具也打得开。
# 用法：python3 -I tools/convert-legacy/check-official.py <放新包的文件夹>   （要有 safetensors 和 numpy；本机 = ~/venvs/pytorch）
# 每一份：① unzip -t（普通解压工具）② Python zipfile：CRC、每个文件的压法（画和图片存着不压，别的 deflate，契约稿 1.1）
#          ③ 官方 safetensors 库读每一个 .safetensors：读得开、数的种类只有 F64 / I32 / U8 / BOOL、和头里写的一样
#          ④ 官方库把读出来的数组连同说明再写一遍，和包里的比：数组的先后、每个数组的位置、数据段逐字节、说明的内容
#             （官方库写说明时键的先后不固定，所以不比那一段的字节；只报，不算失败：写法的先后不在契约里）
# created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
import json, os, re, subprocess, sys, zipfile
from safetensors.numpy import load, save

SELF_COMPRESSED = re.compile(r"\.(png|jpe?g|webp|gif|ora)$", re.I)
ALLOWED = {"float64", "int32", "uint8", "bool"}

def header_of(b: bytes):
    n = int.from_bytes(b[:8], "little")
    return json.loads(b[8:8 + n])

def main(folder: str) -> int:
    bad = 0
    same_as_official = 0
    total_st = 0
    names = sorted(f for f in os.listdir(folder) if f.endswith(".catsup"))
    for f in names:
        p = os.path.join(folder, f)
        problems = []
        r = subprocess.run(["unzip", "-tqq", p], capture_output=True, text=True)
        if r.returncode != 0:
            problems.append(f"unzip -t: {r.stdout.strip()} {r.stderr.strip()}")
        with zipfile.ZipFile(p) as z:
            if z.testzip() is not None:
                problems.append("zipfile: CRC 不对")
            n_st = 0
            for info in z.infolist():
                want = zipfile.ZIP_STORED if SELF_COMPRESSED.search(info.filename) else zipfile.ZIP_DEFLATED
                if info.compress_type != want:
                    problems.append(f"{info.filename}: 压法 {info.compress_type}，应该 {want}")
                if not info.filename.endswith(".safetensors"):
                    continue
                n_st += 1
                b = z.read(info)
                try:
                    arrays = load(b)
                except Exception as e:  # noqa: BLE001 — 报出来就行
                    problems.append(f"{info.filename}: 官方库读不开：{e}")
                    continue
                h = header_of(b)
                meta = h.pop("__metadata__", {}) or {}
                if set(h) != set(arrays):
                    problems.append(f"{info.filename}: 读出来的数组和头里的名字对不上")
                for k, a in arrays.items():
                    if str(a.dtype) not in ALLOWED:
                        problems.append(f"{info.filename}: {k} 是 {a.dtype}")
                    if list(a.shape) != h[k]["shape"]:
                        problems.append(f"{info.filename}: {k} 形状 {a.shape} ≠ 头里的 {h[k]['shape']}")
                total_st += 1
                o = save(arrays, metadata=meta or None)
                ho = json.loads(o[8:8 + int.from_bytes(o[:8], "little")], object_pairs_hook=list)
                hb = json.loads(b[8:8 + int.from_bytes(b[:8], "little")], object_pairs_hook=list)
                tensors_o = [(k, v) for k, v in ho if k != "__metadata__"]
                tensors_b = [(k, v) for k, v in hb if k != "__metadata__"]
                meta_o = dict(next((v for k, v in ho if k == "__metadata__"), []))
                data_o = o[8 + int.from_bytes(o[:8], "little"):]
                data_b = b[8 + int.from_bytes(b[:8], "little"):]
                if tensors_o == tensors_b and data_o == data_b and meta_o == meta and (o == b or meta):
                    same_as_official += 1
            print(f"{'✓' if not problems else '✗'} {f}: {len(z.infolist())} 个文件，{n_st} 个 .safetensors")
        for x in problems:
            print("   ", x)
        bad += bool(problems)
    print(f"\n{len(names)} 份，{bad} 份有问题；{total_st} 个 .safetensors 里 {same_as_official} 个和官方库重写出来的一样（数组先后、位置、数据逐字节、说明内容；没有说明的整个文件逐字节）")
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
