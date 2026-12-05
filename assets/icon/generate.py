# App icon artwork: a sandworm rising against the sun at dusk over the dunes (original art).
# Writes full.svg (full bleed: maskable + apple-touch-icon), round.svg (rounded "any" icon) and
# fav.svg (simplified, cropped for 16-32px) into the current directory. Render with e.g.
#   rsvg-convert -w 512 -h 512 round.svg -o public/icon-512.png
# The maw sits well inside the maskable 80% safe zone; only the decorative moons can be cropped.
import math
P = [(332, 470), (340, 372), (314, 318), (276, 280), (238, 242), (212, 214), (220, 172)]
def bez(p0,p1,p2,p3,t):
    u=1-t; return tuple(u**3*a+3*u*u*t*b+3*u*t*t*c+t**3*d for a,b,c,d in zip(p0,p1,p2,p3))
def curve(n=60):
    pts=[]
    for seg in (P[0:4], P[3:7]):
        for i in range(n): pts.append(bez(*seg, i/n))
    pts.append(P[6]); return pts
def worm(w0=48, w1=30, flare=50):
    c=curve(); N=len(c); L=[]; R=[]; norms=[]
    for i,(x,y) in enumerate(c):
        a=c[max(i-1,0)]; b=c[min(i+1,N-1)]
        dx,dy=b[0]-a[0],b[1]-a[1]; d=math.hypot(dx,dy); nx,ny=-dy/d,dx/d
        t=i/(N-1)
        w = w0+(w1-w0)*min(t/0.85,1)
        if t>0.86: w = w1+(flare-w1)*((t-0.86)/0.14)**1.6
        L.append((x+nx*w,y+ny*w)); R.append((x-nx*w,y-ny*w)); norms.append((x,y,nx,ny,w))
    poly='M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in L+R[::-1])+'Z'
    return poly,R,L,norms
def art(mode):
    fav = mode=='fav'
    rx = '112' if mode=='round' else '0'
    vb = '70 40 400 400' if fav else '0 0 512 512'
    poly,R,L,norms=worm(56,34,58) if fav else worm()
    rings=''
    if not fav:
        for k in range(8, len(norms)-14, 9):
            x,y,nx,ny,w=norms[k]
            rings+=f'<path d="M{x+nx*w:.1f} {y+ny*w:.1f} Q{x+nx*0+ (ny*-6):.1f} {y+ny*0+(nx*6):.1f} {x-nx*w:.1f} {y-ny*w:.1f}" stroke="#5a3520" stroke-width="4" fill="none"/>'
    rim='M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in (L if L[40][0]>R[40][0] else R)[:-8])
    hx,hy=P[6]
    teeth=''
    if not fav:
        for i in range(20):
            a=i*2*math.pi/20
            teeth+=f'<path d="M{hx+44*math.cos(a):.1f} {hy+31*math.sin(a):.1f} L{hx+29*math.cos(a+0.157):.1f} {hy+20*math.sin(a+0.157):.1f} L{hx+44*math.cos(a+0.314):.1f} {hy+31*math.sin(a+0.314):.1f}Z" fill="#fbf0d6"/>'
    maw = (f'<ellipse cx="{hx}" cy="{hy}" rx="60" ry="44" fill="#24150c"/><ellipse cx="{hx}" cy="{hy}" rx="40" ry="28" fill="#e0731d"/><ellipse cx="{hx}" cy="{hy+2}" rx="22" ry="14" fill="#5a1220"/>' if fav else
           f'<ellipse cx="{hx}" cy="{hy}" rx="60" ry="45" fill="#24150c"/><ellipse cx="{hx}" cy="{hy}" rx="48" ry="35" fill="url(#maw)"/>{teeth}<ellipse cx="{hx}" cy="{hy}" rx="48" ry="35" fill="none" stroke="#f0a04a" stroke-width="3"/>')
    moons = '' if fav else '<circle cx="404" cy="96" r="20" fill="#f4e7c8" opacity="0.9"/><circle cx="360" cy="60" r="9" fill="#f4e7c8" opacity="0.7"/><circle cx="256" cy="250" r="196" fill="url(#glow)"/>'
    sunr = 140 if fav else 128
    detail = '' if fav else '''<path d="M0 404 C 150 366, 270 424, 370 392 S 480 366, 512 376" fill="none" stroke="#fde3ad" stroke-width="5" opacity="0.85"/>
  <path d="M0 466 C 120 444, 250 478, 512 450 V512 H0Z" fill="#d79a52" opacity="0.55"/>'''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0f18"/><stop offset="0.42" stop-color="#7a1b2b"/><stop offset="0.72" stop-color="#d0601c"/><stop offset="1" stop-color="#f0a04a"/></linearGradient>
  <radialGradient id="sun" cx="0.5" cy="0.45" r="0.55"><stop offset="0" stop-color="#fff6df"/><stop offset="0.7" stop-color="#fbe2a8"/><stop offset="1" stop-color="#f2b866"/></radialGradient>
  <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.5"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
  <radialGradient id="maw" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#2a0a10"/><stop offset="0.6" stop-color="#7a1b2b"/><stop offset="1" stop-color="#d0601c"/></radialGradient>
  <linearGradient id="dune1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8692f"/><stop offset="1" stop-color="#7d3a1c"/></linearGradient>
  <linearGradient id="dune2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1c27a"/><stop offset="1" stop-color="#c9853f"/></linearGradient>
  <clipPath id="sq"><rect width="512" height="512" rx="{rx}"/></clipPath>
  <clipPath id="body"><path d="{poly}"/></clipPath>
</defs>
<g clip-path="url(#sq)">
  <rect width="512" height="512" fill="url(#sky)"/>
  {moons}
  <circle cx="256" cy="250" r="{sunr}" fill="url(#sun)"/>
  <path d="M0 352 C 130 312, 210 346, 310 330 S 450 296, 512 314 V512 H0Z" fill="url(#dune1)"/>
  <path d="{poly}" fill="#2b1a10"/>
  <g clip-path="url(#body)">{rings}</g>
  {'' if fav else f'<path d="{rim}" fill="none" stroke="#ffc978" stroke-width="4" opacity="0.55"/>'}
  {maw}
  <path d="M0 404 C 150 366, 270 424, 370 392 S 480 366, 512 376 V512 H0Z" fill="url(#dune2)"/>
  {detail}
</g></svg>'''
for m in ['full','round','fav']: open(f'{m}.svg','w').write(art(m))
