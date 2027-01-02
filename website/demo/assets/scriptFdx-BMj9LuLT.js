import{I as e}from"./main-n8I5dYD8.js";import{En as t,Gu as n,Hu as r,Lu as i,Nu as a,Wu as o,zu as s}from"./App-CGLZUc2P.js";import{i as c,n as l,r as u,t as d}from"./xml-DTumXgKe.js";var f={scene:`Scene Heading`,action:`Action`,character:`Character`,parenthetical:`Parenthetical`,dialogue:`Dialogue`,transition:`Transition`,shot:`Shot`},p=new Map(Object.entries(f).map(([e,t])=>[t.toLowerCase(),e]));function m(e){let t=u(e);if(t.name!==`FinalDraft`)throw Error(`That is not a Final Draft script.`);let r=[],i=e=>{let t=d(e,`DualDialogue`);if(t)return void l(t,`Paragraph`).forEach(i);let n=p.get((e.at.Type??``).toLowerCase())??`action`,a=h(e),s=l(d(e,`SceneProperties`),`Summary`).flatMap(e=>l(e,`Paragraph`).map(e=>c(e).trim())).filter(Boolean).join(`
`),u=o(a).replace(/\s+$/,``);(u.trim()||s)&&(n===`parenthetical`&&(u=u.trim().replace(/^\(/,``).replace(/\)$/,``)),r.push({type:n,text:u,...n===`scene`&&s?{note:s}:{},...n===`action`&&e.at.Alignment===`Center`?{center:!0}:{}}))};return l(d(t,`Content`),`Paragraph`).forEach(i),{titlePage:g(l(d(d(t,`TitlePage`),`Content`),`Paragraph`).map(e=>({text:c(e).trim(),middle:e.at.Alignment===`Center`}))),lines:n(r),omitted:[]}}function h(e){return l(e,`Text`).map(e=>{let t=e.at.Style??``;return{text:c(e).replace(/\r?\n/g,`
`),.../Bold/.test(t)?{bold:!0}:{},.../Italic/.test(t)?{italic:!0}:{},.../Underline/.test(t)?{underline:!0}:{}}})}function g(e){let t=[],n=[];for(let{text:r,middle:i}of e)r&&(i?t:n).push(r);let r={},i=t.findIndex(e=>/^(?:a (?:screenplay|teleplay|script) )?(?:written|screenplay|teleplay|story|script)?\s*(?:and directed )?by\b/i.test(e));if(t.length&&(r.title=t.slice(0,i>0?i:1).join(` `)),i>=0){let[,e,n]=/^(.*?\bby\b)\s*(.*)$/i.exec(t[i]);r.credit=e.trim();let a=n?[n,...t.slice(i+1)]:t.slice(i+1);a.length&&(r.author=a[0]),a.length>1&&(r.source=a.slice(1).join(`
`))}return n.length&&(r.contact=n.join(`
`)),r}var _=(e,t,n)=>t?` ${e}="${n}"`:``;function v(t,n,{extra:r=``,inside:i=``}={}){let a=(n.length?n:[{text:``}]).map(t=>{let n=[t.bold&&`Bold`,t.italic&&`Italic`,t.underline&&`Underline`].filter(Boolean).join(`+`);return`      <Text${_(`Style`,n,n)}>${e(t.text)}</Text>`});return`    <Paragraph${_(`Type`,t,t)}${r}>
${i}${a.join(`
`)}
    </Paragraph>`}function y(n,o){let c=a(n),l=n.flatMap((t,n)=>{if(!i(t.text).trim()&&!t.note)return[];let a=r(t);c.has(n)&&(a=[...a,{text:` (CONT'D)`}]),t.type===`parenthetical`&&(a=[{text:`(`},...a,{text:`)`}]);let o=t.type===`scene`&&t.note?`      <SceneProperties><Summary>${t.note.split(`
`).map(t=>`<Paragraph><Text>${e(t)}</Text></Paragraph>`).join(``)}</Summary></SceneProperties>
`:``;return[v(f[t.type],a,{extra:_(`Alignment`,t.center,`Center`),inside:o})]}),u=Object.keys(f).map(e=>{let{left:n,width:r,above:i}=t(e);return`  <ElementSettings Type="${f[e]}"><FontSpec AdornmentStyle="0" Font="Courier Prime" Size="12" Style="${e===`scene`||e===`character`||e===`transition`||e===`shot`?`AllCaps`:``}"/><ParagraphSpec Alignment="${e===`transition`?`Right`:`Left`}" LeftIndent="${(n/10).toFixed(2)}" RightIndent="${((n+r)/10).toFixed(2)}" SpaceBefore="${i*12}" Spacing="1"/></ElementSettings>`}),d=[];if(o?.title.trim()){let e=(e,t)=>d.push(v(``,s(``).concat({text:e}),{extra:` Alignment="${t?`Center`:`Left`}"`}));for(let t=0;t<18;t+=1)e(``,!0);e(o.title.toUpperCase(),!0),e(``,!0);for(let t of[o.credit,o.author,...o.source.split(`
`)])t.trim()&&e(t,!0);for(let t=0;t<18;t+=1)e(``,!0);for(let t of[o.draft,...o.contact.split(`
`)])t.trim()&&e(t,!1)}return`<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
${l.join(`
`)}
  </Content>
${u.join(`
`)}
${d.length?`  <TitlePage>
    <Content>
${d.join(`
`)}
    </Content>
  </TitlePage>
`:``}</FinalDraft>
`}export{y as buildFdx,m as parseFdx,g as titleFrom};