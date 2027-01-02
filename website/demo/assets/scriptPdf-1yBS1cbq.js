import{Nn as e}from"./App-DicoAfEC.js";var t=[612,792],n=7.2,r=12,i=t[1]-72-9.6;function a(e,t){let n=new DataView(e.buffer,e.byteOffset,e.byteLength),r=new Map;for(let t=0;t<n.getUint16(4);t+=1){let i=12+t*16;r.set(String.fromCharCode(...e.subarray(i,i+4)),n.getUint32(i+8))}let i=r.get(`cmap`),a=-1;for(let e=0;e<n.getUint16(i+2);e+=1){let t=i+n.getUint32(i+4+e*8+4);n.getUint16(t)===4&&(a=t)}if(a<0)throw Error(`The script font could not be read.`);let o=n.getUint16(a+6)/2,[s,c,l,u]=[14,16+o*2,16+o*4,16+o*6].map(e=>a+e),d=e=>{for(let t=0;t<o;t+=1){if(e>n.getUint16(s+t*2))continue;let r=n.getUint16(c+t*2);if(e<r)return 0;let i=n.getUint16(l+t*2),a=n.getUint16(u+t*2);if(!a)return e+i&65535;let o=n.getUint16(u+t*2+a+(e-r)*2);return o?o+i&65535:0}return 0},f=r.get(`head`),p=r.get(`hhea`),m=1e3/n.getUint16(f+18),h=r.get(`post`);return{bytes:e,glyph:d,name:t,scale:m,box:[36,38,40,42].map(e=>Math.round(n.getInt16(f+e)*m)),ascent:Math.round(n.getInt16(p+4)*m),descent:Math.round(n.getInt16(p+6)*m),italic:h===void 0?0:n.getInt32(h+4)/65536}}var o=e=>e.toString(16).padStart(4,`0`),s=e=>String(Math.round(e*100)/100);function c(e,o,s,c=s?.title??``){let h=[a(o.regular,`CourierPrime`),a(o.bold,`CourierPrime-Bold`),a(o.italic,`CourierPrime-Italic`),a(o.boldItalic,`CourierPrime-BoldItalic`)],g=h.map(()=>new Map),_=[];s&&(s.title.trim()||s.author.trim())&&_.push(l(s)),e.pages.forEach((e,a)=>{let o=[];a>0&&o.push({x:540-`${a+1}.`.length*n,y:t[1]-36-9.6,text:`${a+1}.`});for(let t of e.rows){let e=t.left*n;for(let a of t.runs)o.push({...a,x:e,y:i-t.y*r}),e+=[...a.text].length*n}_.push(o)});let v=new m,y=v.reserve(),b=v.reserve(),x=v.add(`<< /Title ${p(c)} /Producer (Novel Surgeon) >>`),S=_.map(e=>e.map(e=>u(e,h,g)).join(`
`)),C=`<< /Font << ${h.map((e,t)=>g[t].size?d(v,e,g[t]):0).map((e,t)=>e?`/F${t} ${e} 0 R`:``).join(` `)} >> >>`,w=S.map(e=>{let n=v.stream(``,f(e));return v.add(`<< /Type /Page /Parent ${b} 0 R /MediaBox [0 0 ${t[0]} ${t[1]}] /Resources ${C} /Contents ${n} 0 R >>`)});return v.set(b,`<< /Type /Pages /Kids [${w.map(e=>`${e} 0 R`).join(` `)}] /Count ${w.length} >>`),v.set(y,`<< /Type /Catalog /Pages ${b} 0 R >>`),v.finish(y,x)}function l(i){let a=[],o=24,s=(i,s=!1)=>{for(let[c,l]of e(i,50)){let e=i.slice(c,l).trim();e&&a.push({x:(t[0]+36-e.length*n)/2,y:t[1]-(o+1)*r,text:e,...s?{underline:s}:{}}),o+=1}};s((i.title||`Untitled`).toUpperCase(),!0),o+=2,i.credit.trim()&&s(i.credit),o+=1,i.author.trim()&&s(i.author),o+=2,i.source.trim()&&s(i.source);let c=i.contact.split(`
`).map(e=>e.trim()).filter(Boolean);c.forEach((e,t)=>a.push({x:108,y:72+(c.length-1-t)*r,text:e}));let l=i.draft.split(`
`).map(e=>e.trim()).filter(Boolean);return l.forEach((e,t)=>a.push({x:540-e.length*n,y:72+(l.length-1-t)*r,text:e})),a}function u({x:e,y:t,text:r,bold:i,italic:a,underline:c},l,u){let d=+!!i+(a?2:0),f=[...r].map(e=>{let t=e.codePointAt(0),n=l[d].glyph(t)||l[d].glyph(63);return u[d].set(n,l[d].glyph(t)?t:63),o(n)}),p=c?`
${s(e)} ${s(t-1.8)} ${s(f.length*n)} 0.6 re f`:``;return`BT /F${d} 12 Tf ${s(e)} ${s(t)} Td <${f.join(``)}> Tj ET${p}`}function d(e,t,n){let r=e.stream(`/Length1 ${t.bytes.length}`,t.bytes),i=e.add(`<< /Type /FontDescriptor /FontName /${t.name} /Flags ${t.italic?97:33} /FontBBox [${t.box.join(` `)}] /ItalicAngle ${s(t.italic)} /Ascent ${t.ascent} /Descent ${t.descent} /CapHeight 600 /StemV 80 /FontFile2 ${r} 0 R >>`),a=e.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${t.name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${i} 0 R /DW 600 /CIDToGIDMap /Identity >>`),c=[...n].map(([e,t])=>`<${o(e)}> <${[...String.fromCodePoint(t)].flatMap(e=>e.split(``).map(e=>o(e.charCodeAt(0)))).join(``)}>`),l=[];for(let e=0;e<c.length;e+=100)l.push(`${Math.min(100,c.length-e)} beginbfchar
${c.slice(e,e+100).join(`
`)}
endbfchar`);let u=e.stream(``,f(`/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <ffff>
endcodespacerange
${l.join(`
`)}
endcmap
CMapName currentdict /CMap defineresource pop
end
end`));return e.add(`<< /Type /Font /Subtype /Type0 /BaseFont /${t.name} /Encoding /Identity-H /DescendantFonts [${a} 0 R] /ToUnicode ${u} 0 R >>`)}var f=e=>Uint8Array.from(e,e=>e.charCodeAt(0)&255),p=e=>`<feff${e.split(``).map(e=>o(e.charCodeAt(0))).join(``)}>`,m=class{objects=[];reserve(){return this.objects.push(new Uint8Array)}set(e,t){this.objects[e-1]=f(t)}add(e){return this.objects.push(f(e))}stream(e,t){return this.objects.push(h([f(`<< /Length ${t.length} ${e} >>
stream
`),t,f(`
endstream`)]))}finish(e,t){let n=[f(`%PDF-1.7
%âãÏÓ
`)],r=n[0].length,i=this.objects.map((e,t)=>{let i=h([f(`${t+1} 0 obj
`),e,f(`
endobj
`)]),a=r;return n.push(i),r+=i.length,a});return n.push(f(`xref
0 ${i.length+1}
0000000000 65535 f 
${i.map(e=>`${String(e).padStart(10,`0`)} 00000 n 
`).join(``)}trailer
<< /Size ${i.length+1} /Root ${e} 0 R /Info ${t} 0 R >>
startxref
${r}
%%EOF
`)),h(n)}};function h(e){let t=new Uint8Array(e.reduce((e,t)=>e+t.length,0)),n=0;for(let r of e)t.set(r,n),n+=r.length;return t}export{c as buildScriptPdf,a as readFont};