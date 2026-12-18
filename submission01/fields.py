from pypdf import PdfReader,PdfWriter
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor,white
import json,io
tmp='.runtime/submit01/'
d=PdfReader(tmp+'sheet.pdf')
assert len(d.pages)==1
w,h=map(float,(d.pages[0].mediabox.width,d.pages[0].mediabox.height))
cw,ch,*coords=json.load(open(tmp+'dims.json'))
out=io.BytesIO()
c=canvas.Canvas(out,pagesize=(w,h))
for name,x,y,a,b in coords:
    c.acroForm.textfield(name=name,tooltip='Candidate ID' if name=='contestant' else 'YYYY-MM-DD HH:MM',x=x*w/cw,y=h-(y+b)*h/ch+1,width=a*w/cw,height=b*h/ch-1,borderWidth=0,textColor=HexColor('#103855'),fillColor=white,fontSize=9,maxlen=20)
c.showPage()
c.save()
writer=PdfWriter(clone_from=PdfReader(out))
writer.pages[0].merge_page(d.pages[0],over=False)
writer.add_metadata({'/Title':'江岸智巡 #01 大客流风险识别与预警 · 技术与自测说明','/Author':'江岸智巡'})
path='提交-密集版/01-大客流风险识别与预警/一页说明.pdf'
writer.write(path)
assert set(PdfReader(path).get_fields())=={'contestant','submitted'}
assert len(PdfReader('提交-密集版/01-五张关键截图.pdf').pages)==5
print('1+5 pages verified; two fields ready')

