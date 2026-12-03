import qrcode
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from reportlab.lib.colors import HexColor, white
URL="https://corvus.gent/6/ml"
BG=HexColor("#060509"); GOLD=HexColor("#ffd76a"); INK=HexColor("#efe7d2"); DIM=HexColor("#8a8170")
q=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H,border=2); q.add_data(URL); q.make()
qimg=ImageReader(q.make_image(fill_color="black",back_color="white").get_image())
logo=ImageReader("public/logo/day-1-transparent.svg (render to PNG first)")
S=6*cm
def face(c,x,y,kind):
    c.setFillColor(BG); c.rect(x,y,S,S,fill=1,stroke=0)
    cx=x+S/2
    if kind=="qr":
        m=0.7*cm; c.drawImage(qimg,x+m,y+m+0.35*cm,S-2*m,S-2*m)
        c.setFillColor(GOLD); c.setFont("Courier",7); c.drawCentredString(cx,y+0.35*cm,"corvus.gent/6/ml")
    elif kind=="logo":
        c.drawImage(logo,x+1.4*cm,y+1.9*cm,3.2*cm,3.2*cm,mask='auto')
        c.setFillColor(GOLD); c.setFont("Times-Roman",11); c.drawCentredString(cx,y+1.2*cm,"L A B  ·  6")
    elif kind=="gpu":
        c.setFillColor(INK); c.setFont("Times-Italic",17)
        c.drawCentredString(cx,y+3.4*cm,"One GPU."); c.drawCentredString(cx,y+2.4*cm,"One change")
        c.drawCentredString(cx,y+1.6*cm,"at a time.")
    elif kind=="bpb":
        c.setFillColor(GOLD); c.setFont("Courier-Bold",28); c.drawCentredString(cx,y+3.1*cm,"bpb")
        c.setFillColor(DIM); c.setFont("Courier",7.5); c.drawCentredString(cx,y+2.2*cm,"bits per byte, lower wins")
        c.drawCentredString(cx,y+1.7*cm,"10 experiments")
    elif kind=="name":
        c.setFillColor(INK); c.setFont("Times-Italic",11.5)
        c.drawCentredString(cx,y+3.4*cm,"F. Gabriel"); c.drawCentredString(cx,y+2.8*cm,"Van Langenhove A.")
        c.setFillColor(GOLD); c.setFont("Courier",8); c.drawCentredString(cx,y+1.8*cm,"Gent  ·  Corvus")
def tab(c,x,y,w,h,side):
    c.setStrokeColor(DIM); c.setDash(2,2); c.setFillColor(white)
    p=c.beginPath(); d=0.4*cm
    if side=="l": p.moveTo(x,y);p.lineTo(x-h,y+d);p.lineTo(x-h,y+w-d);p.lineTo(x,y+w)
    if side=="r": p.moveTo(x,y);p.lineTo(x+h,y+d);p.lineTo(x+h,y+w-d);p.lineTo(x,y+w)
    if side=="t": p.moveTo(x,y);p.lineTo(x+d,y+h);p.lineTo(x+w-d,y+h);p.lineTo(x+w,y)
    c.drawPath(p,stroke=1,fill=0); c.setDash()
c=canvas.Canvas("/home/claude/out/ml6-kubus.pdf",pagesize=A4); W,H=A4
c.setTitle("Corvus Lab 6 cube — corvus.gent/6/ml")
# page 1: net (cross), column x0, rows from top
x0=(W-S)/2; top=H-2.4*cm
col=[("qr",0),("logo",1),("qr",2),("gpu",3)]  # top to bottom
for k,i in col: face(c,x0,top-(i+1)*S,k)
face(c,x0-S,top-2*S,"bpb"); face(c,x0+S,top-2*S,"name")
T=0.9*cm
tab(c,x0-S,top-2*S+S,S,T,"t"); tab(c,x0+S,top-2*S+S,S,T,"t")  # tops of side faces
tab(c,x0,top,S,T,"t")  # top edge of first face
tab(c,x0,top-3*S,S,T,"l"); tab(c,x0+S,top-3*S,S,T,"r")         # sides of 3rd
tab(c,x0,top-4*S,S,T,"l"); tab(c,x0+S,top-4*S,S,T,"r")         # sides of 4th
c.setFillColor(HexColor("#333333")); c.setFont("Helvetica",8)
y=top-4*S-0.9*cm
for line in ["Print op A4, 100% / 'werkelijke grootte' (niet 'passend maken'). Liefst 200-250 g karton.",
             "Knip langs de buitenrand en de stippellijnen-flapjes. Vouw alle randen tussen de vlakken en de flapjes naar binnen.",
             "Lijm de flapjes aan de binnenkant. Kubus = 6 cm. Test de QR eerst met je gsm voor je er 20 maakt."]:
    c.drawString(1.5*cm,y,line); y-=0.42*cm
c.showPage()
# page 2: loose squares for a transparent/photo cube
c.setFillColor(HexColor("#333333")); c.setFont("Helvetica-Bold",10)
c.drawString(1.5*cm,H-1.5*cm,"Losse vlakken voor een doorzichtige fotokubus / acryl kubus (6 x 6 cm)")
c.setFont("Helvetica",8); c.drawString(1.5*cm,H-2.0*cm,"Andere maat? Zet bij afdrukken de schaal zo dat een vlak exact de binnenmaat van je kubus is (bv. 6,5 cm = 108%).")
kinds=["qr","logo","gpu","bpb","name","qr"]
gx=(W-3*S-2*0.8*cm)/2
for i,k in enumerate(kinds):
    x=gx+(i%3)*(S+0.8*cm); yy=H-3*cm-S-(i//3)*(S+1*cm)
    face(c,x,yy,k)
    c.setStrokeColor(DIM); c.setLineWidth(0.3)
    for (a,b) in [(x,yy),(x+S,yy),(x,yy+S),(x+S,yy+S)]:
        c.line(a-0.3*cm if a==x else a+0.1*cm, b, a-0.1*cm if a==x else a+0.3*cm, b)
        c.line(a, b-0.3*cm if b==yy else b+0.1*cm, a, b-0.1*cm if b==yy else b+0.3*cm)
c.showPage(); c.save()
