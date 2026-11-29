#!/usr/bin/env python3
"""개요표 답 파일의 「## 웹 설정」 절에서 상품 설정 세 파일을 만든다(손으로 쓰지 않게).
  ① content/_head-<상품 키>.yml  ② system/products.yml 한 덩어리  ③ assets/<상품 키>/config.json
쓰는 법: python3 system/product_init.py <개요표 답.md>     (copy2yml.py --answers 가 이걸 먼저 부른다)
이미 있는 파일은 「웹 설정」에 적힌 칸만 고치고 나머지(재료 지도·기본값·회차 sold 등)는 그대로 둔다.

답 파일 꼴(개요표 Q1·Q11·Q12·Q16 답을 한 줄씩 옮긴 것. 「- 열쇠: 값」):
  ## 웹 설정
  - 상품 키: aisecretary            (영문 소문자·숫자·-, assets 폴더 이름이 됨)
  - 주소: aisecretary-test          (/p/<주소>/)
  - 상품 이름: 심플키 AI 비서 구축 (대표 1인 · 1:1 과정)
  - 한 줄 설명: …                   (검색·공유 설명)
  - 판매 방식: 상시                 (상시 | 회차)
  - 래피드 상품 코드: 7JL2R
  - 추적 이름: ai-secretary         (픽셀 content_name, 영문 짧게)
  - 카톡 주소: https://pf.kakao.com/_NxjnPxj/chat
  - 값: 2200000
  - 할부 개월: 12
  - 월 할부 금액: 183,333원         (하단 바에 보이는 글. 비우면 값÷개월)
  - 버튼 글: 구매하고 사전 과제 받기
  - 맨 위 버튼 글: 구매하기
  - 정원: 5                         (회차형만)
  - 회차: 1212 | 12월 12일(토) | 10:00~17:00 | 2026-12-10T23:59:59+09:00 | 12/10(목) 밤     (회차형만, 회차마다 한 줄. 래피드 코드가 회차마다 다르면 맨 끝에 | 코드)
"""
import sys, re, json
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parent.parent
KAKAO_PC = lambda u: re.sub(r"/chat/?$", "", u)

def read_answers(path):
    txt = Path(path).read_text(encoding="utf-8")
    m = re.search(r"^##\s*웹 설정\s*$(.*?)(?=^##\s|\Z)", txt, re.S | re.M)
    if not m:
        sys.exit("[멈춤] 답 파일에 「## 웹 설정」 절이 없어요 (꼴은 system/product_init.py 머리 설명)")
    a, rounds = {}, []
    for line in m.group(1).splitlines():
        mm = re.match(r"\s*-\s*([^:：]+)[:：]\s*(.*?)\s*(?:\(확인 전\))?\s*$", line)
        if not mm:
            continue
        k, v = mm.group(1).strip(), mm.group(2).strip()
        if k == "회차":
            rounds.append([c.strip() for c in v.split("|")])
        elif v:
            a[k] = v
    need = ["상품 키", "주소", "상품 이름", "판매 방식", "래피드 상품 코드", "추적 이름", "카톡 주소"]
    miss = [k for k in need if k not in a]
    if miss:
        sys.exit("[멈춤] 「웹 설정」에 빠진 칸: " + ", ".join(miss))
    if not re.fullmatch(r"[a-z0-9-]+", a["상품 키"]) or not re.fullmatch(r"[a-z0-9-]+", a["주소"]):
        sys.exit("[멈춤] 상품 키·주소는 영문 소문자·숫자·- 만")
    if a["판매 방식"] not in ("상시", "회차"):
        sys.exit("[멈춤] 판매 방식은 「상시」 또는 「회차」")
    if a["판매 방식"] == "회차" and not rounds:
        sys.exit("[멈춤] 회차형인데 「- 회차:」 줄이 없어요")
    return a, rounds

def pay_url(code):
    return f"https://www.latpeed.com/products/{code}/pay?theme=dark"

def run(path):
    a, rounds = read_answers(path)
    key, direct = a["상품 키"], a["판매 방식"] == "상시"
    price = int(re.sub(r"[^\d]", "", a.get("값", "")) or 0)
    months = int(re.sub(r"[^\d]", "", a.get("할부 개월", "")) or 0)
    # ③ config.json
    cp = ROOT / "assets" / key / "config.json"; cp.parent.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(cp.read_text(encoding="utf-8")) if cp.exists() else {}
    cfg.update({"_설명": f"{a['상품 이름']} 값. 개요표 답 「웹 설정」에서 system/product_init.py 가 만든다. sold(회차별 결제 완료 수)만 손으로 고친다.",
                "product": a["상품 이름"], "content_name": a["추적 이름"], "kakao_url": a["카톡 주소"], "kakao_url_pc": KAKAO_PC(a["카톡 주소"])})
    if price: cfg["price_now"] = price
    if months: cfg["installment_months"] = months
    if direct:
        cfg["mode"] = "direct"; cfg["pay_url"] = pay_url(a["래피드 상품 코드"])
    else:
        cfg.pop("mode", None); cfg["capacity"] = int(a.get("정원", cfg.get("capacity", 5)))
        old = {s["id"]: s for s in cfg.get("sessions", [])}
        cfg["sessions"] = []
        for r in rounds:
            r += [""] * (6 - len(r))
            s = old.get(r[0], {"sold": 0})
            s.update({"id": r[0], "label": r[1], "time": r[2], "deadline": r[3], "deadline_label": r[4], "pay_url": pay_url(r[5] or a["래피드 상품 코드"])})
            cfg["sessions"].append(s)
    cp.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    # ② products.yml (없을 때만 한 덩어리 덧붙임. 있으면 추적 이름만 맞춤)
    pp = ROOT / "system" / "products.yml"; ptxt = pp.read_text(encoding="utf-8")
    table = yaml.safe_load(ptxt) or {}
    if key not in table:
        prefix = "".join(w.capitalize() for w in a["추적 이름"].split("-"))
        ptxt += f'{key}:\n  content: {a["추적 이름"]}\n  id: {a["추적 이름"]}\n  event_prefix: {prefix}\n  config: /assets/{key}/config.json\n  script: ""   # 틀 스크립트(system/tpl.js)가 config 를 읽어 결제·추적을 맡는다\n'
        pp.write_text(ptxt, encoding="utf-8")
    elif table[key].get("content") != a["추적 이름"]:
        print(f"  ⚠ products.yml 의 {key} 추적 이름({table[key].get('content')})이 답({a['추적 이름']})과 달라요. 광고 세션과 맞춘 뒤 products.yml 을 고쳐 주세요(자동으로 안 바꿈)")
    # ① 머리 파일
    hp = ROOT / "content" / f"_head-{key}.yml"
    head = yaml.safe_load(hp.read_text(encoding="utf-8")) if hp.exists() else {}
    page = head.setdefault("page", {})
    page.update({"slug": a["주소"], "base": "base-product.html", "product": key, "title": a["상품 이름"] + " · 심플키"})
    if a.get("한 줄 설명"): page["description"] = a["한 줄 설명"]
    if a.get("맨 위 버튼 글"): page["nav_cta"] = a["맨 위 버튼 글"]
    page.setdefault("nav_cta", a.get("버튼 글", "구매하기")); page.setdefault("extra_css", ["/system/tpl.css"]); page.setdefault("noindex", True)
    tail = head.setdefault("tail", [])
    st = next((t for t in tail if t.get("pattern") == "t-sticky"), None)
    if st is None:
        st = {"pattern": "t-sticky", "fields": {"float": "카톡 상담", "float_href": "#", "sheet_title": "결제", "sum_label": "총 결제 금액", "next_btn": "다음", "confirm_title": "주문 확인", "agree": "확인했어요", "pay_btn": "결제하러 가기"}}
        tail.append(st)
    f = st["fields"]; f["config"] = f"/assets/{key}/config.json"
    if a.get("버튼 글"): f["btn1"] = a["버튼 글"]
    if price: f["sum"] = f"{price:,}원"
    mo = a.get("월 할부 금액") or (f"{round(price / months):,}원" if price and months else "")
    if not direct:                               # 회차형 하단 바 왼쪽은 남은 자리(페이지가 열리면 config 로 다시 채움)
        f["left"] = f"남은 자리<strong>{cfg['capacity']}/{cfg['capacity']}</strong>"
    elif mo: f["left"] = f"월 <strong>{mo}</strong>"
    if not direct:
        head["sessions"] = [r[0] for r in rounds]; head["capacity"] = cfg["capacity"]
    hdr = f"# 자동 생성: system/product_init.py (개요표 답 「웹 설정」). page·t-sticky 값은 답 파일에서 고치고, 재료 지도(assets)·기본값(defaults)은 여기서 고쳐도 남는다.\n"
    hp.write_text(hdr + yaml.safe_dump(head, allow_unicode=True, sort_keys=False, width=1000), encoding="utf-8")
    print(f"✓ 상품 설정: {hp.relative_to(ROOT)} · system/products.yml[{key}] · {cp.relative_to(ROOT)} ({'상시' if direct else '회차 ' + str(len(rounds)) + '개'})")
    return hp, a["주소"]

if __name__ == "__main__":
    if len(sys.argv) != 2: sys.exit(__doc__)
    run(sys.argv[1])
