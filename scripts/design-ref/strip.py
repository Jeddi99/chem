import re, sys
base = '/Users/jeddilok/c/allproject/เคมี/design/r2-full/'
name = sys.argv[1]
s = open(base + name, encoding='utf-8').read()
s = re.sub(r'url\(data:[^)]{200,}\)', 'url(DATA)', s)
out = '/Users/jeddilok/.hermes/profiles/dev/cache/scratch/' + name.replace('/', '_')
open(out, 'w').write(s)
print(len(s), out)
