from feat import *
import pickle
def trips(r):
    x,y=r['x'].astype(float),r['y'].astype(float); ok=~np.isnan(x)
    if ok.mean()<0.6: return None
    x=np.interp(T,T[ok],x[ok]); y=np.interp(T,T[ok],y[ok])
    s=(x+y)/np.sqrt(2)
    out=[]; cur=None
    for k,t in enumerate(T):
        if t<15: continue
        if cur is None and s[k]>300: cur=k
        elif cur is not None and s[k]<-300:
            out.append((cur,k)); cur=None
    if cur is not None: out.append((cur,len(T)-1))
    res=[]
    for a,b in out:
        xx,yy=x[a:b+1],y[a:b+1]
        res.append(dict(t0=T[a],dur=T[b]-T[a],tog=bool(near(xx,yy,'far_tog').any()),goal=bool(near(xx,yy,'far_neut').any()),
                        opp=bool(near(xx,yy,'opp_goal').any()),mid=bool((np.abs(xx)+np.abs(yy)<=609.6).any()),ends=b==len(T)-1))
    return res
TR={}
for i,m in TL.items():
    TR[i]=[(r['team'] if r['conf']>=0.75 else None, r['alliance'], trips(r)) for r in m['robots'] if r['seen_share']>=0.5]
pickle.dump(TR,open('trips.pkl','wb'))
