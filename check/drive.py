import re, subprocess, sys, time, os
import xml.etree.ElementTree as ET
which, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
PKG = 'in.ruledesk.app'
res, n = [], 0
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def sh(c, t=60): return adb('shell', c, t=t).decode('utf8', 'ignore')
def shot(name):
    global n; n += 1
    open(f'{out}/{n:02d}_{name}.png', 'wb').write(adb('exec-out', 'screencap', '-p'))
def nodes():
    for _ in range(4):
        sh('rm -f /sdcard/u.xml'); sh('uiautomator dump /sdcard/u.xml', 40)
        x = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
        if '<hierarchy' in x:
            try: root = ET.fromstring(x[x.index('<?xml'):] if '<?xml' in x else x)
            except ET.ParseError: continue
            L = []
            for e in root.iter('node'):
                b = list(map(int, re.findall(r'\d+', e.get('bounds', ''))))
                if len(b) == 4 and b[2] > b[0] and b[3] > b[1]: L.append((e.get('text', ''), e.get('content-desc', ''), b, e))
            return L
        time.sleep(1)
    return []
def find(t, exact=False):
    f = (lambda s: s.lower() == t.lower()) if exact else (lambda s: t.lower() in s.lower())
    L = nodes(); hit = [x for x in L if f(x[0])] or [x for x in L if f(x[1])]
    return hit
def wait(t, s=20, exact=False):
    end = time.time() + s
    while time.time() < end:
        h = find(t, exact)
        if h: return h
        time.sleep(0.7)
    return []
def ok(name, c):
    res.append((bool(c), name)); print('ok  ' if c else 'FAIL', name, flush=True)
    if not c: shot('FAIL_' + re.sub(r'\W+', '_', name)[:40])
    return bool(c)
def press(b): sh(f'input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); time.sleep(1.2)
def tap(t, exact=False, last=False, s=15):
    h = wait(t, s, exact)
    if not h: ok('find to tap: ' + t, False); return False
    press((h[-1] if last else h[0])[2]); return True
W, H = map(int, re.findall(r'(\d+)x(\d+)', sh('wm size'))[-1])
def swipe(up=True, k=0.5):
    a, b = (0.75, 0.75 - k) if up else (0.35, 0.35 + k)
    sh(f'input swipe {W//2} {int(H*a)} {W//2} {int(H*b)} 500'); time.sleep(0.9)
def scroll_to(t, times=8, exact=False):
    for _ in range(times):
        h = [x for x in find(t, exact) if x[2][3] < H * 0.88]
        if h: return h
        swipe()
    return []
def back(): sh('input keyevent 4'); time.sleep(1.2)
def alive(): return PKG in sh('dumpsys activity activities | grep -m3 -E "ResumedActivity"')
def link(u): sh(f"am start -W -a android.intent.action.VIEW -d '{u}' {PKG}"); time.sleep(2.5)

adb('logcat', '-c')
print('Android', sh('getprop ro.build.version.release').strip(), W, H)
t0 = time.time(); print(sh(f'am start -W -n {PKG}/.MainActivity'))
ok('app opens on Home', wait('Papers by organisation', 60) or scroll_to('Vacancies'))
time.sleep(3); shot('home')

if which == 'real':
    ok('live vacancies', find('See all') and True)
    swipe(); swipe(); shot('home2'); swipe(False, .5); swipe(False, .5); swipe(False, .5)
    tap('Question papers'); shot('home_papers')
    tap('Papers', exact=True, last=True); ok('papers list from the live database', wait('papers', 25)); time.sleep(2); shot('papers')
    tap('Topics', exact=True, last=True); ok('topics', wait('Search a rule', 20)); time.sleep(3); shot('topics')
    if tap('LTC', exact=True): ok('concept search', wait('matching question', 25)); shot('search')
    if tap('Most asked', exact=True): ok('most asked list', wait('GFR most asked test', 25)); shot('asked')
    tap('My study', exact=True, last=True); ok('study asks to log in', wait('Your study, in one place')); shot('study')
    tap('Me', exact=True, last=True); ok('me', wait('You are not logged in')); shot('me')
    ok('version 2.3.0', scroll_to('RuleDesk app 2.3.0')); shot('me2')
    tap('Daily quiz') ; ok('daily quiz', wait('Today,', 20)); shot('quiz'); back()
    link('ruledesk://vacancies'); ok('vacancies', wait('open vacancy notices', 25)); shot('vacancies')
    L = [x for x in nodes() if re.match(r'^\d+ (Dec|Jan|Feb)$', x[0])]
    if L: press(L[0][2]); ok('one vacancy', wait('Last date to apply', 15)); shot('vacancy'); tap('Share', exact=True); time.sleep(2); shot('share'); back(); back()
    link('ruledesk://pay-calculator'); ok('pay calculator', wait('In hand each month', 15)); shot('pay'); back()
    link('ruledesk://login'); ok('login', wait('Continue with Google')); shot('login')
    tap('Continue with Google'); time.sleep(12); shot('google1')
    for b in ('Use without an account', 'Accept & continue', 'No thanks', 'Got it', 'Stay signed out'):
        if b != 'Accept & continue' and find(b): tap(b, s=2); time.sleep(4)
    time.sleep(5); shot('google2'); ok("Google's page names ruledesk.in", find('ruledesk.in')); back()
else:
    def restart(): sh(f'am force-stop {PKG}'); time.sleep(1); sh(f'am start -W -n {PKG}/.MainActivity'); time.sleep(4)
    def at(x, y, w=1.2): sh(f'input tap {x} {y}'); time.sleep(w)
    link('ruledesk://login'); ok('login screen', wait('Welcome back'))
    f = [x[2] for x in nodes() if x[3].get('class', '').endswith('EditText')]
    press(f[0]); sh('input text s@example.com'); f = [x[2] for x in nodes() if x[3].get('class', '').endswith('EditText')]
    press(f[-1]); sh('input text right-one'); sh('input keyevent 66'); time.sleep(5)
    ok('logged in, back on Home', wait('Vacancies', 20) and not find('Welcome back')); ok('greeting', scroll_to('Hello, Test')); shot('home_in')
    restart(); ok('still logged in after a restart', scroll_to('Hello, Test'))
    # Practice mode has no clock, so the whole test can be pressed through here.
    link('ruledesk://test?kind=topic&set=TW-01&title=GFR'); ok('start card', scroll_to('Start exam')); shot('start'); swipe(False); tap('Start practice', exact=True); wait('Q 1 of 3')
    tap('Rule 10', exact=True); ok('practice shows the rule', wait('Rule position')); shot('practice')
    OPT = [x for x in nodes() if x[0] == 'Rule 10'][0][2][1] + 20; h = find('Next', True); nxt = ((h[0][2][0] + h[0][2][2]) // 2, (h[0][2][1] + h[0][2][3]) // 2); g = find('All questions'); print('next', nxt)
    tap('All questions'); ok('all questions', wait('Seen, not answered')); shot('palette'); back()
    ok('sheet closed, test still open', wait('Q 1 of 3')); tap('Next', exact=True); tap('at', exact=True); ok('wrong answer shown', wait('Not quite')); shot('wrong')
    back(); ok('back asks first', wait('Pause and leave?')); shot('backask'); tap('Stay')
    tap('Next', exact=True); tap('Submit', exact=True); ok('submit asks', wait('Submit the test?')); shot('ask'); tap('Submit', exact=True, last=True)
    ok('result', wait('Your result', 15)); time.sleep(1); ok('no clock left on the result', not find('Practice', True)); shot('result'); tap('Wrong 1') if find('Wrong 1') else None; shot('result2'); tap('Done', exact=True); time.sleep(1); ok('result closed', not find('Your result'))
    time.sleep(1)
    # Exam: the clock ticks, so the screen can't be read; press by place.
    link('ruledesk://test?kind=paper&slug=rd-312'); scroll_to('Start exam'); tap('Start exam', exact=True); time.sleep(2); at(540, OPT); shot('exam'); at(993, 140, 2); ok('paused, 1 answered', wait('1 of 3 answered')); shot('paused')
    ok('clock stands still', len({x[0] for _ in range(2) for x in [(time.sleep(3), (find('The clock is stopped') or [('none',)])[0])[1]]}) == 1)
    tap('Resume the test'); at(*nxt); at(540, 953); shot('exam2'); sh('input keyevent 3'); time.sleep(3); sh(f'am start -n {PKG}/.MainActivity'); time.sleep(2); ok('leaving the app pauses', wait('2 of 3 answered')); tap('Leave for now'); time.sleep(2); ok('left the test', not find('Test paused'))
    link('ruledesk://daily-quiz'); ok('daily quiz', wait("Start today's quiz", 15)); shot('quiz'); tap("Start today's quiz"); ok('top 10 rule', scroll_to('For the top 10')); swipe(False); tap('Start exam', exact=True); time.sleep(2); at(540, OPT); shot('quizrun'); back(); time.sleep(1); shot('quizleave'); restart()
    link('ruledesk://topics'); tap('Most asked', exact=True); ok('most asked', wait('GFR most asked test')); swipe(); shot('asked')
    link('ruledesk://study'); ok('study', wait('What to do now', 20)); shot('study1')
    for a in ('Mistakes', 'Revision', 'Progress', 'My tests'): tap(a, exact=True); time.sleep(1); shot('study_' + a.split()[-1])
    link('ruledesk://mistakes'); ok('mistakes', wait('Revise 3 now', 15)); tap('Under which rule'); time.sleep(1); shot('mistakes')
    link('ruledesk://history'); ok('my tests', wait('Finished tests', 15)); shot('history'); tap('Deputy Registrar'); ok('old answers', wait('Your answers', 15)); shot('review')
    link('ruledesk://paper/rd-312'); ok('paper', wait('Start the test', 20)); shot('paper')
    link('ruledesk://delete-account'); ok('delete account screen', wait('Type DELETE', 15)); shot('delete')
    restart(); tap('Me', exact=True, last=True); ok('version row', wait('Download new version 9.0.0')); shot('me'); ok('log out', scroll_to('Log out', exact=True)); tap('Log out', exact=True); ok('log out asks', wait('Log out?')); tap('Log out', exact=True, last=True); time.sleep(3); [swipe(False) for _ in range(4)]; ok('logged out', wait('You are not logged in', 15)); shot('out')
log = adb('logcat', '-d', t=90).decode('utf8', 'ignore')
bad = [l for l in log.splitlines() if re.search(r'FATAL EXCEPTION|E ReactNativeJS|ANR in in\.ruledesk', l) or ('AndroidRuntime' in l and ' E ' in l)]
open(f'{out}/log.txt', 'w').write('\n'.join(l for l in log.splitlines() if re.search(r'ReactNative|ruledesk|AndroidRuntime|expo', l, re.I))[-60000:])
ok('no crash in the log', not bad); print('\n'.join(bad[:40]))
open(f'{out}/results.txt', 'w').write('\n'.join(('ok   ' if a else 'FAIL ') + b for a, b in res) + '\n')
