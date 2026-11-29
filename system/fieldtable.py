#!/usr/bin/env python3
"""틀 칸 이름표(볼트) 다시 뽑기: python3 system/fieldtable.py  (틀을 고치면 다시 돌린다)"""
import re, glob
from pathlib import Path
P=Path(__file__).parent/'patterns'
OUT='/Users/blanca/obsidian vault/02. Wiki/사업/마케팅/브랜딩/상세페이지 틀 칸 이름표 (자동).md'
DECOR={'edge','hl','emoji','emoji_size','badge','connect','person','photo','img','big','big_video','small','href','href2','more_href','link_href','float_href','clip','pay','config','price_view','word_box','ours','ico','em','lit','past','soldout','years_on','img_full','sid','cap','left_n','deadline','i','total','stars','stars_txt','initial','mo_note','to','unit'}
LISTS={'items','rounds','chapters','stats','years','cmp','chips','stack','blocks','slides','facts','lines','paras','sources','tags','marks','meta','notes','flow','guess','taken','left','sessions'}
V=re.compile(r'\{\{\{?([\w.]+)\}?\}\}')
def body_of(s,name,start):
    end=s.find('{{/'+name+'}}',start); return s[start:end] if end>0 else ''
rows=[]
for f in sorted(P.glob('t-*.html')):
    s=f.read_text(); k=f.stem
    tag=re.search(r'tags: 역할 = (.*?) · 재료 꼴 = (.*?) ·',s)
    lists={}
    for m in re.finditer(r'\{\{#([\w.]+)\}\}',s):
        n=m.group(1)
        if n in LISTS:
            b=body_of(s,n,m.end())
            inner={x for x in V.findall(re.sub(r'\{\{[#/][\w.]+\}\}','',b)) if x!='.'}
            inner|={x for x in re.findall(r'\{\{#([\w.]+)\}\}',b) if x not in LISTS}
            lists.setdefault(n,set()).update(inner)
    inlist=set().union(*lists.values()) if lists else set()
    allv=set(V.findall(re.sub(r'\{\{[#/][\w.]+\}\}','',s)))|set(re.findall(r'\{\{#([\w.]+)\}\}',s))
    text=sorted(x for x in allv if x not in DECOR and x not in LISTS and x not in inlist and x!='.')
    deco=sorted(x for x in allv if x in DECOR and x not in inlist)
    L='; '.join(n+('('+', '.join(sorted(v))+')' if v else '+') for n,v in sorted(lists.items()))
    slots=sorted(set(re.findall(r'data-slot="([^"]+)"',s)))
    rows.append(f'| {k} | {(tag.group(1)+" · "+tag.group(2)) if tag else ""} | {", ".join(text)} | {L} | {", ".join(deco)} | {" / ".join(slots)} |')
head=['---','title: 상세페이지 틀 칸 이름표 (자동)','type: 정본','owner: 세스고딘','한줄용도: 카피 판에 [위계·칸이름] 을 적을 때 보는 표. 틀 파일에서 기계로 뽑음(python3 system/fieldtable.py). 손으로 고치지 않는다.','created: 2026-11-30','---','','틀 저장소 `~/simplekey-work/simplekey-landing-design/system/patterns/`. 꼬리표·세트·고르는 표 = [[상세페이지·웹 시각 패턴 재료 라이브러리 (정본)]] 「모듈 체계」 절. 카피 판 꼴 = 같은 정본 「5층 카피 판 꼴」.','주의: t-flip 의 guess 는 「틀린 답 후보(취소선 알약)」, 맞는 한 단어 답은 word(질문 앞 크게) 또는 ans(질문 뒤). t-offer 의 mid 는 다음 카드 앞 중간 제목. 목록 칸은 `items.title` 처럼 점으로, 괄호 없는 목록(+)은 글자만 있는 목록이라 `items+`. 꾸밈 칸은 `[값·칸]` 으로.','','| 틀 | 역할 · 재료 꼴 | 글 칸 | 목록 칸(안의 칸) | 꾸밈 칸 | 칸 뜻(화면 자리 설명) |','|---|---|---|---|---|---|']
open(OUT,'w').write('\n'.join(head+rows)+'\n'); print(len(rows),'틀')
