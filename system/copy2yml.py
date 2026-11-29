#!/usr/bin/env python3
"""카피 판(md) → 페이지 yml 변환기 (세스 디자인 세션, 2026-11-30)

지영님 11/30 01:11 「카피부터 디자인까지 척척 만들어져서 빌드까지되게하는거야」.
카피 판에 줄마다 틀 칸 이름을 적어 두면, 이 스크립트가 content/<slug>.yml 을 만들고
그 yml 을 기존 system/build.py 가 그대로 짓는다(손으로 HTML 을 고치지 않는다).

쓰는 법:
  python3 system/copy2yml.py <카피 판.md> --answers <개요표 답.md>          (상품 설정 세 파일까지 만듦, 결과 content/<주소>.yml)
  python3 system/copy2yml.py <카피 판.md> --head content/_head-<상품>.yml --slug <slug> --out content/<slug>.yml
  python3 system/build.py content/<slug>.yml

카피 판 꼴 (모듈 창고 「상세페이지 카피 판 꼴」과 같음):
  ### 「[N 구획 이름]」 ...                 ← 구획 시작(이 줄 뒤의 화면 줄들이 이 구획에 들어감)
  (화면: t-case)                            ← 틀 하나 시작. 한 구획에 여러 번 써도 됨
  (화면: t-story · bg=warm · id=story2)     ← 바탕·id 를 바꿀 때
  - [메인·main] 문장 ← 모듈 짝               ← 「←」 뒤는 버림
  - [서브·sub] 문장
  - [CTA·cta] 날짜 고르고 결제하기
  - [다리·next] 다음 구획 예고 한 줄
  - [본문·items.title] 첫 칸 제목            ← 목록 칸: 같은 키가 다시 나오면 새 칸
  - [본문·items.desc] 첫 칸 설명
  - [본문·items+] 글자만 있는 목록 한 줄      ← 문자열 목록
  - [값·hl] under                            ← 꾸밈 칸(글자 아님)도 같은 꼴
  위계 낱말(메인·서브·본문·CTA·다리·값)은 사람이 읽는 표시이고, 기계는 「·」 뒤 칸 이름만 본다.
  「·」 없이 [메인] [서브] [CTA] [다리] 만 쓰면 main · sub · cta · next 로 읽는다. [본문] 만 쓰면 칸을 몰라 멈춘다.
  「(확인 전)」「(계산 값)」 표시는 화면에서 떼고, yml 주석으로 줄 번호를 남긴다.
  값에 YAML 이 헷갈리는 글자(쉼표·콜론·따옴표)가 있어도 그대로 둔다(이 스크립트가 따옴표를 씌움).
"""
import re
import sys
import argparse
import yaml
from pathlib import Path

DEFAULT = {"메인": "main", "서브": "sub", "CTA": "cta", "다리": "next"}
HEAD_RE = re.compile(r"^###\s*(.+)$")
ROLE_RE = re.compile(r"^\(화면:\s*(\d\dP?)\s")
SCREEN_RE = re.compile(r"^\(화면:\s*(t-[\w-]+)((?:\s*·\s*\w+=[\w-]+)*)\s*\)")
LINE_RE = re.compile(r"^-\s*\[([^\]]+)\]\s*(.*)$")
UNCONF = []          # (줄 번호, 표시 바로 앞 글자들)
UNCONF_TOKEN = "⟦확인 전⟧"   # build.py 가 비공개 빌드에서는 작은 표시로 바꾸고, 공개 빌드에서는 멈춘다
MARK_RE = re.compile(r"\s*\([^()]*?(확인 전|계산 값)[^()]*\)")



# 카피가 틀 이름 대신 역할만 적었을 때(「(화면: 07 증거(증거) 역할 …)」) 고르는 표 기본값으로 틀을 정한다.
ROLE_TPL = {"01": "t-hero", "02": "t-bubbles", "03": "t-flip", "04": "t-flip", "05": "t-story", "06": "t-steps",
            "07": "t-quote", "08": "t-offer", "08P": "t-price", "09": "t-checks", "10": "t-urgency",
            "11": "t-final", "12": "t-faq2", "13": "t-final"}
# 역할 07 은 재료 꼴로 갈린다: 「비포」 줄이 있으면 t-case, 없으면 t-quote
COMMON = {"꼬리표": "tag", "00 연결": "next", "다리": "next", "반문": "doubt", "버튼": "cta", "CTA": "cta",
          "버튼 아래 한 줄": "cta_note", "면책": "foot", "메인": "main", "서브": "sub"}
BY_TPL = {
    "t-hero": {"본문": "product"},
    "t-quote": {"고객 말": "quote", "라벨": "who"},
    "t-bubbles": {"말풍선": "items+", "결론": "closing"},
    "t-flip": {"질문": "main", "한 단어 답": "ans", "결론": "ans"},
    "t-case": {"비포": "items.before", "초대형 숫자": "items.big", "보조": "items.note", "인용": "items.quote", "면책": "foot", "메인": "main"},
    "t-story": {"질문": "main", "한 단어 답": "answer"},
    "t-price": {"알약": "pill", "월 금액": "mval", "질문": "ask"},
    "t-faq2": {"질문": "items.q", "답": "items.a"},
}
PIC_FIELD = {"t-hero": "person", "t-profile": "photo", "t-band": "photo", "t-case": "items.img", "t-showcase": "items.big"}
PIC_TAGS = {"그림", "사진", "이미지", "캡처"}   # 경로면 틀의 사진 칸(없으면 t-ph 사진), 설명 글이면 t-ph 자리 상자


PIC_KEYS = {"img", "photo", "person", "big_video", "small", "src"}   # big 은 t-showcase 에서만 사진(t-case 의 big 은 초대형 숫자 글)
ASSETS = {}


def resolve_asset(text, assets):
    """카피의 그림 글(파일 이름·설명)을 머리 파일 assets 지도로 사이트 경로에 잇는다. 경로면 그대로"""
    t = text.strip()
    if t.startswith(("/", "http")):
        return t, None
    for k, v in assets.items():
        if k in t:
            return (v["src"], v.get("poster")) if isinstance(v, dict) else (v, None)
    return None, None


JOIN_KEYS = {"body", "a", "desc", "quote"}   # 목록 칸 안에서 여러 줄로 쓰는 글
PENDING = {}
UNIT_RE = re.compile(r"(시간당|1시간에|하루|일당|회당)\s*([\d,]+)\s*원")


def unit_rule(text):
    """지영님 11/30 00:11 「시간당으로 표시할 거면 무조건 10만원대 미만이어야 돼. 12개월 할부.」
    시간당·하루 같은 나눈 단위가 10만 원 이상이면 그 말을 빼고 줄 번호를 남긴다. 월 할부 금액(00:55)은 건드리지 않는다."""
    m = UNIT_RE.search(text)
    if not m or int(m.group(2).replace(",", "")) < 100000:
        return text, False
    return UNIT_RE.sub("", text).strip(" ·,"), True


class Fail(Exception):
    pass


def field_of(tag, lineno):
    tag = tag.strip()
    if "·" in tag:
        return tag.split("·", 1)[1].strip()
    if tag in DEFAULT:
        return DEFAULT[tag]
    raise Fail(f"{lineno}줄: [{tag}] 칸 이름이 없어요. [{tag}·칸이름] 꼴로 적어 주세요")


def put(fields, key, val):
    """key: main / items.title / items+ / items.0 같은 꼴을 fields 에 넣는다"""
    if key.endswith("+") and "." not in key:
        fields.setdefault(key[:-1], []).append(val)
        return
    if "." in key:
        lst, sub = key.split(".", 1)
        arr = fields.setdefault(lst, [])
        if sub.endswith("+"):                      # items.tags+ = 마지막 칸 안 문자열 목록
            if not arr:
                arr.append({})
            parts = [x.strip() for x in str(val).split("→")] if sub[:-1] == "flow" else [val]
            arr[-1].setdefault(sub[:-1], []).extend(p for p in parts if p)
            return
        last = fields.get("_last_" + lst)
        if arr and sub in arr[-1] and sub in JOIN_KEYS and last == sub:   # 여러 줄 글은 이어 붙임
            arr[-1][sub] = str(arr[-1][sub]) + "<br>" + str(val)
        elif not arr or sub in arr[-1]:        # 이미 있는 키가 다시 나오면 새 칸
            arr.append({}); arr[-1][sub] = val
        else:
            arr[-1][sub] = val
        fields["_last_" + lst] = sub
        if lst in PENDING and PENDING[lst] and len(arr[-1]) == 1:
            arr[-1].update(PENDING.pop(lst))
        return
    if key in fields:
        prev = fields[key]
        fields[key] = (prev + "<br>" + val) if isinstance(prev, str) else val   # 같은 칸 두 줄 = 줄바꿈으로 이음
    else:
        fields[key] = val


def coerce(v):
    if v in ("true", "false"):
        return v == "true"
    return v   # 숫자는 글자 그대로(「01」의 0 지키기)


def convert(md_text):
    global gaps
    gaps = []
    sections, notes = [], []
    cur = None
    section_name = ""
    for i, raw in enumerate(md_text.splitlines(), 1):
        line = raw.strip()
        m = HEAD_RE.match(line)
        if m:
            section_name = m.group(1).strip()
            cur = None
            continue
        m = SCREEN_RE.match(line)
        if m:
            pat, opts = m.group(1), m.group(2)
            cur = {"pattern": pat, "_from": section_name, "fields": {}}
            for o in re.findall(r"(\w+)=([\w-]+)", opts or ""):
                cur[o[0]] = o[1]
            sections.append(cur)
            continue
        m = ROLE_RE.match(line)
        if m:
            role = m.group(1)
            cur = {"pattern": ROLE_TPL.get(role, "t-final"), "_from": section_name, "_role": role, "fields": {}}
            sections.append(cur)
            continue
        m = LINE_RE.match(line)
        if not m:
            continue
        if cur is None:
            continue   # 화면 줄 앞의 설명 줄은 넘김
        tag, text = m.group(1), m.group(2)
        text = text.split(" ← ")[0].split("←")[0].strip()
        text = re.sub(r"^>\s*", "", text)     # 마크다운 인용 「>」 표시는 뗌
        text = re.sub(r"^-\s+", "", text)     # 목록 글머리 「- 」는 틀이 그려서 뗌
        raw_text = text
        if MARK_RE.search(text):
            mk = MARK_RE.search(text)
            notes.append(f"L{i} {mk.group(1)}")
            if mk.group(1) == "확인 전":           # 화면에 작은 「확인 전」 표시를 남길 자리(표시 바로 앞 글자들)
                pre = re.sub(r"<[^>]+>", "", text[:mk.start()]).strip().rstrip("]」) ").strip()   # 틀이 떼는 [ ] 는 대조에서 뺌
                rest = re.sub(r"<[^>]+>", "", MARK_RE.sub("", text)).strip().strip("[]「」 ")
                UNCONF.append((i, pre[-12:] if pre else "", rest[:12]))   # 표시가 줄 맨 앞이면 뒤 글자로 찾아 그 칸 끝에 붙임
            text = MARK_RE.sub("", text).strip()
        tag = tag.strip()
        fld = tag.split("·", 1)[1].strip() if "·" in tag else ""
        leaf = fld.split(".")[-1].rstrip("+")
        if leaf in PIC_KEYS or (leaf == "big" and cur["pattern"] == "t-showcase"):
            path, poster = resolve_asset(raw_text, ASSETS)
            if path:
                put(cur["fields"], fld, path)
                if poster and fld.endswith("big_video"):
                    cur["fields"][fld.split(".")[0]][-1]["big"] = poster
                continue
            if "." not in fld:
                ph = {"pattern": "t-ph", "fields": {"want": MARK_RE.sub("", raw_text).strip() or raw_text}}
                sections.insert(sections.index(cur) + 1, ph)
            gaps.append(f"L{i} [{tag}] 재료 지도에 없음 → {'사진 자리 상자' if '.' not in fld else '빈 칸'}: {raw_text[:40]}")
            continue
        text, hid = unit_rule(text)
        if hid:
            gaps.append(f"L{i} 시간당·하루 단위가 10만 원 이상이라 그 말을 뺌(지영님 00:11)")
        if cur.get("_role") == "07" and tag == "비포" and cur["pattern"] != "t-case":
            cur["pattern"] = "t-case"; cur["fields"].pop("quote", None)
        if "·" in tag:
            key = tag.split("·", 1)[1].strip()
        elif tag in PIC_TAGS:
            is_path = text.startswith(("/", "http"))
            if is_path and cur["pattern"] in PIC_FIELD:
                put(cur["fields"], PIC_FIELD[cur["pattern"]], text); continue
            ph = {"pattern": "t-ph", "fields": ({"src": text} if is_path else {"want": text})}
            sections.insert(sections.index(cur) + 1, ph)
            if not is_path:
                gaps.append(f"L{i} [{tag}] {text[:30]} → 사진 자리 상자로 지음(경로를 적으면 사진)")
            continue
        else:
            key = BY_TPL.get(cur["pattern"], {}).get(tag) or COMMON.get(tag)
            if not key:
                gaps.append(f"L{i} [{tag}] {text[:30]} → {cur['pattern']} 에 맞는 칸 없음"); continue
        if cur["pattern"] == "t-offer" and key == "mid":
            PENDING["items"] = {"mid": text}; continue
        put(cur["fields"], key, coerce(text))
    for sec in sections:
        for k in [k for k in sec.get("fields", {}) if k.startswith("_last_")]:
            sec["fields"].pop(k)
    return sections, notes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("copy")
    ap.add_argument("--head", help="page 칸과 맨 뒤에 붙일 구획(신청 카드·하단 바)이 든 yml")
    ap.add_argument("--answers", help="개요표 답 파일. 「## 웹 설정」 절에서 머리 파일·products.yml·config.json 을 먼저 만든다(system/product_init.py)")
    ap.add_argument("--out", help="비우면 content/<주소>.yml")
    ap.add_argument("--slug", help="페이지 주소 /p/<slug>/ (머리 파일 값보다 먼저)")
    a = ap.parse_args()
    if a.answers:
        sys.path.insert(0, str(Path(__file__).parent)); import product_init
        hp, slug = product_init.run(a.answers)
        a.head = a.head or str(hp); a.slug = a.slug or slug
    if not a.head:
        sys.exit("[변환 멈춤] --head 또는 --answers 가 있어야 해요")
    head = yaml.safe_load(Path(a.head).read_text(encoding="utf-8"))
    ASSETS.update(head.get("assets", {}) or {})
    try:
        secs, notes = convert(Path(a.copy).read_text(encoding="utf-8"))
    except Fail as e:
        sys.exit(f"[변환 멈춤] {e}")
    if not secs:
        sys.exit("[변환 멈춤] (화면: t-…) 줄이 하나도 없어요")
    body = []
    for s in secs:
        s.pop("_from", None); s.pop("_role", None)
        f = s["fields"]
        pat = s["pattern"]
        for d in [f] + [x for v in f.values() if isinstance(v, list) for x in v if isinstance(x, dict)]:
            if isinstance(d.get("before"), str):   # t-case 라벨: 틀이 [ ] 를 붙이니 카피의 [ ] 는 뗌
                d["before"] = d["before"].strip().lstrip("[").rstrip("]")
        if pat == "t-flip" and isinstance(f.get("sub"), str) and re.search(r"아니라[.,]?$", f["sub"].strip()) and not f.get("pre"):
            f["pre"] = f.pop("sub")              # 「그건 ○○가 아니라」는 답 앞 줄(pre)
        if pat == "t-offer":                     # 「제목 / 설명」 한 줄 → title·desc
            for it in f.get("items", []):
                t = it.get("title")
                if isinstance(t, str) and " / " in t and not it.get("desc"):
                    it["title"], it["desc"] = [x.strip() for x in t.split(" / ", 1)]
        if pat == "t-proof":                     # 슬라이드 그림은 캡션 이름으로 다시 짝지음(재료 지도)
            for sl in f.get("slides", []):
                pth, _ = resolve_asset(str(sl.get("cap", "")) + " " + str(sl.get("num", "")), ASSETS)
                if pth:
                    sl["img"] = pth
                elif not sl.get("img"):
                    sl.pop("img", None)
        if pat == "t-info":                      # 마크다운 표 줄 → 「칸 · 굵은 칸」, 첫 줄은 소제목
            for bl in f.get("blocks", []):
                its = bl.get("items", [])
                rows = [r for r in its if isinstance(r, str) and r.strip().startswith("|")]
                if rows:
                    cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows if not re.fullmatch(r"[\s|:-]+", r)]
                    if cells and not bl.get("h"):
                        bl["h"] = " · ".join(cells[0]); cells = cells[1:]
                    bl["items"] = [c[0] + (" · <b>" + " · ".join(c[1:]) + "</b>" if len(c) > 1 else "") for c in cells]
        if pat == "t-final" and f.get("cta") and not f.get("kakao") and re.search(r"문의|상담", str(f["cta"])):
            f["kakao"] = f.pop("cta")            # 문의·상담 버튼은 결제가 아니라 카톡 상담으로
        for k, v in (head.get("defaults", {}).get(pat, {}) or {}).items():
            f.setdefault(k, v)                   # 상품 머리 파일 기본값(예: t-profile 사진)
        if s["pattern"] == "t-flip" and len(f.get("guess", [])) == 1 and not (f.get("ans") or f.get("word")):
            f["ans"] = f.pop("guess")[0]       # 오답 후보가 하나뿐이고 답 칸이 비면 그건 답
            print(f"  ↺ t-flip guess 한 개 → ans 로 옮김: {f['ans']}")
        if s["pattern"] == "t-pricebox":       # 안내 줄은 글자 목록으로 펴기
            fx = f.get("facts")
            if isinstance(fx, str):
                f["facts"] = [fx]
            elif isinstance(fx, list):
                f["facts"] = [x.get("facts", "") if isinstance(x, dict) else x for x in fx]
        if s["pattern"] == "t-pricebox" and f.get("rounds") and head.get("sessions"):
            for r, sid in zip(f["rounds"], head["sessions"]):
                r.setdefault("sid", str(sid))
        if s["pattern"] == "t-urgency" and f.get("rounds") and head.get("sessions"):
            cap = int(head.get("capacity", 5))
            for r, sid in zip(f["rounds"], head["sessions"]):
                r.setdefault("sid", str(sid)); r.setdefault("left", [1] * cap); r.setdefault("left_n", str(cap)); r.setdefault("cap", str(cap))
        if s["pattern"] == "t-faq2":           # 점 진행 번호 자동
            its = s["fields"].get("items", [])
            for n, it in enumerate(its, 1):
                it.setdefault("i", str(n)); it.setdefault("total", str(len(its)))
        for d in [f] + [x for v in f.values() if isinstance(v, list) for x in v if isinstance(x, dict)]:
            if isinstance(d.get("pull"), str):     # t-story 인용: 겹 따옴표 「「…」」 가 안 되게 한 겹만
                q = d["pull"].strip()
                d["pull"] = q if "「" in q else "「" + q + "」"
        body.append(s)
    def walk(o):                                # 모든 글자 칸을 (담긴 곳, 열쇠) 로 돈다
        if isinstance(o, dict):
            for k, v in o.items():
                if isinstance(v, str): yield o, k
                else: yield from walk(v)
        elif isinstance(o, list):
            for n, v in enumerate(o):
                if isinstance(v, str): yield o, n
                else: yield from walk(v)
    for ln, needle, alt in UNCONF:                   # 「확인 전」 줄: 그 값 바로 뒤에 표시 자리를 남긴다
        hit = next(((o, k) for o, k in walk([x["fields"] for x in body]) if needle and needle in o[k] and k not in PIC_KEYS), None)
        if not hit and alt:                     # 줄 맨 앞 표시: 뒤 글자가 든 칸 끝에 붙임
            hit = next(((o, k) for o, k in walk([x["fields"] for x in body]) if alt in o[k] and k not in PIC_KEYS), None)
            if hit: needle = hit[0][hit[1]]
        if hit:
            o, k = hit; at = o[k].index(needle) + len(needle); o[k] = o[k][:at] + UNCONF_TOKEN + o[k][at:]
        else:
            gaps.append(f"L{ln} 「확인 전」 표시를 화면에 못 붙임(그림 줄이거나 값이 든 칸을 못 찾음): {needle or alt}")
    page = dict(head["page"])
    if a.slug:
        page["slug"] = a.slug
    unc = [n for n in notes if n.endswith("확인 전")]
    if unc:
        page["unconfirmed"] = unc              # 공개 빌드 관문: build.py 가 noindex: false 인데 이 칸이 있으면 멈춘다(그림 줄 포함)
    else:
        page.pop("unconfirmed", None)
    a.out = a.out or str(Path(__file__).parent.parent / "content" / f"{page['slug']}.yml")
    out = {"page": page, "sections": body + head.get("tail", [])}
    for bad in [s for s in out["sections"] if s["pattern"].startswith("t-") and not (Path(__file__).parent / "patterns" / f"{s['pattern']}.html").exists()]:
        sys.exit(f"[변환 멈춤] 틀 파일이 없어요: {bad['pattern']}")
    txt = yaml.safe_dump(out, allow_unicode=True, sort_keys=False, width=1000)
    hdr = f"# 자동 생성: system/copy2yml.py {a.copy}\n# 손으로 고치지 말고 카피 판을 고쳐 다시 돌린다.\n"
    if notes:
        hdr += "# 확인 전·계산 값 줄: " + " / ".join(notes) + "\n"
    if gaps:
        hdr += "# ⚠ 칸을 못 정해 화면에 안 들어간 줄(카피 판에 [위계·칸] 을 붙이면 들어감):\n" + "".join("#   " + g + "\n" for g in gaps)
    Path(a.out).write_text(hdr + txt, encoding="utf-8")
    print(f"✓ {a.out} · 구획 {len(body)}개 + 뒤 {len(head.get('tail', []))}개 · 확인 전 줄 {len(notes)}개 · 칸 못 정한 줄 {len(gaps)}개")
    for g in gaps: print("  ⚠", g)


if __name__ == "__main__":
    main()
