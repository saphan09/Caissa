# Cut pieces at full resolution (tight crops), then compose chess.com-style sprites.
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage
RAW='/tmp/pcs2/raw'; OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/pcs2/out'
os.makedirs(OUT,exist_ok=True)
sets={'wood':'9972c682-IMG_0963','marble':'68c0dfba-IMG_0965','goldsilver':'eca0908f-IMG_0964','collector':'efa9b555-IMG_0967','minimal':'fcbcaaea-IMG_0966'}
names=['K','Q','R','B','N','P']
if not os.path.exists(f'{RAW}/minimal-bP.png'):
    from rembg import remove, new_session
    sess=new_session('isnet-general-use')
    for key,f in sets.items():
        im=Image.open(f'/mnt/user-data/uploads/{f}.jpeg').convert('RGB')
        rgba=remove(im,session=sess); arr=np.array(rgba)
        a=arr[:,:,3]; lab,n=ndimage.label(a>100)
        comps=[(s,(lab[s]==i+1).sum(),i+1) for i,s in enumerate(ndimage.find_objects(lab))]
        comps=[c for c in comps if c[1]>2000]; comps.sort(key=lambda c:-c[1]); comps=comps[:12]
        comps.sort(key=lambda c:c[0][0].start)
        rows=[sorted(comps[:6],key=lambda c:c[0][1].start),sorted(comps[6:],key=lambda c:c[0][1].start)]
        for ri,row in enumerate(rows):
            for ci,(s,area,idx) in enumerate(row):
                crop=arr[s].copy(); mask=lab[s]==idx
                mask=ndimage.binary_fill_holes(mask)
                soft=ndimage.binary_dilation(mask,iterations=1)
                crop[:,:,3]=np.where(soft,crop[:,:,3],0)
                Image.fromarray(crop).save(f'{RAW}/{key}-{"wb"[ri]}{names[ci]}.png')
        print('cut',key)
# chess.com-like sizing: pieces centred in the square, ~70-86% of its height,
# and widened ("thicker") so their footprint matches chess.com's 2D sets.
H={'K':0.86,'Q':0.84,'B':0.82,'N':0.80,'R':0.76,'P':0.70}
STRETCH={'K':1.4,'Q':1.4,'B':1.4,'N':1.2,'R':1.3,'P':1.4}
S=256
for key in sets:
    for c in 'wb':
        for p in names:
            im=Image.open(f'{RAW}/{key}-{c}{p}.png').convert('RGBA')
            a=np.array(im)[:,:,3]
            im=im.crop(Image.fromarray(np.where(a>40,255,0).astype('uint8')).getbbox())
            w,h=im.size; sc=H[p]*S/h
            nw=min(round(w*sc*STRETCH[p]),round(0.9*S)); nh=round(h*sc)
            im=im.resize((nw,nh),Image.LANCZOS)
            cv=Image.new('RGBA',(S,S),(0,0,0,0))
            cv.alpha_composite(im,((S-nw)//2,(S-nh)//2+round(S*0.02)))
            cv.save(f'{OUT}/{key}-{c}{p}.webp',quality=90,method=6)
print('done')
