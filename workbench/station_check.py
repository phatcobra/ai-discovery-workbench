"""Check complete FT06 order sets using machine permutations and topological sorting."""
from itertools import permutations


def certificate(jobs, signature, h, release=None):
    # The algorithm builds a DAG, computes both earliest and latest times,
    # and rejects a cycle or a missed deadline. No transitive closure.
    release=release or [0]*len(jobs)
    flat=sum(jobs,[])
    pos={(j,m):6*j+k for j,row in enumerate(jobs) for k,(m,_) in enumerate(row)}
    orders=[[] if not s else [pos[ord(letter)-65,m] for letter in s] for m,s in enumerate(signature.split("/"))]
    return check_graph([d for _,d in flat],orders,h,release)


def check_graph(lengths,orders,h,release):
    total=len(lengths)
    parent_count=[0,1,1,1,1,1]*6
    edges=[[i+1] if i%6!=5 else [] for i in range(total)]
    for order in orders:
        for i,j in zip(order,order[1:]):
            edges[i].append(j)
            parent_count[j]+=1
    q=[i for i,c in enumerate(parent_count) if c==0]
    start=[0]*total
    start[::6]=release
    for i in q:
        end=start[i]+lengths[i]
        if end>h:return
        for j in edges[i]:
            parent_count[j]-=1
            if start[j]<end:start[j]=end
            if parent_count[j]==0:q.append(j)
    if len(q)!=total:return
    latest=[h]*total
    for i in reversed(q):
        latest[i]=min((latest[j] for j in edges[i]),default=h)-lengths[i]
    return start,latest


def all_orders(jobs,h,release=None):
    release=release or [0]*6
    lengths=[d for job in jobs for _,d in job]
    ids=[[i for i,(s,_) in enumerate(sum(jobs,[])) if s==m]for m in range(6)]
    poss=[]
    for indices in ids:
        poss.append([p for p in permutations(indices) if check_graph(lengths,[p],h,release)])
    # Pair compatibility is necessary. Every partial tuple still receives a full DAG check.
    seq=sorted(range(6),key=lambda i:len(poss[i]))
    adj={}
    for j,t in enumerate(seq):
        for s in seq[:j]:
            for p in poss[s]:
                adj[p,t]={u for u in poss[t] if check_graph(lengths,[p,u],h,release)}
    chosen=[()]*6
    result={}
    def rec(k):
        m=seq[k]
        options=set(poss[m])
        for s in seq[:k]:
            options.intersection_update(adj[chosen[s],m])
        for p in options:
            chosen[m]=p
            times=check_graph(lengths,chosen,h,release)
            if times:
                if k==5:
                    key="/".join("".join(chr(i//6+65) for i in order) for order in chosen)
                    result[key]=times
                else:
                    rec(k+1)
        chosen[m]=()
    rec(0)
    return result

