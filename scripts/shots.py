"""AC1 三种状态截图（预填前 / 预填后 / 低置信度提示）。

用法：
    npm run build
    npx vite preview --port 4191 --strictPort      # 另开一个终端
    python scripts/shots.py <预览地址> docs/shots

产出：
    docs/shots/ac1-before.png / ac1-after.png / ac1-low.png
    docs/shots/shots.json                       每次采集的完整机读结果
    docs/checks/ac-frames.log                   AC编号｜状态项｜期望值｜实测值｜证据文件
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

DICT_KEYS = ["publisher", "type", "industry", "category", "budget_tier", "visibility", "expected_window"]
ROOT = Path(__file__).resolve().parents[1]


def read_frames(page):
    frames = []
    for key in DICT_KEYS:
        row = page.locator(f'[data-testid="field-{key}"]')
        row.wait_for(state="attached")
        badge = row.locator(f'[data-testid="badge-{key}"]')
        has_badge = badge.count() > 0
        frames.append(
            {
                "field": key,
                "conf_state": row.get_attribute("data-conf-state"),
                "classes": row.get_attribute("class") or "",
                "badge": badge.first.get_attribute("data-level") if has_badge else None,
                "badge_text": badge.first.inner_text().strip() if has_badge else None,
                "evidence_pop": row.locator(f'[data-testid="pop-{key}"]').count() > 0,
                "evidence_mark": row.locator(f'[data-testid="mark-{key}"]').count() > 0,
                "low_bar": row.locator(f'[data-testid="low-{key}"]').count() > 0,
                "confirm_btn": row.locator(f'[data-testid="confirm-{key}"]').count() > 0,
            }
        )
    return frames


def collect(page, base, scene, out):
    page.goto(base + "?scene=" + scene, wait_until="networkidle")
    page.wait_for_selector('[data-testid="sd-form"]')
    frames = read_frames(page)
    submit = page.locator('[data-testid="btn-submit"]')
    submit_disabled = "t-is-disabled" in (submit.get_attribute("class") or "")
    path = out / f"ac1-{scene}.png"
    page.locator('[data-testid="sd-form"]').screenshot(path=str(path))
    return {
        "scene": scene,
        "file": path.resolve().relative_to(ROOT).as_posix(),
        "bytes": path.stat().st_size,
        "submit_disabled": submit_disabled,
        "low_count": sum(1 for f in frames if f["low_bar"]),
        "badge_count": sum(1 for f in frames if f["badge"]),
        "fields": frames,
    }


def build_log(results):
    """AC编号｜状态项｜期望值｜实测值｜证据文件"""
    lines = ["AC编号｜状态项｜期望值｜实测值｜证据文件"]
    for r in results:
        f = r["file"]
        tag = r["scene"]
        lines.append(f'AC1｜{tag}·截图文件｜存在且大于 1KB｜{r["bytes"]} 字节｜{f}')
        if tag == "before":
            lines.append(f'AC1｜预填前·置信度徽标数｜0｜{r["badge_count"]}｜{f}')
            lines.append(f'AC1｜预填前·提交按钮｜禁用｜{"禁用" if r["submit_disabled"] else "可用"}｜{f}')
            lines.append(f'AC1｜预填前·标黄待确认字段数｜0｜{r["low_count"]}｜{f}')
        elif tag == "after":
            lines.append(f'AC1｜预填后·带置信度徽标的字段数｜6（发布企业由员工手选，AI 不预填）｜{r["badge_count"]}｜{f}')
            levels = "，".join(f'{x["field"]}={x["badge"]}' for x in r["fields"] if x["badge"])
            lines.append(f'AC1｜预填后·各字段置信度档位｜high/low 按分数取值｜{levels}｜{f}')
            lines.append(f'AC1｜预填后·原文依据浮层与高亮句数｜6｜{sum(1 for x in r["fields"] if x["evidence_mark"])}｜{f}')
            lines.append(f'AC1｜预填后·提交按钮｜可用（必填项与低置信度均已完成）｜{"禁用" if r["submit_disabled"] else "可用"}｜{f}')
            lines.append(f'AC1｜预填后·标黄待确认字段数｜0｜{r["low_count"]}｜{f}')
        else:
            lines.append(f'AC1｜低置信度·标黄字段数｜3｜{r["low_count"]}｜{f}')
            pending = "，".join(x["field"] for x in r["fields"] if x["conf_state"] == "pending")
            lines.append(f'AC1｜低置信度·待确认字段名｜industry/category/budget_tier｜{pending}｜{f}')
            lines.append(f'AC1｜低置信度·逐项确认按钮数｜3｜{sum(1 for x in r["fields"] if x["confirm_btn"])}｜{f}')
            lines.append(f'AC1｜低置信度·提交按钮｜禁用｜{"禁用" if r["submit_disabled"] else "可用"}｜{f}')
    return "\n".join(lines) + "\n"


def main():
    args = sys.argv[1:]
    if not args:
        raise SystemExit("用法: python scripts/shots.py <预览地址> [输出目录]")
    base = args[0]
    if not base.endswith("/"):
        base += "/"
    out = Path(args[1]) if len(args) > 1 else Path("docs") / "shots"
    if not out.is_absolute():
        out = ROOT / out
    out.mkdir(parents=True, exist_ok=True)
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 1200}, device_scale_factor=1)
        for scene in ["before", "after", "low"]:
            results.append(collect(page, base, scene, out))
        browser.close()

    (out / "shots.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    checks = ROOT / "docs" / "checks"
    checks.mkdir(parents=True, exist_ok=True)
    (checks / "ac-frames.log").write_text(build_log(results), encoding="utf-8")
    print(build_log(results))


if __name__ == "__main__":
    main()
