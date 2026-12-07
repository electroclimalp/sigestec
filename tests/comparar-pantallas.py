import json,sys
a=json.load(open(sys.argv[1])); b=json.load(open(sys.argv[2]))
assert [x['name'] for x in a]==[x['name'] for x in b]
diff=0; prints=0
for x,y in zip(a,b):
    prints+=len(x.get('prints',[]))
    if x!=y:
        diff+=1; print('DIFERENCIA:',x['name'])
        for k in ('html','error','errors'):
            if x.get(k)!=y.get(k):
                u,v=str(x.get(k)),str(y.get(k)); i=next((i for i in range(min(len(u),len(v))) if u[i]!=v[i]),min(len(u),len(v))); print('  ',k,i,'|',u[i-80:i+120],'\n   vs',v[i-80:i+120])
        if x.get('prints')!=y.get('prints'): print('   impresiones distintas')
print('pasos',len(a),'impresiones',prints,'diferencias',diff)
