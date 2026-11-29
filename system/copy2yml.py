#!/usr/bin/env python3
"""카피 판(md) → 페이지 yml 변환기 (세스 디자인 세션, 2026-11-30)

지영님 11/30 01:11 「카피부터 디자인까지 척척 만들어져서 빌드까지되게하는거야」.
카피 판에 줄마다 틀 칸 이름을 적어 두면, 이 스크립트가 content/<slug>.yml 을 만들고
그 yml 을 기존 system/build.py 가 그대로 짓는다(손으로 HTML 을 고치지 않는다).

쓰는 법:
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
SCREEN_RE = re.compile(r"^\(화면:\s*(t-[\w-]+)((?:\s*·\s*\w+=[\w-]+)*)\s*\)")
LINE_RE = re.compile(r"^-\s*\[([^\]]+)\]\s*(.*)$")
MARK_RE = re.compile(r"\s*\((확인 전|계산 값)[^)]*\)")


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
    if key.endswith("+"):
        fields.setdefault(key[:-1], []).append(val)
        return
    if "." in key:
        lst, sub = key.split(".", 1)
        arr = fields.setdefault(lst, [])
        if sub.endswith("+"):                      # items.tags+ = 마지막 칸 안 문자열 목록
            if not arr:
                arr.append({})
            arr[-1].setdefault(sub[:-1], []).append(val)
            return
        if not arr or sub in arr[-1]:
            arr.append({})
        arr[-1][sub] = val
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
        m = LINE_RE.match(line)
        if not m:
            continue
        if cur is None:
            continue   # 화면 줄 앞의 설명 줄은 넘김
        tag, text = m.group(1), m.group(2)
        text = text.split(" ← ")[0].split("←")[0].strip()
        if MARK_RE.search(text):
            notes.append(f"L{i} {MARK_RE.search(text).group(1)}")
            text = MARK_RE.sub("", text).strip()
        key = field_of(tag, i)
        put(cur["fields"], key, coerce(text))
    return sections, notes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("copy")
    ap.add_argument("--head", required=True, help="page 칸과 맨 뒤에 붙일 구획(신청 카드·하단 바)이 든 yml")
    ap.add_argument("--out", required=True)
    ap.add_argument("--slug", help="페이지 주소 /p/<slug>/ (머리 파일 값보다 먼저)")
    a = ap.parse_args()
    try:
        secs, notes = convert(Path(a.copy).read_text(encoding="utf-8"))
    except Fail as e:
        sys.exit(f"[변환 멈춤] {e}")
    if not secs:
        sys.exit("[변환 멈춤] (화면: t-…) 줄이 하나도 없어요")
    head = yaml.safe_load(Path(a.head).read_text(encoding="utf-8"))
    body = []
    for s in secs:
        s.pop("_from", None)
        body.append(s)
    page = dict(head["page"])
    if a.slug:
        page["slug"] = a.slug
    out = {"page": page, "sections": body + head.get("tail", [])}
    for bad in [s for s in out["sections"] if s["pattern"].startswith("t-") and not (Path(__file__).parent / "patterns" / f"{s['pattern']}.html").exists()]:
        sys.exit(f"[변환 멈춤] 틀 파일이 없어요: {bad['pattern']}")
    txt = yaml.safe_dump(out, allow_unicode=True, sort_keys=False, width=1000)
    hdr = f"# 자동 생성: system/copy2yml.py {a.copy}\n# 손으로 고치지 말고 카피 판을 고쳐 다시 돌린다.\n"
    if notes:
        hdr += "# 확인 전·계산 값 줄: " + " / ".join(notes) + "\n"
    Path(a.out).write_text(hdr + txt, encoding="utf-8")
    print(f"✓ {a.out} · 구획 {len(body)}개 + 뒤 {len(head.get('tail', []))}개 · 확인 전 줄 {len(notes)}개")


if __name__ == "__main__":
    main()
