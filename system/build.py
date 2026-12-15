#!/usr/bin/env python3
"""
심플키 상세페이지 자동 조립 빌더 v1 (2026-08-21)

사용법:
  python3 system/build.py                    # content/*.yml 전부 빌드
  python3 system/build.py content/xxx.yml    # 한 페이지만 빌드

구조:
  content/<페이지>.yml  = 카피 + 섹션 선택 (대표·비개발자 편집 영역)
  system/patterns/*.html = 섹션 패턴 템플릿 (13섹션 × A/B/C variant)
  system/base.html       = 페이지 스켈레톤 (Pixel·GTM·SEO·cal — 보호 영역)
  출력 = <slug>/index.html (주소 simplekey.kr/<slug>/, 옛 /p/<slug>/ 는 리다이렉트)

안전 장치: 빌드 후 Meta Pixel(647144813979261)·GTM(GTM-WX8R8ZB) 존재를 기계 검증.
하나라도 없으면 빌드 실패(exit 1) — 파일을 쓰지 않는다.
"""
import json
import sys, re, html, pathlib
import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
SYSTEM = ROOT / "system"
PATTERNS = SYSTEM / "patterns"
CONTENT = ROOT / "content"

PIXEL_ID = "647144813979261"
# 페이지 주소(slug)로 쓰면 안 되는 이름 = 사이트 뼈대 폴더
RESERVED_SLUGS = {"p", "assets", "system", "content", "about", "contact", "review", "biz", ".github"}
GTM_ID = "GTM-WX8R8ZB"

# ---------- 미니 템플릿 엔진 (mustache 부분집합) ----------
SECTION_RE = re.compile(r"\{\{#([\w.]+)\}\}(.*?)\{\{/\1\}\}", re.S)
RAW_RE = re.compile(r"\{\{\{([\w.]+)\}\}\}")
VAR_RE = re.compile(r"\{\{([\w.]+)\}\}")

def lookup(ctx, key):
    if key == ".":
        return ctx.get(".", "") if isinstance(ctx, dict) else ctx
    cur = ctx
    for part in key.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            return None
    return cur

def render(tpl, ctx):
    def do_section(m):
        key, body = m.group(1), m.group(2)
        val = lookup(ctx, key)
        if not val:
            return ""
        if isinstance(val, list):
            out = []
            for item in val:
                sub = dict(ctx)
                if isinstance(item, dict):
                    sub.update(item)
                else:
                    sub["."] = item
                out.append(render(body, sub))
            return "".join(out)
        if isinstance(val, dict):
            sub = dict(ctx); sub.update(val)
            return render(body, sub)
        return render(body, ctx)  # truthy 스칼라 = 조건부 표시
    tpl = SECTION_RE.sub(do_section, tpl)
    tpl = RAW_RE.sub(lambda m: str(lookup(ctx, m.group(1)) or ""), tpl)
    tpl = VAR_RE.sub(lambda m: html.escape(str(lookup(ctx, m.group(1)) or ""), quote=False), tpl)
    return tpl

# ---------- 상품 설정 (base-product.html 의 {{{product_boot}}}) ----------
def product_boot(page):
    """page.product 키로 system/products.yml 에서 그 상품의 설정을 찾아 스크립트 두 줄을 만든다. 키가 없으면 oneday."""
    path = SYSTEM / "products.yml"
    if not path.exists():
        return ""
    table = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    key = page.get("product", "oneday")
    if key not in table:
        sys.exit(f"[빌드 실패] system/products.yml 에 없는 상품 키: {key}")
    p = dict(table[key]); p["key"] = key
    for k in ("config", "script"):
        if k == "script" and not p.get(k):
            continue
        if not re.fullmatch(r"/assets/[a-z0-9-]+/[a-z0-9.-]+\.(json|js)", p.get(k, "")):
            sys.exit(f"[빌드 실패] 상품 {key} 의 {k} 주소 규칙 위반: {p.get(k)}")
    boot = json.dumps({k: p[k] for k in ("key", "content", "id", "event_prefix", "config")}, ensure_ascii=False)
    tag = f'\n<script src="{p["script"]}" defer></script>' if p.get("script") else ""
    return f'<script>window.SK_PRODUCT={boot};</script>{tag}'

# ---------- 패턴 로드 ----------
META_RE = re.compile(r"<!--\s*meta:\s*(.*?)\s*-->")

def load_pattern(name):
    path = PATTERNS / f"{name}.html"
    if not path.exists():
        sys.exit(f"[빌드 실패] 패턴 없음: {name} ({path})")
    src = path.read_text(encoding="utf-8")
    meta = {}
    m = META_RE.search(src.split("\n", 1)[0])
    if m:
        for pair in m.group(1).split():
            k, _, v = pair.partition("=")
            meta[k] = v
        src = src.split("\n", 1)[1]
    return meta, src

# ---------- 페이지 빌드 ----------
def build_page(yml_path):
    data = yaml.safe_load(pathlib.Path(yml_path).read_text(encoding="utf-8"))
    page = data.get("page", {})
    slug = page.get("slug") or pathlib.Path(yml_path).stem
    if page.get("skip_build"):   # skip_build: true = 출력 파일을 손으로 관리 중(예: 리다이렉트). 자동 조립이 덮어쓰지 않게 건너뛴다
        print(f"  · {yml_path} 건너뜀 (skip_build)")
        return
    # 주소 = simplekey.kr/<slug>/ (12/15 /p/ 제거. 옛 /p/<slug>/ 는 p/ 폴더의 리다이렉트 파일이 새 주소로 보낸다)
    if slug in RESERVED_SLUGS:
        sys.exit(f"[빌드 실패] 주소 「{slug}」는 사이트 폴더 이름과 겹쳐요. 다른 slug를 쓰세요: {sorted(RESERVED_SLUGS)}")
    out_dir = ROOT / page.get("out", slug)
    if not str(out_dir.resolve()).startswith(str(ROOT.resolve()) + "/"):
        sys.exit(f"[빌드 실패] 출력 경로가 저장소 바깥: {out_dir}")

    # sections_from: 다른 내용 파일의 구획을 그대로 빌려 쓴다(디자인만 다른 안을 나란히 볼 때. 카피는 한 곳에서만 고친다)
    sections_src = data
    if page.get("sections_from"):
        src_path = CONTENT / page["sections_from"]
        if not src_path.exists():
            sys.exit(f"[빌드 실패] sections_from 파일 없음: {src_path}")
        sections_src = yaml.safe_load(src_path.read_text(encoding="utf-8"))
    sections_html = []
    for sec in sections_src.get("sections", []):
        if sec.get("hide"):   # hide: true = 구획을 지우지 않고 꺼 둔다 (off 는 YAML 이 거짓값으로 읽어 쓰지 않는다)
            continue
        name = sec["pattern"]
        meta, tpl = load_pattern(name)
        bg = sec.get("bg", meta.get("bg", "white"))
        pad = sec.get("pad", meta.get("pad", "xl"))
        sec_id = sec.get("id", meta.get("id", name.split("-")[0]))
        pad_cls = "" if pad == "xl" else f" pad-{pad}"
        body = render(tpl, sec.get("fields", {}))
        sections_html.append(
            f'<section id="{sec_id}" class="sec bg-{bg}{pad_cls}" data-pattern="{name}">\n{body}\n</section>'
        )

    # 스켈레톤 선택: 기본 base.html. 상품 판매 페이지는 page.base 로 다른 스켈레톤(base-*.html)을 고를 수 있다.
    # 어떤 스켈레톤이든 아래 픽셀·GTM 기계 검증을 똑같이 통과해야 한다.
    base_name = page.get("base", "base.html")
    if not re.fullmatch(r"base(-[a-z0-9]+)?\.html", base_name) or not (SYSTEM / base_name).exists():
        sys.exit(f"[빌드 실패] 스켈레톤 없음 또는 이름 규칙 위반: {base_name}")
    base = (SYSTEM / base_name).read_text(encoding="utf-8")
    canonical = page.get("canonical", f"https://simplekey.kr/{slug}/")
    if page.get("unconfirmed") and not page.get("noindex", True):   # 그림 줄처럼 화면 표시가 없는 「확인 전」도 발행을 막는다
        sys.exit(f"[빌드 멈춤] {slug}: 공개 빌드인데 카피 판에 「확인 전」 줄이 {len(page['unconfirmed'])}개 남아 있어요 (카피 판 줄 번호)\n  · " + " / ".join(str(x) for x in page["unconfirmed"]))
    TOKEN = "⟦확인 전⟧"
    joined = "\n\n".join(sections_html)
    if TOKEN in joined:
        joined = re.sub(r"<[^>]*>", lambda m: m.group(0).replace(TOKEN, ""), joined)   # 속성 안에 든 표시는 뗌
        if not page.get("noindex", True):       # 공개 빌드: 「확인 전」 줄이 하나라도 있으면 멈춤
            spots = [re.sub(r"<[^>]+>", "", joined[max(0, m.start() - 40):m.start()]).strip() for m in re.finditer(re.escape(TOKEN), joined)]
            sys.exit(f"[빌드 멈춤] {slug}: 공개 빌드인데 「확인 전」 줄이 {len(spots)}개 남아 있어요\n" + "\n".join("  · …" + x for x in spots))
        joined = joined.replace(TOKEN, '<sup class="unconf">확인 전</sup>')
    ctx = {
        "title": page.get("title", "심플키"),
        "description": page.get("description", ""),
        "canonical": canonical,
        "og_image": page.get("og_image", "https://simplekey.kr/assets/og.png"),
        "robots": "noindex, nofollow" if page.get("noindex", True) else "index, follow",
        "nav_cta": page.get("nav_cta", "무료 상담"),
        "extra_css": "\n".join(f'<link rel="stylesheet" href="{html.escape(u)}">' for u in page.get("extra_css", []) if re.fullmatch(r"/system/[a-z0-9-]+\.css", u)),
        "sections": joined,
        "product_boot": product_boot(page),
    }
    out = render(base, ctx)

    # ---------- 픽셀·GTM 기계 검증 (실패 시 파일 안 씀) ----------
    errors = []
    if f"fbq('init','{PIXEL_ID}')" not in out:
        errors.append(f"Meta Pixel init({PIXEL_ID}) 누락")
    if out.count(PIXEL_ID) < 2:
        errors.append("Meta Pixel noscript 폴백 누락")
    if out.count(GTM_ID) < 2:
        errors.append(f"GTM({GTM_ID}) head/body 스니펫 누락")
    has_booking = 'id="booking"' in out or "id='booking'" in out
    if has_booking and "cal-embed" not in out:
        errors.append("booking 섹션이 있는데 cal.com 임베드 슬롯(#cal-embed) 누락")
    leftover = VAR_RE.findall(out)
    if leftover:
        errors.append(f"치환 안 된 변수 잔존: {sorted(set(leftover))[:10]}")
    if errors:
        for e in errors:
            print(f"  ✗ {e}")
        sys.exit(f"[빌드 실패] {yml_path}: 검증 {len(errors)}건 실패 — 출력 파일을 쓰지 않았다")

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "index.html").write_text(out, encoding="utf-8")
    print(f"  ✓ {yml_path} → {out_dir / 'index.html'} ({len(out):,} bytes · 섹션 {len(sections_html)}개 · 픽셀/GTM 검증 통과)")

def main():
    targets = sys.argv[1:] or sorted(str(p) for p in CONTENT.glob("*.yml"))
    if not targets:
        sys.exit("content/*.yml 없음")
    print(f"심플키 빌더 — {len(targets)}개 페이지")
    for t in targets:
        build_page(t)

if __name__ == "__main__":
    main()
