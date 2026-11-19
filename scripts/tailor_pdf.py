"""Private, fail-closed PDF editing. No external network or CV persistence."""
import sys, json, unicodedata, re
try:
    import fitz
except ImportError:
    if __name__=='__main__':
        print(json.dumps({'error':'IMPORT'})); sys.exit(1)
    raise

def norm(s):
    return ' '.join(s.split())

def lines(page):
    return [line['spans'] for block in page.get_text('dict')['blocks'] if block['type']==0 for line in block['lines'] if line['dir']==(1.0,0.0)]

def text(spans):
    return norm(''.join(s['text'] for s in spans))

BASE={'Helvetica':'helv','Helvetica-Bold':'hebo','Helvetica-Oblique':'heit','Helvetica-BoldOblique':'hebi','Times-Roman':'tiro','Times-Bold':'tibo','Times-Italic':'tiit','Times-BoldItalic':'tibi','Courier':'cour','Courier-Bold':'cobo','Courier-Oblique':'coit','Courier-BoldOblique':'cobi'}

# Microsoft Word commonly emits a separate text object for each styled run,
# with kerning encoded as a TJ array. Edit that run in its original font and
# preserve bullets, bold headings, text order and every other drawing operator.
_literal=rb'\((?:\\(?:[0-7]{1,3}|\r\n|[\s\S])|[^()\\])*\)'
_number=rb'[+-]?(?:\d+(?:\.\d*)?|\.\d+)'
_show=re.compile(rb'\[(?:\s*(?:'+_literal+rb'|'+_number+rb'))*\s*\]\s*TJ|'+_literal+rb'\s*Tj')
def literal_bytes(token):
    value=token[1:-1]; out=bytearray(); i=0
    while i<len(value):
        c=value[i]; i+=1
        if c!=92: out.append(c); continue
        if i>=len(value): raise ValueError('Invalid escape')
        c=value[i]; i+=1
        if 48<=c<=55:
            digits=bytes([c])
            while i<len(value) and len(digits)<3 and 48<=value[i]<=55: digits+=bytes([value[i]]); i+=1
            out.append(int(digits,8)&255)
        elif c in (10,13):
            if c==13 and i<len(value) and value[i]==10: i+=1
        else: out.append({110:10,114:13,116:9,98:8,102:12}.get(c,c))
    return bytes(out)

def native_edit(doc, page_index, spans, original, replacement):
    page=doc[page_index]
    if page.rotation: return None
    target=norm(replacement); options=[]
    for j,span in enumerate(spans):
        prefix=norm(''.join(s['text'] for s in spans[:j])); suffix=norm(''.join(s['text'] for s in spans[j+1:])); old=span['text']
        if not old.strip(): continue
        if prefix and not target.startswith(prefix+' '): continue
        if suffix and not target.endswith(' '+suffix): continue
        start=len(prefix)+1 if prefix else 0; end=len(target)-len(suffix)-1 if suffix else len(target)
        new=target[start:end]
        if not new or norm(old)==norm(new): continue
        if old.startswith(' '): new=' '+new
        if old.endswith(' '): new+=' '
        options.append((span,new))
    if len(options)!=1: return None
    span,new=options[0]; old=span['text']; encoded=new.encode('cp1252'); old_encoded=old.encode('cp1252')
    resources={f[4]:(f[0],f[3]) for f in page.get_fonts(full=True) if f[5]=='WinAnsiEncoding'}
    origin=fitz.Point(span['origin'])*~page.transformation_matrix
    hits=[]
    for xref in page.get_contents():
        stream=doc.xref_stream(xref)
        for block in re.finditer(rb'\bBT\b([\s\S]*?)\bET\b',stream):
            body=block.group(1); font=re.search(rb'/([A-Za-z0-9_.-]+)\s+('+_number+rb')\s+Tf',body); matrix=re.search(rb'1\s+0\s+0\s+1\s+('+_number+rb')\s+('+_number+rb')\s+Tm',body)
            shows=list(_show.finditer(body))
            if not font or not matrix or len(shows)!=1 or re.search(rb'\b(?:Tz|Td|TD|T\*)\b',body): continue
            resource=font.group(1).decode(); item=resources.get(resource)
            if not item or item[1].split('+')[-1]!=span['font']: continue
            if abs(float(matrix.group(1))-origin.x)>0.3 or abs(float(matrix.group(2))-origin.y)>0.3: continue
            op=shows[0]; decoded=b''.join(literal_bytes(t.group()) for t in re.finditer(_literal,op.group()))
            if decoded!=old_encoded: continue
            hits.append((xref,stream,block.start(1)+op.start(),block.start(1)+op.end(),item[0]))
    if len(hits)!=1: return None
    xref,stream,start,end,font_xref=hits[0]
    if any(xref in p.get_contents() for i,p in enumerate(doc) if i!=page_index): return None
    kind,widths=doc.xref_get_key(font_xref,'Widths'); first=int(doc.xref_get_key(font_xref,'FirstChar')[1]);
    if kind=='xref': widths=doc.xref_object(int(widths.split()[0]))
    elif kind!='array': return None
    values=[float(v) for v in re.findall(r'-?\d+(?:\.\d+)?',widths)]
    if any(c-first<0 or c-first>=len(values) or values[c-first]<=0 for c in encoded): return None
    advance=sum(values[c-first] for c in encoded)*span['size']/1000
    if advance<=0: return None
    box=fitz.Rect(span['bbox']); scale=min(100,100*(box.width-0.2)/advance)
    if scale<82: return None
    # Hex strings are unambiguous and do not require escaping PDF syntax.
    newop=f'{scale:.3f} Tz <{encoded.hex()}> Tj 100 Tz'.encode()
    candidate=fitz.open(stream=doc.tobytes(),filetype='pdf'); candidate.update_stream(xref,stream[:start]+newop+stream[end:]); p=candidate[page_index]
    before=[text(s) for s in lines(page)]; expected=before.copy(); expected[before.index(norm(original))]=norm(replacement)
    if [text(s) for s in lines(p)]!=expected: return None
    # No visual changes outside the edited run, allowing tiny anti-aliasing margins.
    a=page.get_pixmap(); b=p.get_pixmap(); aa=a.samples; bb=b.samples
    if (a.width,a.height,a.n)!=(b.width,b.height,b.n): return None
    x0=max(0,int(box.x0)-2)*a.n; x1=min(a.width,int(box.x1)+3)*a.n; y0=max(0,int(box.y0)-2); y1=min(a.height,int(box.y1)+3); stride=a.width*a.n
    for y in range(a.height):
        k=y*stride
        if y<y0 or y>=y1:
            if aa[k:k+stride]!=bb[k:k+stride]: return None
        elif aa[k:k+x0]!=bb[k:k+x0] or aa[k+x1:k+stride]!=bb[k+x1:k+stride]: return None
    return candidate

def edit_pdf(raw, edits):
    doc=fitz.open(stream=raw,filetype='pdf')
    if doc.is_encrypted or not 1<=len(doc)<=30: raise ValueError('Unsupported PDF')
    applied=[]; skipped=[]
    for edit in edits:
        original,replacement=edit['original'],edit['replacement']
        hits=[(i,s) for i,p in enumerate(doc) for s in lines(p) if text(s)==norm(original)]
        if len(hits)!=1 or any(unicodedata.category(c).startswith('C') for c in replacement):
            skipped.append(edit['line']); continue
        try:
            candidate=native_edit(doc,hits[0][0],hits[0][1],original,replacement)
            if candidate is not None: doc=candidate; applied.append(edit['line']); continue
        except Exception: pass
        if len(hits[0][1])!=1:
            skipped.append(edit['line']); continue
        i,spans=hits[0]; span=spans[0]; page=doc[i]; box=fitz.Rect(span['bbox']); origin=fitz.Point(span['origin']); size=span['size']; fontname=span['font']; fontbuf=None
        try:
            if page.rotation: raise ValueError()
            if fontname in BASE: font=fitz.Font(fontname=BASE[fontname]); alias=BASE[fontname]
            else:
                matches=[f for f in page.get_fonts(full=True) if f[3].split('+')[-1]==fontname]
                if len(matches)!=1: raise ValueError()
                _,_,_,fontbuf=doc.extract_font(matches[0][0]);
                if not fontbuf: raise ValueError()
                font=fitz.Font(fontbuffer=fontbuf); alias='JR'+str(matches[0][0])
            if any(not font.has_glyph(ord(c)) for c in replacement) or font.text_length(replacement,fontsize=size)>box.width+0.1: raise ValueError()
            # Never touch nearby lines, backgrounds, graphics or images.
            if any(fitz.Rect(s['bbox']).intersects(box) for other in lines(page) for s in other if s['bbox']!=span['bbox']): raise ValueError()
            candidate=fitz.open(stream=doc.tobytes(),filetype='pdf'); p=candidate[i]
            before=[text(s) for s in lines(page)]; position=before.index(norm(original)); expected=before.copy(); expected[position]=norm(replacement)
            # Prefer direct replacement of an isolated ASCII text operator: preserves
            # the exact font, coordinates and reading order even in a middle line.
            direct=False
            if fontname in BASE and original.isascii() and replacement.isascii():
                pattern=re.compile(rb'<'+original.encode().hex().encode()+rb'>(?=\s*(?:Tj|\]\s*TJ))',re.I)
                changes=[(x, candidate.xref_stream(x)) for x in p.get_contents() if pattern.search(candidate.xref_stream(x))]
                if len(changes)==1 and len(pattern.findall(changes[0][1]))==1 and not any(changes[0][0] in other.get_contents() for j,other in enumerate(candidate) if j!=i):
                    x,stream=changes[0];candidate.update_stream(x,pattern.sub(b'<'+replacement.encode().hex().encode()+b'>',stream));p=candidate.reload_page(p);direct=True
            if not direct:
                p.add_redact_annot(box,fill=False,cross_out=False); p.apply_redactions(images=0,graphics=0,text=0)
                if fontbuf: p.insert_font(fontname=alias,fontbuffer=fontbuf)
                color=span['color']; rgb=((color>>16&255)/255,(color>>8&255)/255,(color&255)/255)
                p.insert_text(origin,replacement,fontname=alias,fontsize=size,color=rgb,overlay=position!=0)
            after=[text(s) for s in lines(p)]
            if after!=expected: raise ValueError()
            # Pixel invariance outside the edited rectangle, including illustrations.
            a=page.get_pixmap(); b=p.get_pixmap(); aa=a.samples; bb=b.samples
            if (a.width,a.height,a.n)!=(b.width,b.height,b.n): raise ValueError()
            x0=max(0,int(box.x0)-2); x1=min(a.width,int(box.x1)+3); y0=max(0,int(box.y0)-2); y1=min(a.height,int(box.y1)+3)
            stride=a.width*a.n
            for y in range(a.height):
                start=y*stride; end=start+stride
                if y<y0 or y>=y1:
                    if aa[start:end]!=bb[start:end]: raise ValueError()
                elif aa[start:start+x0*a.n]!=bb[start:start+x0*a.n] or aa[start+x1*a.n:end]!=bb[start+x1*a.n:end]: raise ValueError()
            doc=candidate; applied.append(edit['line'])
        except Exception:
            skipped.append(edit['line'])
    return doc.tobytes(garbage=4,deflate=True),applied,skipped

def reflow_pdf(raw, source_text, edits):
    """Rebuild only from the complete saved text; retain hierarchy, not decorations."""
    source=fitz.open(stream=raw,filetype='pdf')
    if source.is_encrypted or not 1<=len(source)<=30: raise ValueError('Unsupported PDF')
    rows=source_text.split('\n'); changes={e['line']:e for e in edits}
    if not rows or len(rows)>10000 or len(source_text)>250000: raise ValueError('Text limit')
    for n,e in changes.items():
        if not 1<=n<=len(rows) or rows[n-1]!=e['original']: raise ValueError('Stale text')
    styles={}
    for page in source:
        for spans in lines(page):
            if spans:
                s=max(spans,key=lambda v:len(v['text'])); styles.setdefault(text(spans),s)
    out=fitz.open(); width=max(420,min(850,source[0].rect.width)); height=max(595,min(1200,source[0].rect.height)); margin=40
    y=margin; page=out.new_page(width=width,height=height); expected=[]; fonts={}
    def choose_font(style,content):
        flags=style.get('flags',0); bold=bool(flags&16); italic=bool(flags&2); serif=bool(flags&4)
        name=('tibi' if bold and italic else 'tibo' if bold else 'tiit' if italic else 'tiro') if serif else ('hebi' if bold and italic else 'hebo' if bold else 'heit' if italic else 'helv')
        if name not in fonts: fonts[name]=fitz.Font(fontname=name)
        f=fonts[name]
        if any(not f.has_glyph(ord(c),fallback=False) for c in content):
            name='cjk'
            if name not in fonts: fonts[name]=fitz.Font(fontname=name)
            f=fonts[name]
            if any(not f.has_glyph(ord(c),fallback=False) for c in content): raise ValueError('Unsupported character')
        return name,f
    def wrap(content,font,size,limit):
        result=[]; current=''
        for word in content.split():
            if font.text_length(word,fontsize=size)>limit:
                if current: result.append(current); current=''
                part=''
                for c in word:
                    if part and font.text_length(part+c,fontsize=size)>limit: result.append(part); part=''
                    part+=c
                current=part; continue
            trial=(current+' '+word).strip()
            if current and font.text_length(trial,fontsize=size)>limit: result.append(current); current=word
            else: current=trial
        if current: result.append(current)
        return result
    for n,original in enumerate(rows,1):
        content=norm(changes[n]['replacement'] if n in changes else original)
        if not content: continue
        style=styles.get(norm(original),{}); size=max(10,min(22,float(style.get('size',11))))
        name,font=choose_font(style,content); alias='JRFlow'+name
        color=style.get('color',0); rgb=((color>>16&255)/255,(color>>8&255)/255,(color&255)/255)
        lineheight=size*1.35; wrapped=wrap(content,font,size,width-2*margin)
        for line in wrapped:
            if y+lineheight>height-margin:
                if len(out)>=60: raise ValueError('Page limit')
                page=out.new_page(width=width,height=height); y=margin
            page.insert_font(fontname=alias,fontbuffer=font.buffer)
            page.insert_text((margin,y+size),line,fontname=alias,fontsize=size,color=rgb)
            expected.append(line); y+=lineheight
        y+=2
    result=out.tobytes(garbage=4,deflate=True)
    check=fitz.open(stream=result,filetype='pdf')
    # Text must remain selectable, in order, with no loss or extra content.
    if norm(' '.join(p.get_text() for p in check))!=norm(' '.join(expected)): raise ValueError('Text verification failed')
    return result, list(changes), []

if __name__=='__main__':
    try:
        data=json.load(sys.stdin); import base64
        raw=base64.b64decode(data['pdf'],validate=True); mode='original'
        pdf,applied,skipped=edit_pdf(raw,data['edits'])
        if skipped and data.get('allowReflow'):
            pdf,applied,skipped=reflow_pdf(raw,data['sourceText'],data['edits']); mode='reflow'
        print(json.dumps({'pdf':base64.b64encode(pdf).decode(),'applied':applied,'skipped':skipped,'mode':mode}))
    except Exception:
        print(json.dumps({'error':'PDF_PROCESS'})); sys.exit(1)
