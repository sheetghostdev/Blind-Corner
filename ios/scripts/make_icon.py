# Regenerate the iOS app icon:  python3 ios/scripts/make_icon.py ios/BlindCorner/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png
# Redraws docs/apple-touch-icon.png (180x180 flat design) at 1024x1024 with 4x supersampling.
import sys
from PIL import Image, ImageDraw
out = sys.argv[1]
N = 1024; SS = 4; S = N * SS / 180.0
BG=(22,33,28); WALL=(53,73,62); GOLD=(255,209,102); ACC=(255,106,77)
im = Image.new('RGB', (N*SS, N*SS), BG); d = ImageDraw.Draw(im)
def r(x0,y0,x1,y1): d.rectangle([x0*S, y0*S, x1*S-1, y1*S-1], fill=WALL)
r(30,30,151,61); r(30,30,61,151)                       # L-shaped wall
d.polygon([(70*S,110*S),(171*S,59.5*S),(171*S,160.5*S)], fill=GOLD)   # vision cone
d.rectangle([140*S, 20*S, 141*S-1, 75*S], fill=ACC)    # tracer line
cx,cy,rad = 70.5*S, 110.5*S, 20.5*S
d.ellipse([cx-rad, cy-rad, cx+rad, cy+rad], fill=ACC)  # player
im = im.resize((N,N), Image.LANCZOS)
im.save(out, 'PNG')
