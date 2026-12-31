#!/usr/bin/env python3
"""student_path.py - can a student with no dev background follow the practice blocks? READ ONLY.

usage: python3 student_path.py [repo] [--blocks LESSON] [--tsv]
  no option      summary, per-element hit rate, ranked list of the worst lessons, side lists
  --blocks ID    every practice block of one lesson with what was found / missing
  --tsv          one line per lesson

Unit = one fenced block of `## practice` in i18n/en/content/<section>/<id>.md. Kind is guessed from fence language
and content: script (a program or file to save), cmd (terminal), console (firmware CLI / MAVProxy / params),
output (printed text, not typed), other (formula, wiring, table).
Elements asked per kind (the owner's list of 23 Dec):
  what   says what the block is            where  file name + folder, or which window it is typed into
  get    install line or pointer to it     run    how to start it         does  what it does, steps
  read   how to read the result            next   what to do then / if it differs
Search window = same ### step, text between the neighbouring fences (both sides); plus the text between the lab card
and the first step (for script and terminal blocks) and the next step when its title says read/check/result. `get` and `run` are searched in the
whole practice section, because one statement serves several blocks.
Score of a block = found / asked; lesson score = mean of its blocks.

What this cannot see: whether the words are right, clear or enough; an element told in theory or in another lesson;
one explanation that covers several fences further away; steps with no fence at all (see list B); commands inside
`backticks` in prose; click paths. It rewards bold labels. Treat a score under 0.6 as "go and read it", nothing more.
"""
import re, sys, glob, os
A = [a for a in sys.argv[1:]]
opt = lambda n: n in A
one = A[A.index('--blocks') + 1] if opt('--blocks') else None
repo = next((a for a in A if os.path.isdir(a)), '.')

CMD = re.compile(r'^\s*(\$ |sudo |apt|pip3? |python3? |py |git |cd |mkdir|source |\. |make |ros2 |colcon|docker|gz |curl|wget|'
                 r'mavproxy|sim_vehicle|\S*arducopter |systemctl|journalctl|ssh |\./|export |west |idf|pio |arduino|openssl|'
                 r'tcpdump|candump|ip |sysctl|rauc|gst-|v4l2|ffmpeg|blackbox_decode|MicroXRCE|ls |chmod )')
CON = re.compile(r'^\s*(set |save|diff|dump|resource|feature|serial |aux |mixer|mmix|smix|servo|param |status|version|get |'
                 r'defaults|beeper|led |color|profile|rateprofile|logic|gvar|wp |geozone|safehome|pid |timer|dma|ver |'
                 r'uorb|listener|commander|mavlink |[A-Z][A-Z0-9_]{3,}\s*[,=\s]\s*-?\d|nsh>|MAV>|#)')
W = {
 'what': r'\*\*What (this|these|it|the)|this is (a|the|what)|these are|small (python )?program|the script|the program|prints?|output|config(uration)? file|\bcommands?\b|the skeleton|listing|this block|the file',
 'where_file': r'`[\w./~<>-]+\.(py|lua|sh|c|cpp|h|ya?ml|xml|json|ini|param|parm|service|conf|txt|sdf|launch|csv|ino|toml|js|rules|params)`|Dockerfile|CMakeLists',
 'where_dir': r'folder|directory|examples/|save (it|this|the)|create (a|the) file|lab files|SCRIPTS|sd card|/etc/',
 'where_win': r'\bin (the|a|an|your|another|one|each|any)?\s*\w*\s*(terminal|console|shell|CLI|window|session|environment|container)|terminal|\bCLI\b|console|MAVProxy|\bNSH\b|Parameters|Full Parameter List|configurator|do not (type|run)|not typed|only read|nothing to type',
 'get': r'pip3? install|apt (install|-get)|`?venv`?|standard library|nothing (else )?to install|no (extra )?(packages|libraries)|install(ed|ation)?\b|tools-overview|Python 3|needs? (only|nothing)|lab files',
 'run': r'(python3?|py) [\w./~-]+\.py|^\s*python3? |lua5?|\bmake\b|ros2 (run|launch)|sim_vehicle|run (it|the|this)|start (it|the)|sh [\w./]+|colcon|docker|\btype\b|enter|paste|restart|reboot|flash',
 'does': r'\bit (then |first |also )?(reads|generates|takes|computes|creates|builds|sends|opens|connects|prints|simulates|models|writes|compares|loads|waits|checks|runs|sets|turns|makes|counts|solves|adds)|the (script|program|command|line|function|code|first line)s?\b|what it does|line by line|first .{5,120}then|\b1\)|turns (on|off)|each line|\bmeans?\b',
 'read': r'how to read|read(ing)? (it|the|this)|\bmeans?\b|expected|should (be|see|show|print|match)|look at|the (first|last|second) (line|column|row|number)|column|in the (output|table)|you (will )?see|shows?|compare',
 'next': r'\bnext\b|if (it|the|your|you|there|a |an |any|one|not|instead|no )|go (on|back)|move on|step \d|then |repeat|write (down|it)|record|does not match|differs?|otherwise|after that',
}
W = {k: re.compile(v, re.I | re.M) for k, v in W.items()}
ASK = {'script': ['what', 'where', 'get', 'run', 'does', 'read', 'next'], 'cmd': ['what', 'where', 'get', 'does', 'read', 'next'],
       'console': ['what', 'where', 'does', 'read', 'next'], 'output': ['what', 'read', 'next'], 'other': ['what', 'read']}

def kind(lang, body):
    ls = [l for l in body if l.strip()]
    if lang in ('python', 'lua', 'c', 'cpp', 'yaml', 'xml', 'json', 'ini'): return 'script'
    n = max(1, len(ls))
    if lang == 'bash' or sum(bool(CMD.match(l)) for l in ls) / n >= .4: return 'cmd'
    if sum(bool(CON.match(l)) for l in ls) / n >= .5: return 'console'
    return 'output' if lang == 'text' or sum(bool(re.search(r'\d', l)) for l in ls) / n > .4 else 'other'

ex = {os.path.basename(f) for f in glob.glob(repo + '/examples/**/*', recursive=True)}
rows, elem, blocks_total, kinds = [], {}, 0, {}
missing_files, linux_only, noblock = [], [], []
for f in sorted(glob.glob(repo + '/i18n/en/content/*/*.md')):
    if re.search(r'/(pages|tasks|quiz)/', f): continue
    lid = os.path.basename(f)[:-3]; txt = open(f, encoding='utf8').read()
    level = re.search(r'^level: *(\S+)', txt, re.M); level = level[1] if level else '?'
    start = txt.index('\n## practice'); end = re.search(r'\n## (?!practice)', txt[start + 5:])
    prac = txt[start:start + 5 + end.start()] if end else txt[start:]
    base = txt[:start].count('\n') + 1
    # tokens: heading / fence / prose, keep line numbers
    segs, cur, step, inf = [], [], '', None
    for i, l in enumerate(prac.split('\n')):
        if inf is not None:
            if re.match(r'\s*```', l): segs.append(('fence', inf[0], inf[1], inf[2], step)); inf = None
            else: inf[2].append(l)
        elif re.match(r'\s*```', l):
            segs.append(('prose', '\n'.join(cur), step)); cur = []; inf = (l.strip()[3:].strip(), base + i, [])
        elif l.startswith('### '):
            segs.append(('prose', '\n'.join(cur), step)); cur = []; step = l[4:]; segs.append(('head', step))
        else: cur.append(l)
    segs.append(('prose', '\n'.join(cur), step))
    prose_all = '\n'.join(s[1] for s in segs if s[0] == 'prose')
    res = []
    for k, s in enumerate(segs):
        if s[0] != 'fence': continue
        near = ''
        for d in (-1, 1):                       # neighbouring prose, never across a heading
            j = k + d
            if 0 <= j < len(segs) and segs[j][0] == 'prose': near += '\n' + segs[j][1]
        intro = re.sub(r'^>.*$', '', segs[0][1], flags=re.M)      # text between the lab card and the first step
        nxt = next((i for i in range(k + 1, len(segs)) if segs[i][0] in ('head', 'fence')), None)
        if nxt and segs[nxt][0] == 'head' and re.search(r'read|analy|check|interpret|look|result', segs[nxt][1], re.I): near += '\n' + segs[nxt + 1][1]
        kd = kind(s[1], s[3]); got = {}
        for e in ASK[kd]:
            if e == 'where':
                if kd == 'script': got[e] = bool(W['where_file'].search(intro + near + '\n'.join(s[3][:3])) and W['where_dir'].search(intro + near))
                else: got[e] = bool(W['where_win'].search(intro * (kd == 'cmd') + near))
            elif e in ('get', 'run'): got[e] = bool(W[e].search(prose_all + '\n' + '\n'.join(sum((x[3] for x in segs if x[0] == 'fence' and x[1] == 'bash'), []))))
            else: got[e] = bool(W[e].search(near + intro * (e in ('what', 'does') and kd in ('script', 'cmd'))))
            a = elem.setdefault((kd, e), [0, 0]); a[0] += got[e]; a[1] += 1
        kinds[kd] = kinds.get(kd, 0) + 1
        res.append((s[2], kd, sum(got.values()) / len(got), [e for e in got if not got[e]], s[4]))
    blocks_total += len(res)
    if res: rows.append((sum(r[2] for r in res) / len(res), lid, level, len(res), res))
    else: noblock.append((lid, level))
    code = '\n'.join('\n'.join(s[3]) for s in segs if s[0] == 'fence')
    names = set(re.findall(r'`(?:[\w./~-]*/)?([\w-]+\.(?:py|lua|sh))\b', prose_all))
    lost = sorted(n for n in names if n not in ex and not re.search(r'(save|create|file|write|call)[^.]{0,80}' + re.escape(n), txt, re.I) and n not in code)
    lost = [n for n in lost if n not in ('sim_vehicle.py', 'mavlogdump.py', 'mavproxy.py', 'elrs.lua', 'elrsV2.lua', 'elrsV3.lua', 'vehicle_test_suite.py', 'VTOL-quicktune.lua')]   # firmware project's own tools
    if lost: missing_files.append((lid, lost))
    if re.search(r'sudo |apt install|\. ~?/?\S*bin/activate|/dev/tty|sim_vehicle|arducopter -|systemctl|make px4|colcon', prac) \
       and not re.search(r'WSL|Windows|Linux|Ubuntu|Raspberry|Jetson', txt): linux_only.append(lid)
    if one == lid:
        for r in res: print(f'L{r[0]:<4} {r[1]:8} {r[2]:.2f} missing {",".join(r[3]) or "-":30} | {r[4][:70]}')
if one: sys.exit()
rows.sort()
if opt('--tsv'):
    for r in rows: print(f'{r[0]:.2f}\t{r[1]}\t{r[2]}\t{r[3]}\t' + ' '.join(f'L{b[0]}:{b[1]}-{"/".join(b[3])}' for b in r[4] if b[3]))
    sys.exit()
al = [b for r in rows for b in r[4]]
print(f'lessons 191: with practice blocks {len(rows)}, without {len(noblock)}; blocks {blocks_total} {kinds}')
print(f'blocks with every element {sum(b[2] == 1 for b in al)} ({sum(b[2] == 1 for b in al) / len(al):.0%}); lessons with every block full '
      f'{sum(r[0] == 1 for r in rows)}; mean {sum(b[2] for b in al) / len(al):.2f}')
print('hit rate:', ', '.join(f'{k}.{e} {a}/{n}' for (k, e), (a, n) in sorted(elem.items())))
for lo, hi in ((0, .5), (.5, .7), (.7, .85), (.85, 1), (1, 2)): print(f'  lesson score [{lo},{hi}): {sum(lo <= r[0] < hi for r in rows)}')
print('\nA. worst first')
for r in rows[:45]: print(f'{r[0]:.2f} {r[1]:24} {r[2]:3} {r[3]:2} blocks | ' + '; '.join(f'L{b[0]} {b[1]} -{"/".join(b[3])}' for b in r[4] if b[3])[:170])
print('\nB. no fenced block in practice:', ' '.join(f'{a}({b})' for a, b in noblock))
print('\nC. .py/.lua/.sh named in practice, not in examples/, not saved on the page (firmware tools left out):'); [print('  ', a, b) for a, b in missing_files]
print('\nD. Linux-only commands, the lesson never names an OS:', ' '.join(linux_only))
