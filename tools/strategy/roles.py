from alli import *
def drv_share(f,k):
    # weighted by phase lengths: early 35, mid 35, late 20, end 15
    return (f[f'{k}_early']*35+f[f'{k}_mid']*35+f[f'{k}_late']*20+f[f'{k}_end']*15)/105
def role(f):
    lock=drv_share(f,'far_tog'); guard=drv_share(f,'own_tog'); far=drv_share(f,'far')
    if lock>=0.25: return 'locker'
    if guard>=0.30: return 'guard'
    if far>=0.45: return 'raider'
    return 'scorer'
