"""One unchanged, shifted sound in a pair of aligned integer PCM arrays.
No input metadata, file access, reference positions, assumed instrument or tempo.
"""
def detect(a,b,rate):
    if not a or len(a)!=len(b) or rate<=0:
        raise ValueError("need two equally long aligned passes")
    # Common samples, including accompaniment, vanish at this step.
    diff=[x-y for x,y in zip(a,b)]
    lo=next((i for i,v in enumerate(diff) if v),None)
    if lo is None:
        return dict(verdict='identical')
    hi=len(diff)-next(i for i,v in enumerate(reversed(diff)) if v)
    d=diff[lo:hi]
    info=dict(first_difference=lo,end_exclusive=hi)
    # Hypothesis: d[i] = x[i] - x[i-lag], or its negative for an advance.
    # Every residue class modulo lag must sum to zero for a complete event.
    # This is intentionally strict: any unmatched change can cause abstention.
    if sum(d)!=0:
        return dict(info,verdict='no_exact_shift',reason='nonzero total residual')
    minimum=max(1,round(rate*.001))  # search down to about 1 ms
    candidates=[]
    for lag in range(minimum,len(d)):
        # Inexpensive necessary checks before reconstructing the full sound.
        if sum(d[::lag]) or sum(d[1::lag]): continue
        x=d.copy()
        for i in range(lag,len(x)):
            x[i]+=x[i-lag]
        if any(x[-lag:]): continue
        del x[-lag:]
        # Both signs fit the difference. Prefer the one whose removal reduces
        # energy in BOTH passes. Reject weak or ambiguous evidence.
        energy=sum(v*v for v in x)
        if not energy: continue
        def reduction(signal,offset,sign):
            # Energy removed divided by estimated event energy.
            return 2*sign*sum(v*signal[offset+i] for i,v in enumerate(x))/energy-1
        for sign in (1,-1):
            first,second=(lo,lo+lag) if sign==1 else (lo+lag,lo)
            reductions=(reduction(a,first,sign),reduction(b,second,sign))
            if min(reductions)>=0.5:
                candidates.append((sign*lag,first,second,reductions))
    if len(candidates)!=1:
        return dict(info,verdict='inconclusive',plausible_candidates=len(candidates))
    shift,first,second,ratios=candidates[0]
    return dict(info,verdict='shift',first_active_a=first,first_active_b=second,
                frames=shift,ms=round(1000*shift/rate,6),
                removal_ratios=[round(r,5) for r in ratios])
