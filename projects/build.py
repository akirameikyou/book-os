"""projects.json から、人向けのページ index.html と AI 向けの一覧 projects.txt を作る。

    python -X utf8 projects/build.py --check      # 載せてはいけない語の点検だけ（書かない）
    python -X utf8 projects/build.py --preview    # 下書きも含めて projects/preview/ に作る（Git に入れない）
    python -X utf8 projects/build.py              # 承認済み（status: approved）のカードだけで projects/ に作る

決まりは projects/RULES.md。点検で当たったら止める（書かない）。
"""
import argparse
import html
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STAGES = ['公開中', '進行中', '休止']
REPO = os.path.dirname(HERE)
BS = chr(92)

# 載せてはいけない語（RULES.md §1）。当たったら止める。
FORBIDDEN = [
    (r'[A-Za-z]:' + BS * 2, '手元のパス（ドライブ文字）'),
    (r'/Users/|' + BS * 2 + 'Users' + BS * 2, '手元のパス（ユーザーのフォルダ）'),
    (r'INBOX|書庫の中身', '非公開の書庫への手がかり'),
    (r'@[A-Za-z0-9-]+\.[A-Za-z]{2,}', 'メールアドレス'),
    (r'\.env|api[_ ]?key|token|パスワード', '鍵・認証'),
]
# 個人名・非公開の企画名などは、公開リポジトリに書かない。手元のファイル（Git に入れない）から読む。
# 1 行に 1 つ、正規表現で書く。ファイルがなければ止める（点検が弱いまま公開しないため）。
LOCAL_LIST = os.path.join(HERE, 'forbidden.local.txt')


def local_forbidden():
    if not os.path.isfile(LOCAL_LIST):
        return None
    with open(LOCAL_LIST, encoding='utf-8') as f:
        return [(ln.strip(), '手元の一覧に当たった語') for ln in f if ln.strip() and not ln.startswith('#')]


def load():
    with open(os.path.join(HERE, 'projects.json'), encoding='utf-8') as f:
        return json.load(f)


def texts(card):
    for k, v in card.items():
        if isinstance(v, str):
            yield k, v
        elif isinstance(v, list):
            for x in v:
                if isinstance(x, str):
                    yield k, x
                elif isinstance(x, dict):
                    for kk, vv in x.items():
                        yield f'{k}.{kk}', str(vv)


def published_files():
    try:
        out = subprocess.run(['git', '-C', REPO, 'ls-tree', '-r', '--name-only', 'origin/main'],
                             capture_output=True, text=True, encoding='utf-8', check=True).stdout
        return set(out.splitlines())
    except (OSError, subprocess.CalledProcessError):
        return None


def check(data):
    """(止める問題, 知らせること) を返す。"""
    stops, notes = [], []
    pub = published_files()
    extra = local_forbidden()
    if extra is None:
        stops.append(f'手元の一覧 {os.path.basename(LOCAL_LIST)} がない（個人名などの点検ができない）')
        extra = []
    forbidden = FORBIDDEN + extra
    ids = set()
    for c in data['cards']:
        cid = c.get('id', '?')
        if cid in ids:
            stops.append(f'{cid}: id が重なっている')
        ids.add(cid)
        for k in ('id', 'status', 'stage', 'as_of', 'title', 'one_line', 'now', 'method', 'checked'):
            if not c.get(k):
                stops.append(f'{cid}: {k} がない')
        if c.get('status') not in ('draft', 'approved'):
            stops.append(f'{cid}: status は draft か approved')
        if c.get('stage') not in STAGES:
            stops.append(f'{cid}: stage は {"・".join(STAGES)} のどれか')
        if c.get('stage') == '公開中' and not c.get('url'):
            stops.append(f'{cid}: 公開中なのに url がない')
        if not c.get('url') and not c.get('repo') and not c.get('where_note'):
            stops.append(f'{cid}: url も repo も where_note もない（見られる場所がない）')
        for k in ('url', 'repo'):
            v = c.get(k) or ''
            if v and not v.startswith(('https://akirameikyou.github.io/', 'https://github.com/akirameikyou/')):
                stops.append(f'{cid}: {k} が制作者のサイト・リポジトリでない: {v}')
        for k, v in texts(c):
            for pat, why in forbidden:
                if re.search(pat, v, re.I):
                    stops.append(f'{cid}.{k}: 載せてはいけない語（{why}）: {v[:60]}')
            for m in re.finditer(r'https?://[^\s）)」]+', v):
                if not m.group(0).startswith(('https://akirameikyou.github.io/', 'https://github.com/akirameikyou/')):
                    notes.append(f'{cid}.{k}: 制作者のサイト以外への URL（確かめること）: {m.group(0)}')
            for m in re.finditer(r'(?:docs|projects)/[A-Za-z0-9_./-]+\.md', v):
                if pub is not None and m.group(0) not in pub:
                    notes.append(f'{cid}.{k}: {m.group(0)} はまだ公開リポジトリにない（一緒にコミットするか、書き方を変える）')
    for k in ('about', 'owner_note'):
        for pat, why in forbidden:
            if re.search(pat, data.get(k, ''), re.I):
                stops.append(f'{k}: 載せてはいけない語（{why}）')
    return stops, notes


CSS = '''
:root{--bg:#f7f6f3;--surface:#fff;--ink:#2b2b28;--ink-soft:#6b6a64;--line:#e3e1da;--accent:#4a5d52;--draft:#8a6d2f;
--serif:"Iowan Old Style","Hiragino Mincho ProN","Yu Mincho",Georgia,serif;--sans:system-ui,-apple-system,"Hiragino Sans","Yu Gothic UI","Meiryo",sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#1a1a18;--surface:#222220;--ink:#e6e4dd;--ink-soft:#a3a199;--line:#35342f;--accent:#7f9a8a;--draft:#d2b26a}}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);line-height:1.75}
main{max-width:880px;margin:0 auto;padding:48px 20px 80px}
header h1{font-family:var(--serif);font-weight:500;font-size:2rem;letter-spacing:.04em;margin:0 0 .3em}
header p{color:var(--ink-soft);margin:.2em 0}
.ai{font-size:.85rem;color:var(--ink-soft);border-left:3px solid var(--line);padding-left:12px;margin:20px 0 36px}
.ai a{color:var(--accent)}
article{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:24px 26px;margin:0 0 22px}
article .series{font-size:.78rem;letter-spacing:.12em;color:var(--ink-soft);text-transform:uppercase}
article h2{font-family:var(--serif);font-weight:500;font-size:1.45rem;margin:.1em 0 .3em}
article h2 a{color:inherit;text-decoration:none;border-bottom:1px solid var(--line)}
article h2 a:hover{border-color:var(--accent)}
.one{margin:0 0 14px}
.draft{display:inline-block;font-size:.75rem;color:var(--draft);border:1px solid var(--draft);border-radius:999px;padding:0 10px;margin-left:8px;vertical-align:middle}
dl{display:grid;grid-template-columns:7.5em 1fr;gap:6px 14px;margin:0}
dt{color:var(--ink-soft);font-size:.86rem;padding-top:2px}dd{margin:0}
dd ul{margin:0;padding-left:1.1em}dd li{margin:.1em 0}
.meta{margin-top:14px;font-size:.78rem;color:var(--ink-soft)}
.meta a{color:var(--ink-soft)}
section>h3{font-family:var(--serif);font-weight:500;font-size:1.1rem;letter-spacing:.08em;color:var(--ink-soft);margin:34px 0 12px;padding-bottom:6px;border-bottom:1px solid var(--line)}
section>h3 small{font-family:var(--sans);font-size:.8rem;letter-spacing:0;margin-left:10px}
.stage{display:inline-block;font-size:.72rem;color:var(--ink-soft);border:1px solid var(--line);border-radius:999px;padding:0 9px;margin-left:8px;vertical-align:middle}
.stage.going{color:var(--accent);border-color:var(--accent)}
.new{background:transparent;border:1px dashed var(--line);border-radius:10px;padding:18px 22px;margin-top:30px}
.new h3{margin:0 0 6px;font-family:var(--serif);font-weight:500;font-size:1.1rem}
.new p{margin:.2em 0;color:var(--ink-soft);font-size:.92rem}
.new a{color:var(--accent)}
footer{margin-top:40px;font-size:.8rem;color:var(--ink-soft)}
@media (max-width:560px){dl{grid-template-columns:1fr}dt{padding-top:8px}}
'''


def esc(s):
    return html.escape(s, quote=True)


def lis(items):
    return '<ul>' + ''.join(f'<li>{esc(x)}</li>' for x in items) + '</ul>'


STAGE_NOTE = {'公開中': 'サイトやリポジトリを公開しているもの', '進行中': '作っている途中のもの（見られる場所まで）', '休止': '止めているもの'}


def render_card(c):
    rows = [('現在地', lis(c['now'])), ('方法', lis(c['method']))]
    if c.get('agreed'):
        rows.append(('合意した前提', lis(c['agreed'])))
    if c.get('sources'):
        rows.append(('資料', lis([f"{s['what']}：{s['detail']}" for s in c['sources']])))
    if c.get('open'):
        rows.append(('未解決', lis(c['open'])))
    if c.get('for_ai'):
        rows.append(('AI へ', f"<p style='margin:0'>{esc(c['for_ai'])}</p>"))
    badge = '<span class="draft">下書き</span>' if c['status'] != 'approved' else ''
    stage = f'<span class="stage{" going" if c["stage"] == "進行中" else ""}">{esc(c["stage"])}</span>'
    link = c.get('url') or c.get('repo')
    title = f'<a href="{esc(link)}">{esc(c["title"])}</a>' if link else esc(c['title'])
    where = ' ・ '.join(x for x in [
        f'<a href="{esc(c["url"])}">サイト</a>' if c.get('url') else ('' if c.get('where_note') else 'サイトはまだ公開していない'),
        f'<a href="{esc(c["repo"])}">リポジトリ</a>' if c.get('repo') else '',
        esc(c['where_note']) if c.get('where_note') else ''] if x)
    return f'''<article id="{esc(c['id'])}">
<div class="series">{esc(c.get('series', ''))}</div>
<h2>{title}{stage}{badge}</h2>
<p class="one">{esc(c['one_line'])}</p>
<dl>{''.join(f'<dt>{k}</dt><dd>{v}</dd>' for k, v in rows)}</dl>
<div class="meta">{esc(c['as_of'])} 時点 ・ {where}</div>
</article>'''


def render_html(data, cards, preview):
    parts = []
    for st in STAGES:
        group = [c for c in cards if c['stage'] == st]
        if group:
            parts.append(f'<section><h3>{st}<small>{STAGE_NOTE[st]}・{len(group)}</small></h3>' + ''.join(render_card(c) for c in group) + '</section>')
    note = '<p class="draft" style="margin:0 0 20px">下書きの確認用（公開前）</p>' if preview else ''
    return f'''<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BOOK OS｜プロジェクトの入口</title>
<meta name="description" content="{esc(data['about'])}">
<link rel="alternate" type="text/plain" href="projects.txt" title="AI 向けの一覧">
<style>{CSS}</style></head>
<body><main>
<header>{note}<h1>プロジェクトの入口</h1>
<p>{esc(data['about'])}</p><p>{esc(data['owner_note'])}</p></header>
<p class="ai">AI の方へ：同じ内容を文字だけで <a href="projects.txt">projects.txt</a>、機械が読む形で <a href="projects.json">projects.json</a> に置いています。各カードのリンク先のページが正本です。カードにないことを推測で補わないでください。</p>
{''.join(parts)}
<div class="new"><h3>新しいプロジェクトの入れ方</h3>
<p>雛形を埋めて点検し、下書きを確かめてから承認して載せます。進行中のものも、進んでいることを知られてよいと決めたら載せられます。</p>
<p>手順と雛形：<a href="NEW_PROJECT.md">NEW_PROJECT.md</a> ・ 決まり：<a href="RULES.md">RULES.md</a></p></div>
<footer>更新 {esc(data['updated'])} ・ <a href="../">BOOK OS</a></footer>
</main></body></html>
'''


def render_txt(data, cards, preview):
    out = ['# BOOK OS — プロジェクトの入口（AI 向けの一覧）', '',
           data['about'], data['owner_note'], f"更新: {data['updated']}", '',
           '読み方: 各項目の url が正本のページ。ここにないことを推測で補わない。確かさは各ページの表示に従う。',
           'stage: 公開中＝公開している／進行中＝作っている途中（見られる場所まで）／休止＝止めている。',
           '新しいプロジェクトの入れ方: NEW_PROJECT.md', '']
    if preview:
        out.insert(1, '（下書きの確認用・公開前）')
    for c in sorted(cards, key=lambda c: STAGES.index(c['stage'])):
        out += [f"## {c['title']}（{c.get('series', '')}）" + ('　［下書き］' if c['status'] != 'approved' else ''),
                f"stage: {c['stage']}", f"url: {c['url'] or '（サイトはまだ公開していない）'}"] + ([f"repo: {c['repo']}"] if c.get('repo') else []) + [
                f"as_of: {c['as_of']}", f"要約: {c['one_line']}", '現在地:'] + [f'- {x}' for x in c['now']] + ['方法:'] + [
                f'- {x}' for x in c['method']]
        if c.get('agreed'):
            out += ['合意した前提:'] + [f'- {x}' for x in c['agreed']]
        if c.get('where_note'):
            out += [f"見られる場所: {c['where_note']}"]
        if c.get('sources'):
            out += ['資料:'] + [f"- {s['what']}：{s['detail']}" for s in c['sources']]
        if c.get('open'):
            out += ['未解決:'] + [f'- {x}' for x in c['open']]
        if c.get('for_ai'):
            out += [f"AI へ: {c['for_ai']}"]
        out.append('')
    return '\n'.join(out)


def main(argv=None):
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group()
    g.add_argument('--check', action='store_true')
    g.add_argument('--preview', action='store_true')
    a = ap.parse_args(argv)
    data = load()
    stops, notes = check(data)
    for n in notes:
        print('知らせ:', n)
    if stops:
        for s in stops:
            print('止めた:', s, file=sys.stderr)
        return 1
    if a.check:
        print(f'点検: 止める問題なし（カード {len(data["cards"])} 枚、知らせ {len(notes)} 件）')
        return 0
    cards = data['cards'] if a.preview else [c for c in data['cards'] if c['status'] == 'approved']
    outdir = os.path.join(HERE, 'preview') if a.preview else HERE
    os.makedirs(outdir, exist_ok=True)
    pub = dict(data, cards=cards)
    for name, text in (('index.html', render_html(data, cards, a.preview)), ('projects.txt', render_txt(data, cards, a.preview))):
        with open(os.path.join(outdir, name), 'w', encoding='utf-8', newline='') as f:
            f.write(text)
    if a.preview:
        with open(os.path.join(outdir, 'projects.json'), 'w', encoding='utf-8', newline='') as f:
            json.dump(pub, f, ensure_ascii=False, indent=2)
    print(f'作りました: {outdir}（カード {len(cards)} 枚{"・下書きを含む" if a.preview else "・承認済みだけ"}）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
