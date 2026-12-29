"""Packs CC0 photo scans (ambientCG) into the two texture strips the ground shader reads. usage: python3 -I tools/ground_tex.py <dir with the zuujis-cc0 clones>
game/assets/ground/alb.webp: 9 layers of 512x512 stacked, sRGB.  nrm.webp: normal x, normal y, roughness (leaf layer: opacity).  noise.png: 256 px tiling noise, 4 octaves in RGBA"""
import sys,os,numpy as np
from PIL import Image
S=sys.argv[1]; O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../game/assets/ground'); os.makedirs(O,exist_ok=True); N=512
def f(rep,name,m,mode='RGB'):
    p=f'{S}/ambientcg-{rep}/{name}/1K-JPG/{name}_1K-JPG_{m}.jpg'
    return np.asarray(Image.open(p).convert(mode).resize((N,N),Image.LANCZOS),float)/255 if os.path.exists(p) else None
def flat(a,s,k=1.):                                          # take out slow brightness drifts so the tile does not show
    from scipy import ndimage as nd
    m=nd.gaussian_filter(a,(s,s,0),mode='wrap'); return np.clip(a-k*(m-m.mean((0,1))),0,1)
A,B=[],[]
def add(rep,name,col=None,fl=40,rough=None,sat=1.,gain=1.,contrast=1.,nk=1.,op=False,mean=None):
    a=f(rep,name,'Color'); 
    if fl: a=flat(a,fl)
    m=a.mean((0,1)); g=a.mean(2,keepdims=True); a=g+(a-g)*sat; a=(a-a.mean((0,1)))*contrast+a.mean((0,1))*gain
    if mean is not None: a=a-a.mean((0,1))+np.array(mean)/255
    n=f(rep,name,'NormalGL'); r=f(rep,name,'Opacity','L') if op else f(rep,name,'Roughness','L')
    if r is None: r=np.ones((N,N))*.8
    A.append(np.clip(a,0,1)); B.append(np.clip(np.stack([.5+(n[:,:,0]-.5)*nk,.5+(n[:,:,1]-.5)*nk,r],2),0,1)); print(name,(a.mean((0,1))*255).round(),r.mean().round(2))
add('materials-asphalt','Asphalt015',sat=.55,contrast=1.05,mean=(112,111,109))           # 0 main road, open aggregate
add('materials-asphalt','Asphalt020S',sat=.8,contrast=1.35,mean=(110,109,105))            # 1 worn, closed surface
add('materials-paving-stones','PavingStones002',sat=.6,contrast=1.1,fl=0,mean=(138,136,130))# 2 concrete flags, 4 x 4
add('materials-paving-stones','PavingStones017',sat=1.,contrast=1.4,fl=0,mean=(146,142,134))# 3 sawn sandstone, town centres
add('materials-paving-stones','PavingStones003',sat=1.,contrast=1.1,fl=60,mean=(128,98,84))# 4 block paviors
add('materials-grass','Grass004',sat=.72,contrast=1.1,mean=(84,92,48))                    # 5 grass
add('materials-more-6','ScatteredLeaves001',fl=0,sat=.8,contrast=1.,op=True)              # 6 loose leaves, opacity in the blue channel
add('materials-more-6','ScatteredLeaves009',sat=.7,contrast=1.2,mean=(96,76,50))          # 7 matted leaves and earth
add('materials-paving-stones','PavingStones004',sat=1.,contrast=1.1,fl=60,mean=(122,96,76))# 8 brick wall
for n,L,q in(('alb',A,82),('nrm',B,84)):
    im=Image.fromarray((np.concatenate(L)*255).astype('u1')); im.save(f'{O}/{n}.webp',quality=q,method=6); print(n,os.path.getsize(f'{O}/{n}.webp'))
from scipy import ndimage as nd
rs=np.random.default_rng(5); ch=[]
for s in(2.,5.,11.,24.):
    a=sum(nd.gaussian_filter(rs.standard_normal((256,256)),s/(1.7**k),mode='wrap')*(s/(1.7**k))*(.62**k) for k in range(4)); a=(a-a.mean())/a.std(); ch.append(np.clip(128+a*46,0,255))
Image.fromarray(np.stack(ch,2).astype('u1'),'RGBA').convert('RGBA').save(f'{O}/noise.png',optimize=True); print(os.path.getsize(f'{O}/noise.png'))
# ---- ironwork: UK covers and a gully grate, drawn from a height map. 2 x 2 tiles of 256 px: cover, round cover, gully, tactile blisters. alpha = cut-out
def tile(fn):
    k=3; n=256*k; y,x=np.mgrid[0:n,0:n]/n*2-1; h,al,dirt=fn(x,y); return [np.asarray(Image.fromarray((np.clip(a,0,1)*65535).astype('u2').astype('i4'),'I').resize((256,256),Image.BOX),float)/65535 for a in(h,al,dirt)]
def cover(x,y):                                              # two triangular leaves in a frame, cast bars
    e=np.maximum(abs(x),abs(y)); fr=(e>.84); gap=(abs(e-.84)<.018)|((abs(x-y)<.022)&(e<.84)); a=(np.mod((x+y)*7.5,1)<.52)&(np.mod((x-y)*3.6,1)<.86); b=(np.mod((x-y)*7.5,1)<.52)&(np.mod((x+y)*3.6,1)<.86); c=(np.floor((x+1)*4)+np.floor((y+1)*4))%2
    h=np.where(fr,.75,np.where(c>0,a,b)*.5+.35); key=((abs(x-.55)<.07)&(abs(y+.62)<.03))|((abs(x+.55)<.07)&(abs(y-.62)<.03)); h=np.where(gap|key,0,h); return h,(e<.985)*1.,(h<.4)*1.
def roundc(x,y):
    r=np.hypot(x,y); t=np.arctan2(y,x); st=(np.mod(t/np.pi*18+np.floor(r*9)*.5,1)<.62)&(np.mod(r*9,1)<.66); h=np.where(r>.86,.75,st*.5+.35); h=np.where((abs(r-.86)<.02)|((np.hypot(abs(x)-.45,y)<.06)),0,h); return h,(r<.985)*1.,(h<.4)*1.
def gully(x,y):
    e=np.maximum(abs(x),abs(y)); bars=np.mod((x+y*.35)*4.2,1)<.42; cross=abs(np.mod(y*2.2+.5,1)-.5)<.07; h=np.where(e>.82,.8,np.where(bars|cross,.7,0)); return h,(e<.985)*1.,(h<.1)*1.
def blister(x,y):
    u,v=np.mod((x+1)*3,1)-.5,np.mod((y+1)*3,1)-.5; r=np.hypot(u,v); h=np.clip((.32-r)/.1,0,1)*.7+.3; j=np.maximum(abs(x),abs(y))>.985; return np.where(j,0,h),np.ones_like(x),j*1.
out=np.zeros((512,512,4))
for i,(fn,base) in enumerate(((cover,.24),(roundc,.22),(gully,.2),(blister,.62))):
    h,al,di=tile(fn); g=np.gradient(nd.gaussian_filter(h,.7)); sh=1+np.clip((-g[1]-g[0])*2.2,-.5,.6); n=nd.gaussian_filter(rs.standard_normal((256,256)),1.2)*.12+nd.gaussian_filter(rs.standard_normal((256,256)),14)*1.6
    c=base*sh*(1+n)*np.where(di>.5,.4,1) if i<3 else base*sh*(1+n*.6)*np.where(di>.5,.55,1); rgb=np.stack([c*1.05,c*1.,c*.93],2) if i<3 else np.stack([c,c,c],2)
    if i==2: rgb[(h<.1)&(al>.5)]=.02
    out[i//2*256:i//2*256+256,i%2*256:i%2*256+256]=np.dstack([rgb,al])
Image.fromarray((np.clip(out,0,1)*255).astype('u1'),'RGBA').save(f'{O}/iron.webp',quality=86,method=6); print('iron',os.path.getsize(f'{O}/iron.webp'))
