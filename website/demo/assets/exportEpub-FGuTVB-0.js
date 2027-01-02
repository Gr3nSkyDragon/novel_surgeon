import{t as e}from"./jszip.min-DThDtOvS.js";import{$c as t,Ku as n,Lo as r,Mo as i,So as a,To as o,Xc as s,Yc as c,Zc as l,el as u,qc as d}from"./App-DicoAfEC.js";import{A as f,Bt as p,I as m,Nt as h,R as g,Tt as _,U as v,_t as y,an as b,d as x,f as S,h as C,m as w,wt as T,xt as E,z as D}from"./main-DtPq53ST.js";import{b as O,p as k,r as A,s as j}from"./ornaments-3D12zzaw.js";import{c as M,d as N,l as P,t as F,u as I}from"./pageStyle-BVeZzPqn.js";var L=b(e(),1),R=1.45,z=1.065,B=.68,ee=`body { margin: 0; padding: 0; }
p { font-size: 1em; line-height: ${R}; text-indent: 1.2em; margin: 0 0 0.2em; }
p.chapter-open, p.scene, blockquote p { text-indent: 0; }
h1 { font-size: 1.4em; font-weight: 600; text-align: center; margin: 2em 0 1.4em; line-height: 1.2; }
h1.under-headpiece { margin-top: 0.8em; }
h1.over-headpiece { margin: 1.2em 0 0.8em; page-break-after: avoid; break-after: avoid; }
h1.on-headpiece { margin: 0.9em 0 1em; text-align: center; page-break-after: avoid; break-after: avoid; }
h1.with-subtitle { margin-bottom: 0.4em; }
p.chapter-subtitle { text-align: center; text-indent: 0; font-size: 1.1em; margin: 0 0 1.6em; line-height: 1.3; page-break-after: avoid; break-after: avoid; }
div.epigraph { margin: 0 2em 2em; page-break-inside: avoid; break-inside: avoid; }
div.epigraph p { text-indent: 0; font-style: italic; text-align: left; margin: 0; }
div.epigraph p.epigraph-source { font-style: normal; text-align: right; margin: 0.4em 0 0; }
blockquote { margin: 0.6em 1.2em; }
p.verse { overflow: hidden; margin: 0 1.5em 0 2em; padding-left: 1em; text-indent: -1em; text-align: left; hyphens: manual; }
p.verse.center { margin: 0 1.5em; padding: 0; text-indent: 0; text-align: center; }
p.verse.right { margin: 0 1.5em; padding: 0; text-indent: 0; text-align: right; }
p.verse.start { margin-top: 0.8em; }
p.verse.end { margin-bottom: 0.8em; }
blockquote.text, blockquote.letter, blockquote.system { margin: 1em 1.2em; clear: both; }
blockquote.text p { margin: 0 20% 0.9em 0; padding: 0.35em 0.8em; border: 1px solid; text-align: left; page-break-inside: avoid; break-inside: avoid; }
blockquote.text p.right { margin: 0 0 0.9em 20%; }
blockquote.letter { margin: 1em 2em; }
blockquote.letter p { margin: 0 0 0.6em; text-align: left; }
blockquote.system { padding: 0.6em 0.9em; border: 1px solid; }
blockquote.system p { margin: 0 0 0.2em; text-align: left; }
table { width: 100%; margin: 1em 0; border-collapse: collapse; font-size: 0.95em; line-height: 1.35; clear: both; }
blockquote table { margin: 0.5em 0; }
th, td { padding: 0.3em 0.5em; border: 1px solid; text-align: left; vertical-align: top; text-indent: 0; }
th { font-weight: bold; }
tr { page-break-inside: avoid; break-inside: avoid; }
th.center, td.center { text-align: center; }
th.right, td.right { text-align: right; }
@media (max-width: 26em) {
  table.wide, table.wide tbody, table.wide tr, table.wide td { display: block; }
  table.wide thead { display: none; }
  table.wide tr { margin: 0 0 0.8em; border: 1px solid; }
  table.wide td, table.wide td.center, table.wide td.right { border: 0; text-align: left; }
  table.wide td[data-label]::before { content: attr(data-label) ": "; font-weight: bold; }
}
sup { font-size: 0.7em; line-height: 0; }
a.note-ref { text-decoration: none; }
section.footnotes { margin-top: 2em; padding-top: 0.8em; border-top: 1px solid; font-size: 0.85em; }
section.footnotes p { text-indent: 0; margin: 0 0 0.5em; }
p.scene { text-align: center; text-indent: 0; margin: 1em 0; }
div.headpiece { text-align: center; margin: 1.2em 0 0; page-break-after: avoid; break-after: avoid; }
div.tailpiece { text-align: center; margin: 1.8em 0 0; page-break-before: avoid; break-before: avoid; page-break-inside: avoid; break-inside: avoid; }
div.ending { page-break-inside: avoid; break-inside: avoid; }
.picture { display: block; text-align: center; text-indent: 0; page-break-inside: avoid; break-inside: avoid; }
.picture img { width: 100%; height: auto; }
.picture.center { margin: 1em auto; clear: both; }
.picture.left { float: left; clear: both; margin: 0.3em 1em 0.8em 0; }
.picture.right { float: right; clear: both; margin: 0.3em 0 0.8em 1em; }
.picture.left.apart { float: none; margin: 1em auto 1em 0; }
.picture.right.apart { float: none; margin: 1em 0 1em auto; }
p.scene { clear: both; }
p.scene.beside { clear: none; }
div.own { clear: both; page-break-before: always; break-before: page; page-break-after: always; break-after: page; }
div.own img { width: auto; max-width: 100%; max-height: 95vh; }
div.tailpiece, section.footnotes { clear: both; }
img.ornament { height: auto; max-width: 100%; }
div.copyright p { font-size: 0.85em; text-indent: 0; margin: 0 0 0.9em; }
div.copyright p.logo { margin: 1.4em 0 0; }
img.logo { height: auto; max-width: 45%; }
div.dedication { margin-top: 25%; }
div.dedication p { font-style: italic; text-align: center; text-indent: 0; margin: 0 0 1em; }
div.contents p { text-indent: 0; margin: 0 0 0.35em; }
div.contents p.contents-act { font-weight: 600; margin-top: 0.9em; }
div.contents a { color: inherit; text-decoration: none; }
div.back-page p { text-indent: 0; margin: 0 0 0.8em; }
div.website p, div.works p, div.back-page p.book-link { text-align: center; }
div.works p { font-style: italic; }
div.map { text-align: center; page-break-inside: avoid; break-inside: avoid; }
div.map + div.map { page-break-before: always; break-before: page; }
div.map h1 { margin: 0.4em 0 0.8em; }
div.map img { max-width: 100%; max-height: 88vh; height: auto; width: auto; }
div.almanac h2, div.lexicon h2 { font-size: 1.15em; margin: 1.6em 0 0.7em; text-align: left; page-break-after: avoid; break-after: avoid; }
div.glossary p.term, div.almanac p.term, div.lexicon p.term { margin: 0 0 0.6em 1.2em; text-indent: -1.2em; text-align: left; }
`,V={round:`border-radius: 0.9em;`,square:`border-radius: 0.15em;`,rules:`border-width: 1px 0; border-radius: 0;`,bar:`border-width: 0 0 0 4px; border-radius: 0;`},te=e=>T().filter(({id:t})=>e.has(t)).map(({id:e,plain:t,tag:n})=>`blockquote.${e} p { ${V[t]} }
${t===`bar`?`blockquote.${e} p.right { border-width: 0 4px 0 0; }
`:``}${n?`blockquote.${e} b.sender { display: block; }
`:``}`).join(``),ne=`@font-face { font-family: "${A.family}"; src: url("fonts/${A.file}"); }
p.scene { font-family: "${A.family}", serif; }
`;async function H(e,t,n={}){let{front:s=[],back:l=[],author:u=``,art:d={},dropFont:f,sceneFont:p,textFont:h=[],cover:g,draw:_=j}=n,v=n.info??{},y=(e,t)=>function(e,t,n){return`<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${m(n)}" lang="${m(n)}"${x(n)?` dir="rtl"`:``}>
<head>
  <title>${m(e)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
${t}
</body>
</html>
`}(e,t,v.language||`en`),b=n.page??{...F,dropCap:`drop`},T=new L.default;T.file(`mimetype`,`application/epub+zip`,{compression:`STORE`}),T.file(`META-INF/container.xml`,`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`);let D=T.folder(`OEBPS`);if(!D)throw Error(`Could not build the EPUB.`);let M={},N=[],P=async(e,t,n=``)=>{let r=`images/${t}.png`;N.push(r),D.file(r,await _(e));let i=Math.min(100,Math.round(e.em/30*1e3)/10);return{file:r,html:`<img class="ornament" src="${r}" alt="${m(n)}" style="width: ${i}%"/>`}},R=b.headPlace===`on`?d.head:void 0;for(let e of Object.values(d))e!==R&&(M[e.use]=await P(e,`${e.use}piece`));let z=new Map,B=new Map;if(R)for(let[e,n]of t.entries()){let{art:t}=o(R,n.title,b,I(b.font).stack,a,!0);z.set(n.id,(await P(t,`heading-${String(e+1).padStart(3,`0`)}`,n.title)).html)}let V={pictures:M,scene:M.scene?.html??(m(O(b))||`&#160;`),dropCap:b.dropCap!==`off`,titles:z,above:b.headPlace===`above`,inText:B},H=t.flatMap(e=>e.blocks).flatMap(e=>e.type===`picture`?[e]:`inlines`in e?e.inlines.flatMap(({note:e})=>e&&E(e)||[]):[]);for(let{src:e}of H){let t=B.has(e)?void 0:n.pictures?.[e];if(!t)continue;let r=`images/picture-${B.size+1}.${e.split(`.`).pop()}`;B.set(e,r),N.push(r),D.file(r,t)}let W=V.dropCap?[...new Set(t.map(U).filter(Boolean))]:[],G=f&&W.length>0?f:void 0;G&&D.file(`fonts/dropcap.ttf`,G);let Y=p&&k(b)&&t.some(e=>e.blocks.some(e=>e.type===`scene`))?p:void 0;Y&&D.file(`fonts/${A.file}`,Y);let X=h.map(({style:e,bytes:t})=>({style:e,kind:function(e){let t=String.fromCharCode(...e.subarray(0,4));return t===`OTTO`?`otf`:t===`wOFF`?`woff`:t===`wOF2`?`woff2`:`ttf`}(t),bytes:t}));for(let{style:e,kind:t,bytes:n}of X)D.file(`fonts/text-${e}.${t}`,n);g&&D.file(`images/cover.jpg`,g);let Z=v.language||`en`,Q=w(Z),ce=`${Q?`p { text-indent: ${Q}; }
p.chapter-open, p.scene, blockquote p { text-indent: 0; }
`:``}${S(`body`,Z)}`;D.file(`style.css`,(x(Z)?C:String)(ee+te(new Set(t.flatMap(({blocks:e})=>e.flatMap(e=>c(e)&&e.look||[]))))+(b.headAlign===`center`?``:`h1.chapter-title { text-align: ${b.headAlign}; }
p.chapter-subtitle { text-align: ${b.headAlign}; }
`)+ie(b,W,!!G,n.accent)+(Y?ne:``)+re(X))+ce),D.file(`title.xhtml`,y(`title`,`<h1>${m(e)}</h1>`)),D.file(`nav.xhtml`,oe(e,t,s,l,y));for(let e of s){let n=e.contents?`<h1>${m(e.contents.heading)}</h1>
${e.contents.acts.map(n=>`${e.contents.acts.length>1?`<p class="contents-act">${m(n.title)}</p>`:``}${n.chapters.map(e=>{let n=t.findIndex(t=>t.id===e.id),r=n>=0?`${J(n)}.xhtml`:``;return r?`<p><a href="${r}">${m(e.title)}</a></p>`:`<p>${m(e.title)}</p>`}).join(`
`)}`).join(`
`)}`:[...e.paragraphs.map(e=>`<p>${q(e)}</p>`),le(e)].filter(Boolean).join(`
`);if($(e))continue;let r=e.id===`copyright`?`copyright-page`:e.id===`contents`?`toc`:`dedication`;D.file(`${e.id}.xhtml`,y(e.title,`<div class="${e.id}" epub:type="${r}">
${n}
</div>`))}function $(e){if(!e.maps)return!1;let t=e.maps.flatMap((t,n)=>{if(!t.bytes)return[];let i=`images/${e.id===`maps`?`map`:e.id}-${n+1}.jpg`;return N.push(i),D.file(i,t.bytes),[`<div class="map">${t.name?`<h1>${m(t.name)}</h1>`:``}<img src="${i}" alt="${m(r(t))}"/></div>`]});return D.file(`${e.id}.xhtml`,y(e.title,t.join(`
`))),!0}function le(e){if(!e.logo?.bytes)return``;let t=`images/publisher-logo.png`;N.includes(t)||(N.push(t),D.file(t,e.logo.bytes));let n=Math.round(i(e.logo).width*6*10)/10;return`<p class="logo"><img class="logo" src="${t}" alt="${m(e.logo.name)}" style="width: ${n}em"/></p>`}t.forEach((e,t)=>{D.file(`${J(t)}.xhtml`,ae(e,V,y))});for(let e of l){if($(e))continue;let t=[e.heading&&`<h1>${m(e.heading)}</h1>`,...e.paragraphs.map(e=>`<p>${q(e)}</p>`),...(e.terms??[]).map(e=>K(e)),...(e.sections??[]).flatMap(e=>[`<h2>${m(e.title)}</h2>`,...e.entries.map(e=>K(e))]),e.link&&`<p class="book-link"><a href="${m(e.link.href)}">${m(e.link.label)}</a></p>`].filter(Boolean);D.file(`${e.id}.xhtml`,y(e.title,`<div class="back-page ${e.id}">
${t.join(`
`)}
</div>`))}return D.file(`content.opf`,se(e,t,s,l,u,v,N,{drop:!!G,scene:!!Y,text:X},!!g)),T.generateAsync({type:`uint8array`,compression:`DEFLATE`,compressionOptions:{level:9}})}function U(e){let t=e.blocks.find(e=>`opening`in e&&e.opening);return t?.type===`paragraph`?N(t.inlines.map(e=>e.text).join(``)):``}var re=e=>e.length?`${e.map(({style:e,kind:t})=>`@font-face { font-family: "Book Text"; src: url("fonts/text-${e}.${t}"); font-weight: ${e.startsWith(`bold`)?`bold`:`normal`}; font-style: ${e.endsWith(`italic`)?`italic`:`normal`}; }`).join(`
`)}
body { font-family: "Book Text", serif; }
`:``;function W(e){return`initial-${e.codePointAt(0).toString(16)}`}var G=e=>Math.round(e*1e3)/1e3;function ie(e,t,n,r=a){if(t.length===0)return``;let i=e.dropColor===`accent`?r:e.dropColor===`custom`?e.dropHex:null,o=t.map(t=>{let{size:r,ascent:i,descent:a,hang:o,file:s}=M(e,t),c=(e.dropLines-1)*R,l=G((c+B)*r),u=s&&n?`"Drop Cap", serif`:`serif`,d=G(P(e,t)/l),f=`span.${W(t)}`;if(e.dropCap===`raised`)return`${f} { font-family: ${u}; font-size: ${l}em; line-height: 1; margin: 0 ${d}em 0 ${o}em; }`;let p=c+z,m=(i-a)*l,h=e=>p-e/2-m/2,g=1.2*l,_=e.dropLines*R-.1-h(g)-g;return`${f} { float: left; font-family: ${u}; font-size: ${l}em; line-height: 1.2; margin: ${G(h(g)/l)}em ${d}em ${G(_/l)}em ${o}em; }
@media amzn-kf8 { ${f} { line-height: 1; margin: ${G(h(l)/l)}em ${d}em 0 ${o}em; } }`});return`${n?`@font-face { font-family: "Drop Cap"; src: url("fonts/dropcap.ttf"); }
`:``}span.dropcaps { font-weight: ${e.dropBold?`bold`:`normal`}; font-style: normal;${i?` color: ${i};`:``} }
${o.join(`
`)}
${e.leadIn?`p.chapter-open::first-line { font-variant: small-caps; }
`:``}`}function ae(e,{pictures:r,scene:i,dropCap:a,titles:o,above:p,inText:b},x){let S=a?U(e):``,{notes:C,mark:w}=s(e=>`<sup><a class="note-ref" epub:type="noteref" id="ref-${e}" href="#note-${e}">${e}</a></sup>`,e=>e.own?(T.push(E(e,`div`)),``):E(e,`span`)),T=[],E=(e,t)=>{let n=b.get(e.src);return n?`<${t} class="${e.own?`picture own`:y(e)}"${e.own?``:` style="width: ${e.width}%"`}><img src="${n}" alt="${m(e.alt??``)}"/></${t}>`:``},O=(n,r)=>{if(n.type===`scene`)return`<p class="${l(e.blocks,r)}">${i}</p>`;if(n.type===`picture`)return E(n,`div`);if(n.type===`table`){let e=t(n,e=>D(e,!1,w));return`${n.box&&n.start?`<blockquote class="${n.box}">`:``}${e}${n.box&&n.end?`</blockquote>`:``}`}if(c(n))return`${n.start?`<blockquote class="${f(n.look&&(v(n.look)||h(n.look)&&!_(n.look))?{type:n.type}:n)}">`:``}<p${n.right?` class="right"`:``}>${n.look===`caret`?`<b>${n.right?`&lt;`:`&gt;`}</b> `:``}${d(D(n.inlines,!1,w),n.sender)}</p>${n.end?`</blockquote>`:``}`;let a=D(n.inlines,n.opening&&S?`dropcaps ${W(S)}`:!1,w);return n.type===`quote`?`<blockquote><p>${a}</p></blockquote>`:n.type===`verse`?`<p class="${u(n)}">${a}</p>`:`<p${n.opening?` class="chapter-open"`:``}>${a}</p>`},k=e.blocks.map((e,t)=>[O(e,t),...T.splice(0)].join(`
`)),A=r.head?`<div class="headpiece">${r.head.html}</div>
`:``;if(r.tail){let t=`<div class="tailpiece">${r.tail.html}</div>`,n=e.blocks.at(-1),i=n&&n.type!==`scene`&&n.type!==`picture`&&n.type!==`table`&&!c(n)&&g(n.inlines).length<=400;k.push(i?`<div class="ending">${k.pop()}
${t}</div>`:t)}if(C.length){let e=C.map((e,t)=>`<aside epub:type="footnote" id="note-${t+1}"><p><a href="#ref-${t+1}">${t+1}</a>. ${D(e)}</p></aside>`);k.push(`<section class="footnotes" epub:type="footnotes">
${e.join(`
`)}
</section>`)}let j=k.join(`
`),{subtitle:M,quote:N,source:P}=n(e),F=M?`<p class="chapter-subtitle" epub:type="subtitle">${m(M)}</p>
`:``,I=N.length?`<div class="epigraph" epub:type="epigraph"><p>${q(N.join(`
`))}</p>${P?`<p class="epigraph-source">${m(P)}</p>`:``}</div>
`:``,L=F?` with-subtitle`:``,R=t=>`<h1 class="chapter-title${t}${L}">${m(e.title)}</h1>
${F}`,z=o.get(e.id),B=z?`<h1 class="on-headpiece${L}">${z}</h1>
${F}`:A?p?R(` over-headpiece`)+A:A+R(` under-headpiece`):R(``);return x(e.title,`${B}${I}${j}`)}function K({term:e,say:t,part:n,definition:r,details:i=[]}){return`<p class="term">${[[e&&`<b>${m(e)}</b>${t?` (${m(t)})`:``}`,n&&`<i>${m(n)}</i>`,r&&q(r)].filter(Boolean).join(` `),...i.map(({label:e,value:t})=>`<i>${m(e)}:</i> ${q(t)}`)].join(`<br/>`)}</p>`}function q(e){return m(e).replace(/\n/g,`<br/>`)}function J(e){return`chapter-${String(e+1).padStart(3,`0`)}`}function oe(e,t,n,r,i){let a=(e,t)=>`<li><a href="${e}.xhtml">${m(t)}</a></li>`;return i(`Contents`,`<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>
${[a(`title`,e),...n.map(e=>a(e.id,e.title)),...t.flatMap((e,t)=>e.omit?[]:[a(J(t),e.title)]),...r.map(e=>a(e.id,e.title))].join(`
`)}
</ol></nav>`)}function se(e,t,n,r,i,a,o,s,c){let l=(e,t)=>`<item id="${e}" href="${t}.xhtml" media-type="application/xhtml+xml"/>`,u=[`<item id="style" href="style.css" media-type="text/css"/>`,`<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,l(`title`,`title`),...n.map(e=>l(e.id,e.id)),...t.map((e,t)=>l(`ch${t+1}`,J(t))),...r.map(e=>l(e.id,e.id)),...c?[`<item id="cover-image" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>`]:[],...o.map((e,t)=>`<item id="art${t+1}" href="${e}" media-type="image/${e.endsWith(`.jpg`)?`jpeg`:e.split(`.`).pop()}"/>`),...s.drop?[`<item id="dropcap-font" href="fonts/dropcap.ttf" media-type="font/ttf"/>`]:[],...s.scene?[`<item id="scene-font" href="fonts/${A.file}" media-type="font/ttf"/>`]:[],...s.text.map(({style:e,kind:t})=>`<item id="text-${e}" href="fonts/text-${e}.${t}" media-type="font/${t}"/>`)].join(`
    `),d=[`title`,...n.map(e=>e.id),...t.map((e,t)=>`ch${t+1}`),...r.map(e=>e.id)].map(e=>`<itemref idref="${e}"/>`).join(`
    `);return`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:${a.id??crypto.randomUUID()}</dc:identifier>
    <dc:title>${m(e)}</dc:title>
${i?`    <dc:creator>${m(i)}</dc:creator>
`:``}    <dc:language>${m(a.language||`en`)}</dc:language>
${Y(a,o.length>0||c)}
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/,`Z`)}</meta>${c?`
    <meta name="cover" content="cover-image"/>`:``}
  </metadata>
  <manifest>
    ${u}
  </manifest>
  <spine${x(a.language||`en`)?` page-progression-direction="rtl"`:``}>
    ${d}
  </spine>
</package>
`}function Y({description:e,series:t,number:n=``,accessibility:r},i){let a=p(n)?n.trim():``,o=(e,t)=>`<meta property="schema:${e}">${m(t)}</meta>`;return[...e?.trim()?[`<dc:description>${m(e.trim())}</dc:description>`]:[],...t?.trim()?[`<meta property="belongs-to-collection" id="series">${m(t.trim())}</meta>`,`<meta refines="#series" property="collection-type">series</meta>`,...a?[`<meta refines="#series" property="group-position">${a}</meta>`]:[],`<meta name="calibre:series" content="${m(t.trim())}"/>`,...a?[`<meta name="calibre:series_index" content="${a}"/>`]:[]]:[],o(`accessMode`,`textual`),...i?[o(`accessMode`,`visual`)]:[],o(`accessModeSufficient`,`textual`),...[`displayTransformability`,`readingOrder`,`structuralNavigation`,`tableOfContents`].map(e=>o(`accessibilityFeature`,e)),o(`accessibilityHazard`,`none`),o(`accessibilitySummary`,r?.trim()||`The text can be read aloud, resized and searched. Chapters are listed in the contents.`)].map(e=>`    ${e}`).join(`
`)}export{H as buildEpub};