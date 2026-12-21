"""Draw the wordless, three-panel neighbourhood print and its reverse."""
import math, random, struct, zlib
from pathlib import Path
W,H=900,636
def rgb(s): return bytes.fromhex(s)
class Print:
    def __init__(self,c): self.p=bytearray(rgb(c)*W*H)
    def poly(self,pts,c):
        col=rgb(c); ymin=max(0,int(min(y for x,y in pts))); ymax=min(H-1,int(max(y for x,y in pts)))
        for y in range(ymin,ymax+1):
            xx=[]
            for (x1,y1),(x2,y2) in zip(pts,pts[1:]+pts[:1]):
                if min(y1,y2)<=y+.5<max(y1,y2): xx.append(x1+(y+.5-y1)*(x2-x1)/(y2-y1))
            xx.sort()
            for a,b in zip(xx[::2],xx[1::2]):
                a=max(0,int(a)); b=min(W,int(b)+1)
                if b>a: self.p[(y*W+a)*3:(y*W+b)*3]=col*(b-a)
    def rect(self,x,y,w,h,c): self.poly([(x,y),(x+w,y),(x+w,y+h),(x,y+h)],c)
    def oval(self,x,y,rx,ry,c):
        self.poly([(x+rx*math.cos(i*math.tau/24),y+ry*math.sin(i*math.tau/24)) for i in range(24)],c)
    def line(self,pts,w,c):
        for (x,y),(X,Y) in zip(pts,pts[1:]):
            d=math.hypot(X-x,Y-y)
            if d:
                a=(Y-y)*w/(2*d); b=(x-X)*w/(2*d)
                self.poly([(x+a,y+b),(X+a,Y+b),(X-a,Y-b),(x-a,y-b)],c)
    def save(self,path):
        raw=b''.join(b'\0'+self.p[y*W*3:(y+1)*W*3] for y in range(H))
        def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
        Path(path).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',W,H,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))
def draw(out):
    rng=random.Random(21); p=Print('ecdbb0')
    p.rect(18,20,864,452,'c9d294')
    p.poly([(18,180),(100,100),(215,134),(332,87),(465,135),(577,96),(735,141),(882,88),(882,472),(18,472)],'a4bb76')
    p.poly([(26,260),(120,182),(213,198),(251,258),(230,341),(151,388),(41,348)],'79a9a1')
    p.poly([(36,260),(120,194),(207,210),(235,256),(221,319),(148,370),(44,335)],'8ebcb2')
    p.line([(20,419),(185,400),(278,330),(344,265),(525,241),(682,222),(882,174)],15,'b0925b')
    p.line([(20,417),(185,398),(278,328),(344,263),(525,239),(682,220),(882,172)],10,'e3c48a')
    p.line([(275,26),(286,119),(302,222),(342,265),(405,366),(517,430),(670,452)],12,'e4c38b')
    p.line([(570,22),(554,113),(595,199),(682,220),(717,326),(874,408)],12,'e4c38b')
    # Houses along the lake road.
    for x,y in [(217,110),(245,146),(253,182),(266,217),(297,96),(321,132)]:
        p.rect(x,y,21,16,'e5bd5d'); p.poly([(x-3,y),(x+10,y-10),(x+24,y)],'ac684a')
        p.rect(x+4,y+5,4,5,'776e50'); p.rect(x+13,y+5,4,5,'776e50')
    # Football field, goal lines and surrounding path.
    p.rect(358,128,163,87,'76934c'); p.rect(363,133,153,77,'86a75c')
    p.line([(370,140),(508,140),(508,203),(370,203),(370,140)],2,'e4dfb0')
    p.line([(439,140),(439,203)],2,'e4dfb0'); p.oval(439,172,12,12,'e4dfb0'); p.oval(439,172,10,10,'86a75c')
    for x in [370,493]: p.line([(x,155),(x+15,155),(x+15,187),(x,187)],2,'e4dfb0')
    # Tennis courts and golf green.
    p.rect(736,258,112,65,'b08161'); p.rect(741,263,102,55,'779a75')
    p.line([(749,268),(835,268),(835,313),(749,313),(749,268),(749,279),(835,279)],2,'e9dfb1')
    p.line([(792,264),(792,318)],2,'e9dfb1')
    p.oval(652,321,48,27,'78a55a'); p.oval(631,327,12,6,'d9bf77')
    p.line([(663,322),(663,291),(676,298),(663,302)],2,'a65b44')
    # Woodland clusters and flowering tree.
    for i in range(130):
        x=rng.randrange(28,872); y=rng.randrange(30,453)
        if (25<x<240 and 180<y<380) or (350<x<530 and 120<y<220) or (725<x<860 and 248<y<330): continue
        if rng.random()<.45 and 250<x<700 and 220<y<400: continue
        r=rng.randrange(5,13); p.rect(x-1,y,3,r,'826843')
        p.oval(x,y-r*.3,r,r*.9,rng.choice(['759654','839c55','658449','95ac63']))
    for x,y,r in [(405,289,23),(412,282,18),(393,282,16)]:
        p.rect(x-2,y,4,25,'8d6c47'); p.oval(x,y-r*.4,r,r*.8,'c98482')
        for j in range(8):
            a=j*math.tau/8; p.oval(x+math.cos(a)*r*.6,y-r*.4+math.sin(a)*r*.4,4,3,'e4a8a1')
    # Quiet blank margin is reserved for the handwritten house and clock.
    p.rect(18,474,864,3,'b49c70')
    for x in (300,600): p.line([(x,9),(x,626)],2,'d5c39a')
    p.save(out/'brochure_front.png')
    b=Print('eadab2')
    for panel in range(3):
        x=panel*300
        b.rect(x+18,25,264,555,'dfcc9a')
        b.rect(x+27,36,246,390,'cbd09a')
        b.poly([(x+27,222),(x+86,118),(x+158,184),(x+217,91),(x+273,171),(x+273,426),(x+27,426)],'91a86c')
        b.poly([(x+27,323),(x+108,254),(x+187,292),(x+273,205),(x+273,426),(x+27,426)],'749259')
        b.line([(x+45,404),(x+130,348),(x+214,310),(x+254,258)],8,'d1ad70')
    # Folded cover emblem, on the third reverse panel.
    b.oval(750,160,32,40,'b94e42')
    for dx in [-16,0,16]: b.oval(750+dx,125,14,8,'648448')
    for x,y in [(738,149),(757,147),(744,166),(760,168),(751,185)]: b.oval(x,y,2,3,'eed49a')
    b.save(out/'brochure_back.png')
if __name__=='__main__': draw(Path(__file__).resolve().parent)
