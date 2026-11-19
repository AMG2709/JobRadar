import sys, pathlib, tempfile, runpy
import fitz
engine=runpy.run_path(str(pathlib.Path(__file__).with_name('tailor_pdf.py'))); edit_pdf=engine['edit_pdf']; reflow_pdf=engine['reflow_pdf']
doc=fitz.open(); p=doc.new_page(); p.insert_text((72,72),'RAN Operations Engineer',fontname='helv',fontsize=12); p.insert_text((72,100),'Network monitoring and reporting',fontname='helv',fontsize=12); p.draw_line((72,110),(400,110)); p2=doc.new_page(); p2.insert_text((72,72),'Original second page'); raw=doc.tobytes()
edits=[{'line':1,'original':'RAN Operations Engineer','replacement':'Operations RAN Engineer'},{'line':2,'original':'Network monitoring and reporting','replacement':'Network monitoring and reporting with an extremely long sentence that cannot fit'}]
result,applied,skipped=edit_pdf(raw,edits)
assert applied==[1] and skipped==[2],(applied,skipped)
after=fitz.open(stream=result,filetype='pdf'); assert after[0].get_text().splitlines()==['Operations RAN Engineer','Network monitoring and reporting']; assert after[1].get_pixmap().samples==doc[1].get_pixmap().samples
if len(sys.argv)>1:
    out=pathlib.Path(sys.argv[1]); out.mkdir(parents=True,exist_ok=True); (out/'before.pdf').write_bytes(raw); (out/'after.pdf').write_bytes(result)
print('PASS: safe layout-preserving text replacement, overflow rejection, untouched page')
source_text='RAN Operations Engineer\nNetwork monitoring and reporting\nOriginal second page'
flow,applied,skipped=reflow_pdf(raw,source_text,edits)
assert applied==[1,2] and skipped==[]
reopened=fitz.open(stream=flow,filetype='pdf'); combined=' '.join(' '.join(p.get_text().split()) for p in reopened)
assert 'Operations RAN Engineer' in combined and edits[1]['replacement'] in combined and 'Original second page' in combined
if len(sys.argv)>1: (out/'reflow.pdf').write_bytes(flow)
print('PASS: smart reflow applies overflow changes and retains all unaffected text')
long=' '.join(['Network operations and service assurance']*25)
flow,applied,skipped=reflow_pdf(raw,source_text,[{'line':2,'original':'Network monitoring and reporting','replacement':long}])
reopened=fitz.open(stream=flow,filetype='pdf'); combined=' '.join(' '.join(p.get_text().split()) for p in reopened)
assert long in combined and applied==[2] and not skipped
for p in reopened:
    for block in p.get_text('dict')['blocks']:
        if block['type']==0:
            for line in block['lines']:
                assert line['bbox'][2]<=p.rect.width-38 and line['bbox'][3]<=p.rect.height-35
print('PASS: multiline wrapping stays inside page margins')

# Word-like literal TJ array with mixed bold/regular spans. No real CV data.
word=fitz.open(); p=word.new_page(); p.insert_text((72,72),'Leadership: ',fontname='hebo',fontsize=12); p.insert_text((143.36,72),'Lead network operations',fontname='helv',fontsize=12)
regular=next(f[0] for f in p.get_fonts() if f[4]=='helv'); font=fitz.Font('helv'); widths='['+' '.join(str(round(font.text_length(chr(c),fontsize=1000))) for c in range(32,127))+']'
word.xref_set_key(regular,'FirstChar','32'); word.xref_set_key(regular,'LastChar','126'); word.xref_set_key(regular,'Widths',widths)
for xref in p.get_contents():
    stream=word.xref_stream(xref)
    if b'/helv 12 Tf' in stream:
        word.update_stream(xref,stream.replace(b'[<4c656164206e6574776f726b206f7065726174696f6e73>]TJ',b'[(Lead)0( network)0( operations)]TJ'))
raw=word.tobytes(); changed,applied,skipped=edit_pdf(raw,[{'line':1,'original':'Leadership: Lead network operations','replacement':'Leadership: Lead operations network'}])
assert applied==[1] and skipped==[],(applied,skipped)
page=fitz.open(stream=changed,filetype='pdf')[0]; spans=page.get_text('dict')['blocks'][0]['lines'][0]['spans']; assert spans[0]['font']=='Helvetica-Bold' and spans[1]['font']=='Helvetica'; assert 'Lead operations network' in page.get_text()
print('PASS: Word-style TJ mixed formatting retained')
