import os,re,shutil
shutil.rmtree('/b',ignore_errors=True);os.makedirs('/b')
fs=sorted(os.listdir('site/img'));fs.remove('small.webp');M={f:f'i{n}.webp' for n,f in enumerate(fs,1)}
for f,t in M.items():shutil.copy('site/img/'+f,'/b/'+t)
shutil.copy('site/img/small.webp','/b/small.webp')
s=open('site/pages.js').read();s,n=re.subn(r'"([\w-]+\.webp)"',lambda m:'"'+M[m[1]]+'"',s);open('/b/pages.js','w').write(s)
j=open('site/book.js').read().replace("'img/'+","").replace("'press/film.mp4'","'film.mp4'").replace("'press/'+f","f");open('/b/book.js','w').write(j)
c=open('site/book.css').read().replace('img/small.webp','small.webp');open('/b/book.css','w').write(c)
shutil.copy('site/index.html','/b/');shutil.copy('site/sans.woff2','/b/')
for f in os.listdir('site/press'):shutil.copy('site/press/'+f,'/b/')
print(len(fs),n,len(os.listdir('/b')))
