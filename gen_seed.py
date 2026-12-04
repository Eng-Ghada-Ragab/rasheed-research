import os, json, shutil, glob
M='/tmp/nl/mirror'; S=M+'/site'; P='/tmp/nl/proj'
pages={}
for f in glob.glob(S+'/**/*.html',recursive=True):
    rel=f[len(S):]
    pages[rel]=open(f,encoding='utf8').read()
pages['/sitemap.xml']=open(M+'/sitemap.xml',encoding='utf8').read()
SD=json.load(open('/tmp/server_data.json')); coll={n:SD[n] for n in ['blog','services','works']}
offer=SD['offer']
out='export default '+json.dumps({'pages':pages,'collections':coll,'offer':offer,'notfound':open(M+'/404.html',encoding='utf8').read()},ensure_ascii=False)+';\n'
open(P+'/netlify/functions/lib/seed.mjs','w',encoding='utf8').write(out)
# static
pub=P+'/public'
if os.path.exists(pub): shutil.rmtree(pub)
os.makedirs(pub)
for item in os.listdir(S):
    p=S+'/'+item
    if item in ('blog','services','portfolio') or item=='index.html': continue
    if os.path.isdir(p): shutil.copytree(p,pub+'/'+item)
    else: shutil.copy(p,pub+'/'+item)
print(len(pages),'pages', len(out),'bytes seed')
os.makedirs(pub+'/admin',exist_ok=True)
s=open(pub+'/offer.js',encoding='utf8').read().replace('/offer-data.php','/offer-data'); open(pub+'/offer.js','w',encoding='utf8').write(s)
shutil.copy(P+'/src/admin-app.js',pub+'/admin/app.js')
