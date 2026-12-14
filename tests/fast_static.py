"""复用 Cowork 100 条样例，改为所有消息一直挂载。沿用正式等待。
用法与 cowork_benchmark.py 相同。仅用于与同一场景的旧版结果比较。
"""
import argparse
import asyncio
import json
from pathlib import Path
import cowork_benchmark as bench

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source")
    parser.add_argument("--compare-to")
    parser.add_argument("--count", type=int, default=100)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    if args.compare_to:
        data = json.loads(Path(args.compare_to).read_text())
        assert data.get("scenario") == "fully-mounted"
    needle = "const start=Math.max(0,Math.floor(scroll.scrollTop/height)-2),end=Math.min(count,start+10);"
    assert needle in bench.FIXTURE
    bench.FIXTURE = bench.FIXTURE.replace(needle,"const start=0,end=count;")
    asyncio.run(bench.run(args))
    output = Path(args.out)
    report = json.loads(output.read_text())
    report["scenario"] = "fully-mounted"
    if not args.source:
        assert report["measurement"]["scrollCalls"] == 0
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2))
