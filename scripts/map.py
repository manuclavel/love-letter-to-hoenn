from PIL import Image,ImageDraw,ImageFont
import random as r,math
r.seed(11)
out=Image.new('RGB',(1520,684),'#faf5e6');D=ImageDraw.Draw(out)
def title(x,y,t,s,b=False):
 D.text((x,y),t,font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial'+(' Bold' if b else '')+'.ttf',s),fill='#173f41')
title(32,23,'LOVE LETTER TO HOENN     /     SOUTHWEST HOENN                                      MAP STUDIES     •     01',20,True)
for k in range(3):
 x0=32+k*492
 im=Image.new('RGB',(118,118),'#90cb70');d=ImageDraw.Draw(im)
 def box(x,y,w,h,c):d.rectangle((x,y,x+w-1,y+h-1),'#'+c)
 def tree(x,y,s):
  box(x-1,y-2,3,3,'865f48')
  for j in range(s):
   w=int((s-j)*.55);box(x-w,y-2-j,2*w+1,1,'205956');box(x-w+1,y-3-j,max(1,w*2-1),1,'31935f');box(x-w+1,y-3-j,max(1,w-1),1,'69ba56')
 def house(x,y,s,c='cf5441'):
  box(x-s,y-s,2*s+1,s+1,'644944');box(x-s+1,y-s,2*s-1,s,'ffdf9a');box(x-1,y-s//2,3,s//2+1,'68483d')
  for a in [-1,1]:box(x+a*(s-2)-1,y-s+1,2,2,'4782a1')
  for j in range(s):
   w=s+1-j//2;box(x-w,y-s-j,2*w+1,1,'693e3b');box(x-w+1,y-s-j,2*w-1,1,c if j%3!=1 else 'ff9962')
 if k<2:
  for x in range(118):
   y=int(46+.61*x+7*math.sin(x/8)+3*math.sin(x/3))
   for off,c in [(0,'fbe49a'),(2,'9aead4'),(4,'49c9cf'),(10,'4095c3')]:box(x,y+off,1,118,c)
  for j in range(320):
   x,y=r.randrange(118),r.randrange(118)
   if im.getpixel((x,y))==(64,149,195):box(x,y,3,1,'6cbad5')
   elif y<42:box(x,y,2,1,'7cbf68')
  if k:
   for y in range(5,96,5):
    for x in range(3,118,5):
     if im.getpixel((x,y))==(144,203,112) and abs(y-34)>8 and abs(x-81)>9:tree(x+r.randrange(3),y,6)
  pts=[(0,34),(81,34),(81,0),(81,84)]
  for w,c in ([(7,'577459'),(5,'fffae0'),(3,'e5924d')] if not k else [(5,'75b35d'),(3,'ffdc8a')]):d.line(pts,'#'+c,w)
  for x,y in [(22,34),(81,34),(81,84)]:
   if not k:
    for s,c in [(7,'305369'),(6,'fff7db'),(5,'ce5144'),(3,'ffac60')]:box(x-s,y-s,2*s+1,2*s+1,c)
   else:
    for a,b in [(-6,-1),(5,-1),(-4,7)]:house(x+a,y+b,4,'497c9c' if b>0 else 'd15340')
  for x,y,t in [(22,20,'PETALBURG'),(82,20,'OLDALE'),(80,99,'LITTLEROOT'),(51,34,'102'),(81,59,'101')]:
   font=ImageFont.truetype('/System/Library/Fonts/Menlo.ttc',7);w=len(t)*4.3;box(x-w/2-2,y-5,w+5,10,'204c4c');d.text((x,y),t,'#fff9de',font=font,anchor='mm')
 else:
  for i in range(440):box(r.randrange(118),r.randrange(118),1,2,'79b760')
  for y in range(3,126,9):
   for x in range(1,124,10):
    if x<14 or x>101 or y>108 or y<23 and abs(x-59)>11:tree(x,y,12)
  for w,c in [(10,'dcb570'),(8,'ffe2a3')]:d.line([(59,0),(59,86),(46,86),(59,86),(59,55),(30,55),(86,55)],'#'+c,w)
  for x in [32,85]:house(x,49,10)
  house(35,90,13,'447ca1')
  for y in (71,83,95):
   for x in (74,86,98):tree(x,y,13)
  for x,y in [(18,57),(89,62),(68,100),(24,28)]:
   for i in range(7):box(x+r.randrange(8),y+r.randrange(6),2,2,r.choice(['fff3af','f17757']))
  box(62,34,2,6,'81563e');box(59,33,8,4,'805438');box(60,34,6,2,'fff2b6')
  d.polygon([(54,63),(64,63),(59,69)],'#22434a');d.polygon([(56,64),(62,64),(59,67)],'#fff8d8')
 out.paste(im.resize((472,472),0),(x0,72))
 title(x0,566,['01    Regional overview','02    Illustrated region','03    Full overworld'][k],28,True)
 title(x0,611,['Towns and routes as selectable points','Landmarks visible at a glance','Street scale, zoomed in on Littleroot'][k],21)
out.save('Hoenn.png')
