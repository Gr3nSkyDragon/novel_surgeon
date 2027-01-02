import{Ao as e,Ku as t,Oo as n,io as r,jo as i}from"./App-BEtJv0bu.js";import{J as a,S as o,b as s,rt as c,xt as l,y as u,yt as d}from"./main-Dox-I3NV.js";function f(a,l){let d=0,f=[`# ${a.title.trim()||`Untitled`}`],p=e(a);p&&f.push(p);for(let e of u(i(a),a.quotes))f.push(g(e));for(let e of r(a)){let n=a.chapters.find(t=>t.id===e),r=o(n?.title.trim()||`Untitled Chapter`,a.quotes),{prose:i,count:u}=h(m(s((l[e]??``).trim(),a.quotes)),d);d+=u;let{subtitle:p,quote:g,source:_}=t(n??{}),v=e=>c([{text:o(e,a.quotes)}]);f.push([`## ${r}`,p&&`*${v(p)}*`,g.length&&[...g,_].filter(Boolean).map(e=>`> ${v(e)}`).join(`  
`),i].filter(Boolean).join(`

`))}for(let e of u(n(a),a.quotes))f.push(g(e));return`${f.join(`

`)}
`}var p=/\^\[(!\[[^\]\n]*\]\(assets\/[^()\n]*\)(?:\{[^{}\n]*\})?)\]/g,m=e=>e.includes(`](assets/`)?e.replace(p,(e,t)=>{let n=l(t);return n?d(n):e}).split(`
`).map(e=>{let t=l(e);return t?`*${d(t)}*`:e}).join(`
`):e;function h(e,t){let n=[],r=``;for(let i=0;i<e.length;i+=1){let o=a(e,i);if(!o){r+=e[i],e[i]===`\\`&&i+1<e.length&&(r+=e[i+=1]);continue}let s=e.slice(i+2,o-1).trim();s&&(n.push(s),r+=`[^${t+n.length}]`),i=o-1}return{prose:[r,...n.map((e,n)=>`[^${t+n+1}]: ${e}`)].join(`

`),count:n.length}}function g(e){let t=(e.heading??e.title).trim(),n=e.paragraphs.map(e=>e.trim()).filter(Boolean);for(let{term:t,say:r,definition:i}of e.terms??[])n.push(`**${t}**${r?` (${r})`:``}${i?`: ${i}`:``}`);for(let t of e.maps??[])n.push(`**${t.name||(t.svg?`Family Tree`:t.chart?`Chart`:`Map`)}**${t.pins.length?`: ${t.pins.map(e=>e.name).join(`, `)}`:``}`);for(let t of e.sections??[]){n.push(`### ${t.title}`);for(let{term:e,say:r,part:i,definition:a,details:o}of t.entries)n.push([[e&&`**${e}**${r?` (${r})`:``}${i?` *${i}*`:``}`,a].filter(Boolean).join(`: `),...(o??[]).map(({label:e,value:t})=>`*${e}:* ${t.replace(/\s*\n\s*/g,` `)}`)].join(`  
`))}return e.link&&n.push(`[${e.link.label}](${e.link.href})`),n.length?`## ${t}

${n.join(`

`)}`:`## ${t}`}export{f as buildMarkdown};