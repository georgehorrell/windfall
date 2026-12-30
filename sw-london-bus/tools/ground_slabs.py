"""Paving layer of the ground textures: python3 tools/ground_slabs.py     run after tools/ground_tex.py, on its output (each run re-encodes the two files, so start from freshly made or committed ones)
Replaces layer 2 of game/assets/ground/alb.webp and nrm.webp, stacked square flags, by what photos along the R68 and 33 show: smooth pressed concrete in courses 0.6 m deep across the footway, slabs 0.9, 0.75 and 0.75 m wide,
joints broken from course to course. 2.4 m a tile. ground_shade.js finds the slab a point is in by the same rule (STAG, CUT)."""
import os,numpy as np
from PIL import Image
from scipy import ndimage as nd
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../game/assets/ground'); N=512; rs=np.random.default_rng(11); STAG=.7; CUT=(.375,.6875)
g=lambda s:(lambda a:(a-a.mean())/a.std())(nd.gaussian_filter(rs.standard_normal((N,N)),s,mode='wrap'))
v,u=(np.mgrid[0:N,0:N]+.5)/N; c=np.floor(u*4); y=np.mod(v+np.mod(c*STAG,1),1)
near=lambda a,b:np.abs(np.mod(a-b+.5,1)-.5); dj=np.minimum(near(u*4,0)/4,np.minimum.reduce([near(y,q) for q in(0,*CUT)]))*2.4          # metres to the nearest joint
w=.001+.0015*g(9); joint=1-np.clip((dj-w)/.005,0,1); worn=np.exp(-(dj/.03)**2)
t=1+.025*g(.7)+.015*g(2.2)+.018*g(14)+.012*g(40); spot=np.clip(g(3.2)-2.5,0,1)*.2; t=t*(1-spot)*(1-.05*worn)*(1-.40*joint)
C=np.array((137,136.5,132))/255; a=np.clip(C*t[...,None]*(1+np.stack([.012*g(20),0*t,-.012*g(20)],2)),0,1)
h=-joint*1.0+.05*g(1.)+.05*g(3); n=np.stack([.5-nd.sobel(h,1,mode='wrap')*.025,.5+nd.sobel(h,0,mode='wrap')*.025,np.clip(.80+.04*g(5)-.25*joint*0,0,1)],2)
for f,L in(('alb',a),('nrm',np.clip(n,0,1))):
    p=f'{O}/{f}.webp'; im=np.asarray(Image.open(p).convert('RGB')).copy(); im[2*N:3*N]=(L*255).round().astype('u1'); Image.fromarray(im).save(p,quality=90,method=6); print(f,os.path.getsize(p))
l=np.where(a<.04045,a/12.92,((a+.055)/1.055)**2.4)[...,1]; print('for MEAN in ground_shade.js: mean %.4f, variance over mean squared %.3f'%(l.mean(),l.var()/l.mean()**2))
