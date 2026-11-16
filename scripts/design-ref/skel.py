import re, sys
src = '/Users/jeddilok/.hermes/profiles/dev/cache/scratch/'
name = sys.argv[1]
s = open(src + 'student_' + name + '.html', encoding='utf-8').read()
# remove style blocks, script blocks
styles = re.findall(r'<style[^>]*>(.*?)</style>', s, flags=re.S)
s = re.sub(r'<style[^>]*>.*?</style>', '<style/>', s, flags=re.S)
scripts = re.findall(r'<script[^>]*>(.*?)</script>', s, flags=re.S)
s = re.sub(r'<script[^>]*>.*?</script>', '<script/>', s, flags=re.S)
# replace svg bodies
cnt = [0]
def sv(m):
    cnt[0] += 1
    head = re.match(r'<svg[^>]*>', m.group(0)).group(0)
    return head[:-1] + ' data-n=%d len=%d/>' % (cnt[0], len(m.group(0)))
s = re.sub(r'<svg.*?</svg>', sv, s, flags=re.S)
s = re.sub(r'\n\s+', '\n', s)
open(src + 'skel_' + name + '.html', 'w').write(s)
open(src + 'css_' + name + '.css', 'w').write('\n'.join(styles))
open(src + 'js_' + name + '.js', 'w').write('\n'.join(scripts))
print(name, len(s), 'css', sum(len(x) for x in styles), 'js', sum(len(x) for x in scripts), 'svgs', cnt[0])
