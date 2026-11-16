import re, os, shutil
base = '/Users/jeddilok/c/allproject/เคมี/design/r2-full/'
app = '/Users/jeddilok/c/allproject/เคมี/app/'
s = open(base + 'student/01-join.html', encoding='utf-8').read()
styles = re.findall(r'<style[^>]*>(.*?)</style>', s, flags=re.S)
css = '\n'.join(styles)
# replace embedded fonts with local files (OFL fonts copied from design/r2-full/_src/fonts)
faces = re.findall(r'@font-face\{[^}]*\}', css)
def face(m):
    t = m.group(0)
    w = re.search(r'font-weight:(\d+)', t).group(1)
    fam = re.search(r'font-family:"([^"]+)"', t).group(1)
    fn = {('IBM Plex Sans Thai', '400'): 'IBMPlexSansThai-Regular', ('IBM Plex Sans Thai', '600'): 'IBMPlexSansThai-SemiBold'}.get((fam, w))
    if not fn:
        print('UNKNOWN FACE', fam, w)
        return t
    return '@font-face{font-family:"%s";font-weight:%s;font-style:normal;font-display:swap;src:url(/fonts/%s.woff2) format("woff2");}' % (fam, w, fn)
css = re.sub(r'@font-face\{[^}]*\}', face, css)
assert 'font/woff' not in css and 'application/font' not in css and 'data:font' not in css, 'font data uri left'
hdr = '/* ChemCraft student UI — extracted from design/r2-full/student/*.html (owner-approved R2). Do not edit design/. Tokens, classes and layout come from the approved design. */\n'
os.makedirs(app + 'src/styles', exist_ok=True)
open(app + 'src/styles/student.css', 'w', encoding='utf-8').write(hdr + css)
os.makedirs(app + 'public/fonts', exist_ok=True)
for f in ['IBMPlexSansThai-Regular.woff2', 'IBMPlexSansThai-SemiBold.woff2', 'IBMPlexMono-Regular.woff2', 'IBMPlexMono-Medium.woff2', 'IBMPlexMono-SemiBold.woff2', 'NOTICE.txt']:
    shutil.copy(base + '_src/fonts/' + f, app + 'public/fonts/' + f)
print(len(css), 'faces', len(faces))
