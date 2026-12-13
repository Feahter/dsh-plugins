window.__ModuleLoader__.load({
  id: "dsh-novel-forge",
  chunk: "client.panel.js",
  factory(require) {
    var __dshRequire = require;
    var module = { exports: {} };
    var exports = module.exports;
var Rs=Object.create;var Pn=Object.defineProperty;var zs=Object.getOwnPropertyDescriptor;var Cs=Object.getOwnPropertyNames;var $s=Object.getPrototypeOf,Ps=Object.prototype.hasOwnProperty;var Os=(t,e)=>{for(var n in e)Pn(t,n,{get:e[n],enumerable:!0})},ha=(t,e,n,r)=>{if(e&&typeof e=="object"||typeof e=="function")for(let a of Cs(e))!Ps.call(t,a)&&a!==n&&Pn(t,a,{get:()=>e[a],enumerable:!(r=zs(e,a))||r.enumerable});return t};var _e=(t,e,n)=>(n=t!=null?Rs($s(t)):{},ha(e||!t||!t.__esModule?Pn(n,"default",{value:t,enumerable:!0}):n,t)),Ls=t=>ha(Pn({},"__esModule",{value:!0}),t);var gc={};Os(gc,{Panel:()=>hc});module.exports=Ls(gc);var ls=_e(require("react"),1);var ne=_e(require("react"),1);var zi=_e(require("react"),1);var Nt=_e(require("react"),1);var Is="/novel-forge";async function Se(t,{method:e="GET",body:n,signal:r}={}){let a={method:e,headers:{accept:"application/json"},signal:r};n!==void 0&&(a.headers["content-type"]="application/json",a.body=JSON.stringify(n));let i;try{i=await fetch(`${Is}${t}`,a)}catch(c){throw c?.name==="AbortError"?c:new Error(`\u8FDE\u4E0D\u4E0A\u58A8\u7089\u670D\u52A1\uFF1A${c?.message??c}`)}let s=await i.text(),l=null;if(s)try{l=JSON.parse(s)}catch{if(i.ok){let c=new Error(`\u58A8\u7089\u670D\u52A1\u8FD4\u56DE\u7684\u4E0D\u662F JSON\uFF08HTTP ${i.status}\uFF09\uFF0C\u8BF7\u91CD\u542F\u5BBF\u4E3B\u540E\u91CD\u8BD5`);throw c.code="BAD_RESPONSE",c.status=i.status,c}l=null}if(!i.ok){let c=new Error(l?.error?.message||`\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${i.status}\uFF09`);throw c.code=l?.error?.code||`HTTP_${i.status}`,c.detail=l?.error?.detail,c.status=i.status,c}return l}var je=t=>encodeURIComponent(String(t??"")),ga=()=>Se("/projects").then(t=>t?.projects??[]),ur=t=>Se("/projects",{method:"POST",body:t}).then(e=>e.project),xa=t=>Se(`/projects/${je(t)}`),ba=t=>Se(`/projects/${je(t)}`,{method:"DELETE"}),va=t=>Se(`/projects/${je(t)}/open`,{method:"POST"}).then(e=>e??{}),ka=(t,e="novel")=>Se("/estimate",{method:"POST",body:{recipeId:e,params:t}}).then(n=>n.estimate),wa=(t,e)=>Se(`/projects/${je(t)}/artifact?key=${encodeURIComponent(e)}`).then(n=>n.artifact),ya=(t,{key:e,kind:n,content:r})=>Se(`/projects/${je(t)}/artifact`,{method:"PUT",body:{key:e,kind:n,content:r}}).then(a=>a.artifact),Ea=(t,e)=>Se(`/projects/${je(t)}/chapters/${je(e)}/continue`,{method:"POST"}).then(n=>n?.continue??n),On=(t,e=0)=>Se(`/projects/${je(t)}/run${e?`?after=${encodeURIComponent(e)}`:""}`),At=(t,e={})=>Se(`/projects/${je(t)}/run`,{method:"POST",body:e}).then(n=>n.run),Sa=t=>Se(`/projects/${je(t)}/run/cancel`,{method:"POST"}).then(e=>e.run),Ta=(t,e={})=>Se(`/projects/${je(t)}/review/continue`,{method:"POST",body:e}).then(n=>n.run),_a=(t,e)=>Se(`/projects/${je(t)}/export`,{method:"POST",body:{format:e}}).then(n=>n?.export??n),Aa=()=>Se("/tools").then(t=>t?.tools??{active:[],latest:null}),dr=t=>Se("/tools",{method:"POST",body:typeof t=="boolean"?{enabled:t}:t}).then(n=>n?.tools??{active:[],latest:null}),Na=({task:t,text:e,genre:n,tone:r})=>Se("/assist",{method:"POST",body:{task:t,text:e,genre:n,tone:r}}).then(a=>a?.text??"");var Ra=()=>Se("/version").then(t=>t?.data??t);var Le=_e(require("react"),1);var ue=[{id:"premise",title:"\u6545\u4E8B\u6838\u5FC3",en:"Premise",note:"\u4E00\u53E5\u8BDD\u70BC\u6210 logline\u3001\u4E3B\u9898\u4E0E\u7ED3\u5C40\u65B9\u5411"},{id:"bible",title:"\u4E16\u754C\u8BBE\u5B9A",en:"World",note:"\u53EA\u5199\u8FD9\u672C\u4E66\u4F1A\u7528\u5230\u7684\u89C4\u5219\u3001\u5730\u70B9\u4E0E\u7981\u5FCC"},{id:"characters",title:"\u4EBA\u7269\u6863\u6848",en:"Cast",note:"\u6B32\u671B\u3001\u6050\u60E7\u3001\u79D8\u5BC6\u3001\u8BF4\u8BDD\u65B9\u5F0F\u4E0E\u5F27\u5149"},{id:"spine",title:"\u60C5\u611F\u810A\u67F1",en:"Spine",note:"\u4E3B\u7EBF\u3001\u7ED3\u5C40\u4E0E\u5206\u5377\u5F27\u5149\uFF08JSON\uFF09"},{id:"outline",title:"\u5377\u7AE0\u5927\u7EB2",en:"Outline",note:"\u811A\u672C\u5EFA\u9AA8\u67B6\u3001\u6309\u5377\u60F0\u6027\u5C55\u5F00",review:!0},{id:"draft",title:"\u7AE0\u8282\u8349\u7A3F",en:"Draft",note:"\u4E00\u7AE0\u4E00\u7AE0\u5199\uFF0C\u5199\u5B8C\u5373\u51FA\u6458\u8981",each:!0,review:!0},{id:"review",title:"\u8FDE\u7EED\u6027\u5BA1\u6821",en:"Review",note:"\u4E8B\u5B9E\u3001\u65F6\u95F4\u7EBF\u3001\u4EBA\u7269\u3001\u89C6\u89D2\u4E0E\u6587\u98CE",each:!0},{id:"revise",title:"\u4FEE\u8BA2",en:"Revise",note:"\u53EA\u6539\u5BA1\u6821\u6307\u51FA\u7684\u95EE\u9898\uFF0C\u4FDD\u6301\u6587\u98CE",each:!0},{id:"blurb",title:"\u5C01\u9762\u6587\u6848",en:"Blurb",note:"\u4E66\u540D\u5B9A\u7A3F\u3001\u4E00\u53E5\u8BDD\u5356\u70B9\u3001\u4E09\u767E\u5B57\u7B80\u4ECB"}],Ke=Object.fromEntries(ue.map(t=>[t.id,t])),za={premise:"brief",bible:"bible",characters:"characters",spine:"spine",outline:"outline",blurb:"blurb",canon:"canon"};var Ca=["\u7B2C\u4E09\u4EBA\u79F0\u9650\u77E5","\u7B2C\u4E09\u4EBA\u79F0\u5168\u77E5","\u7B2C\u4E00\u4EBA\u79F0"];var Xt={idle:"\u672A\u5F00\u59CB",pending:"\u7B49\u5F85",running:"\u8FDB\u884C\u4E2D",done:"\u5DF2\u5B8C\u6210",partial:"\u90E8\u5206\u5B8C\u6210",skipped:"\u5DF2\u8DF3\u8FC7",error:"\u51FA\u9519",paused:"\u5DF2\u6682\u505C",cancelled:"\u5DF2\u53D6\u6D88",interrupted:"\u5DF2\u4E2D\u65AD"},mr={idle:"\u672A\u5F00\u59CB",running:"\u8FD0\u884C\u4E2D",done:"\u5DF2\u5B8C\u6210",error:"\u5931\u8D25",cancelled:"\u5DF2\u53D6\u6D88",paused:"\u7B49\u5F85\u786E\u8BA4",interrupted:"\u5DF2\u4E2D\u65AD"},$a={block:"\u786C\u4F24",warn:"\u6CE8\u610F",note:"\u5907\u6CE8"},Ue={panelTitle:"\u58A8\u7089",panelDescription:"AI \u5C0F\u8BF4\u5168\u6D41\u7A0B\u521B\u4F5C\u6D41\u6C34\u7EBF",backToChat:"\u8FD4\u56DE\u5BF9\u8BDD",backToShelf:"\u8FD4\u56DE\u4E66\u67B6",newBook:"\u65B0\u5EFA\u957F\u7BC7",shelfTitle:"\u4E66\u67B6",shelfSub:"\u6BCF\u4E00\u672C\u90FD\u505C\u5728\u4F60\u4E0A\u6B21\u79BB\u5F00\u7684\u5730\u65B9\u3002",emptyTitle:"\u8FD8\u6CA1\u6709\u4E66\u3002",emptyBody:"\u7ED9\u6211\u4E00\u53E5\u8BDD\uFF0C\u5C31\u80FD\u5F00\u7089\u3002\u8BBE\u5B9A\u3001\u4EBA\u7269\u3001\u5927\u7EB2\u3001\u7EC6\u7EB2\u3001\u6B63\u6587\u3001\u5BA1\u6821\uFF0C\u58A8\u7089\u4E00\u7AE0\u4E00\u7AE0\u5730\u70BC\u3002",emptySample:"\u8BD5\u8BD5\u8FD9\u53E5\uFF1A\u4E00\u4E2A\u5728\u6BA1\u4EEA\u9986\u503C\u591C\u73ED\u7684\u5E74\u8F7B\u4EBA\uFF0C\u53D1\u73B0\u6B7B\u8005\u4F1A\u5728\u5934\u4E03\u90A3\u665A\u56DE\u6765\u3002",startWithOneLine:"\u7528\u4E00\u53E5\u8BDD\u5F00\u59CB",loading:"\u6B63\u5728\u7FFB\u5F00\u2026",retry:"\u91CD\u8BD5",toolsOn:"\u5BF9\u8BDD\u5DE5\u5177\uFF1A\u5F00",toolsOff:"\u5BF9\u8BDD\u5DE5\u5177\uFF1A\u5173",toolsHint:"\u5F00\u542F\u540E\u52A9\u624B\u624D\u80FD\u8C03\u7528\u58A8\u7089\u7684\u5C0F\u8BF4\u5DE5\u5177\uFF1B\u5173\u95ED\u65F6\u4E0D\u5360\u4EFB\u4F55 token\u3002\u53EA\u5BF9\u6700\u8FD1\u4E00\u6B21\u5BF9\u8BDD\u751F\u6548\uFF0C\u91CD\u542F\u540E\u91CD\u7F6E\u3002",toolsOpened:"\u5DF2\u4E3A\u6700\u8FD1\u4E00\u6B21\u5BF9\u8BDD\u5F00\u542F\uFF1A\u56DE\u5230\u5BF9\u8BDD\u53D1\u4E00\u53E5\u8BDD\uFF0C\u52A9\u624B\u5C31\u80FD\u8C03\u7528\u58A8\u7089\u5DE5\u5177\u3002",toolsClosed:"\u5DF2\u5173\u95ED\u6700\u8FD1\u4E00\u6B21\u5BF9\u8BDD\u7684\u58A8\u7089\u5DE5\u5177\u3002",toolsNeedSession:"\u8FD8\u6CA1\u6709\u53EF\u63A5\u624B\u7684\u5BF9\u8BDD\uFF1A\u5148\u5728\u5BF9\u8BDD\u91CC\u53D1\u4E00\u53E5\u8BDD\uFF0C\u518D\u56DE\u6765\u5F00\u542F\u3002",updateLabel:"\u65B0\u7248\u672C",updateTip:"\u65B0\u7248\u672C {version} \u5DF2\u53D1\u5E03\uFF0C\u70B9\u51FB\u524D\u5F80\u63D2\u4EF6\u9875\u66F4\u65B0"};var Pa=400;function Ds(t,e){if(!e?.length)return t;let n=new Set(t.map(i=>i.seq)),r=t.slice(),a=0;for(let i of e)i.seq!=null&&n.has(i.seq)||(i.seq!=null&&n.add(i.seq),r.push(i),a+=1);return a?(r.sort((i,s)=>(i.seq??0)-(s.seq??0)),r.length>Pa?r.slice(-Pa):r):t}function hr(t){let e=t?.pendingReview?.nextStages?.[0];return e||(ue.find(r=>(t?.stages?.[r.id]?.status??"idle")!=="done")?.id??"premise")}function Oa(t,e){let[n,r]=Le.default.useState(null),[a,i]=Le.default.useState([]),[s,l]=Le.default.useState(""),[c,d]=Le.default.useState(!1),[u,m]=Le.default.useState(!1),[w,h]=Le.default.useState(!1),v=Le.default.useRef(0),y=Le.default.useRef(!0);Le.default.useEffect(()=>(y.current=!0,()=>{y.current=!1}),[]);let S=Le.default.useRef(0),z=Le.default.useCallback(N=>{N&&(v.current=N.events?.length?Math.max(...N.events.map(P=>P.seq??0)):0,r(N),i(N.events??[]))},[]),R=Le.default.useCallback(async N=>{let{run:P}=await On(t,0)??{};return N()?(z(P),P):null},[t,z]);Le.default.useEffect(()=>{if(!(n?.status==="running"||w))return;let P=!0,ee=!1,F=S.current,U=setInterval(()=>{ee||(ee=!0,On(t,v.current).then(Y=>{if(!P||F!==S.current)return;let re=Y?.run;re&&(r(re),l(""),re.events?.length&&(v.current=Math.max(v.current,...re.events.map(K=>K.seq??0)),i(K=>Ds(K,re.events))),re.status!=="running"&&(h(!1),On(t,0).then(K=>{!y.current||F!==S.current||K?.run?.id!==re.id||(r(K.run),i(K.run.events??[]),v.current=K.run.events?.length?Math.max(...K.run.events.map(se=>se.seq??0)):v.current)}).catch(()=>{}),e(),re.status==="error"&&l(re.error?.message??"\u8FD0\u884C\u4E2D\u65AD")))}).catch(Y=>{P&&l(Y.message)}).finally(()=>{ee=!1}))},1200);return()=>{P=!1,clearInterval(U)}},[t,n?.id,n?.status,w,e]);let C=async N=>{d(!0),l(""),h(!1);try{let P=await At(t,{window:10,...N});S.current+=1,z(P)}catch(P){throw l(P.message),P}finally{d(!1)}};return{run:n,events:a,starting:c,cancelling:u,settling:w,error:s,start:C,cancel:async()=>{m(!0);try{let N=await Sa(t);N&&r(N),h(!0)}finally{m(!1)}},resume:N=>C({from:hr(N),autoApprove:!N?.params?.reviewGate}),load:R,approveReview:async N=>{l("");try{let P=await Ta(t,N);S.current+=1,z(P)}catch(P){throw l(P.message),P}}}}function La(t,e){let[n,r]=Nt.default.useState([]),[a,i]=Nt.default.useState(!0),[s,l]=Nt.default.useState(""),[c,d]=Nt.default.useState(null),u=Nt.default.useCallback(async()=>{l("");let v=await ga();r(Array.isArray(v)?v:v?.projects??[])},[]);return Nt.default.useEffect(()=>{let v=!0;return i(!0),u().catch(y=>{v&&l(y.message)}).finally(()=>{v&&i(!1)}),()=>{v=!1}},[u]),{projects:n,loading:a,error:s,busyId:c,onContinue:async v=>{if(v.activeRunId){t(v.id);return}d(v.id);try{await At(v.id,{from:hr(v.raw??v),autoApprove:!v.raw?.params?.reviewGate,window:10}),e(`\u300A${v.title}\u300B\u5DF2\u5F00\u7089`,"ok")}catch(y){e(y.message,"error")}finally{d(null)}t(v.id)},onDelete:async v=>{try{await ba(v.id),r(y=>y.filter(S=>S.id!==v.id)),e(`\u300A${v.title}\u300B\u5DF2\u5220\u9664`,"ok")}catch(y){throw e(y.message,"error"),y}},retry:()=>{i(!0),u().catch(v=>l(v.message)).finally(()=>i(!1))}}}var M=_e(require("react"),1);var Ms=/\{\{[^{}\n]*\}\}|\[(?:待填|待补|待补充|TODO|TBD)\]|【(?:待填|待补充)】/i,Bs=/^\s*[-*]?\s*(?:类型|标签|频道|平台|读者|更新|文风|禁用语|偏好|写作风格|创作偏好|持续文风)\s*[:：]/;function Ln(t){return typeof t=="string"?t.replace(/\r\n?/g,`
`).trim():""}function Ia(t){let e=String(t??"").trim().replace(/[:：]+$/,"").trim();return["\u521B\u4F5C\u504F\u597D","\u504F\u597D","\u7528\u6237\u521B\u4F5C\u504F\u597D"].includes(e)?"preferences":["\u6301\u7EED\u6587\u98CE","\u6587\u98CE","\u5199\u4F5C\u98CE\u683C"].includes(e)?"style":null}function gr(t){let e=Ln(t),n=[...e.matchAll(/^(#{1,6})([^\n]*)$/gm)],r=[],a={preferences:[],style:[]},i=e.slice(0,n[0]?.index).trim();return i&&r.push(i),n.forEach((s,l)=>{let c=e.slice(s.index+s[0].length,n[l+1]?.index).trim(),d=Ia(s[2]);if(d){c&&a[d].push(c);return}let u=`${s[0].trim()}
${c}`.trim();u&&r.push(u)}),{seed:r.join(`

`).trim(),preferences:a.preferences.join(`

`),style:a.style.join(`

`),raw:e}}var Fs=/^(?:标题|书名|故事|故事核|人物|角色|设定|世界观|其他|大纲|简介)\s*[:：]?$/;function Us(t){return t.split(`
`).map(e=>{let n=e.match(/^\s*#{1,6}\s*(.*)$/);if(!n)return e;let r=n[1].trim();return!r||Ia(r)||Fs.test(r)?"":r}).filter(e=>!Bs.test(e)).join(`
`).trim()}function Hs(t){return new RegExp("\\p{L}|\\p{N}","u").test(Us(t))}var qs="\u5148\u5199\u4E00\u53E5\u6545\u4E8B\uFF0C\u518D\u6DFB\u52A0\u521B\u4F5C\u504F\u597D",Gs="\u4F8B\u5982\uFF1A\u90AE\u5DEE\u5931\u8E2A\u4E86\uFF0C\u5979\u7684\u6700\u540E\u4E00\u5C01\u4FE1\u5374\u6BCF\u5929\u51C6\u65F6\u9001\u8FBE\u3002";function Da(t){if(typeof t!="string")return{ok:!1,message:"\u5F00\u4E66 prompt \u5FC5\u987B\u662F\u6587\u672C",suggestion:"\u628A\u6545\u4E8B\u6B63\u6587\u7C98\u8D34\u4E3A\u7EAF\u6587\u672C\u540E\u518D\u8BD5\u3002"};let{seed:e,raw:n}=gr(t);return n.length>2e3?{ok:!1,message:"\u5F00\u4E66 prompt \u6700\u591A 2000 \u5B57\u7B26",suggestion:"\u5220\u51CF\u6B63\u6587\u6216\u504F\u597D\u8BF4\u660E\u540E\u518D\u8BD5\u3002"}:Ms.test(n)?{ok:!1,message:"\u5F00\u4E66 prompt \u91CC\u8FD8\u6709\u672A\u586B\u7684\u5360\u4F4D\u5185\u5BB9",suggestion:"\u628A {{\u4E3B\u89D2\u4E0E\u51B2\u7A81}}\u3001[\u5F85\u586B] \u6362\u6210\u5177\u4F53\u7684\u4EBA\u7269\u3001\u5904\u5883\u548C\u53D8\u5316\u3002"}:Hs(e)?{ok:!0,message:"",suggestion:""}:{ok:!1,message:qs,suggestion:Gs}}var G=_e(require("react"),1);function kr(){return{async:!1,breaks:!1,extensions:null,gfm:!0,hooks:null,pedantic:!1,renderer:null,silent:!1,tokenizer:null,walkTokens:null}}var $t=kr();function Ya(t){$t=t}var zt={exec:()=>null};function Rt(t){let e=[];return n=>{let r=Math.max(0,Math.min(3,n-1)),a=e[r];return a||(a=t(r),e[r]=a),a}}function H(t,e=""){let n=typeof t=="string"?t:t.source,r={replace:(a,i)=>{let s=typeof i=="string"?i:i.source;return s=s.replace(we.caret,"$1"),n=n.replace(a,s),r},getRegex:()=>new RegExp(n,e)};return r}var Za=((t="")=>{try{return!!new RegExp("(?<=1)(?<!1)"+t)}catch{return!1}})(),we={codeRemoveIndent:/^(?: {0,3}\t| {1,4})/gm,listInterruptsParagraph:/^ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/,outputLinkReplace:/\\([\[\]])/g,indentCodeCompensation:/^(\s+)(?:```)/,beginningSpace:/^\s+/,endingHash:/#$/,startingSpaceChar:/^ /,endingSpaceChar:/ $/,endingSpaceTabChar:/[ \t]$/,nonSpaceChar:/[^ ]/,newLineCharGlobal:/\n/g,tabCharGlobal:/\t/g,leadingSpaceTab:/^[ \t]+/,multipleSpaceGlobal:/\s+/g,blankLine:/^[ \t]*$/,doubleBlankLine:/\n[ \t]*\n[ \t]*$/,blockquoteStart:/^ {0,3}>/,blockquoteSetextReplace:/\n {0,3}((?:=+|-+)[ \t]*)(?=\n|$)/g,blockquoteSetextReplace2:/^ {0,3}>[ \t]?/gm,blockquoteMarkerWhitespace:/^( {0,3}>)([ \t]+)/gm,listReplaceNesting:/^ {1,4}(?=( {4})*[^ ])/g,listIsTask:/^\[[ xX]\][ \t]+\S/,listReplaceTask:/^\[[ xX]\][ \t]+/,listTaskCheckbox:/\[[ xX]\]/,anyLine:/\n.*\n/,hrefBrackets:/^<(.*)>$/,tableDelimiter:/[:|]/,tableAlignChars:/^\||\| *$/g,tableRowBlankLine:/\n[ \t]*$/,tableAlignRight:/^ *-+: *$/,tableAlignCenter:/^ *:-+: *$/,tableAlignLeft:/^ *:-+ *$/,startATag:/^<a /i,endATag:/^<\/a>/i,startPreScriptTag:/^<(pre|code|kbd|script)(\s|>)/i,endPreScriptTag:/^<\/(pre|code|kbd|script)(\s|>)/i,startAngleBracket:/^</,endAngleBracket:/>$/,pedanticHrefTitle:/^([^'"]*[^\s])\s+(['"])(.*)\2/,unicodeAlphaNumeric:/[\p{L}\p{N}]/u,numericCharacterReference:/&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/,numericCharacterReferenceOrAmpersand:/&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,escapeTest:/[&<>"']/,escapeReplace:/[&<>"']/g,escapeTestNoEncode:/[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/,escapeReplaceNoEncode:/[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,caret:/(^|[^\[])\^/g,percentDecode:/%25/g,findPipe:/\|/g,splitPipe:/ \|/,slashPipe:/\\\|/g,carriageReturn:/\r\n|\r/g,spaceLine:/^ +$/gm,notSpaceStart:/^\S*/,endingNewline:/\n$/,listItemRegex:t=>new RegExp(`^( {0,3}${t})((?:[	 ][^\\n]*)?(?:\\n|$))`),nextBulletRegex:Rt(t=>new RegExp(`^ {0,${t}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`)),hrRegex:Rt(t=>new RegExp(`^ {0,${t}}((?:-[ 	]*){3,}|(?:_[ 	]*){3,}|(?:\\*[ 	]*){3,})(?:\\n+|$)`)),fencesBeginRegex:Rt(t=>new RegExp(`^ {0,${t}}(?:\`\`\`|~~~)`)),headingBeginRegex:Rt(t=>new RegExp(`^ {0,${t}}#{1,6}(?:\\s|$)`)),pedanticHeadingBeginRegex:Rt(t=>new RegExp(`^ {0,${t}}#`)),htmlBeginRegex:Rt(t=>new RegExp(`^ {0,${t}}(?:</?(?:${xn})(?: +|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`,"i")),blockquoteBeginRegex:Rt(t=>new RegExp(`^ {0,${t}}>`)),nestedContainerMarkers:/^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/},Ws=/^(?:[ \t]*(?:\n|$))+/,Vs=/^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/,js=/^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?=`)\1`*|(?=~)\1~*) *(?=\n|$)|$)/,gn=/^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/,Ys=/^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/,wr=/ {0,3}(?:[*+-]|\d{1,9}[.)])/,Xa=/^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |fences|blockquote|heading|hr|html|table))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/,Ka=H(Xa).replace(/bull/g,wr).replace(/blockCode/g,/(?: {4}| {0,3}\t)/).replace(/fences/g,/ {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g,/ {0,3}>/).replace(/heading/g,/ {0,3}#{1,6}(?:\s|$)/).replace(/hr/g,/ {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/html/g,/ {0,3}<[^\n>]+>\n/).replace(/\|table/g,"").getRegex(),Zs=H(Xa).replace(/bull/g,wr).replace(/blockCode/g,/(?: {4}| {0,3}\t)/).replace(/fences/g,/ {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g,/ {0,3}>/).replace(/heading/g,/ {0,3}#{1,6}(?:\s|$)/).replace(/hr/g,/ {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/html/g,/ {0,3}<[^\n>]+>\n/).replace(/table/g,/ {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/).getRegex(),yr=/^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/,Xs=/^[^\n]+/,Er=/(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/,Ks=H(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label",Er).replace("title",/(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\\n]|\n(?!\n))*'|\((?:\\[\s\S]|[^()\\])*\))/).getRegex(),Qs=H(/^(bull)([ \t][^\n]*?)?(?:\n|$)/).replace(/bull/g,wr).getRegex(),xn="address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul",Sr=/<!--(?:-?>|[\s\S]*?(?:-->|$))/,Js=H("^ {0,3}(?:<(script|pre|style|textarea)[\\s>][\\s\\S]*?(?:</\\1>[^\\n]*\\n*|$)|comment[^\\n]*(\\n+|$)|<\\?[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)|</?(tag)(?:[ \\t]+|\\n|/?>|$)[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*? */?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|</[a-z][a-z0-9-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$))","i").replace("comment",Sr).replace("tag",xn).replace("attribute",/ +[a-zA-Z:_][\w.:-]*(?: *= *"[^"\n]*"| *= *'[^'\n]*'| *= *[^\s"'=<>`]+)?/).getRegex(),Qa=t=>H(yr).replace("hr",gn).replace("heading"," {0,3}#{1,6}(?:\\s|$)").replace("|lheading","").replace("|table","").replace("blockquote"," {0,3}>").replace("fences"," {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list",t).replace("html"," {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag",xn).getRegex(),eo=Qa(/ {0,3}(?:[*+-]|1[.)])[ \t]+[^ \t\n]/),to=Qa(/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|\n|$)/),no=H(/^( {0,3}> ?(?:(?![ \t]*(?:\n|$))(paragraph)|[^\n]*)(?:\n|$))+/).replace("paragraph",to).getRegex(),Tr={blockquote:no,code:Vs,def:Ks,fences:js,heading:Ys,hr:gn,html:Js,lheading:Ka,list:Qs,newline:Ws,paragraph:eo,table:zt,text:Xs},Ma=H("^ *([^\\n ].*)\\n {0,3}((?:\\| *)?:?-+:? *(?:\\| *:?-+:? *)*(?:\\| *)?)(?:\\n((?:(?! *\\n|hr|heading|blockquote|code|fences|list|html).*(?:\\n|$))*)\\n*|$)").replace("hr",gn).replace("heading"," {0,3}#{1,6}(?:\\s|$)").replace("blockquote"," {0,3}>").replace("code","(?: {4}| {0,3}	)[^\\n]").replace("fences"," {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list"," {0,3}(?:[*+-]|1[.)])[ \\t]").replace("html"," {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag",xn).getRegex(),ro={...Tr,lheading:Zs,table:Ma,paragraph:H(yr).replace("hr",gn).replace("heading"," {0,3}#{1,6}(?:\\s|$)").replace("|lheading","").replace("table",Ma).replace("blockquote"," {0,3}>").replace("fences"," {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list"," {0,3}(?:[*+-]|1[.)])[ \\t]+[^ \\t\\n]").replace("html"," {0,3}(?:</?(?:tag)(?: +|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag",xn).getRegex()},ao={...Tr,html:H(`^ *(?:comment(?: *\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1>(?: *\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?>(?: *\\n{2,}|\\s*$))`).replace("comment",Sr).replace(/tag/g,"(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(),def:/^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/,heading:/^(#{1,6})(.*)(?:\n+|$)/,fences:zt,lheading:/^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/,paragraph:H(yr).replace("hr",gn).replace("heading",` *#{1,6} *[^
]`).replace("lheading",Ka).replace("|table","").replace("blockquote"," {0,3}>").replace("|fences","").replace("|list","").replace("|html","").replace("|tag","").getRegex()},io=/^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/,so=/^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/,Ja=/^( {2,}|\\)\n(?!\s*$)[ \t]*/,oo=/^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/,rt=/[\p{P}\p{S}]/u,Jt=/[\s\p{P}\p{S}]/u,bn=/[^\s\p{P}\p{S}]/u,lo=H(/^((?![*_])punctSpace)/,"u").replace(/punctSpace/g,Jt).getRegex(),co=/[\p{Pi}\p{Ps}"']/u,ei=/(?!~)[\p{P}\p{S}]/u,fo=/(?!~)[\s\p{P}\p{S}]/u,po=/(?:[^\s\p{P}\p{S}]|~)/u,uo=H(/link|precode-code|html/,"g").replace("link",/\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/).replace("precode-",Za?"(?<!`)()":"(^^|[^`])").replace("code",/(?<b>`+)[^`]+\k<b>(?!`)/).replace("html",/<(?! )[^<>]*?>/).getRegex(),ti=/^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/,mo=H(ti,"u").replace(/punct/g,rt).getRegex(),ho=H(ti,"u").replace(/punct/g,ei).getRegex(),go=/^(?:\*+(?:((?!\*)(?!openQuote)punct)|([^\s*]))?)|^_+(?:((?!_)(?!openQuote)punct)|([^\s_]))?/,xo=H(go,"u").replace(/openQuote/g,co).replace(/punct/g,rt).getRegex(),ni="^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)",bo=H(ni,"gu").replace(/notPunctSpace/g,bn).replace(/punctSpace/g,Jt).replace(/punct/g,rt).getRegex(),vo=H(ni,"gu").replace(/notPunctSpace/g,po).replace(/punctSpace/g,fo).replace(/punct/g,ei).getRegex(),ko="^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)[\\s](\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|(?:(?!\\*)punct|notPunctSpace)(\\*+)(?!\\*)(?=notPunctSpace)",wo=H(ko,"gu").replace(/notPunctSpace/g,bn).replace(/punctSpace/g,Jt).replace(/punct/g,rt).getRegex(),yo=H("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)","gu").replace(/notPunctSpace/g,bn).replace(/punctSpace/g,Jt).replace(/punct/g,rt).getRegex(),Eo="^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)[\\s](_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)|(?:(?!_)punct|notPunctSpace)(_+)(?!_)(?=notPunctSpace)",So=H(Eo,"gu").replace(/notPunctSpace/g,bn).replace(/punctSpace/g,Jt).replace(/punct/g,rt).getRegex(),To=H(/^~~?(?:((?!~)punct)|[^\s~])/,"u").replace(/punct/g,rt).getRegex(),_o="^[^~]+(?=[^~])|(?!~)punct(~~?)(?=[\\s]|$)|notPunctSpace(~~?)(?!~)(?=punctSpace|$)|(?!~)punctSpace(~~?)(?=notPunctSpace)|[\\s](~~?)(?!~)(?=punct)|(?!~)punct(~~?)(?!~)(?=punct)|notPunctSpace(~~?)(?=notPunctSpace)",Ao=H(_o,"gu").replace(/notPunctSpace/g,bn).replace(/punctSpace/g,Jt).replace(/punct/g,rt).getRegex(),No=H(/\\(punct)/,"gu").replace(/punct/g,rt).getRegex(),Ro=H(/(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|`+|\\(punct)/,"gu").replace(/punct/g,rt).getRegex(),zo=H(/^<(scheme:[^\s\x00-\x1f<>]*|email)>/).replace("scheme",/[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email",/[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex(),Co=H(Sr).replace("(?:-->|$)","-->").getRegex(),$o=H("^comment|^</[a-zA-Z][a-zA-Z0-9-]*\\s*>|^<[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment",Co).replace("attribute",/\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex(),ri=/\[(?:\\[\s\S]|[^\[\]\\])*\]/,Mn=H(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\])|[^\[\]\\`])*?/).replace("brackets",ri).getRegex(),Po=H(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/).replace("label",Mn).replace("href",/<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]+|(?=\))/).replace("title",/"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^)\\])*\)/).getRegex(),Oo=H(/^!?\[(label)\]\[(ref)\]/).replace("label",Mn).replace("ref",Er).getRegex(),Lo=H(/^!?\[(ref)\](?:\[\])?/).replace("ref",Er).getRegex(),Ba=/(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/,Io=H(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/).replace("brackets",ri).getRegex(),Do=H("reflink|nolink(?!\\()","g").replace("reflink",H(/^!?\[(label)\]\[(ref)\]/).replace("label",Io).replace("ref",Ba).getRegex()).replace("nolink",H(/^!?\[(ref)\](?:\[\])?/).replace("ref",Ba).getRegex()).getRegex(),Fa=/[hH][tT][tT][pP][sS]?|[fF][tT][pP]/,Mo=/[A-Za-z0-9._+-]+@[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/,Bo=H(/(?:mailto:email|xmpp:email(?:\/[A-Za-z0-9@.]+)?)/).replace(/email/g,Mo).getRegex(),_r={_backpedal:zt,anyPunctuation:No,anyPunctuationOutsideCode:Ro,autolink:zo,blockSkip:uo,br:Ja,code:so,del:zt,delLDelim:zt,delRDelim:zt,emStrongLDelim:mo,emStrongRDelimAst:bo,emStrongRDelimUnd:yo,escape:io,link:Po,nolink:Lo,punctuation:lo,reflink:Oo,reflinkSearch:Do,tag:$o,text:oo,url:zt},Fo={..._r,emStrongLDelim:xo,emStrongRDelimAst:wo,emStrongRDelimUnd:So,link:H(/^!?\[(label)\]\((.*?)\)/).replace("label",Mn).getRegex(),reflink:H(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label",Mn).getRegex()},xr={..._r,emStrongRDelimAst:vo,emStrongLDelim:ho,delLDelim:To,delRDelim:Ao,url:H(/^emailProtocol|^((?:protocol):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/).replace("emailProtocol",Bo).replace("protocol",Fa).replace("email",/[A-Za-z0-9._+-]+(@)[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/).getRegex(),_backpedal:/(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,del:/^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/,text:H(/^(?:[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocol:\/\/|wwwStart|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@))))/).replace("protocol",Fa).replace(/emailProtocol/g,/(?:mailto|xmpp):/).replace("wwwStart",Za?"(?<![^\\s*_~(])www\\.":"www\\.").getRegex()},Uo={...xr,br:H(Ja).replace("{2,}","*").getRegex(),text:H(xr.text).replace("\\b_","\\b_| {2,}\\n").replace(/\{2,\}/g,"*").getRegex()},In={normal:Tr,gfm:ro,pedantic:ao},mn={normal:_r,gfm:xr,breaks:Uo,pedantic:Fo},Ho={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"},Ua=t=>Ho[t];function He(t,e){if(e){if(we.escapeTest.test(t))return t.replace(we.escapeReplace,Ua)}else if(we.escapeTestNoEncode.test(t))return t.replace(we.escapeReplaceNoEncode,Ua);return t}function qo(t){return we.numericCharacterReference.test(t)?t.replace(we.numericCharacterReferenceOrAmpersand,(e,n,r)=>{if(n===void 0&&r===void 0)return"&amp;";let a=n===void 0?Number.parseInt(r,16):Number.parseInt(n,10);return a===0||a>1114111||a>=55296&&a<=57343?"\uFFFD":a===38?"&amp;":String.fromCodePoint(a)}):t}function Ha(t){try{t=encodeURI(t).replace(we.percentDecode,"%")}catch{return null}return t}function qa(t,e){let n=t.replace(we.findPipe,(i,s,l)=>{let c=!1,d=s;for(;--d>=0&&l[d]==="\\";)c=!c;return c?"|":" |"}),r=n.split(we.splitPipe),a=0;if(r[0].trim()||r.shift(),r.length>0&&!r.at(-1)?.trim()&&r.pop(),e)if(r.length>e)r.splice(e);else for(;r.length<e;)r.push("");for(;a<r.length;a++)r[a]=r[a].trim().replace(we.slashPipe,"|");return r}function ct(t,e,n){let r=t.length;if(r===0)return"";let a=0;for(;a<r;){let i=t.charAt(r-a-1);if(i===e&&!n)a++;else if(i!==e&&n)a++;else break}return t.slice(0,r-a)}function Ga(t){let e=t.split(`
`),n=e.length-1;for(;n>=0&&we.blankLine.test(e[n]);)n--;return e.length-n<=2?t:e.slice(0,n+1).join(`
`)}function Bn(t){return t.trim().replace(we.multipleSpaceGlobal," ").toLowerCase().toUpperCase().toLowerCase()}function Wa(t,e){if(t.indexOf(e[0])===-1&&t.indexOf(e[1])===-1)return-1;let n=0;for(let r=0;r<t.length;r++)if(t[r]==="\\")r++;else if(t[r]===e[0])n++;else if(t[r]===e[1]&&(n--,n<0))return r;return n>0?-2:-1}var Qt=new WeakMap;function Ar(t){let e={"*":-1,_:-1},n=-1,r=t.length;for(let a=0;a<r;a++){let i=t[a];if(i!=="*"&&i!=="_"&&i!=="~")continue;let s=a===0?`
`:t[a-1],l=a+1;for(;l<r&&t[l]===i;)l++;s!==" "&&s!=="	"&&s!==`
`&&s!=="\r"&&s!=="\f"&&(i==="~"?n=a:e[i]=a),a=l-1}return{maskedSrc:t,lastPossibleEmStrongCloserIndex:e,lastPossibleDelCloserIndex:n}}function Go(t,e){let n=Ar(e),r=Qt.get(t);r?r.push(n):Qt.set(t,[n])}function Wo(t){let e=Qt.get(t);e&&(e.pop(),e.length===0&&Qt.delete(t))}function Vo(t,e,n){let r=Qt.get(t)?.at(-1);return r&&r.maskedSrc===e?r.lastPossibleEmStrongCloserIndex[n]:Ar(e).lastPossibleEmStrongCloserIndex[n]}function jo(t,e){let n=Qt.get(t)?.at(-1);return n&&n.maskedSrc===e?n.lastPossibleDelCloserIndex:Ar(e).lastPossibleDelCloserIndex}function Dn(t,e=0){let n=e,r="";for(let a of t)if(a==="	"){let i=4-n%4;r+=" ".repeat(i),n+=i}else r+=a,n++;return r}function Va(t,e,n,r,a){let i=e.href,s=e.title||null,l=t[1].replace(a.other.outputLinkReplace,"$1"),c=t[0].charAt(0)==="!",d=r.state.inLink,u=r.state.linkEmitted,m=r.state.inRawBlock;r.state.inLink=!0,r.state.linkEmitted=!1;let w=r.inlineTokens(l),h=r.state.linkEmitted;if(r.state.linkEmitted=u,r.state.inLink=d,!c){if(h){r.state.inRawBlock=m;return}r.state.linkEmitted=!0}return{type:c?"image":"link",raw:n,href:i,title:s,text:l,tokens:w}}function Yo(t,e,n){let r=t.match(n.other.indentCodeCompensation);if(r===null)return e;let a=r[1];return e.split(`
`).map(i=>{let s=i.match(n.other.beginningSpace);if(s===null)return i;let[l]=s;return i.slice(Math.min(l.length,a.length))}).join(`
`)}function ja(t,e,n,r){if(!e.includes("<"))return!1;for(let a=0;a<e.length;a++){if(e[a]==="\\"){a++;continue}if(e[a]==="`"){let l=r.inline.code.exec(e.slice(a));if(l){a+=l[0].length-1;continue}}if(e[a]!=="<")continue;let i=t.slice(n+a),s=r.inline.tag.exec(i)||r.inline.autolink.exec(i);if(s){if(s[0].length>e.length-a)return!0;a+=s[0].length-1}}return!1}var Kt=class{options;rules;lexer;constructor(t){this.options=t||$t}space(t){let e=this.rules.block.newline.exec(t);if(e&&e[0].length>0)return{type:"space",raw:e[0]}}code(t){let e=this.rules.block.code.exec(t);if(e){let n=this.options.pedantic?e[0]:Ga(e[0]),r=n.replace(this.rules.other.codeRemoveIndent,"");return{type:"code",raw:n,codeBlockStyle:"indented",text:r}}}fences(t){let e=this.rules.block.fences.exec(t);if(e){let n=e[0],r=Yo(n,e[3]||"",this.rules);return{type:"code",raw:n,lang:e[2]?e[2].trim().replace(this.rules.inline.anyPunctuation,"$1"):e[2],text:r}}}heading(t){let e=this.rules.block.heading.exec(t);if(e){let n=e[2].trim();if(this.rules.other.endingHash.test(n)){let r=ct(n,"#");(this.options.pedantic||!r||this.rules.other.endingSpaceTabChar.test(r))&&(n=r.trim())}return{type:"heading",raw:ct(e[0],`
`),depth:e[1].length,text:n,tokens:this.lexer.inline(n)}}}hr(t){let e=this.rules.block.hr.exec(t);if(e)return{type:"hr",raw:ct(e[0],`
`)}}blockquote(t){let e=this.rules.block.blockquote.exec(t);if(e){let n=ct(e[0],`
`).split(`
`),r="",a="",i=[];for(;n.length>0;){let s=!1,l=[],c;for(c=0;c<n.length;c++)if(this.rules.other.blockquoteStart.test(n[c]))l.push(n[c]),s=!0;else if(!s)l.push(n[c]);else break;n=n.slice(c);let d=l.join(`
`),u=d.replace(this.rules.other.blockquoteMarkerWhitespace,(h,v,y)=>v+Dn(y,v.length)).replace(this.rules.other.blockquoteSetextReplace,`
    $1`).replace(this.rules.other.blockquoteSetextReplace2,"");r=r?`${r}
${d}`:d,a=a?`${a}
${u}`:u;let m=this.lexer.state.top;if(this.lexer.state.top=!0,this.lexer.blockTokens(u,i,!0),this.lexer.state.top=m,n.length===0)break;let w=i.at(-1);if(w?.type==="code"||w?.type==="heading"||w?.type==="hr"||w?.type==="html"||w?.type==="table")break;if(w?.type==="blockquote"){let h=w,v=n.join(`
`),y=h.raw+`
`+v.replace(this.rules.other.blockquoteSetextReplace2,""),S=this.blockquote(y);i[i.length-1]=S;let z=y.substring(S.raw.length).replace(/^\n/,""),R=z?z.split(`
`).length:0,C=R?n.slice(0,-R):n;if(C.length>0&&(r=`${r}
${C.join(`
`)}`),a=a.substring(0,a.length-h.text.length)+S.text,n=n.slice(C.length),n.length>0&&this.rules.other.blockquoteStart.test(n[0]))continue;break}else if(w?.type==="list"){let h=w,v=h.raw+`
`+n.join(`
`),y=this.list(v);i[i.length-1]=y;let S=y.raw.length>h.raw.length?v.slice(h.raw.length+1,y.raw.length).split(`
`).length:0;if(S>0){let z=n.slice(0,S).join(`
`);r=`${r}
${z}`,a=`${a}
${z}`}n=n.slice(S);continue}}return{type:"blockquote",raw:r,tokens:i,text:a}}}list(t){let e=this.rules.block.list.exec(t);if(e){if(!this.options.pedantic&&this.lexer.state.lastToken?.type==="text"&&!this.rules.other.listInterruptsParagraph.test(t))return;let n=t,r=()=>n.length-t.length,a=e[1].trim(),i=a.length>1,s={type:"list",raw:"",ordered:i,start:i?+a.slice(0,-1):"",loose:!1,items:[]};a=i?`\\d{1,9}\\${a.slice(-1)}`:`\\${a}`,this.options.pedantic&&(a=i?a:"[*+-]");let l=this.rules.other.listItemRegex(a),c=!1;for(;t;){let u=!1,m="";if(!(e=l.exec(t))||this.rules.block.hr.test(t))break;let w=r();t=t.substring(e[0].length);let h=e[2].split(`
`,1)[0],v=e[1].length,y=this.options.pedantic?Dn(h,v):h.replace(this.rules.other.leadingSpaceTab,B=>Dn(B,v)),S=t.split(`
`,1)[0],z=!y.trim(),R=0;if(this.options.pedantic?(R=2,m=y.trimStart()):z?R=v+1:(R=y.search(this.rules.other.nonSpaceChar),R=R>4?1:R,m=y.slice(R),R+=v),z&&this.rules.other.blankLine.test(S)&&(t=t.substring(S.length+1),u=!0),!u){let B=this.rules.other.nextBulletRegex(R),$=this.rules.other.hrRegex(R),T=this.rules.other.fencesBeginRegex(R),N=this.options.pedantic?this.rules.other.pedanticHeadingBeginRegex(R):this.rules.other.headingBeginRegex(R),P=this.rules.other.htmlBeginRegex(R),ee=this.rules.other.blockquoteBeginRegex(R),F=!1;for(;t;){let U=t.split(`
`,1)[0],Y;if(S=U,this.options.pedantic?(S=S.replace(this.rules.other.listReplaceNesting,"  "),Y=S):Y=S.replace(this.rules.other.leadingSpaceTab,re=>Dn(re)),T.test(S)||N.test(S)||P.test(S)||ee.test(S)||B.test(S)||$.test(S))break;if(Y.search(this.rules.other.nonSpaceChar)>=R||!S.trim())m+=`
`+Y.slice(R),F=!1;else{if(z||y.replace(this.rules.other.tabCharGlobal,"    ").search(this.rules.other.nonSpaceChar)>=4||T.test(y)||N.test(y)||P.test(y)||$.test(y))break;if(!this.options.pedantic&&!F){let K=y.replace(this.rules.other.nestedContainerMarkers,"");if(this.rules.block.fences.test(K)||this.rules.block.heading.test(K)||this.rules.block.hr.test(K))break}let re=!this.options.pedantic&&/^ {0,3}(?:=+|-+) *$/.test(S)&&this.rules.block.lheading.test(`${y}
${S}`)?`    ${Y.replace(/^ {0,3}/,"")}`:S;m+=`
`+re,F=!0}z=!S.trim(),t=t.substring(U.length+1),y=Y.slice(R)}}let C=n.slice(w,r());s.loose||(c?s.loose=!0:this.rules.other.doubleBlankLine.test(C)&&(c=!0)),s.items.push({type:"list_item",raw:C,task:!!this.options.gfm&&this.rules.other.listIsTask.test(m),loose:!1,text:m,tokens:[]})}let d=s.items.at(-1);if(d)d.raw=d.raw.trimEnd(),d.text=d.text.trimEnd();else return;s.raw=n.slice(0,r()).trimEnd();for(let u of s.items)if(this.lexer.state.top=!1,u.tokens=this.lexer.blockTokens(u.text,[]),!s.loose){let m=u.tokens.filter(h=>h.type==="space"),w=m.length>0&&m.some(h=>this.rules.other.anyLine.test(h.raw));s.loose=w}for(let u of s.items){let m=u.tokens[0];if(u.task&&(m?.type==="text"||m?.type==="paragraph")){u.text=u.text.replace(this.rules.other.listReplaceTask,""),m.raw=m.raw.replace(this.rules.other.listReplaceTask,""),m.text=m.text.replace(this.rules.other.listReplaceTask,"");for(let h=this.lexer.inlineQueue.length-1;h>=0;h--)if(this.rules.other.listIsTask.test(this.lexer.inlineQueue[h].src)){this.lexer.inlineQueue[h].src=this.lexer.inlineQueue[h].src.replace(this.rules.other.listReplaceTask,"");break}let w=this.rules.other.listTaskCheckbox.exec(u.raw);if(w){let h={type:"checkbox",raw:w[0]+" ",checked:w[0]!=="[ ]"};u.checked=h.checked,s.loose?u.tokens[0]&&["paragraph","text"].includes(u.tokens[0].type)&&"tokens"in u.tokens[0]&&u.tokens[0].tokens?(u.tokens[0].raw=h.raw+u.tokens[0].raw,u.tokens[0].text=h.raw+u.tokens[0].text,u.tokens[0].tokens.unshift(h)):u.tokens.unshift({type:"paragraph",raw:h.raw,text:h.raw,tokens:[h]}):u.tokens.unshift(h)}}else u.task&&(u.task=!1)}if(s.loose)for(let u of s.items){u.loose=!0;for(let m of u.tokens)m.type==="text"&&(m.type="paragraph")}return s}}html(t){let e=this.rules.block.html.exec(t);if(e){let n=Ga(e[0]);return{type:"html",block:!0,raw:n,pre:e[1]==="pre"||e[1]==="script"||e[1]==="style",text:n}}}def(t){let e=this.rules.block.def.exec(t);if(e){if(!this.rules.other.startAngleBracket.test(e[2])&&Wa(e[2],"()")!==-1)return;let n=Bn(e[1]),r=e[2]?e[2].replace(this.rules.other.hrefBrackets,"$1").replace(this.rules.inline.anyPunctuation,"$1"):"",a=e[3]?e[3].substring(1,e[3].length-1).replace(this.rules.inline.anyPunctuation,"$1"):e[3];return{type:"def",tag:n,raw:ct(e[0],`
`),href:r,title:a}}}table(t){let e=this.rules.block.table.exec(t);if(!e||!this.rules.other.tableDelimiter.test(e[2]))return;let n=qa(e[1]),r=e[2].replace(this.rules.other.tableAlignChars,"").split("|"),a=e[3]?.trim()?e[3].replace(this.rules.other.tableRowBlankLine,"").split(`
`):[],i={type:"table",raw:ct(e[0],`
`),header:[],align:[],rows:[]};if(n.length===r.length){for(let s of r)this.rules.other.tableAlignRight.test(s)?i.align.push("right"):this.rules.other.tableAlignCenter.test(s)?i.align.push("center"):this.rules.other.tableAlignLeft.test(s)?i.align.push("left"):i.align.push(null);for(let s=0;s<n.length;s++)i.header.push({text:n[s],tokens:this.lexer.inline(n[s]),header:!0,align:i.align[s]});for(let s of a)i.rows.push(qa(s,i.header.length).map((l,c)=>({text:l,tokens:this.lexer.inline(l),header:!1,align:i.align[c]})));return i}}lheading(t){let e=this.rules.block.lheading.exec(t);if(e){let n=e[1].trim();return{type:"heading",raw:ct(e[0],`
`),depth:e[2].charAt(0)==="="?1:2,text:n,tokens:this.lexer.inline(n)}}}paragraph(t){let e=this.rules.block.paragraph.exec(t);if(e){let n=e[1].charAt(e[1].length-1)===`
`?e[1].slice(0,-1):e[1];return{type:"paragraph",raw:e[0],text:n,tokens:this.lexer.inline(n)}}}text(t){let e=this.rules.block.text.exec(t);if(e)return{type:"text",raw:e[0],text:e[0],tokens:this.lexer.inline(e[0])}}escape(t){let e=this.rules.inline.escape.exec(t);if(e)return{type:"escape",raw:e[0],text:e[1]}}tag(t){let e=this.rules.inline.tag.exec(t);if(e)return!this.lexer.state.inLink&&this.rules.other.startATag.test(e[0])?this.lexer.state.inLink=!0:this.lexer.state.inLink&&this.rules.other.endATag.test(e[0])&&(this.lexer.state.inLink=!1),!this.lexer.state.inRawBlock&&this.rules.other.startPreScriptTag.test(e[0])?this.lexer.state.inRawBlock=!0:this.lexer.state.inRawBlock&&this.rules.other.endPreScriptTag.test(e[0])&&(this.lexer.state.inRawBlock=!1),{type:"html",raw:e[0],inLink:this.lexer.state.inLink,inRawBlock:this.lexer.state.inRawBlock,block:!1,text:e[0]}}link(t){if(this.lexer.state.linkParenPossible===!1)return;let e=this.rules.inline.link.exec(t);if(e){let n=e[0].charAt(0)==="!"?2:1;if(!this.options.pedantic&&ja(t,e[1],n,this.rules))return;let r=e[2].trim();if(!this.options.pedantic&&this.rules.other.startAngleBracket.test(r)){if(!this.rules.other.endAngleBracket.test(r))return;let l=ct(r.slice(0,-1),"\\");if((r.length-l.length)%2===0)return}else{let l=Wa(e[2],"()");if(l===-2)return;if(l>-1){let c=(e[0].indexOf("!")===0?5:4)+e[1].length+l;e[2]=e[2].substring(0,l),e[0]=e[0].substring(0,c).trim(),e[3]=""}}let a=ct(e[0].slice(0,-1),"\\");if((e[0].length-a.length)%2===0)return;let i=e[2],s="";if(this.options.pedantic){let l=this.rules.other.pedanticHrefTitle.exec(i);l&&(i=l[1],s=l[3])}else s=e[3]?e[3].slice(1,-1):"";return i=i.trim(),this.rules.other.startAngleBracket.test(i)&&(this.options.pedantic&&!this.rules.other.endAngleBracket.test(r)?i=i.slice(1):i=i.slice(1,-1)),Va(e,{href:i&&i.replace(this.rules.inline.anyPunctuation,"$1"),title:s&&s.replace(this.rules.inline.anyPunctuation,"$1")},e[0],this.lexer,this.rules)}}reflink(t,e){let n;if((n=this.rules.inline.reflink.exec(t))||(n=this.rules.inline.nolink.exec(t))){let r=n[0].charAt(0)==="!"?2:1;if(!this.options.pedantic&&ja(t,n[1],r,this.rules))return;let a=e[Bn(n[2]||n[1])];if(!a){let i=n[0].charAt(0);return{type:"text",raw:i,text:i}}return Va(n,a,n[0],this.lexer,this.rules)}}emStrong(t,e,n=""){let r=this.rules.inline.emStrongLDelim.exec(t);if(!r||!r[1]&&!r[2]&&!r[3]&&!r[4])return;let a=r[0][0],i=n===a,s=e.length-t.length,l=s;for(;!this.options.pedantic&&l>0&&e[l-1]===a;)l--;let c=[...e.slice(Math.max(0,l-2),l)].at(-1)??"",d=c==="*"||c==="_"||!!this.rules.inline.punctuation.exec(c);l<s&&(n=c);let u=l<s?d:n==="*"||n==="_"||!!this.rules.inline.punctuation.exec(n);if(r[4]&&n.match(this.rules.other.unicodeAlphaNumeric))return;let m=r[1]||r[3]||"";if(!m||!n||u){let w=[...r[0]].length-1,h,v,y=w,S=0,z=s-l+w,R=!this.options.pedantic&&!!c.trim()&&(!!m||a==="*"&&!d);if(a!=="*"&&a!=="_")return;let C=a==="*"?this.rules.inline.emStrongRDelimAst:this.rules.inline.emStrongRDelimUnd,B=Vo(this,e,a),$=e.length-t.length+w;if(B<$)return;e=e.slice(-1*t.length+w);let T=B-$;for(C.lastIndex=0;(r=C.exec(e))!==null&&!(r.index>T);){if(h=r[1]||r[2]||r[3]||r[4]||r[5]||r[6],!h)continue;if(v=[...h].length,r[3]||r[4]){y+=v;continue}else if(r[5]||r[6]||R){if(i&&(r[5]||r[6]))break;if(z%3&&!((z+v)%3)){S+=v;continue}}if(y-=v,y>0)continue;v=Math.min(v,v+y+S);let N=[...r[0]][0].length,P=t.slice(0,w+r.index+N+v);if(Math.min(w,v)%2){let F=P.slice(1,-1);return{type:"em",raw:P,text:F,tokens:this.lexer.inlineTokens(F)}}let ee=P.slice(2,-2);return{type:"strong",raw:P,text:ee,tokens:this.lexer.inlineTokens(ee)}}}}codespan(t){let e=this.rules.inline.code.exec(t);if(e){let n=e[2].replace(this.rules.other.newLineCharGlobal," "),r=this.rules.other.nonSpaceChar.test(n),a=this.rules.other.startingSpaceChar.test(n)&&this.rules.other.endingSpaceChar.test(n);return r&&a&&(n=n.substring(1,n.length-1)),{type:"codespan",raw:e[0],text:n}}}br(t){let e=this.rules.inline.br.exec(t);if(e)return{type:"br",raw:e[0]}}del(t,e,n=""){let r=this.rules.inline.delLDelim.exec(t);if(r&&(!r[1]||!n||this.rules.inline.punctuation.exec(n))){let a=[...r[0]].length-1,i,s,l=a,c=this.rules.inline.delRDelim,d=jo(this,e),u=e.length-t.length+a;if(d<u)return;e=e.slice(-1*t.length+a);let m=d-u;for(c.lastIndex=0;(r=c.exec(e))!==null&&!(r.index>m);){if(i=r[1]||r[2]||r[3]||r[4]||r[5]||r[6],!i||(s=[...i].length,s!==a))continue;if(r[3]||r[4]){l+=s;continue}if(l-=s,l>0)continue;s=Math.min(s,s+l);let w=[...r[0]][0].length,h=t.slice(0,a+r.index+w+s),v=h.slice(a,-a);return{type:"del",raw:h,text:v,tokens:this.lexer.inlineTokens(v)}}}}autolink(t){let e=this.rules.inline.autolink.exec(t);if(e){let n,r;return e[2]==="@"?(n=e[1],r="mailto:"+n):(n=e[1],r=n),{type:"link",raw:e[0],text:n,href:r,autolink:!0,tokens:[{type:"text",raw:n,text:n}]}}}url(t){let e;if(e=this.rules.inline.url.exec(t)){let n,r;if(e[2]==="@")n=e[0],r="mailto:"+n;else{let a;do a=e[0],e[0]=this.rules.inline._backpedal.exec(e[0])?.[0]??"";while(a!==e[0]);n=e[0],e[1]==="www."?r="http://"+e[0]:r=e[0]}return{type:"link",raw:e[0],text:n,href:r,autolink:!0,tokens:[{type:"text",raw:n,text:n}]}}}inlineText(t){let e=this.rules.inline.text.exec(t);if(e){let n=this.lexer.state.inRawBlock;return{type:"text",raw:e[0],text:n?e[0]:qo(e[0]),escaped:n}}}},Qe=class br{tokens;options;state;inlineQueue;tokenizer;constructor(e){this.tokens=[],this.tokens.links=Object.create(null),this.options=e||$t,this.options.tokenizer=this.options.tokenizer||new Kt,this.tokenizer=this.options.tokenizer,this.tokenizer.options=this.options,this.tokenizer.lexer=this,this.inlineQueue=[],this.state={inLink:!1,inRawBlock:!1,linkEmitted:!1,linkParenPossible:!0,top:!0};let n={other:we,block:In.normal,inline:mn.normal};this.options.pedantic?(n.block=In.pedantic,n.inline=mn.pedantic):this.options.gfm&&(n.block=In.gfm,this.options.breaks?n.inline=mn.breaks:n.inline=mn.gfm),this.tokenizer.rules=n}static get rules(){return{block:In,inline:mn}}static lex(e,n){return new br(n).lex(e)}static lexInline(e,n){return new br(n).inlineTokens(e)}lex(e){e=e.replace(we.carriageReturn,`
`),this.blockTokens(e,this.tokens);for(let n=0;n<this.inlineQueue.length;n++){let r=this.inlineQueue[n];this.state.inRawBlock=!1,this.inlineTokens(r.src,r.tokens)}return this.inlineQueue=[],this.tokens}blockTokens(e,n=[],r=!1){this.tokenizer.lexer=this;let a=this.state.lastToken;this.options.pedantic&&(e=e.replace(we.tabCharGlobal,"    ").replace(we.spaceLine,""));let i=1/0;for(;e;){if(e.length<i)i=e.length;else{this.infiniteLoopError(e.charCodeAt(0));break}this.state.lastToken=n.at(-1);let s;if(this.options.extensions?.block?.some(c=>(s=c.call({lexer:this},e,n))?(e=e.substring(s.raw.length),n.push(s),!0):!1))continue;if(s=this.tokenizer.space(e)){e=e.substring(s.raw.length);let c=n.at(-1);s.raw.length===1&&c!==void 0?c.raw+=`
`:n.push(s);continue}if(s=this.tokenizer.code(e)){e=e.substring(s.raw.length);let c=n.at(-1);c?.type==="paragraph"||c?.type==="text"?(c.raw+=(c.raw.endsWith(`
`)?"":`
`)+s.raw,c.text+=`
`+s.text,this.inlineQueue.at(-1).src=c.text):n.push(s);continue}if(s=this.tokenizer.fences(e)){e=e.substring(s.raw.length),n.push(s);continue}if(s=this.tokenizer.heading(e)){e=e.substring(s.raw.length),n.push(s);continue}if(s=this.tokenizer.hr(e)){e=e.substring(s.raw.length),n.push(s);continue}if(s=this.tokenizer.blockquote(e)){e=e.substring(s.raw.length),n.push(s);continue}if(s=this.tokenizer.list(e)){e=e.substring(s.raw.length),n.push(s);continue}if(s=this.tokenizer.html(e)){e=e.substring(s.raw.length),n.push(s);continue}if(s=this.tokenizer.def(e)){e=e.substring(s.raw.length);let c=n.at(-1);c?.type==="paragraph"||c?.type==="text"?(c.raw+=(c.raw.endsWith(`
`)?"":`
`)+s.raw,c.text+=`
`+s.raw,this.inlineQueue.at(-1).src=c.text):(this.tokens.links[s.tag]||(this.tokens.links[s.tag]={href:s.href,title:s.title}),n.push(s));continue}if(s=this.tokenizer.table(e)){e=e.substring(s.raw.length),n.push(s);continue}if(s=this.tokenizer.lheading(e)){e=e.substring(s.raw.length),n.push(s);continue}let l=e;if(this.options.extensions?.startBlock){let c=1/0,d=e.slice(1),u;this.options.extensions.startBlock.forEach(m=>{u=m.call({lexer:this},d),typeof u=="number"&&u>=0&&(c=Math.min(c,u))}),c<1/0&&c>=0&&(l=e.substring(0,c+1))}if(this.state.top&&(s=this.tokenizer.paragraph(l))){let c=n.at(-1);r&&c?.type==="paragraph"?(c.raw+=(c.raw.endsWith(`
`)?"":`
`)+s.raw,c.text+=`
`+s.text,this.inlineQueue.pop(),this.inlineQueue.at(-1).src=c.text):n.push(s),r=l.length!==e.length,e=e.substring(s.raw.length);continue}if(s=this.tokenizer.text(e)){e=e.substring(s.raw.length);let c=n.at(-1);c?.type==="text"?(c.raw+=(c.raw.endsWith(`
`)?"":`
`)+s.raw,c.text+=`
`+s.text,this.inlineQueue.pop(),this.inlineQueue.at(-1).src=c.text):n.push(s);continue}if(e){this.infiniteLoopError(e.charCodeAt(0));break}}return this.state.top=!0,this.state.lastToken=a,n}inline(e,n=[]){return this.inlineQueue.push({src:e,tokens:n}),n}linkInText(e){if(!e.includes("["))return!1;let n=this.tokenizer.rules.inline.link;for(let r of e.matchAll(this.tokenizer.rules.inline.blockSkip))if(n.test(r[0])&&e.charAt(r.index-1)!=="!")return!0;for(let r of e.matchAll(this.tokenizer.rules.inline.reflinkSearch)){let a=r[0],i=a.lastIndexOf("[");if(!(a.charAt(0)==="!"||!Object.hasOwn(this.tokens.links,Bn(a.slice(i+1,-1))))&&!(i>1&&this.linkInText(a.slice(1,i-1))))return!0}return!1}inlineTokens(e,n=[]){this.tokenizer.lexer=this;let r=this.state.linkParenPossible;this.state.linkParenPossible=r&&e.includes(")");try{return this.#e(e,n)}finally{this.state.linkParenPossible=r}}#e(e,n){let r=e.includes("*")||e.includes("_")||e.includes("~")||this.options.hooks?.emStrongMask||this.tokenizer.emStrong!==Kt.prototype.emStrong||this.tokenizer.del!==Kt.prototype.del?this.#r(e):e;Go(this.tokenizer,r);try{return this.#t(e,r,n)}finally{Wo(this.tokenizer)}}#t(e,n,r){let a=!1,i="",s=1/0;for(;e;){if(e.length<s)s=e.length;else{this.infiniteLoopError(e.charCodeAt(0));break}a||(i=""),a=!1;let l;if(this.options.extensions?.inline?.some(d=>(l=d.call({lexer:this},e,r))?(e=e.substring(l.raw.length),r.push(l),!0):!1))continue;if(l=this.tokenizer.escape(e)){e=e.substring(l.raw.length),r.push(l);continue}if(l=this.tokenizer.tag(e)){e=e.substring(l.raw.length),r.push(l);continue}if(l=this.tokenizer.link(e)){e=e.substring(l.raw.length),r.push(l);continue}if(l=this.tokenizer.reflink(e,this.tokens.links)){e=e.substring(l.raw.length);let d=r.at(-1);l.type==="text"&&d?.type==="text"?(d.raw+=l.raw,d.text+=l.text):r.push(l);continue}if(l=this.tokenizer.emStrong(e,n,i)){e=e.substring(l.raw.length),r.push(l);continue}if(l=this.tokenizer.codespan(e)){e=e.substring(l.raw.length),r.push(l);continue}if(l=this.tokenizer.br(e)){e=e.substring(l.raw.length),r.push(l);continue}if(l=this.tokenizer.del(e,n,i)){e=e.substring(l.raw.length),r.push(l);continue}if(l=this.tokenizer.autolink(e)){e=e.substring(l.raw.length),r.push(l);continue}if(!this.state.inLink&&(l=this.tokenizer.url(e))){e=e.substring(l.raw.length),r.push(l);continue}let c=e;if(this.options.extensions?.startInline){let d=1/0,u=e.slice(1),m;this.options.extensions.startInline.forEach(w=>{m=w.call({lexer:this},u),typeof m=="number"&&m>=0&&(d=Math.min(d,m))}),d<1/0&&d>=0&&(c=e.substring(0,d+1))}if(l=this.tokenizer.inlineText(c)){e=e.substring(l.raw.length),l.raw.slice(-1)!=="_"&&(i=l.raw.slice(-1)),a=!0;let d=r.at(-1);d?.type==="text"?(d.raw+=l.raw,d.text+=l.text):r.push(l);continue}if(e){this.infiniteLoopError(e.charCodeAt(0));break}}return r}#n(e){let{blockSkip:n,tag:r,autolink:a}=this.tokenizer.rules.inline,i="",s=0,l;for(n.lastIndex=0;l=n.exec(e);){let c=l.index+(l[2]?l[2].length:0),d=l.index+l[0].length;if(e.charAt(c)==="<"){let u=e.slice(c),m=r.exec(u)||a.exec(u);if(!m){n.lastIndex=c+1;continue}d=c+m[0].length,n.lastIndex=d}i+=e.slice(s,c)+"["+"a".repeat(d-c-2)+"]",s=d}return i+e.slice(s)}#r(e){let n=e;if(this.tokens.links&&e.includes("[")){let r=this.tokenizer.rules.inline.reflinkSearch,a=i=>{let s=i.lastIndexOf("[");if(!Object.hasOwn(this.tokens.links,Bn(i.slice(s+1,-1))))return i;if(s>1&&i.charAt(0)!=="!"){let l=i.slice(1,s-1);if(this.linkInText(l))return"["+l.replace(r,a)+"]["+"a".repeat(i.length-s-2)+"]"}return"["+"a".repeat(i.length-2)+"]"};n=n.replace(r,a)}return n=n.replace(this.tokenizer.rules.inline.anyPunctuationOutsideCode,(r,a,i)=>i?"+".repeat(r.length):a?a+r.slice(a.length,-a.length).replace(/`/g,"+")+a:r),n=this.#n(n),n=this.options.hooks?.emStrongMask?.call({lexer:this},n)??n,n}infiniteLoopError(e){let n="Infinite loop on byte: "+e;if(this.options.silent)console.error(n);else throw new Error(n)}},Fn=class{options;parser;constructor(t){this.options=t||$t}space(t){return""}code({text:t,lang:e,escaped:n}){let r=(e||"").match(we.notSpaceStart)?.[0],a=t?t.replace(we.endingNewline,"")+`
`:"";return r?'<pre><code class="language-'+He(r)+'">'+(n?a:He(a,!0))+`</code></pre>
`:"<pre><code>"+(n?a:He(a,!0))+`</code></pre>
`}blockquote({tokens:t}){return`<blockquote>
${this.parser.parse(t)}</blockquote>
`}html({text:t}){return t}def(t){return""}heading({tokens:t,depth:e}){return`<h${e}>${this.parser.parseInline(t)}</h${e}>
`}hr(t){return`<hr>
`}list(t){let e=t.ordered,n=t.start,r="";for(let s=0;s<t.items.length;s++){let l=t.items[s];r+=this.listitem(l)}let a=e?"ol":"ul",i=e&&n!==1?' start="'+n+'"':"";return"<"+a+i+`>
`+r+"</"+a+`>
`}listitem(t){return`<li>${this.parser.parse(t.tokens)}</li>
`}checkbox({checked:t}){return"<input "+(t?'checked="" ':"")+'disabled="" type="checkbox"> '}paragraph({tokens:t}){return`<p>${this.parser.parseInline(t)}</p>
`}table(t){let e="",n="";for(let a=0;a<t.header.length;a++)n+=this.tablecell(t.header[a]);e+=this.tablerow({text:n});let r="";for(let a=0;a<t.rows.length;a++){let i=t.rows[a];n="";for(let s=0;s<i.length;s++)n+=this.tablecell(i[s]);r+=this.tablerow({text:n})}return r&&(r=`<tbody>${r}</tbody>`),`<table>
<thead>
`+e+`</thead>
`+r+`</table>
`}tablerow({text:t}){return`<tr>
${t}</tr>
`}tablecell(t){let e=this.parser.parseInline(t.tokens),n=t.header?"th":"td";return(t.align?`<${n} align="${t.align}">`:`<${n}>`)+e+`</${n}>
`}strong({tokens:t}){return`<strong>${this.parser.parseInline(t)}</strong>`}em({tokens:t}){return`<em>${this.parser.parseInline(t)}</em>`}codespan({text:t}){return`<code>${He(t,!0)}</code>`}br(t){return"<br>"}del({tokens:t}){return`<del>${this.parser.parseInline(t)}</del>`}link({href:t,title:e,text:n,tokens:r,autolink:a}){let i=a?He(n,!0):this.parser.parseInline(r),s=Ha(t);if(s===null)return i;t=He(s,a);let l='<a href="'+t+'"';return e&&(l+=' title="'+He(e)+'"'),l+=">"+i+"</a>",l}image({href:t,title:e,text:n,tokens:r}){r&&(n=this.parser.parseInline(r,this.parser.textRenderer));let a=Ha(t);if(a===null)return He(n);t=a;let i=`<img src="${He(t)}" alt="${He(n)}"`;return e&&(i+=` title="${He(e)}"`),i+=">",i}text(t){return"tokens"in t&&t.tokens?this.parser.parseInline(t.tokens):"escaped"in t&&t.escaped?t.text:He(t.text)}},Nr=class{parser;strong({text:t,tokens:e}){return e?this.parser.parseInline(e,this):t}em({text:t,tokens:e}){return e?this.parser.parseInline(e,this):t}codespan({text:t}){return t}del({text:t,tokens:e}){return e?this.parser.parseInline(e,this):t}html({text:t}){return t}text({text:t}){return t}link({text:t,tokens:e}){return e?this.parser.parseInline(e,this):t}image({text:t,tokens:e}){return e?this.parser.parseInline(e,this):t}br(){return`
`}checkbox({raw:t}){return t}},Je=class vr{options;renderer;textRenderer;constructor(e){this.options=e||$t,this.options.renderer=this.options.renderer||new Fn,this.renderer=this.options.renderer,this.renderer.options=this.options,this.renderer.parser=this,this.textRenderer=new Nr,this.textRenderer.parser=this}static parse(e,n){return new vr(n).parse(e)}static parseInline(e,n){return new vr(n).parseInline(e)}parse(e){this.renderer.parser=this;let n="";for(let r=0;r<e.length;r++){let a=e[r];if(this.options.extensions?.renderers?.[a.type]){let s=a,l=this.options.extensions.renderers[s.type].call({parser:this},s);if(l!==!1||!["space","hr","heading","code","table","blockquote","list","checkbox","html","def","paragraph","text"].includes(s.type)){n+=l===!1?"":l??"";continue}}let i=a;switch(i.type){case"space":{n+=this.renderer.space(i);break}case"hr":{n+=this.renderer.hr(i);break}case"heading":{n+=this.renderer.heading(i);break}case"code":{n+=this.renderer.code(i);break}case"table":{n+=this.renderer.table(i);break}case"blockquote":{n+=this.renderer.blockquote(i);break}case"list":{n+=this.renderer.list(i);break}case"checkbox":{n+=this.renderer.checkbox(i);break}case"html":{n+=this.renderer.html(i);break}case"def":{n+=this.renderer.def(i);break}case"paragraph":{n+=this.renderer.paragraph(i);break}case"text":{n+=this.renderer.text(i);break}default:{let s='Token with "'+i.type+'" type was not found.';if(this.options.silent)return console.error(s),"";throw new Error(s)}}}return n}parseInline(e,n=this.renderer){this.renderer.parser=this;let r="";for(let a=0;a<e.length;a++){let i=e[a];if(this.options.extensions?.renderers?.[i.type]){let l=this.options.extensions.renderers[i.type].call({parser:this},i);if(l!==!1||!["escape","html","link","image","checkbox","strong","em","codespan","br","del","text"].includes(i.type)){r+=l===!1?"":l??"";continue}}let s=i;switch(s.type){case"escape":{r+=n.text(s);break}case"html":{r+=n.html(s);break}case"link":{r+=n.link(s);break}case"image":{r+=n.image(s);break}case"checkbox":{r+=n.checkbox(s);break}case"strong":{r+=n.strong(s);break}case"em":{r+=n.em(s);break}case"codespan":{r+=n.codespan(s);break}case"br":{r+=n.br(s);break}case"del":{r+=n.del(s);break}case"text":{r+=n.text(s);break}default:{let l='Token with "'+s.type+'" type was not found.';if(this.options.silent)return console.error(l),"";throw new Error(l)}}}return r}},hn=class{options;block;constructor(t){this.options=t||$t}static passThroughHooks=new Set(["preprocess","postprocess","processAllTokens","emStrongMask"]);static passThroughHooksRespectAsync=new Set(["preprocess","postprocess","processAllTokens"]);preprocess(t){return t}postprocess(t){return t}processAllTokens(t){return t}emStrongMask(t){return t}provideLexer(t=this.block){return t?Qe.lex:Qe.lexInline}provideParser(t=this.block){return t?Je.parse:Je.parseInline}};function gt(t,e){if(Array.isArray(e))for(let n=0;n<e.length;n++)t.push(e[n]);else t.push(e)}var Zo=class{defaults=kr();options=this.setOptions;parse=this.parseMarkdown(!0);parseInline=this.parseMarkdown(!1);Parser=Je;Renderer=Fn;TextRenderer=Nr;Lexer=Qe;Tokenizer=Kt;Hooks=hn;constructor(...t){this.use(...t)}walkTokens(t,e){let n=[];for(let r of t)switch(gt(n,e.call(this,r)),r.type){case"table":{let a=r;for(let i of a.header)gt(n,this.walkTokens(i.tokens,e));for(let i of a.rows)for(let s of i)gt(n,this.walkTokens(s.tokens,e));break}case"list":{let a=r;gt(n,this.walkTokens(a.items,e));break}default:{let a=r;this.defaults.extensions?.childTokens?.[a.type]?this.defaults.extensions.childTokens[a.type].forEach(i=>{let s=a[i].flat(1/0);gt(n,this.walkTokens(s,e))}):a.tokens&&gt(n,this.walkTokens(a.tokens,e))}}return n}use(...t){let e=this.defaults.extensions||{renderers:Object.create(null),childTokens:Object.create(null)};return t.forEach(n=>{let r={...n};if(r.async=this.defaults.async||r.async||!1,n.extensions&&(n.extensions.forEach(a=>{if(!a.name)throw new Error("extension name required");if("renderer"in a){let i=e.renderers[a.name];i?e.renderers[a.name]=function(...s){let l=a.renderer.apply(this,s);return l===!1&&(l=i.apply(this,s)),l}:e.renderers[a.name]=a.renderer}if("tokenizer"in a){if(!a.level||a.level!=="block"&&a.level!=="inline")throw new Error("extension level must be 'block' or 'inline'");let i=e[a.level];i?i.unshift(a.tokenizer):e[a.level]=[a.tokenizer],a.start&&(a.level==="block"?e.startBlock?e.startBlock.push(a.start):e.startBlock=[a.start]:a.level==="inline"&&(e.startInline?e.startInline.push(a.start):e.startInline=[a.start]))}"childTokens"in a&&a.childTokens&&(e.childTokens[a.name]=a.childTokens)}),r.extensions=e),n.renderer){let a=this.defaults.renderer||new Fn(this.defaults);for(let i in n.renderer){if(!(i in a))throw new Error(`renderer '${i}' does not exist`);if(["options","parser"].includes(i))continue;let s=i,l=n.renderer[s],c=a[s];a[s]=(...d)=>{let u=l.apply(a,d);return u===!1&&(u=c.apply(a,d)),u===!1?"":u??""}}r.renderer=a}if(n.tokenizer){let a=this.defaults.tokenizer||new Kt(this.defaults);for(let i in n.tokenizer){if(!(i in a))throw new Error(`tokenizer '${i}' does not exist`);if(["options","rules","lexer"].includes(i))continue;let s=i,l=n.tokenizer[s],c=a[s];a[s]=(...d)=>{let u=l.apply(a,d);return u===!1&&(u=c.apply(a,d)),u}}r.tokenizer=a}if(n.hooks){let a=this.defaults.hooks||new hn;for(let i in n.hooks){if(!(i in a))throw new Error(`hook '${i}' does not exist`);if(["options","block"].includes(i))continue;let s=i,l=n.hooks[s],c=a[s];hn.passThroughHooks.has(i)?a[s]=d=>{if(a.options.async&&hn.passThroughHooksRespectAsync.has(i))return(async()=>{let m=await l.call(a,d);return c.call(a,m)})();let u=l.call(a,d);return c.call(a,u)}:a[s]=(...d)=>{if(a.options.async)return(async()=>{let m=await l.apply(a,d);return m===!1&&(m=await c.apply(a,d)),m})();let u=l.apply(a,d);return u===!1&&(u=c.apply(a,d)),u}}r.hooks=a}if(n.walkTokens){let a=this.defaults.walkTokens,i=n.walkTokens;r.walkTokens=function(s){let l=[];return gt(l,i.call(this,s)),a&&gt(l,a.call(this,s)),l}}this.defaults={...this.defaults,...r}}),this}setOptions(t){return this.defaults={...this.defaults,...t},this}lexer(t,e){return Qe.lex(t,e??this.defaults)}parser(t,e){return Je.parse(t,e??this.defaults)}parseMarkdown(t){return(e,n)=>{let r={...n},a={...this.defaults,...r},i=this.onError(!!a.silent,!!a.async);if(this.defaults.async===!0&&r.async===!1)return i(new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));if(typeof e>"u"||e===null)return i(new Error("marked(): input parameter is undefined or null"));if(typeof e!="string")return i(new Error("marked(): input parameter is of type "+Object.prototype.toString.call(e)+", string expected"));if(a.hooks&&(a.hooks.options=a,a.hooks.block=t),a.async)return(async()=>{let s=a.hooks?await a.hooks.preprocess(e):e,l=await(a.hooks?await a.hooks.provideLexer(t):t?Qe.lex:Qe.lexInline)(s,a),c=a.hooks?await a.hooks.processAllTokens(l):l;a.walkTokens&&await Promise.all(this.walkTokens(c,a.walkTokens));let d=await(a.hooks?await a.hooks.provideParser(t):t?Je.parse:Je.parseInline)(c,a);return a.hooks?await a.hooks.postprocess(d):d})().catch(i);try{a.hooks&&(e=a.hooks.preprocess(e));let s=(a.hooks?a.hooks.provideLexer(t):t?Qe.lex:Qe.lexInline)(e,a);a.hooks&&(s=a.hooks.processAllTokens(s)),a.walkTokens&&this.walkTokens(s,a.walkTokens);let l=(a.hooks?a.hooks.provideParser(t):t?Je.parse:Je.parseInline)(s,a);return a.hooks&&(l=a.hooks.postprocess(l)),l}catch(s){return i(s)}}}onError(t,e){return n=>{if(n.message+=`
Please report this to https://github.com/markedjs/marked.`,t){let r="<p>An error occurred:</p><pre>"+He(n.message+"",!0)+"</pre>";return e?Promise.resolve(r):r}if(e)return Promise.reject(n);throw n}}},Ct=new Zo;function te(t,e){return Ct.parse(t,e)}te.options=te.setOptions=function(t){return Ct.setOptions(t),te.defaults=Ct.defaults,Ya(te.defaults),te};te.getDefaults=kr;te.defaults=$t;function Xo(...t){return Ct.use(...t),te.defaults=Ct.defaults,Ya(te.defaults),te}te.use=Xo;te.walkTokens=function(t,e){return Ct.walkTokens(t,e)};te.parseInline=Ct.parseInline;te.Parser=Je;te.parser=Je.parse;te.Renderer=Fn;te.TextRenderer=Nr;te.Lexer=Qe;te.lexer=Qe.lex;te.Tokenizer=Kt;te.Hooks=hn;te.parse=te;var Ac=te.options,Nc=te.setOptions,Rc=te.walkTokens,zc=te.parseInline;var Cc=Je.parse,$c=Qe.lex;function Ko(t,e){this.v=t,this.k=e}function ai(t,e){(e==null||e>t.length)&&(e=t.length);for(var n=0,r=Array(e);n<e;n++)r[n]=t[n];return r}function Qo(t){if(Array.isArray(t))return t}function Jo(t,e){var n=t==null?null:typeof Symbol<"u"&&t[Symbol.iterator]||t["@@iterator"];if(n!=null){var r,a,i,s,l=[],c=!0,d=!1;try{if(i=(n=n.call(t)).next,e===0){if(Object(n)!==n)return;c=!1}else for(;!(c=(r=i.call(n)).done)&&(l.push(r.value),l.length!==e);c=!0);}catch(u){d=!0,a=u}finally{try{if(!c&&n.return!=null&&(s=n.return(),Object(s)!==s))return}finally{if(d)throw a}}return l}}function el(){throw new TypeError(`Invalid attempt to destructure non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`)}function tl(t,e){return Qo(t)||Jo(t,e)||nl(t,e)||el()}function nl(t,e){if(t){if(typeof t=="string")return ai(t,e);var n={}.toString.call(t).slice(8,-1);return n==="Object"&&t.constructor&&(n=t.constructor.name),n==="Map"||n==="Set"?Array.from(t):n==="Arguments"||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)?ai(t,e):void 0}}function Un(t){var e,n;function r(i,s){try{var l=t[i](s),c=l.value,d=c instanceof Ko;Promise.resolve(d?c.v:c).then(function(u){if(d){var m=i==="return"&&c.k?i:"next";if(!c.k||u.done)return r(m,u);u=t[m](u).value}a(!!l.done,u)},function(u){r("throw",u)})}catch(u){a(2,u)}}function a(i,s){i===2?e.reject(s):e.resolve({value:s,done:i}),(e=e.next)?r(e.key,e.arg):n=null}this._invoke=function(i,s){return new Promise(function(l,c){var d={key:i,arg:s,resolve:l,reject:c,next:null};n?n=n.next=d:(e=n=d,r(i,s))})},typeof t.return!="function"&&(this.return=void 0)}Un.prototype[typeof Symbol=="function"&&Symbol.asyncIterator||"@@asyncIterator"]=function(){return this},Un.prototype.next=function(t){return this._invoke("next",t)},Un.prototype.throw=function(t){return this._invoke("throw",t)},Un.prototype.return=function(t){return this._invoke("return",t)};var vi=Object.entries,ii=Object.setPrototypeOf,rl=Object.isFrozen,ki=Object.getPrototypeOf,wi=Object.getOwnPropertyDescriptor,Te=Object.freeze,Ne=Object.seal,en=Object.create,yi=typeof Reflect<"u"&&Reflect,Mr=yi.apply,Br=yi.construct;Te||(Te=function(e){return e});Ne||(Ne=function(e){return e});Mr||(Mr=function(e,n){for(var r=arguments.length,a=new Array(r>2?r-2:0),i=2;i<r;i++)a[i-2]=arguments[i];return e.apply(n,a)});Br||(Br=function(e){for(var n=arguments.length,r=new Array(n>1?n-1:0),a=1;a<n;a++)r[a-1]=arguments[a];return new e(...r)});var ft=de(Array.prototype.forEach);Array.prototype.indexOf;var al=de(Array.prototype.lastIndexOf),si=de(Array.prototype.pop),vn=de(Array.prototype.push),il=de(Array.prototype.slice),sl=de(Array.prototype.splice),tn=Array.isArray,Rr=Ei(Set),zr=de(Set.prototype.add),kn=de(Set.prototype.has),Pt=de(String.prototype.toLowerCase),Cr=de(String.prototype.toString),oi=de(String.prototype.match),wn=de(String.prototype.replace),li=de(String.prototype.indexOf),ol=de(String.prototype.trim),ll=de(Number.prototype.toString),cl=de(Boolean.prototype.toString),ci=typeof BigInt>"u"?null:de(BigInt.prototype.toString),fi=typeof Symbol>"u"?null:de(Symbol.prototype.toString),Ie=de(Object.prototype.hasOwnProperty),yn=de(Object.prototype.toString),Ae=de(RegExp.prototype.test),pt=Ei(TypeError);function de(t){return function(e){e instanceof RegExp&&(e.lastIndex=0);for(var n=arguments.length,r=new Array(n>1?n-1:0),a=1;a<n;a++)r[a-1]=arguments[a];return Mr(t,e,r)}}function Ei(t){return function(){for(var e=arguments.length,n=new Array(e),r=0;r<e;r++)n[r]=arguments[r];return Br(t,n)}}function Q(t,e){let n=arguments.length>2&&arguments[2]!==void 0?arguments[2]:Pt;if(ii&&ii(t,null),!tn(e))return t;let r=e.length;for(;r--;){let a=e[r];if(typeof a=="string"){let i=n(a);i!==a&&(rl(e)||(e[r]=i),a=i)}t[a]=!0}return t}function fl(t){for(let e=0;e<t.length;e++)Ie(t,e)||(t[e]=null);return t}function qe(t){let e=en(null);for(let r of vi(t)){var n=tl(r,2);let a=n[0],i=n[1];Ie(t,a)&&(tn(i)?e[a]=fl(i):i&&typeof i=="object"&&i.constructor===Object?e[a]=qe(i):e[a]=i)}return e}function pl(t){switch(typeof t){case"string":return t;case"number":return ll(t);case"boolean":return cl(t);case"bigint":return ci?ci(t):"0";case"symbol":return fi?fi(t):"Symbol()";case"undefined":return yn(t);case"function":case"object":{if(t===null)return yn(t);let e=t,n=Ye(e,"toString");if(typeof n=="function"){let r=n(e);return typeof r=="string"?r:yn(r)}return yn(t)}default:return yn(t)}}function Ye(t,e){for(;t!==null;){let r=wi(t,e);if(r){if(r.get)return de(r.get);if(typeof r.value=="function")return de(r.value)}t=ki(t)}function n(){return null}return n}function ul(t,e){for(;t!==null;){let n=wi(t,e);if(n)return n.get?de(n.get):null;t=ki(t)}return null}function dl(t){try{return Ae(t,""),!0}catch{return!1}}var pi=Te(["a","abbr","acronym","address","area","article","aside","audio","b","bdi","bdo","big","blink","blockquote","body","br","button","canvas","caption","center","cite","code","col","colgroup","content","data","datalist","dd","decorator","del","details","dfn","dialog","dir","div","dl","dt","element","em","fieldset","figcaption","figure","font","footer","form","h1","h2","h3","h4","h5","h6","head","header","hgroup","hr","html","i","img","input","ins","kbd","label","legend","li","main","map","mark","marquee","menu","menuitem","meter","nav","nobr","ol","optgroup","option","output","p","picture","pre","progress","q","rp","rt","ruby","s","samp","search","section","select","shadow","slot","small","source","spacer","span","strike","strong","style","sub","summary","sup","table","tbody","td","template","textarea","tfoot","th","thead","time","tr","track","tt","u","ul","var","video","wbr"]),$r=Te(["svg","a","altglyph","altglyphdef","altglyphitem","animatecolor","animatemotion","animatetransform","circle","clippath","defs","desc","ellipse","enterkeyhint","exportparts","filter","font","g","glyph","glyphref","hkern","image","inputmode","line","lineargradient","marker","mask","metadata","mpath","part","path","pattern","polygon","polyline","radialgradient","rect","stop","style","switch","symbol","text","textpath","title","tref","tspan","view","vkern"]),Pr=Te(["feBlend","feColorMatrix","feComponentTransfer","feComposite","feConvolveMatrix","feDiffuseLighting","feDisplacementMap","feDistantLight","feDropShadow","feFlood","feFuncA","feFuncB","feFuncG","feFuncR","feGaussianBlur","feImage","feMerge","feMergeNode","feMorphology","feOffset","fePointLight","feSpecularLighting","feSpotLight","feTile","feTurbulence"]),ml=Te(["animate","color-profile","cursor","discard","font-face","font-face-format","font-face-name","font-face-src","font-face-uri","foreignobject","hatch","hatchpath","mesh","meshgradient","meshpatch","meshrow","missing-glyph","script","set","solidcolor","unknown","use"]),Or=Te(["math","menclose","merror","mfenced","mfrac","mglyph","mi","mlabeledtr","mmultiscripts","mn","mo","mover","mpadded","mphantom","mroot","mrow","ms","mspace","msqrt","mstyle","msub","msup","msubsup","mtable","mtd","mtext","mtr","munder","munderover","mprescripts"]),hl=Te(["maction","maligngroup","malignmark","mlongdiv","mscarries","mscarry","msgroup","mstack","msline","msrow","semantics","annotation","annotation-xml","mprescripts","none"]),ui=Te(["#text"]),di=Te(["accept","action","align","alt","autocapitalize","autocomplete","autopictureinpicture","autoplay","background","bgcolor","border","capture","cellpadding","cellspacing","checked","cite","class","clear","color","cols","colspan","command","commandfor","controls","controlslist","coords","crossorigin","datetime","decoding","default","dir","disabled","disablepictureinpicture","disableremoteplayback","download","draggable","enctype","enterkeyhint","exportparts","face","for","headers","height","hidden","high","href","hreflang","id","inert","inputmode","integrity","ismap","kind","label","lang","list","loading","loop","low","max","maxlength","media","method","min","minlength","multiple","muted","name","nonce","noshade","novalidate","nowrap","open","optimum","part","pattern","placeholder","playsinline","popover","popovertarget","popovertargetaction","poster","preload","pubdate","radiogroup","readonly","rel","required","rev","reversed","role","rows","rowspan","spellcheck","scope","selected","shape","size","sizes","slot","span","srclang","start","src","srcset","step","style","summary","tabindex","title","translate","type","usemap","valign","value","width","wrap","xmlns"]),Lr=Te(["accent-height","accumulate","additive","alignment-baseline","amplitude","ascent","attributename","attributetype","azimuth","basefrequency","baseline-shift","begin","bias","by","class","clip","clippathunits","clip-path","clip-rule","color","color-interpolation","color-interpolation-filters","color-profile","color-rendering","cx","cy","d","dx","dy","diffuseconstant","direction","display","divisor","dominant-baseline","dur","edgemode","elevation","end","exponent","fill","fill-opacity","fill-rule","filter","filterunits","flood-color","flood-opacity","font-family","font-size","font-size-adjust","font-stretch","font-style","font-variant","font-weight","fx","fy","g1","g2","glyph-name","glyphref","gradientunits","gradienttransform","height","href","id","image-rendering","in","in2","intercept","k","k1","k2","k3","k4","kerning","keypoints","keysplines","keytimes","lang","lengthadjust","letter-spacing","kernelmatrix","kernelunitlength","lighting-color","local","marker-end","marker-mid","marker-start","markerheight","markerunits","markerwidth","maskcontentunits","maskunits","max","mask","mask-type","media","method","mode","min","name","numoctaves","offset","operator","opacity","order","orient","orientation","origin","overflow","paint-order","path","pathlength","patterncontentunits","patterntransform","patternunits","pointer-events","points","preservealpha","preserveaspectratio","primitiveunits","r","rx","ry","radius","refx","refy","repeatcount","repeatdur","restart","result","rotate","scale","seed","shape-rendering","slope","specularconstant","specularexponent","spreadmethod","startoffset","stddeviation","stitchtiles","stop-color","stop-opacity","stroke-dasharray","stroke-dashoffset","stroke-linecap","stroke-linejoin","stroke-miterlimit","stroke-opacity","stroke","stroke-width","style","surfacescale","systemlanguage","tabindex","tablevalues","targetx","targety","transform","transform-origin","text-anchor","text-decoration","text-orientation","text-rendering","textlength","type","u1","u2","unicode","values","vector-effect","viewbox","visibility","version","vert-adv-y","vert-origin-x","vert-origin-y","width","word-spacing","wrap","writing-mode","xchannelselector","ychannelselector","x","x1","x2","xmlns","y","y1","y2","z","zoomandpan"]),mi=Te(["accent","accentunder","align","bevelled","close","columnalign","columnlines","columnspacing","columnspan","denomalign","depth","dir","display","displaystyle","encoding","fence","frame","height","href","id","largeop","length","linethickness","lquote","lspace","mathbackground","mathcolor","mathsize","mathvariant","maxsize","minsize","movablelimits","notation","numalign","open","rowalign","rowlines","rowspacing","rowspan","rspace","rquote","scriptlevel","scriptminsize","scriptsizemultiplier","selection","separator","separators","stretchy","subscriptshift","supscriptshift","symmetric","voffset","width","xmlns"]),Hn=Te(["xlink:href","xml:id","xlink:title","xml:space","xmlns:xlink"]),gl=Ne(/{{[\w\W]*|^[\w\W]*}}/g),xl=Ne(/<%[\w\W]*|^[\w\W]*%>/g),bl=Ne(/\${[\w\W]*/g),vl=Ne(/^data-[\-\w.\u00B7-\uFFFF]+$/),kl=Ne(/^aria-[\-\w]+$/),hi=Ne(/^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i),wl=Ne(/^(?:\w+script|data):/i),yl=Ne(/[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g),El=Ne(/^html$/i),Sl=Ne(/^[a-z][.\w]*(-[.\w]+)+$/i),Ir=Ne(/<[/\w!]/g),gi=Ne(/<[/\w]/g),Tl=Ne(/<\/no(script|embed|frames)/i),xi=Ne(/\/>/i),be={element:1,attribute:2,text:3,cdataSection:4,entityReference:5,entityNode:6,processingInstruction:7,comment:8,document:9,documentType:10,documentFragment:11,notation:12},_l=Te(Q({},["style","script","xmp","iframe","noembed","noframes","plaintext","noscript"])),Al=function(){return typeof window>"u"?null:window},Nl=function(e,n){if(typeof e!="object"||typeof e.createPolicy!="function")return null;let r=null,a="data-tt-policy-suffix";n&&n.hasAttribute(a)&&(r=n.getAttribute(a));let i="dompurify"+(r?"#"+r:"");try{return e.createPolicy(i,{createHTML(s){return s},createScriptURL(s){return s}})}catch{return console.warn("TrustedTypes policy "+i+" could not be created."),null}},bi=function(){return{afterSanitizeAttributes:[],afterSanitizeElements:[],afterSanitizeShadowDOM:[],beforeSanitizeAttributes:[],beforeSanitizeElements:[],beforeSanitizeShadowDOM:[],uponSanitizeAttribute:[],uponSanitizeElement:[],uponSanitizeShadowNode:[]}},xt=function(e,n,r,a){return Ie(e,n)&&tn(e[n])?Q(a.base?qe(a.base):{},e[n],a.transform):r},Dr=function(e,n,r){let a=Ie(e,n)?e[n]:void 0;return a&&typeof a=="object"?qe(a):r()};function Si(){let t=arguments.length>0&&arguments[0]!==void 0?arguments[0]:Al(),e=k=>Si(k);if(e.version="3.4.17",e.removed=[],!t||!t.document||t.document.nodeType!==be.document||!t.Element)return e.isSupported=!1,e;let n=t.document,r=n,a=r.currentScript;t.DocumentFragment;let i=t.HTMLTemplateElement,s=t.Node,l=t.Element,c=t.NodeFilter;t.NamedNodeMap===void 0&&(t.NamedNodeMap||t.MozNamedAttrMap),t.HTMLFormElement;let d=t.DOMParser,u=t.trustedTypes,m=l.prototype,w=Ye(m,"cloneNode"),h=Ye(m,"remove"),v=Ye(m,"removeAttributeNode"),y=Ye(m,"nextSibling"),S=Ye(m,"childNodes"),z=Ye(m,"parentNode"),R=Ye(m,"shadowRoot"),C=Ye(m,"attributes"),B=s&&s.prototype?Ye(s.prototype,"nodeType"):null,$=s&&s.prototype?Ye(s.prototype,"nodeName"):null,T=s&&s.prototype?Ye(s.prototype,"ownerDocument"):null,N=function(o){return B?B(o):o.nodeType},P=function(o){return $?$(o):o.nodeName},ee=ul(m,"namespaceURI"),F=function(o){return ee?ee(o):o.namespaceURI};if(typeof i=="function"){let k=n.createElement("template");k.content&&k.content.ownerDocument&&(n=k.content.ownerDocument)}let U,Y="",re,K=!1,se=0,oe=function(){if(se>0)throw pt('A configured TRUSTED_TYPES_POLICY callback (createHTML or createScriptURL) must not call DOMPurify.sanitize, as that causes infinite recursion. Do not pass a policy whose callbacks wrap DOMPurify as TRUSTED_TYPES_POLICY; see the "DOMPurify and Trusted Types" section of the README.')},Z=function(o){oe(),se++;try{return U.createHTML(o)}finally{se--}},J=function(o){oe(),se++;try{return U.createScriptURL(o)}finally{se--}},fe=function(){return K||(re=Nl(u,a),K=!0),re},ae=n,L=ae.implementation,pe=ae.createNodeIterator,A=ae.createDocumentFragment,X=ae.getElementsByTagName,ye=r.importNode,q=bi();e.isSupported=typeof vi=="function"&&typeof z=="function"&&L&&L.createHTMLDocument!==void 0;let Be=gl,on=xl,Ee=bl,Fe=vl,ut=kl,dt=wl,Mt=yl,Bt=Sl,Et=hi,le=null,ln=Q({},[...pi,...$r,...Pr,...Or,...ui]),ie=null,et=Q({},[...di,...Lr,...mi,...Hn]),$e=Object.seal(en(null,{tagNameCheck:{writable:!0,configurable:!1,enumerable:!0,value:null},attributeNameCheck:{writable:!0,configurable:!1,enumerable:!0,value:null},allowCustomizedBuiltInElements:{writable:!0,configurable:!1,enumerable:!0,value:!1}})),it=null,Ft=null,We=Object.seal(en(null,{tagCheck:{writable:!0,configurable:!1,enumerable:!0,value:null},attributeCheck:{writable:!0,configurable:!1,enumerable:!0,value:null}})),Tn=!0,cn=!0,_n=!1,fn=!0,Ve=!1,st=!0,Re=!1,An=!1,Ut=null,St=null,Ht=!1,ot=!1,qt=!1,V=!1,xe=!0,ze=!1,lt="user-content-",Xn=!0,Kn=!1,Tt=null,Gt={},_t=null,Yr=Q({},["annotation-xml","audio","colgroup","desc","foreignobject","head","iframe","math","mi","mn","mo","ms","mtext","noembed","noframes","noscript","plaintext","script","selectedcontent","style","svg","template","thead","title","video","xmp"]),Zr=null,Xr=Q({},["audio","video","img","source","image","track"]),Kr=null,Qr=Q({},["alt","class","for","id","label","name","pattern","placeholder","role","summary","title","value","style","xmlns"]),Nn="http://www.w3.org/1998/Math/MathML",Rn="http://www.w3.org/2000/svg",tt="http://www.w3.org/1999/xhtml",Wt=tt,Qn=!1,Jn=null,cs=Q({},[Nn,Rn,tt],Cr),Jr=Te(["mi","mo","mn","ms","mtext"]),er=Q({},Jr),ea=Te(["annotation-xml"]),tr=Q({},ea),fs=Q({},["title","style","font","a","script"]),pn=null,ps=["application/xhtml+xml","text/html"],us="text/html",he=null,Vt=null,ds=n.createElement("form"),ta=function(o){return o instanceof RegExp||o instanceof Function},nr=function(){let o=arguments.length>0&&arguments[0]!==void 0?arguments[0]:{};if(Vt&&Vt===o)return;(!o||typeof o!="object")&&(o={}),o=qe(o),pn=ps.indexOf(o.PARSER_MEDIA_TYPE)===-1?us:o.PARSER_MEDIA_TYPE,he=pn==="application/xhtml+xml"?Cr:Pt,le=xt(o,"ALLOWED_TAGS",ln,{transform:he}),ie=xt(o,"ALLOWED_ATTR",et,{transform:he}),Jn=xt(o,"ALLOWED_NAMESPACES",cs,{transform:Cr}),Kr=xt(o,"ADD_URI_SAFE_ATTR",Qr,{transform:he,base:Qr}),Zr=xt(o,"ADD_DATA_URI_TAGS",Xr,{transform:he,base:Xr}),_t=xt(o,"FORBID_CONTENTS",Yr,{transform:he}),it=xt(o,"FORBID_TAGS",qe({}),{transform:he}),Ft=xt(o,"FORBID_ATTR",qe({}),{transform:he}),Gt=Ie(o,"USE_PROFILES")?o.USE_PROFILES&&typeof o.USE_PROFILES=="object"?qe(o.USE_PROFILES):o.USE_PROFILES:!1,Tn=o.ALLOW_ARIA_ATTR!==!1,cn=o.ALLOW_DATA_ATTR!==!1,_n=o.ALLOW_UNKNOWN_PROTOCOLS||!1,fn=o.ALLOW_SELF_CLOSE_IN_ATTR!==!1,Ve=o.SAFE_FOR_TEMPLATES||!1,st=o.SAFE_FOR_XML!==!1,Re=o.WHOLE_DOCUMENT||!1,ot=o.RETURN_DOM||!1,qt=o.RETURN_DOM_FRAGMENT||!1,V=o.RETURN_TRUSTED_TYPE||!1,Ht=o.FORCE_BODY||!1,xe=o.SANITIZE_DOM!==!1,ze=o.SANITIZE_NAMED_PROPS||!1,Xn=o.KEEP_CONTENT!==!1,Kn=o.IN_PLACE||!1,Et=dl(o.ALLOWED_URI_REGEXP)?o.ALLOWED_URI_REGEXP:hi,Wt=typeof o.NAMESPACE=="string"?o.NAMESPACE:tt,er=Dr(o,"MATHML_TEXT_INTEGRATION_POINTS",()=>Q({},Jr)),tr=Dr(o,"HTML_INTEGRATION_POINTS",()=>Q({},ea));let p=Dr(o,"CUSTOM_ELEMENT_HANDLING",()=>en(null));if($e=en(null),Ie(p,"tagNameCheck")&&ta(p.tagNameCheck)&&($e.tagNameCheck=p.tagNameCheck),Ie(p,"attributeNameCheck")&&ta(p.attributeNameCheck)&&($e.attributeNameCheck=p.attributeNameCheck),Ie(p,"allowCustomizedBuiltInElements")&&typeof p.allowCustomizedBuiltInElements=="boolean"&&($e.allowCustomizedBuiltInElements=p.allowCustomizedBuiltInElements),Ne($e),Ve&&(cn=!1),qt&&(ot=!0),Gt&&(le=Q({},ui),ie=en(null),Gt.html===!0&&(Q(le,pi),Q(ie,di)),Gt.svg===!0&&(Q(le,$r),Q(ie,Lr),Q(ie,Hn)),Gt.svgFilters===!0&&(Q(le,Pr),Q(ie,Lr),Q(ie,Hn)),Gt.mathMl===!0&&(Q(le,Or),Q(ie,mi),Q(ie,Hn))),We.tagCheck=null,We.attributeCheck=null,Ie(o,"ADD_TAGS")&&(typeof o.ADD_TAGS=="function"?We.tagCheck=o.ADD_TAGS:tn(o.ADD_TAGS)&&(le===ln&&(le=qe(le)),Q(le,o.ADD_TAGS,he))),Ie(o,"ADD_ATTR")&&(typeof o.ADD_ATTR=="function"?We.attributeCheck=o.ADD_ATTR:tn(o.ADD_ATTR)&&(ie===et&&(ie=qe(ie)),Q(ie,o.ADD_ATTR,he))),Ie(o,"ADD_FORBID_CONTENTS")&&tn(o.ADD_FORBID_CONTENTS)&&(_t===Yr&&(_t=qe(_t)),Q(_t,o.ADD_FORBID_CONTENTS,he)),Xn&&(le["#text"]=!0),Re&&Q(le,["html","head","body"]),le.table&&(Q(le,["tbody"]),delete it.tbody),o.TRUSTED_TYPES_POLICY){if(typeof o.TRUSTED_TYPES_POLICY.createHTML!="function")throw pt('TRUSTED_TYPES_POLICY configuration option must provide a "createHTML" hook.');if(typeof o.TRUSTED_TYPES_POLICY.createScriptURL!="function")throw pt('TRUSTED_TYPES_POLICY configuration option must provide a "createScriptURL" hook.');let x=U;U=o.TRUSTED_TYPES_POLICY;try{Y=Z("")}catch(b){throw U=x,b}}else o.TRUSTED_TYPES_POLICY===null?(U=void 0,Y=""):(U===void 0&&(U=fe()),U&&typeof Y=="string"&&(Y=Z("")));Te&&Te(o),Vt=o},na=Q({},[...$r,...Pr,...ml]),ra=Q({},[...Or,...hl]),ms=function(o,p,x){return p.namespaceURI===tt?o==="svg":p.namespaceURI===Nn?o==="svg"&&(x==="annotation-xml"||er[x]):!!na[o]},hs=function(o,p,x){return p.namespaceURI===tt?o==="math":p.namespaceURI===Rn?o==="math"&&tr[x]:!!ra[o]},gs=function(o,p,x){return p.namespaceURI===Rn&&!tr[x]||p.namespaceURI===Nn&&!er[x]?!1:!ra[o]&&(fs[o]||!na[o])},xs=function(o){let p=F(o),x=Pt(P(o)),b=z(o),O,D;return b&&N(b)===be.element?(O={namespaceURI:F(b)},D=Pt(P(b))):(O={namespaceURI:Wt},D="template"),Jn[p]?p===Rn?ms(x,O,D):p===Nn?hs(x,O,D):p===tt?gs(x,O,D):!!(pn==="application/xhtml+xml"&&Jn[p]):!1},mt=function(o){vn(e.removed,{element:o});try{z(o).removeChild(o)}catch{if(h(o),!z(o))throw pt("a node selected for removal could not be detached from its tree and cannot be safely returned; refusing to sanitize in place")}},aa=function(o,p,x){try{v(o,p)}catch{try{o.removeAttribute(x)}catch{}}},rr=function(o){ir(o);let p=S(o);p&&ft(il(p),b=>{try{h(b)}catch{}});let x=N(o)===be.element?C(o):null;if(x)for(let b=x.length-1;b>=0;--b){let O=x[b],D=O&&O.name;typeof D=="string"&&aa(o,O,D)}},jt=function(o,p,x){if(!x)try{x=p.getAttributeNode(o)}catch{x=null}vn(e.removed,{attribute:x||null,from:p});try{x?v(p,x):p.removeAttribute(o)}catch{try{p.removeAttribute(o)}catch{}}if(o==="is")if(ot||qt)try{mt(p)}catch{}else try{p.setAttribute(o,"")}catch{}},ia=function(o){let p=C(o);if(p)for(let x=p.length-1;x>=0;--x){let b=p[x],O=b&&b.name;typeof O!="string"||ie[he(O)]||aa(o,b,O)}},ar=function(o,p){let x=arguments.length>2&&arguments[2]!==void 0?arguments[2]:!1,b=[o];for(;b.length>0;){let O=b.pop();if(p(O)===!1)continue;if(x&&N(O)===be.element){let j=R(O);ht(j)&&b.push(j)}let D=S(O);if(D)for(let j=D.length-1;j>=0;--j)b.push(D[j])}},ir=function(o){ar(o,p=>{N(p)===be.element&&ia(p)})},sr=function(o){let p=[];return ar(o,x=>{p.push(x)},!0),p},bs=function(o,p){let x=Rr();ft(sr(o),b=>{N(b)===be.element&&zr(x,b)}),ft(p,b=>{N(b)===be.element&&!kn(x,b)&&ia(b)})},sa=function(o,p){let x=!1;return ft(e.removed,b=>{b.element&&(x=x||b.element===o,ir(b.element))}),bs(o,p),x},vs=8,ks=function(o,p){let x=Tt,b=null,O=()=>(b||(b=Rr(),ft(p,D=>{zr(b,D)})),b);for(let D=0;;D++){let j=sr(o),ke=[o],nt=!1;if(ft(j,Ce=>{N(Ce)===be.documentFragment?vn(ke,Ce):!nt&&!kn(x,Ce)&&(nt=kn(O(),Ce))}),!nt)return;if(D>=vs)throw pt("the tree kept changing during in-place sanitization; refusing to return it");ft(ke,(Ce,Pe)=>{ws(Ce,Pe>0,o,O())})}},ws=function(o,p,x,b){let O=or(o),D;for(;D=O.nextNode();)!kn(b,D)||kn(Tt,D)||(p&&Xe(q.uponSanitizeShadowNode,D,null),cr(D,x),fr(D,x),ht(D.content)&&dn(D.content))},ys=function(o){Tt&&zr(Tt,o)},oa=function(o,p){return st?o==="patchsrc"?!0:o==="for"&&p!=="label"&&p!=="output":!1},Es=function(o){st&&ar(o,p=>{let x=N(p);if(x===be.processingInstruction||x===be.comment&&Ae(gi,p.data)){try{h(p)}catch{}return!1}if(x===be.element){let b=p,O=he(P(p));try{b.hasAttribute&&b.hasAttribute("patchsrc")&&b.removeAttribute("patchsrc"),b.hasAttribute&&b.hasAttribute("for")&&oa("for",O)&&b.removeAttribute("for")}catch{}}return!0})},la=function(o){let p=null,x=null;if(Ht)o="<remove></remove>"+o;else{let D=oi(o,/^[\r\n\t ]+/);x=D&&D[0]}pn==="application/xhtml+xml"&&Wt===tt&&(o='<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>'+o+"</body></html>");let b=U?Z(o):o;if(Wt===tt)try{p=new d().parseFromString(b,pn)}catch{}if(!p||!p.documentElement){p=L.createDocument(Wt,"template",null);try{p.documentElement.innerHTML=Qn?Y:b}catch{}}let O=p.body||p.documentElement;return o&&x&&O.insertBefore(n.createTextNode(x),O.childNodes[0]||null),Wt===tt?X.call(p,Re?"html":"body")[0]:Re?p.documentElement:O},or=function(o){let p=T?T(o):o.ownerDocument;return pe.call(p||o,o,c.SHOW_ELEMENT|c.SHOW_COMMENT|c.SHOW_TEXT|c.SHOW_PROCESSING_INSTRUCTION|c.SHOW_CDATA_SECTION,null)},zn=function(o){return o=wn(o,Be," "),o=wn(o,on," "),o=wn(o,Ee," "),o},lr=function(o){var p;ca(o);let x=(p=o.querySelectorAll)===null||p===void 0?void 0:p.call(o,"template");x&&ft(x,b=>{ht(b.content)&&lr(b.content)})},ca=function(o){o.normalize();let p=T?T(o):o.ownerDocument,x=pe.call(p||o,o,c.SHOW_TEXT|c.SHOW_COMMENT|c.SHOW_CDATA_SECTION|c.SHOW_PROCESSING_INSTRUCTION,null),b=x.nextNode();for(;b;)b.data=zn(b.data),b=x.nextNode()},Cn=function(o){let p=$?$(o):null;return typeof p!="string"||he(p)!=="form"?!1:typeof o.nodeName!="string"||typeof o.textContent!="string"||typeof o.removeChild!="function"||o.attributes!==C(o)||typeof o.removeAttribute!="function"||typeof o.removeAttributeNode!="function"||typeof o.getAttributeNode!="function"||typeof o.setAttribute!="function"||typeof o.namespaceURI!="string"||typeof o.insertBefore!="function"||typeof o.hasChildNodes!="function"||o.nodeType!==B(o)||o.childNodes!==S(o)},ht=function(o){if(!B||typeof o!="object"||o===null)return!1;try{return B(o)===be.documentFragment}catch{return!1}},un=function(o){if(!B||typeof o!="object"||o===null)return!1;try{return typeof B(o)=="number"}catch{return!1}};function Xe(k,o,p){k.length!==0&&ft(k,x=>{x.call(e,o,p,Vt)})}let Ss=function(o,p){return!!(st&&o.hasChildNodes()&&!un(o.firstElementChild)&&Ae(Ir,o.textContent)&&Ae(Ir,o.innerHTML)||st&&_l[p]&&N(o)===be.element&&F(o)===tt&&(un(o.firstElementChild)||typeof o.textContent=="string"&&Ae(Ir,o.textContent))||o.nodeType===be.processingInstruction||st&&o.nodeType===be.comment&&Ae(gi,o.data))},$n=function(o,p){if(o instanceof RegExp)return Ae(o,p);if(o instanceof Function){for(var x=arguments.length,b=new Array(x>2?x-2:0),O=2;O<x;O++)b[O-2]=arguments[O];return!!o(p,...b)}return!1},Ts=function(o,p,x){if(!it[p]&&ua(p)&&$n($e.tagNameCheck,p))return!1;if(Xn&&!_t[p]&&!_t[Pt(p)]){let b=z(o),O=S(o);if(O&&b){let D=O.length;for(let j=D-1;j>=0;--j){let ke=o===x?w(O[j],!0):O[j];b.insertBefore(ke,y(o))}}}return mt(o),!0},fa=function(o,p,x,b){return o.length===0?p:p===x||p===b?qe(p):p},Yt=function(o,p){return o===p||z(o)!==null?!1:(Kn&&ir(o),!0)},cr=function(o,p){if(ys(o),Xe(q.beforeSanitizeElements,o,null),Yt(o,p))return!0;if(Cn(o))return mt(o),!0;let x=he(P(o));if(le=fa(q.uponSanitizeElement,le,ln,Ut),Xe(q.uponSanitizeElement,o,{tagName:x,allowedTags:le}),Yt(o,p))return!0;if(Ss(o,x))return mt(o),!0;if(it[x]||!(We.tagCheck instanceof Function&&We.tagCheck(x))&&!le[x]){let b=Ts(o,x,p);return b===!1&&(Xe(q.afterSanitizeElements,o,null),Yt(o,p))?!0:b}if(N(o)===be.element&&!xs(o)||(x==="noscript"||x==="noembed"||x==="noframes")&&Ae(Tl,o.innerHTML))return mt(o),!0;if(Ve&&o.nodeType===be.text){let b=zn(o.textContent);o.textContent!==b&&(vn(e.removed,{element:o.cloneNode()}),o.textContent=b)}return Xe(q.afterSanitizeElements,o,null),Yt(o,p)},pa=function(o,p,x){if(Ft[p]||oa(p,o)||xe&&(p==="id"||p==="name")&&(x in n||x in ds))return!1;let b=ie[p]||We.attributeCheck instanceof Function&&We.attributeCheck(p,o);return cn&&Ae(Fe,p)||Tn&&Ae(ut,p)?!0:b?Kr[p]||Ae(Et,wn(x,Mt,""))||(p==="src"||p==="xlink:href"||p==="href")&&o!=="script"&&li(x,"data:")===0&&Zr[o]||_n&&!Ae(dt,wn(x,Mt,""))?!0:!x:ua(o)&&$n($e.tagNameCheck,o)&&$n($e.attributeNameCheck,p,o)||p==="is"&&$e.allowCustomizedBuiltInElements&&$n($e.tagNameCheck,x)},_s=Q({},["annotation-xml","color-profile","font-face","font-face-format","font-face-name","font-face-src","font-face-uri","missing-glyph"]),ua=function(o){return!_s[Pt(o)]&&Ae(Bt,o)},As=function(o,p,x,b){if(U&&typeof u=="object"&&typeof u.getAttributeType=="function"&&!x)switch(u.getAttributeType(o,p)){case"TrustedHTML":return Z(b);case"TrustedScriptURL":return J(b)}return b},Ns=function(o,p,x,b){try{return x?o.setAttributeNS(x,p,b):o.setAttribute(p,b),Cn(o)?(mt(o),!1):!0}catch{return jt(p,o),!1}},da=function(o,p){return st&&Ae(/((--!?|])>)|<\/(style|script|title|xmp|textarea|noscript|iframe|noembed|noframes)/i,p)?!0:Pt(o)==="attributename"&&oi(p,"href")!==null},fr=function(o,p){if(Xe(q.beforeSanitizeAttributes,o,null),Yt(o,p))return;let x=o.attributes;if(!x||Cn(o))return;ie=fa(q.uponSanitizeAttribute,ie,et,St);let b={attrName:"",attrValue:"",keepAttr:!0,allowedAttributes:ie,forceKeepAttr:void 0},O=x.length,D=he(o.nodeName);for(;O--;){let j=x[O],ke=j.name,nt=j.namespaceURI,Ce=j.value,Pe=he(ke),Zt=Ce,Oe=ke==="value"?Zt:ol(Zt),ma=!1;if(b.attrName=Pe,b.attrValue=Oe,b.keepAttr=!0,b.forceKeepAttr=void 0,Xe(q.uponSanitizeAttribute,o,b),Oe=b.attrValue,ze&&(Pe==="id"||Pe==="name")&&li(Oe,lt)!==0&&(jt(ke,o,j),Oe=lt+Oe,ma=!0),da(ke,Oe)){jt(ke,o,j);continue}if(!b.forceKeepAttr){if(!b.keepAttr){jt(ke,o,j);continue}if(!fn&&Ae(xi,Oe)){jt(ke,o,j);continue}if(Ve&&(Oe=zn(Oe)),!pa(D,Pe,Oe)){jt(ke,o,j);continue}Oe=As(D,Pe,nt,Oe),Oe!==Zt&&Ns(o,ke,nt,Oe)&&ma&&si(e.removed)}}Xe(q.afterSanitizeAttributes,o,null),Yt(o,p)},dn=function(o){let p=null,x=or(o);for(Xe(q.beforeSanitizeShadowDOM,o,null);p=x.nextNode();)if(Xe(q.uponSanitizeShadowNode,p,null),cr(p,o),fr(p,o),ht(p.content)&&dn(p.content),N(p)===be.element){let b=R(p);ht(b)&&(pr(b),dn(b))}Ve&&ca(o),Xe(q.afterSanitizeShadowDOM,o,null)},pr=function(o){let p=[{node:o,shadow:null}];for(;p.length>0;){let x=p.pop();if(x.shadow){dn(x.shadow);continue}let b=x.node,O=N(b)===be.element,D=S(b);if(D)for(let j=D.length-1;j>=0;--j)p.push({node:D[j],shadow:null});if(O){let j=$?$(b):null;if(typeof j=="string"&&he(j)==="template"){let ke=b.content;ht(ke)&&p.push({node:ke,shadow:null})}}if(O){let j=R(b);ht(j)&&p.push({node:null,shadow:j},{node:j,shadow:null})}}};return e.sanitize=function(k){let o=arguments.length>1&&arguments[1]!==void 0?arguments[1]:{},p=null,x=null,b=null,O=null;if(Qn=!k,Qn&&(k="<!-->"),typeof k!="string"&&!un(k)&&(k=pl(k),typeof k!="string"))throw pt("dirty is not a string, aborting");if(!e.isSupported)return k;An?(le=Ut,ie=St):nr(o),(q.uponSanitizeElement.length>0||q.uponSanitizeAttribute.length>0)&&(le=qe(le)),q.uponSanitizeAttribute.length>0&&(ie=qe(ie)),e.removed=[];let D=Kn&&typeof k!="string"&&un(k),j=[],ke=Tt;if(D){Es(k);let Pe=P(k);if(typeof Pe=="string"){let Zt=he(Pe);if(!le[Zt]||it[Zt])throw rr(k),pt("root node is forbidden and cannot be sanitized in-place")}if(Cn(k))throw rr(k),pt("root node is clobbered and cannot be sanitized in-place");j=sr(k),Tt=Rr()}else if(un(k))p=la("<!---->"),x=p.ownerDocument.importNode(k,!0),x.nodeType===be.element&&x.nodeName==="BODY"||x.nodeName==="HTML"?p=x:p.appendChild(x),pr(p);else{if(!ot&&!Ve&&!Re&&k.indexOf("<")===-1)return U&&V?Z(k):k;if(p=la(k),!p)return ot?null:V?Y:""}p&&Ht&&mt(p.firstChild);let nt=D?k:p;try{D&&pr(k);let Pe=or(nt);for(;b=Pe.nextNode();)cr(b,nt),fr(b,nt),ht(b.content)&&dn(b.content);D&&ks(k,j)}catch(Pe){throw D&&(rr(k),sa(k,j)),Pe}finally{Tt=ke}if(D){if(sa(k,j))throw pt("a node selected for removal could not be safely returned; refusing to sanitize in place");return Ve&&lr(k),k}if(ot){if(Ve&&lr(p),qt)for(O=A.call(p.ownerDocument);p.firstChild;)O.appendChild(p.firstChild);else O=p;return(ie.shadowroot||ie.shadowrootmode)&&(O=ye.call(r,O,!0)),O}let Ce=Re?p.outerHTML:p.innerHTML;return Re&&le["!doctype"]&&p.ownerDocument&&p.ownerDocument.doctype&&p.ownerDocument.doctype.name&&Ae(El,p.ownerDocument.doctype.name)&&(Ce="<!DOCTYPE "+p.ownerDocument.doctype.name+`>
`+Ce),Ve&&(Ce=zn(Ce)),U&&V?Z(Ce):Ce},e.setConfig=function(){let k=arguments.length>0&&arguments[0]!==void 0?arguments[0]:{};nr(k),An=!0,Ut=le,St=ie},e.clearConfig=function(){Vt=null,An=!1,Ut=null,St=null,U=re,Y=""},e.isValidAttribute=function(k,o,p){Vt||nr({});let x=he(k),b=he(o);return typeof p=="string"&&(da(o,p)||!fn&&Ae(xi,p))?!1:pa(x,b,p)},e.addHook=function(k,o){typeof o=="function"&&Ie(q,k)&&vn(q[k],o)},e.removeHook=function(k,o){if(Ie(q,k)){if(o!==void 0){let p=al(q[k],o);return p===-1?void 0:sl(q[k],p,1)[0]}return si(q[k])}},e.removeHooks=function(k){Ie(q,k)&&(q[k]=[])},e.removeAllHooks=function(){q=bi()},e}var Ti=Si();var bt=(...t)=>t.filter(Boolean).join(" "),Rl=new Intl.NumberFormat("zh-CN"),at=t=>Rl.format(Number(t)||0);function qn(t){let e=Number(t)||0;return e>=1e4?`${(e/1e4).toFixed(1).replace(/\.0$/,"")} \u4E07\u5B57`:`${at(e)} \u5B57`}function vt(t){let e=Number(t)||0;return e>=1e4?`\u2248 ${(e/1e4).toFixed(1).replace(/\.0$/,"")} \u4E07`:e>=1e3?`\u2248 ${(e/1e3).toFixed(1).replace(/\.0$/,"")} \u5343`:`\u2248 ${at(e)}`}function _i(t){if(!t)return"";let e=new Date(t).getTime();if(Number.isNaN(e))return"";let n=Date.now()-e;if(n<0)return"\u521A\u521A";let r=60*1e3,a=60*r,i=24*a;return n<r?"\u521A\u521A":n<a?`${Math.floor(n/r)} \u5206\u949F\u524D`:n<i?`${Math.floor(n/a)} \u5C0F\u65F6\u524D`:n<7*i?`${Math.floor(n/i)} \u5929\u524D`:new Date(e).toLocaleDateString("zh-CN",{month:"long",day:"numeric"})}function Gn(t){if(!t)return"";let e=new Date(t);return Number.isNaN(e.getTime())?"":e.toLocaleTimeString("zh-CN",{hour12:!1,hour:"2-digit",minute:"2-digit",second:"2-digit"})}te.setOptions({gfm:!0,breaks:!0});function nn({text:t,className:e}){let n=G.default.useMemo(()=>{if(!t)return"";try{return Ti.sanitize(te.parse(String(t)))}catch(r){return console.error("[novel-forge] markdown \u6E32\u67D3\u5931\u8D25\uFF1A",r),""}},[t]);return t?G.default.createElement("div",{className:bt("nf-prose",e),dangerouslySetInnerHTML:{__html:n}}):G.default.createElement("p",{className:"nf-muted"},"\uFF08\u8FD8\u6CA1\u6709\u5185\u5BB9\uFF09")}function I({variant:t="default",size:e="md",busy:n=!1,className:r,children:a,...i}){return G.default.createElement("button",{type:"button",...i,className:bt("nf-btn",t!=="default"&&`nf-btn-${t}`,e==="sm"&&"nf-btn-sm",r),disabled:i.disabled||n},n?G.default.createElement(Ot,{size:12}):null,a)}function Ot({size:t=14}){return G.default.createElement("span",{className:"nf-spinner",style:{width:t,height:t},"aria-hidden":!0})}function rn({tone:t="default",children:e,title:n}){return G.default.createElement("span",{className:bt("nf-badge",`nf-badge-${t}`),title:n},e)}function kt({status:t}){return G.default.createElement("span",{className:bt("nf-dot",`is-${t||"idle"}`),"aria-hidden":!0})}function an({value:t=0,total:e=0,tone:n="ink"}){let r=e>0?Math.max(0,Math.min(100,Math.round(t/e*100))):0;return G.default.createElement("span",{className:bt("nf-progress",`nf-progress-${n}`),role:"progressbar","aria-valuenow":t,"aria-valuemin":0,"aria-valuemax":e||0},G.default.createElement("i",{style:{width:`${r}%`}}))}function sn({label:t,hint:e,children:n,className:r}){return G.default.createElement("div",{className:bt("nf-field nf-flex nf-flex-col nf-gap-[7px]",r)},G.default.createElement("span",{className:"nf-label"},t,e?G.default.createElement("em",null,e):null),n)}function Ai({checked:t,onChange:e,label:n,hint:r}){return G.default.createElement("button",{type:"button",role:"switch","aria-checked":!!t,className:bt("nf-switch-row",t&&"is-on"),onClick:()=>e(!t)},G.default.createElement("span",{className:"nf-switch"},G.default.createElement("i",null)),G.default.createElement("span",{className:"nf-switch-text"},G.default.createElement("b",null,n),r?G.default.createElement("small",null,r):null))}function Ge({title:t,body:e,children:n}){return G.default.createElement("div",{className:"nf-empty nf-max-w-[520px] nf-m-[8vh_auto_0] nf-text-center nf-px-[24px]"},G.default.createElement("div",{className:"nf-empty-mark nf-w-[58px] nf-h-[58px] nf-m-[0_auto_22px] nf-flex nf-items-center nf-justify-center","aria-hidden":!0},"\u58A8"),G.default.createElement("h2",null,t),e?G.default.createElement("p",null,e):null,n)}function Ni({toast:t,onDismiss:e}){return G.default.useEffect(()=>{if(!t)return;let n=setTimeout(e,t.kind==="error"?6e3:3200);return()=>clearTimeout(n)},[t,e]),t?G.default.createElement("div",{className:bt("nf-toast",`nf-toast-${t.kind||"info"}`),role:"status"},G.default.createElement("span",{className:"nf-toast-text nf-flex-1 nf-min-w-0"},t.message),G.default.createElement("button",{type:"button",className:"nf-toast-close",onClick:e,"aria-label":"\u5173\u95ED"},"\xD7")):null}var Ze=(t,...e)=>G.default.createElement("svg",{width:16,height:16,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:1.4,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":!0,...t},...e),me={back:t=>Ze(t,G.default.createElement("path",{d:"M9.8 3.5 5.2 8l4.6 4.5"})),plus:t=>Ze(t,G.default.createElement("path",{d:"M8 3v10M3 8h10"})),play:t=>Ze(t,G.default.createElement("path",{d:"M5 3.4v9.2L12.4 8 5 3.4Z"})),refresh:t=>Ze(t,G.default.createElement("path",{d:"M13 8a5 5 0 1 1-1.6-3.7M13 2.6V5h-2.4"})),download:t=>Ze(t,G.default.createElement("path",{d:"M8 2.5v7.2M5 7l3 3 3-3M3 13h10"})),trash:t=>Ze(t,G.default.createElement("path",{d:"M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.2h5.8l.6-8.2"})),close:t=>Ze(t,G.default.createElement("path",{d:"M4 4l8 8M12 4l-8 8"})),check:t=>Ze(t,G.default.createElement("path",{d:"M3.5 8.4 6.6 11.5 12.5 4.8"})),chevron:t=>Ze(t,G.default.createElement("path",{d:"M6 3.5 10.5 8 6 12.5"})),book:t=>Ze(t,G.default.createElement("path",{d:"M3 3.2h4.2A2.8 2.8 0 0 1 10 6v6a2.2 2.2 0 0 0-2.2-2.2H3V3.2Zm10 0H8.8A2.8 2.8 0 0 0 6 6v6a2.2 2.2 0 0 1 2.2-2.2H13V3.2Z"})),pen:t=>Ze(t,G.default.createElement("path",{d:"M3 13h10M4.4 10.2 11.6 3a1.3 1.3 0 0 1 1.8 0l.4.4a1.3 1.3 0 0 1 0 1.8l-7.2 7.2-2.6.6.4-2.8Z"})),stop:t=>Ze(t,G.default.createElement("rect",{x:4,y:4,width:8,height:8,rx:1.5}))};function zl(t){let e=t?.params??{},n=t?.stats??{},r=t?.stages?.draft,a=Number(n.drafted);Number.isFinite(a)||(a=r?.items?Object.values(r.items).filter(s=>s==="done").length:0);let i=Number(n.chapters)||Number(e.chapters)||0;return{id:t?.id??"",title:t?.title||e.title||"\u672A\u547D\u540D",genre:e.genre||"\u901A\u7528",premise:gr(e.launchPrompt).seed||e.premise||"",chapters:i,drafted:a,words:Number(n.words)||0,updatedAt:t?.updatedAt,activeRunId:t?.activeRunId??null,pendingReview:t?.pendingReview??null,raw:t}}function Cl({project:t,onOpen:e,onContinue:n,onDelete:r,confirming:a,onConfirm:i,onCancelConfirm:s,deleting:l,busy:c}){let d=t.drafted>=t.chapters&&t.chapters>0,u=t.drafted>0||!!t.activeRunId;return M.default.createElement("article",{className:"nf-card nf-relative nf-flex nf-flex-col nf-min-h-[196px] nf-p-[18px_18px_14px]","data-project":t.id},M.default.createElement("div",{className:"nf-card-top nf-flex nf-items-center nf-gap-[8px] nf-mb-[10px]"},M.default.createElement(rn,{tone:"accent"},t.genre),t.activeRunId?M.default.createElement(rn,{tone:"muted"},"\u8FD0\u884C\u4E2D"):null,t.pendingReview?M.default.createElement(rn,{tone:"warn"},"\u5F85\u786E\u8BA4"):null,M.default.createElement("time",{dateTime:t.updatedAt},_i(t.updatedAt))),M.default.createElement("h3",{className:"nf-card-title"},t.title),M.default.createElement("p",{className:"nf-premise"},t.premise||"\uFF08\u8FD8\u6CA1\u6709\u6545\u4E8B\u6838\u5FC3\uFF09"),M.default.createElement("div",{className:"nf-card-progress nf-mt-[14px]"},M.default.createElement("div",{className:"nf-card-nums nf-flex nf-justify-between nf-mb-[6px]"},M.default.createElement("span",null,`\u5DF2\u5199 ${t.drafted}/${t.chapters||"\u2014"} \u7AE0`),M.default.createElement("span",null,qn(t.words))),M.default.createElement(an,{value:t.drafted,total:t.chapters||0})),a?M.default.createElement("div",{className:"nf-card-actions nf-flex nf-items-center nf-gap-[4px] nf-mt-[10px] nf-pt-[10px]"},M.default.createElement("span",{className:"nf-muted"},"\u5220\u9664\u540E\u653E\u8FDB\u56DE\u6536\u7AD9\uFF0C\u786E\u5B9A\uFF1F"),M.default.createElement("span",{className:"nf-grow"}),M.default.createElement(I,{size:"sm",variant:"quiet",onClick:s,disabled:l},"\u53D6\u6D88"),M.default.createElement(I,{size:"sm",variant:"danger",onClick:i,busy:l},"\u5220\u9664")):M.default.createElement("div",{className:"nf-card-actions nf-flex nf-items-center nf-gap-[4px] nf-mt-[10px] nf-pt-[10px]"},M.default.createElement(I,{size:"sm",variant:"primary",onClick:e,title:"\u6253\u5F00\u5DE5\u4F5C\u53F0"},"\u6253\u5F00"),u&&!d&&!t.activeRunId?M.default.createElement(I,{size:"sm",variant:"quiet",onClick:n,busy:c,title:"\u4E0D\u6253\u5F00\u5DE5\u4F5C\u53F0\uFF0C\u76F4\u63A5\u4ECE\u4E0B\u4E00\u6B65\u63A5\u7740\u70BC"},"\u63A5\u7740\u70BC"):null,M.default.createElement("span",{className:"nf-grow"}),M.default.createElement(I,{size:"sm",variant:"quiet",onClick:r,title:"\u5220\u9664\u8FD9\u672C\u4E66","aria-label":`\u5220\u9664\u300A${t.title}\u300B`},M.default.createElement(me.trash,{width:14,height:14}),"\u5220\u9664")))}function Ri({projects:t,loading:e,error:n,onCreate:r,onOpen:a,onContinue:i,onDelete:s,onRetry:l,busyId:c}){let[d,u]=M.default.useState(null),[m,w]=M.default.useState(!1),h=async v=>{w(!0);try{await s(v),u(null)}finally{w(!1)}};return e?M.default.createElement("div",{className:"nf-loading"},M.default.createElement("span",{className:"nf-spinner"}),"\u6B63\u5728\u7FFB\u5F00\u4E66\u67B6\u2026"):M.default.createElement("div",{className:"nf-scroll"},M.default.createElement("div",{className:"nf-shelf nf-max-w-[1020px] nf-mx-auto nf-my-0 nf-pt-[44px] nf-px-[32px] nf-pb-[96px] [@media(max-width:860px)]:nf-p-[28px_18px_80px]"},M.default.createElement("div",{className:"nf-shelf-head nf-flex nf-items-end nf-gap-[18px] nf-mb-[30px]"},M.default.createElement("div",null,M.default.createElement("h1",null,"\u4E66\u67B6"),M.default.createElement("p",null,"\u6BCF\u4E00\u672C\u90FD\u505C\u5728\u4F60\u4E0A\u6B21\u79BB\u5F00\u7684\u5730\u65B9\u3002")),M.default.createElement("div",{className:"nf-grow"}),M.default.createElement(I,{variant:"primary",onClick:r},M.default.createElement(me.plus,{width:14,height:14}),"\u65B0\u5EFA\u957F\u7BC7")),M.default.createElement("div",{className:"nf-hairline"}),n?M.default.createElement("div",{className:"nf-error"},`\u4E66\u67B6\u6CA1\u6253\u5F00\uFF1A${n.message||n}`,M.default.createElement("div",{style:{marginTop:8}},M.default.createElement(I,{size:"sm",onClick:l},"\u91CD\u8BD5"))):null,t.length===0&&!n?M.default.createElement(Ge,{title:"\u8FD8\u6CA1\u6709\u4E66\u3002",body:"\u7ED9\u6211\u4E00\u53E5\u8BDD\uFF0C\u5C31\u80FD\u5F00\u7089\u3002\u8BBE\u5B9A\u3001\u4EBA\u7269\u3001\u5927\u7EB2\u3001\u7EC6\u7EB2\u3001\u6B63\u6587\u3001\u5BA1\u6821\uFF0C\u58A8\u7089\u4E00\u7AE0\u4E00\u7AE0\u5730\u70BC\u3002"},M.default.createElement("div",{className:"nf-sample"},M.default.createElement("b",null,"\u4E00\u53E5\u793A\u4F8B"),"\u4E00\u4E2A\u5728\u6BA1\u4EEA\u9986\u503C\u591C\u73ED\u7684\u5E74\u8F7B\u4EBA\uFF0C\u53D1\u73B0\u6B7B\u8005\u4F1A\u5728\u5934\u4E03\u90A3\u665A\u56DE\u6765\uFF0C\u800C\u5176\u4E2D\u4E00\u4E2A\u6B7B\u8005\u662F\u4ED6\u5931\u8E2A\u591A\u5E74\u7684\u7236\u4EB2\u3002"),M.default.createElement(I,{variant:"primary",onClick:r},"\u7528\u4E00\u53E5\u8BDD\u5F00\u59CB")):M.default.createElement("div",{className:"nf-grid nf-grid-cols-2 nf-gap-[16px] [@media(max-width:860px)]:nf-grid-cols-1"},t.map(v=>{let y=zl(v);return M.default.createElement(Cl,{key:y.id,project:y,onOpen:()=>a(y),onContinue:()=>i(y),onDelete:()=>u(y.id),onConfirm:()=>h(y),onCancelConfirm:()=>u(null),confirming:d===y.id,deleting:m,busy:c===y.id})}))))}function Ci({onOpen:t,onNew:e,notify:n}){let{projects:r,loading:a,error:i,busyId:s,onContinue:l,onDelete:c,retry:d}=La(t,n);return zi.default.createElement(Ri,{projects:r,loading:a,error:i,busyId:s,onCreate:e,onOpen:u=>t(u.id),onContinue:l,onDelete:c,onRetry:d})}var ve=_e(require("react"),1);var $i="dsh-novel-forge.promptTemplates.v1",$l=[{id:"builtin:webnovel",name:"\u7F51\u6587\u5F00\u4E66",text:`{{\u6545\u4E8B\u79CD\u5B50\uFF1A\u4E3B\u89D2\u7684\u5904\u5883\u3001\u76EE\u6807\u3001\u963B\u788D\u4E0E\u5F00\u7BC7\u53D8\u5316}}

## \u521B\u4F5C\u504F\u597D
- \u5B9A\u4F4D\uFF1A\u660E\u786E\u7C7B\u578B\u3001\u5E73\u53F0\u3001\u8BFB\u8005\u753B\u50CF\u4E0E\u4ED8\u8D39/\u514D\u8D39\u6A21\u5F0F\uFF1B\u672A\u6307\u5B9A\u65F6\u7ED3\u5408\u6545\u4E8B\u7ED9\u5EFA\u8BAE\uFF0C\u4E0D\u5192\u5145\u4F5C\u8005\u5DF2\u5B9A\u3002
- \u5356\u70B9\uFF1A\u4E00\u53E5\u8BDD\u8BF4\u6E05\u4E3B\u89D2\u4EBA\u8BBE\u3001\u6838\u5FC3\u51B2\u7A81\u3001\u6301\u7EED\u5151\u73B0\u7684\u723D\u70B9\u4E0E\u8FFD\u66F4\u7406\u7531\u3002
- \u80FD\u529B\uFF1A\u91D1\u624B\u6307\u6216\u73B0\u5B9E\u80FD\u529B\u5199\u6E05\u89C4\u5219\u3001\u8FB9\u754C\u3001\u4EE3\u4EF7\u548C\u6210\u957F\u8DEF\u5F84\uFF0C\u4E0D\u4E34\u65F6\u6DFB\u80FD\u529B\u89E3\u56F4\u3002
- \u8282\u594F\uFF1A\u786E\u5B9A\u5C0F\u9AD8\u6F6E\u95F4\u9694\u3001\u60C5\u7EEA\u66F2\u7EBF\u4E0E\u6BCF\u5377\u9AD8\u6F6E\uFF1B\u611F\u60C5\u7EBF\u6BD4\u4F8B\u3001\u53D9\u8FF0\u89C6\u89D2\u548C\u98CE\u683C\u6309\u6545\u4E8B\u8C03\u6574\u3002
- \u4F53\u91CF\uFF1A\u89C4\u5212\u65E5\u66F4\u76EE\u6807\u3001\u603B\u7AE0\u6570/\u5B57\u6570\u548C\u5206\u5377\uFF1B\u5177\u4F53\u7BC7\u5E45\u4EE5\u8FD0\u884C\u8BBE\u7F6E\u4E3A\u51C6\u3002
- \u8FB9\u754C\uFF1A\u6309\u4F5C\u8005\u63D0\u4F9B\u7684\u5E73\u53F0\u89C4\u8303\u4E0E\u5185\u5BB9\u7EA2\u7EBF\u68C0\u67E5\uFF0C\u672A\u63D0\u4F9B\u65F6\u4E0D\u7F16\u9020\u5BA1\u6838\u89C4\u5219\u3002

## \u89C4\u5212\u4E0E\u8BB0\u5FC6
- \u987A\u5E8F\uFF1A\u7ACB\u9879\u5B9A\u4F4D\u2192\u4E16\u754C\u89C2/\u529B\u91CF\u4F53\u7CFB/\u5730\u56FE\u52BF\u529B\u2192\u4EBA\u7269\u5361\u2192\u603B\u7EB2/\u5206\u5377\u2192\u7AE0\u7EB2\u2192\u6B63\u6587\u2192\u4E00\u81F4\u6027\u4E0E\u8282\u594F\u68C0\u67E5\u2192\u4FEE\u8BA2\u5F52\u6863\u3002
- \u4EBA\u7269\u5361\u5199\u6E05\u52A8\u673A\u3001\u6B32\u671B\u4E0E\u6050\u60E7\u3001\u6027\u683C\u5E95\u7EBF\u3001\u5173\u7CFB\u3001\u8BF4\u8BDD\u65B9\u5F0F\u548C\u6210\u957F\u5F27\uFF1B\u53CD\u6D3E\u4E0E\u5173\u952E\u914D\u89D2\u6709\u72EC\u7ACB\u76EE\u6807\u3002
- \u7AE0\u7EB2\u5199\u660E\u76EE\u6807\u3001\u4E8B\u4EF6\u3001\u51B2\u7A81\u3001\u8F6C\u6298\u3001\u723D\u70B9\u3001\u60C5\u7EEA\u53D8\u5316\u3001\u4F0F\u7B14\u548C\u7AE0\u672B\u94A9\u5B50\u3002\u4EBA\u7269\u5361\u4E0E\u7AE0\u7EB2\u7ED3\u6784\u5316\uFF0C\u6CBF\u7528\u5404\u9636\u6BB5\u8F93\u51FA\u683C\u5F0F\u3002
- \u7EF4\u62A4\u8BBE\u5B9A\u7248\u672C\u3001\u4EBA\u7269\u5173\u7CFB\u3001\u7AE0\u8282\u6458\u8981\u4E0E\u4E8B\u4EF6\u65F6\u95F4\u7EBF\u3001\u672A\u56DE\u6536\u4F0F\u7B14\u3001\u6218\u529B/\u5883\u754C/\u8D44\u6E90\u3001\u60C5\u7EEA\u66F2\u7EBF\u3001\u5199\u4F5C\u8FDB\u5EA6\u548C\u5206\u5377\u8BA1\u5212\u3002
- \u603B\u7EB2\u3001\u5173\u952E\u4EBA\u7269\u5165\u573A\u548C\u91CD\u5927\u8F6C\u6298\u7684\u53D6\u820D\uFF0C\u6807\u51FA\u9700\u4F5C\u8005\u786E\u8BA4\u4E4B\u5904\uFF0C\u4EA4\u73B0\u6709\u5BA1\u7A3F\u6D41\u7A0B\uFF1B\u672A\u786E\u8BA4\u4E0D\u58F0\u79F0\u5DF2\u5B9A\u3002
- \u5206\u522B\u4ECE\u8BBE\u5B9A\u3001\u4EBA\u7269\u3001\u5927\u7EB2\u3001\u5199\u624B\u3001\u8FDE\u7EED\u6027\u3001\u8282\u594F\u4E0E\u98CE\u683C\u89D2\u5EA6\u81EA\u67E5\uFF0C\u5728\u5BF9\u5E94\u4EA7\u7269\u8BB0\u5F55\uFF0C\u4E0D\u5939\u8FDB\u6B63\u6587\u3002

## \u6301\u7EED\u6587\u98CE
- \u767D\u8BDD\u3001\u5177\u4F53\u3001\u5F3A\u4EE3\u5165\uFF1B\u7528\u52A8\u4F5C\u548C\u5BF9\u8BDD\u63A8\u8FDB\uFF0C\u907F\u514D\u5957\u8BDD\u3001\u590D\u8FF0\u524D\u60C5\u548C\u704C\u6C34\u3002
- \u5148\u6709\u7AE0\u7EB2\u518D\u5199\u6B63\u6587\uFF0C\u5206\u522B\u8FDB\u5165\u5BF9\u5E94\u4EA7\u7269\uFF1B\u6B63\u6587\u4E0D\u5939\u521B\u4F5C\u8BF4\u660E\u3002\u6BCF\u7AE0\u81F3\u5C11\u63A8\u8FDB\u4E8B\u4EF6\u3001\u5173\u7CFB\u3001\u4FE1\u606F\u6216\u8D44\u6E90\u4E4B\u4E00\u3002
- \u723D\u70B9\u8981\u6709\u94FA\u57AB\u3001\u6709\u4EE3\u4EF7\u3001\u6709\u5151\u73B0\uFF1B\u6309\u5DF2\u5B9A\u95F4\u9694\u5B89\u6392\u5C0F\u9AD8\u6F6E\uFF0C\u5377\u5185\u6709\u60C5\u7EEA\u8D77\u4F0F\uFF0C\u4E0D\u673A\u68B0\u6253\u8138\u3002
- \u6BCF\u7AE0\u672B\u7559\u4E0B\u60AC\u5FF5\u3001\u5371\u673A\u3001\u53CD\u8F6C\u6216\u65B0\u671F\u5F85\uFF0C\u56DE\u6536\u65E7\u627F\u8BFA\u518D\u5F00\u65B0\u95EE\u9898\u3002
- \u5199\u524D\u6838\u5BF9\u8BBE\u5B9A\u3001\u4EBA\u7269\u5173\u7CFB\u3001\u6458\u8981\u3001\u65F6\u95F4\u7EBF\u3001\u4F0F\u7B14\u548C\u6218\u529B\u8D44\u6E90\uFF1B\u4E0DOOC\uFF0C\u4E0D\u64C5\u6539\u89C4\u5219\u3001\u4E0D\u590D\u6D3B\u5DF2\u6B7B\u4EBA\u7269\u3002
- \u5199\u540E\u68C0\u67E5\u4E00\u81F4\u6027\u3001\u723D\u70B9\u3001\u8282\u594F\u3001\u94A9\u5B50\u3001\u524D\u540E\u8854\u63A5\u4E0E\u4F5C\u8005\u7ED9\u5B9A\u7EA2\u7EBF\uFF1B\u4E0D\u8FBE\u6807\u5148\u4FEE\u8BA2\uFF0C\u518D\u628A\u65B0\u589E\u4E8B\u5B9E\u3001\u6458\u8981\u4E0E\u4F0F\u7B14\u66F4\u65B0\u5230\u957F\u671F\u8BB0\u5FC6\u3002`},{id:"builtin:mystery",name:"\u60AC\u7591\u5F00\u4E66",text:`\u505C\u4E1A\u5341\u5E74\u7684\u7167\u76F8\u9986\u91CC\uFF0C\u4E00\u5377\u65B0\u6D17\u7684\u5E95\u7247\u62CD\u5230\u4E86\u6628\u665A\u5931\u8E2A\u7684\u4EBA\u3002

## \u521B\u4F5C\u504F\u597D
- \u7C7B\u578B\uFF1A\u60AC\u7591
- \u8BA9\u6BCF\u6761\u7EBF\u7D22\u6539\u53D8\u4E00\u4E2A\u5ACC\u7591\u4EBA\u7684\u5904\u5883\u3002

## \u6301\u7EED\u6587\u98CE
- \u7528\u5177\u4F53\u7269\u4EF6\u5199\u7D27\u5F20\u611F\u3002`},{id:"builtin:urban",name:"\u90FD\u5E02\u8FDE\u8F7D",text:`\u88AB\u88C1\u7684\u4F1A\u8BA1\u63A5\u624B\u7236\u4EB2\u7684\u5C0F\u5E97\uFF0C\u53D1\u73B0\u8D26\u672C\u4E0A\u6BCF\u7B14\u8D4A\u8D26\u90FD\u5BF9\u5E94\u4E00\u4EF6\u65E0\u6CD5\u5F52\u8FD8\u7684\u4E1C\u897F\u3002

## \u521B\u4F5C\u504F\u597D
- \u7C7B\u578B\uFF1A\u90FD\u5E02
- \u6BCF\u6B21\u89E3\u51B3\u773C\u524D\u7684\u6B20\u8D26\uFF0C\u90FD\u5E26\u51FA\u4E00\u7B14\u66F4\u96BE\u8FD8\u7684\u8D26\u3002

## \u6301\u7EED\u6587\u98CE
- \u5BF9\u8BDD\u53E3\u8BED\u5316\uFF0C\u5C11\u7528\u65C1\u767D\u89E3\u91CA\u3002`},{id:"builtin:literary",name:"\u6587\u5B66\u5411\u77ED\u7BC7",text:`\u7956\u6BCD\u642C\u79BB\u4F4F\u4E86\u56DB\u5341\u5E74\u7684\u9662\u5B50\u65F6\uFF0C\u575A\u6301\u628A\u90A3\u6247\u4ECE\u6765\u6CA1\u6253\u5F00\u7684\u7A97\u4E5F\u5E26\u8D70\u3002

## \u521B\u4F5C\u504F\u597D
- \u7528\u642C\u5BB6\u5F53\u5929\u7684\u7EC6\u8282\u4EA4\u4EE3\u4E24\u4EE3\u4EBA\u7684\u5173\u7CFB\u3002

## \u6301\u7EED\u6587\u98CE
- \u7559\u767D\uFF0C\u628A\u60C5\u7EEA\u653E\u5728\u52A8\u4F5C\u548C\u7269\u4EF6\u4E0A\u3002`}],It=t=>typeof t=="string"&&t.startsWith("builtin:");function Fr(t,e){let n=typeof t=="string"?t.trim():"";if(n.length<1||n.length>40)throw new Error("\u6A21\u677F\u540D\u79F0\u987B\u4E3A 1\u201340 \u5B57");if(typeof e!="string"||!e.trim()||e.length>2e3)throw new Error("\u6A21\u677F\u6B63\u6587\u987B\u4E3A 1\u20132000 \u5B57");return{name:n,text:e}}function Pl(t){let e=()=>t??globalThis.localStorage;function n(){try{let i=JSON.parse(e().getItem($i)??'{"templates":[]}');if(!Array.isArray(i?.templates)||i.templates.length>50)throw new Error("\u6A21\u677F\u5217\u8868\u65E0\u6548");let s=new Set;for(let l of i.templates){if(typeof l?.id!="string"||!l.id.startsWith("user:")||s.has(l.id))throw new Error("\u6A21\u677F ID \u65E0\u6548");Fr(l.name,l.text),s.add(l.id)}return i.templates}catch(i){throw new Error("\u6A21\u677F\u5E93\u65E0\u6CD5\u8BFB\u5199\uFF0C\u5F53\u524D\u6B63\u6587\u4ECD\u53EF\u4F7F\u7528",{cause:i})}}function r(i){try{e().setItem($i,JSON.stringify({templates:i}))}catch(s){throw new Error("\u6A21\u677F\u5E93\u65E0\u6CD5\u8BFB\u5199\uFF0C\u5F53\u524D\u6B63\u6587\u4ECD\u53EF\u4F7F\u7528",{cause:s})}}function a(i,s){if(It(s))throw new Error("\u5185\u7F6E\u6A21\u677F\u53EA\u8BFB");let l=i.findIndex(c=>c.id===s);if(l===-1)throw new Error("\u627E\u4E0D\u5230\u8BE5\u6A21\u677F");return l}return{listTemplates:()=>[...$l.map(i=>({...i})),...n()],saveTemplate(i,s){let l=n();if(l.length>=50)throw new Error("\u6700\u591A\u4FDD\u5B58 50 \u4E2A\u7528\u6237\u6A21\u677F");let c={id:`user:${globalThis.crypto.randomUUID()}`,...Fr(i,s)};return r([...l,c]),c},updateTemplate(i,s,l){let c=n(),d=a(c,i),u={id:i,...Fr(s,l)};return c[d]=u,r(c),u},deleteTemplate(i){let s=n();s.splice(a(s,i),1),r(s)}}}var{listTemplates:Pi,saveTemplate:Oi,updateTemplate:Li,deleteTemplate:Ii}=Pl();var Ur=_e(require("react"),1);function Di(t){let[e,n]=Ur.default.useState(null);return Ur.default.useEffect(()=>{let r=!0,a=setTimeout(()=>{ka(t).then(i=>{if(!i||![i.calls,i.estTokensIn,i.estTokensOut].every(Number.isFinite))throw new Error("\u670D\u52A1\u7AEF\u672A\u8FD4\u56DE\u6709\u6548\u4F30\u7B97");r&&n({params:t,value:i})}).catch(()=>{r&&n({params:t,error:!0})})},300);return()=>{r=!1,clearTimeout(a)}},[t]),e?.params===t?e:null}var E=require("react/jsx-runtime"),En={chapters:100,wordsPerChapter:3e3,chaptersPerVolume:30,contextBudget:12e3,pov:"\u7B2C\u4E09\u4EBA\u79F0\u9650\u77E5",protagonistGender:"auto",reviewGate:!0},Ol=`\u90AE\u5DEE\u5931\u8E2A\u4E86\uFF0C\u5979\u7684\u6700\u540E\u4E00\u5C01\u4FE1\u5374\u6BCF\u5929\u51C6\u65F6\u9001\u8FBE\u3002

## \u521B\u4F5C\u504F\u597D
- \u7C7B\u578B\uFF1A\u60AC\u7591

## \u6301\u7EED\u6587\u98CE
- \u77ED\u53E5\uFF0C\u5C11\u5F62\u5BB9\u8BCD`;function Ll(t){if(t<60)return`${t} \u5206\u949F`;let e=t/60;return e<10?`${e.toFixed(1).replace(/\.0$/,"")} \u5C0F\u65F6`:`${Math.round(e)} \u5C0F\u65F6`}function Wn({label:t,hint:e,value:n,onChange:r,min:a,max:i,presets:s,suffix:l,presetLabel:c}){return(0,E.jsx)(sn,{label:t,hint:e,children:(0,E.jsxs)("div",{className:"nf-actions nf-flex nf-items-center nf-gap-[10px] nf-mt-[8px] nf-create-wrap",children:[(0,E.jsx)("input",{className:"nf-input",type:"number",value:n,min:a,max:i,"aria-label":t,onChange:d=>r(Number(d.target.value)),style:{flex:"0 0 108px"}}),s.map(d=>(0,E.jsx)(I,{size:"sm",variant:"quiet","aria-pressed":n===d,onClick:()=>r(d),children:c?c(d):`${d}${l}`},d))]})})}function Il({launchPrompt:t,selectedId:e,undo:n,busy:r,onLoad:a,onUndo:i,onSelected:s}){let[l,c]=ve.default.useState([]),[d,u]=ve.default.useState(""),[m,w]=ve.default.useState(!1),[h,v]=ve.default.useState(""),y=()=>{try{return c(Pi()),u(""),!0}catch(T){return u(T.message),!1}};ve.default.useEffect(()=>{y()},[]);let S=l.find(T=>T.id===e)??null,z=h.trim()&&l.some(T=>T.id!==S?.id&&T.name===h.trim());function R(T){if(!T){s(""),w(!1);return}let N=l.find(P=>P.id===T);N&&(a(N),w(!1),u(""))}function C(){v(S?It(S.id)?`${S.name} \u526F\u672C`:S.name:""),w(!0)}function B(T){try{let N=T==="update"?Li(S.id,h,t):Oi(h,t);s(N.id),w(!1),u(""),y()}catch(N){u(N.message)}}function $(){if(!(!S||!window.confirm(`\u5220\u9664\u6A21\u677F\u300C${S.name}\u300D\uFF1F`)))try{Ii(S.id),s(""),w(!1),y()}catch(T){u(T.message)}}return(0,E.jsxs)("section",{className:"nf-template-bar","aria-label":"\u6A21\u677F",children:[(0,E.jsxs)("div",{className:"nf-template-row nf-flex nf-items-center nf-gap-[8px] nf-flex-wrap nf-min-w-0",children:[(0,E.jsx)("label",{className:"nf-label",htmlFor:"nf-template-select",children:"\u6A21\u677F"}),(0,E.jsxs)("select",{id:"nf-template-select",className:"nf-select nf-template-select","aria-label":"\u9009\u62E9\u6A21\u677F",value:e,disabled:r,onChange:T=>R(T.target.value),children:[(0,E.jsx)("option",{value:"",children:"\u5F53\u524D\u6B63\u6587\uFF08\u4E0D\u5957\u6A21\u677F\uFF09"}),(0,E.jsx)("optgroup",{label:"\u5185\u7F6E",children:l.filter(T=>It(T.id)).map(T=>(0,E.jsx)("option",{value:T.id,children:T.name},T.id))}),(0,E.jsx)("optgroup",{label:"\u6211\u7684",children:l.filter(T=>!It(T.id)).map(T=>(0,E.jsx)("option",{value:T.id,children:T.name},T.id))})]}),(0,E.jsx)(I,{size:"sm",onClick:C,disabled:r,children:"\u4FDD\u5B58\u6A21\u677F"}),n&&(0,E.jsxs)("div",{className:"nf-template-undo",role:"status",children:[(0,E.jsxs)("span",{children:["\u5DF2\u66FF\u6362\u4E3A\u300C",n.name,"\u300D"]}),(0,E.jsx)(I,{size:"sm",variant:"quiet",disabled:r,onClick:i,children:"\u64A4\u9500\u66FF\u6362"})]})]}),m&&(0,E.jsxs)("div",{className:"nf-template-row nf-flex nf-items-center nf-gap-[8px] nf-flex-wrap nf-min-w-0 nf-template-save",children:[(0,E.jsx)("input",{className:"nf-input","aria-label":"\u6A21\u677F\u540D\u79F0",placeholder:"\u6A21\u677F\u540D\u79F0",value:h,maxLength:40,disabled:r,onChange:T=>v(T.target.value),onKeyDown:T=>{T.key==="Enter"&&!T.nativeEvent.isComposing&&T.preventDefault()}}),S&&!It(S.id)?(0,E.jsxs)(E.Fragment,{children:[(0,E.jsx)(I,{size:"sm",disabled:r,onClick:()=>B("update"),children:"\u66F4\u65B0\u6A21\u677F"}),(0,E.jsx)(I,{size:"sm",variant:"quiet",disabled:r,onClick:()=>B("copy"),children:"\u53E6\u5B58\u526F\u672C"})]}):(0,E.jsx)(I,{size:"sm",disabled:r,onClick:()=>B("copy"),children:S?"\u53E6\u5B58\u526F\u672C":"\u4FDD\u5B58\u4E3A\u6A21\u677F"}),(0,E.jsx)(I,{size:"sm",variant:"quiet",disabled:r,onClick:()=>w(!1),children:"\u53D6\u6D88"})]}),z&&(0,E.jsx)("span",{role:"status",className:"nf-muted",children:"\u5DF2\u6709\u540C\u540D\u6A21\u677F\uFF0C\u4ECD\u53EF\u4FDD\u5B58\u3002"}),d&&(0,E.jsx)("div",{role:"alert",className:"nf-error",children:d}),S&&!It(S.id)&&(0,E.jsxs)("details",{className:"nf-template-manage",children:[(0,E.jsx)("summary",{children:"\u7BA1\u7406\u6A21\u677F"}),(0,E.jsx)(I,{size:"sm",variant:"quiet",disabled:r,onClick:$,children:"\u5220\u9664\u8FD9\u4E2A\u6A21\u677F"})]})]})}function Dl({params:t,reviewGate:e}){let n=Di(t),r=n?.value,a=n?.error?"\u4F30\u7B97\u6682\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u6216\u8C03\u6574\u53C2\u6570\u3002":"\u4F30\u7B97\u4E2D\u2026";return(0,E.jsxs)("aside",{className:"nf-estimate nf-estimate-inline",children:[(0,E.jsx)("h3",{children:"\u8FD9\u672C\u5927\u6982\u8981"}),(0,E.jsxs)("div",{className:"nf-est-row",children:[(0,E.jsx)("span",{children:"\u7BC7\u5E45"}),(0,E.jsxs)("b",{children:[t.chapters," \u7AE0 \xB7 ",at(t.wordsPerChapter*t.chapters)," \u5B57"]})]}),(0,E.jsxs)("div",{className:"nf-est-row",children:[(0,E.jsx)("span",{children:"\u6A21\u578B\u8C03\u7528"}),(0,E.jsx)("b",{children:r?`\u7EA6 ${at(r.calls)} \u6B21\u6A21\u578B\u8C03\u7528`:a})]}),(0,E.jsxs)("div",{className:"nf-est-row",children:[(0,E.jsx)("span",{children:"token \u91CF\u7EA7"}),(0,E.jsx)("b",{children:r?vt(r.estTokensIn+r.estTokensOut):a})]}),(0,E.jsxs)("div",{className:"nf-est-row",children:[(0,E.jsx)("span",{children:"\u9884\u8BA1\u8017\u65F6"}),(0,E.jsx)("b",{children:r?Ll(r.calls*2):a})]}),(0,E.jsxs)("p",{className:"nf-est-note",children:[r?.note||"\u8C03\u7528\u6570\u4E0E token \u7531\u670D\u52A1\u7AEF\u6309\u5F53\u524D\u53C2\u6570\u4F30\u7B97\uFF0C\u8017\u65F6\u6309\u6BCF\u6B21\u8C03\u7528\u7EA6 2 \u5206\u949F\u7C97\u4F30\u3002",e&&" \u5BA1\u7A3F\u95E8\u6253\u5F00\u540E\uFF0C\u4E2D\u9014\u505C\u4E0B\u7684\u65F6\u95F4\u4E0D\u7B97\u5728\u5185\u3002"]})]})}function Mi({onCreated:t,onCancel:e,notify:n}){let[r,a]=ve.default.useState(En),[i,s]=ve.default.useState(""),[l,c]=ve.default.useState(""),[d,u]=ve.default.useState(!1),[m,w]=ve.default.useState(""),[h,v]=ve.default.useState(null),[y,S]=ve.default.useState(!1),[z,R]=ve.default.useState(!1),[C,B]=ve.default.useState(null),[$,T]=ve.default.useState(null),[N,P]=ve.default.useState([]),ee=ve.default.useRef(null),F=ve.default.useMemo(()=>({chapters:r.chapters||En.chapters,wordsPerChapter:r.wordsPerChapter||En.wordsPerChapter,chaptersPerVolume:r.chaptersPerVolume||En.chaptersPerVolume,contextBudget:r.contextBudget||En.contextBudget,autoReview:!0}),[r.chapters,r.wordsPerChapter,r.chaptersPerVolume,r.contextBudget]),U=A=>X=>a(ye=>({...ye,[A]:X}));function Y(A){v({text:l,selectedId:m,name:A.name}),c(A.text),w(A.id),T(null),P([])}function re(){h&&(c(h.text),w(h.selectedId),v(null),T(null),P([]))}function K(A){c(A),T(null),P([])}async function se(){let A=l;T(null),P([]),R(!0);try{let X=Ln(await Na({task:"polish-launch",text:A}));if(!X){T("\u6DA6\u8272\u6CA1\u6709\u8FD4\u56DE\u5185\u5BB9\uFF0C\u5DF2\u4FDD\u7559\u539F\u6587");return}if(l!==A){T("\u6B63\u6587\u5728\u6DA6\u8272\u671F\u95F4\u88AB\u4FEE\u6539\uFF0C\u7ED3\u679C\u6CA1\u6709\u5E94\u7528");return}if(X.length>2e3){T(`\u6DA6\u8272\u7ED3\u679C ${X.length} \u5B57\u7B26\uFF0C\u8D85\u8FC7 ${2e3} \u5B57\u4E0A\u9650\uFF0C\u5DF2\u4FDD\u7559\u539F\u6587`);return}B({text:A}),c(X),n(`\u5DF2\u6DA6\u8272\uFF08${A.length} \u2192 ${X.length} \u5B57\u7B26\uFF09\uFF0C\u53EF\u64A4\u9500`,"ok")}catch(X){T(X.message||"\u6DA6\u8272\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5")}finally{R(!1)}}function oe(){C&&(c(C.text),B(null),T(null),P([]))}function Z(A){let{selectionStart:X,selectionEnd:ye}=A.currentTarget,q=A.clipboardData.getData("text").replace(/\r\n?/g,`
`);l.length-(ye-X)+q.length>2e3&&(A.preventDefault(),T("\u5F00\u4E66 prompt \u6700\u591A 2000 \u5B57\u7B26"))}async function J(A){if(A.preventDefault(),y)return;let X=Da(l);if(!X.ok){T(X.message),P([]),ee.current?.focus();return}S(!0),T(null),P([]);let ye=null;try{ye=await ur({title:i.trim()||void 0,recipeId:"novel",params:{title:i.trim(),launchPrompt:Ln(l),chapters:F.chapters,wordsPerChapter:F.wordsPerChapter,chaptersPerVolume:F.chaptersPerVolume,contextBudget:F.contextBudget,pov:r.pov,protagonistGender:r.protagonistGender,autoReview:!0,reviewGate:r.reviewGate,language:"zh"}}),await At(ye.id,{from:"premise",autoApprove:!r.reviewGate,window:10}),n(`\u300A${ye.title||"\u672A\u547D\u540D"}\u300B\u5DF2\u5F00\u7089\u3002`,"ok"),t(ye.id)}catch(q){if(ye)n(`\u9879\u76EE\u5DF2\u521B\u5EFA\uFF0C\u5F00\u7089\u5931\u8D25\uFF1A${q.message||String(q)}`,"error"),t(ye.id);else{let Be=q?.code==="LAUNCH_NOT_READY"?q?.detail?.readiness?.issues:null;Array.isArray(Be)&&Be.length?(P(Be),T(null),n(q.message||"\u5F00\u4E66\u4FE1\u606F\u8FD8\u4E0D\u591F","error")):(P([]),T(q.message||String(q)),n(q.message||"\u68C0\u67E5\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5","error")),S(!1)}}}let fe=F.chaptersPerVolume,ae=Math.max(fe,Math.ceil(r.chapters/40)),L=Math.max(1,Math.ceil(r.chapters/ae)),pe=`\u5F53\u524D\u7EA6 ${L} \u5377${ae>fe?"\uFF08\u5DF2\u6309 40 \u5377\u4E0A\u9650\u81EA\u52A8\u52A0\u539A\uFF09":""}`;return(0,E.jsx)("div",{className:"nf-scroll",children:(0,E.jsxs)("form",{className:"nf-create",onSubmit:J,"aria-busy":y,children:[(0,E.jsxs)("div",{className:"nf-create-head nf-mb-[24px]",children:[(0,E.jsx)("h1",{children:"\u65B0\u5EFA\u957F\u7BC7"}),(0,E.jsx)("p",{children:"\u5199\u6E05\u4EBA\u7269\u3001\u5904\u5883\u548C\u5F00\u7BC7\u7684\u53D8\u5316\u3002\u6A21\u677F\u53EA\u662F\u8D77\u70B9\uFF0C\u4E0D\u662F\u5F00\u4E66\u95E8\u69DB\u3002"})]}),(0,E.jsxs)("fieldset",{className:"nf-create-fields",disabled:y,children:[(0,E.jsx)(Il,{launchPrompt:l,selectedId:m,undo:h,busy:y||z,onLoad:Y,onUndo:re,onSelected:w}),(0,E.jsxs)(sn,{label:"\u5F00\u4E66\u6B63\u6587",hint:`${l.length} / ${2e3}`,children:[(0,E.jsx)("div",{className:"nf-actions nf-flex nf-items-center nf-gap-[8px]",children:(0,E.jsxs)(I,{size:"sm","aria-label":"\u4E00\u952E\u6DA6\u8272\u63D0\u793A\u8BCD",busy:z,disabled:y||z||!l.trim(),onClick:se,children:[ve.default.createElement(me.pen,{width:13,height:13}),z?"\u6B63\u5728\u6DA6\u8272\u2026":"\u6DA6\u8272\u63D0\u793A\u8BCD"]})}),(0,E.jsx)("textarea",{ref:ee,className:"nf-textarea nf-textarea-launch","aria-label":"\u5F00\u4E66 prompt","aria-describedby":$||N.length?"nf-launch-error":void 0,value:l,placeholder:Ol,maxLength:2e3,autoFocus:!0,onPaste:Z,disabled:y||z,onChange:A=>K(A.target.value)}),C&&(0,E.jsxs)("div",{className:"nf-flex nf-items-center nf-gap-[8px] nf-muted",role:"status",children:[(0,E.jsx)("span",{children:"\u5DF2\u6DA6\u8272\uFF0C\u53EF\u64A4\u9500"}),(0,E.jsx)(I,{size:"sm",variant:"quiet","aria-label":"\u64A4\u9500\u6DA6\u8272",disabled:y||z,onClick:oe,children:"\u64A4\u9500\u6DA6\u8272"})]})]}),$&&(0,E.jsx)("div",{id:"nf-launch-error",role:"alert",className:"nf-error",children:$}),N.length>0&&(0,E.jsxs)("div",{id:"nf-launch-error",role:"alert",className:"nf-launch-issues",children:[(0,E.jsx)("b",{children:"\u8FD8\u5DEE\u8FD9\u4E9B\u4FE1\u606F"}),(0,E.jsx)("ul",{children:N.map((A,X)=>(0,E.jsxs)("li",{children:[(0,E.jsx)("span",{children:A.message}),(0,E.jsxs)("em",{children:["\u600E\u4E48\u6539\uFF1A",A.suggestion]})]},`${A.rule}-${X}`))}),(0,E.jsx)("p",{children:"\u6309\u5EFA\u8BAE\u6539\u6B63\u6587\u540E\u518D\u68C0\u67E5\uFF1B\u539F\u6587\u4E0D\u4F1A\u88AB\u81EA\u52A8\u8986\u76D6\u3002"})]}),(0,E.jsxs)("details",{className:"nf-run-settings",open:d,onToggle:A=>u(A.currentTarget.open),children:[(0,E.jsxs)("summary",{children:["\u8FD0\u884C\u8BBE\u7F6E",(0,E.jsxs)("span",{className:"nf-summary-meta",children:[r.chapters," \u7AE0 \xB7 ",r.wordsPerChapter," \u5B57/\u7AE0 \xB7 \u5BA1\u7A3F\u95E8",r.reviewGate?"\u5F00":"\u5173"]})]}),(0,E.jsxs)("div",{className:"nf-form nf-flex nf-flex-col nf-gap-[20px]",children:[(0,E.jsx)(sn,{label:"\u4E66\u540D",hint:"\u53EF\u7A7A\uFF0C\u5F00\u4E66\u540E\u4ECD\u53EF\u6539",children:(0,E.jsx)("input",{className:"nf-input","aria-label":"\u4E66\u540D",value:i,maxLength:80,disabled:y,onChange:A=>s(A.target.value)})}),(0,E.jsxs)("div",{className:"nf-row nf-grid nf-grid-cols-2 nf-gap-[14px] [@media(max-width:560px)]:nf-grid-cols-1",children:[(0,E.jsx)(Wn,{label:"\u7AE0\u6570",hint:`6\u20133000 \u7AE0 \xB7 ${pe}`,value:r.chapters,onChange:U("chapters"),min:6,max:3e3,presets:[24,100,300,600,1e3],presetLabel:A=>A===24?"24 \u7AE0 \xB7 \u77ED\u7BC7\u8BD5\u6C34":`${A} \u7AE0`}),(0,E.jsx)(Wn,{label:"\u6BCF\u7AE0\u5B57\u6570",hint:"800\u20138000 \u5B57",value:r.wordsPerChapter,onChange:U("wordsPerChapter"),min:800,max:8e3,presets:[2e3,3e3,4500,6e3],suffix:" \u5B57"})]}),r.chapters>60&&(0,E.jsx)(Wn,{label:"\u6BCF\u5377\u7AE0\u6570",hint:`10\u201360 \u7AE0 \xB7 ${pe}`,value:r.chaptersPerVolume,onChange:U("chaptersPerVolume"),min:10,max:60,presets:[20,30,40,50],suffix:" \u7AE0"}),(0,E.jsx)(Wn,{label:"\u4E0A\u4E0B\u6587\u9884\u7B97",hint:"4000\u201330000 \u5B57 \xB7 \u6BCF\u7AE0\u6750\u6599\u5305\u4E0A\u9650\uFF0C\u4F1A\u5F71\u54CD token \u4F30\u7B97",value:r.contextBudget,onChange:U("contextBudget"),min:4e3,max:3e4,presets:[4e3,12e3,3e4],suffix:" \u5B57"}),(0,E.jsxs)("div",{className:"nf-row nf-grid nf-grid-cols-2 nf-gap-[14px] [@media(max-width:560px)]:nf-grid-cols-1",children:[(0,E.jsx)(sn,{label:"\u89C6\u89D2",children:(0,E.jsx)("select",{className:"nf-select","aria-label":"\u89C6\u89D2",value:r.pov,disabled:y,onChange:A=>U("pov")(A.target.value),children:Ca.map(A=>(0,E.jsx)("option",{children:A},A))})}),(0,E.jsx)(sn,{label:"\u4E3B\u89D2\u6027\u522B",children:(0,E.jsxs)("select",{className:"nf-select","aria-label":"\u4E3B\u89D2\u6027\u522B",value:r.protagonistGender,disabled:y,onChange:A=>U("protagonistGender")(A.target.value),children:[(0,E.jsx)("option",{value:"auto",children:"\u81EA\u52A8"}),(0,E.jsx)("option",{children:"\u7537"}),(0,E.jsx)("option",{children:"\u5973"})]})})]}),(0,E.jsx)(Ai,{checked:r.reviewGate,onChange:U("reviewGate"),label:"\u5BA1\u7A3F\u95E8\uFF1A\u6BCF\u6B65\u505C\u4E0B\u6765\u8BA9\u6211\u770B",hint:"\u5927\u7EB2\u4E0E\u6BCF\u7AE0\u8349\u7A3F\u5199\u51FA\u6765\u4F1A\u5148\u505C\u4F4F\uFF0C\u7B49\u4F60\u8BF4\u300C\u7EE7\u7EED\u300D\u518D\u5F80\u4E0B\u70BC\u3002"}),d&&(0,E.jsx)(Dl,{params:F,reviewGate:r.reviewGate})]})]}),(0,E.jsxs)("p",{className:"nf-create-scale",children:["\u6309\u5F53\u524D\u8BBE\u7F6E\uFF1A",r.chapters," \u7AE0 \xD7 ",r.wordsPerChapter," \u5B57 \u2248 ",at(r.chapters*r.wordsPerChapter)," \u5B57"," \xB7 ",L," \u5377",r.reviewGate?" \xB7 \u5927\u7EB2\u4E0E\u6BCF\u6279\u8349\u7A3F\u4F1A\u505C\u4E0B\u7B49\u4F60\u786E\u8BA4":" \xB7 \u4E0D\u505C\u987F\uFF0C\u4E00\u6B21\u70BC\u5B8C"]}),(0,E.jsxs)("div",{className:"nf-create-actions",children:[(0,E.jsx)(I,{variant:"primary",type:"submit",busy:y,disabled:y,"aria-label":"\u68C0\u67E5\u5E76\u5F00\u4E66",children:y?"\u6B63\u5728\u68C0\u67E5\u5E76\u5F00\u4E66\u2026":"\u68C0\u67E5\u5E76\u5F00\u4E66"}),(0,E.jsx)(I,{variant:"quiet",onClick:e,disabled:y,children:"\u8FD4\u56DE\u4E66\u67B6"}),(0,E.jsx)("span",{className:"nf-muted",children:"\u5148\u67E5\u6B63\u6587\u662F\u5426\u591F\u5F00\u5199\uFF0C\u518D\u521B\u5EFA\u9879\u76EE\uFF1B\u68C0\u67E5\u4E0D\u4F1A\u6539\u5199\u4F60\u7684\u539F\u6587\u3002"})]})]})]})})}var f=_e(require("react"),1);var ge=_e(require("react"),1);function Bi(t){return t?.code==="ARTIFACT_MISSING"||/没有这个产物/.test(t?.message??"")}function Fi(t,e){let[n,r]=ge.default.useState(null),[a,i]=ge.default.useState(""),[s,l]=ge.default.useState(!1),[c,d]=ge.default.useState(!1),[u,m]=ge.default.useState({}),[w,h]=ge.default.useState(null),[v,y]=ge.default.useState(null),[S,z]=ge.default.useState(!0),[R,C]=ge.default.useState(""),[B,$]=ge.default.useState(null),[T,N]=ge.default.useState(!1),[P,ee]=ge.default.useState(""),[F,U]=ge.default.useState(0),Y=ge.default.useCallback(A=>wa(t,A),[t]),re=ge.default.useCallback(A=>ya(t,A),[t]),K=ge.default.useCallback(A=>Ea(t,A),[t]),se=A=>_a(t,A),oe=()=>U(A=>A+1),Z=async()=>{d(!0);try{await va(t)}finally{d(!1)}},J=ge.default.useCallback(async()=>{let A=await xa(t);r(A.project),i(A.bookPath??""),l(A.bookReady===!0);let X=A.project?.artifacts??A.artifacts??{};m(X);let ye=Object.keys(X),q=Ee=>Y(Ee).catch(Fe=>{if(Bi(Fe))return null;throw Fe}),[Be,on]=await Promise.all([ye.includes("brief")?q("brief"):null,ye.includes("outline")?q("outline"):null]);return h(Be?.content??null),y(on?.content??null),A},[t,Y]),fe=ge.default.useCallback(()=>{U(A=>A+1),J().catch(A=>C(A.message))},[J]),ae=Oa(t,fe),{load:L}=ae;return ge.default.useEffect(()=>{let A=!0;return z(!0),C(""),J().then(()=>A&&L(()=>A)).then(X=>{if(A&&X&&X.status!=="running")return J()}).catch(X=>{A&&C(X.message)}).finally(()=>{A&&z(!1)}),()=>{A=!1}},[J,L]),ge.default.useEffect(()=>{if(!e){$(null),ee("");return}if(!u[e]){$(null),ee(""),N(!1);return}let A=!0;return N(!0),ee(""),Y(e).then(X=>{A&&$(X??null)}).catch(X=>{A&&($(null),Bi(X)?ee(""):ee(X.message))}).finally(()=>{A&&N(!1)}),()=>{A=!1}},[Y,e,F,u]),{project:n,artifacts:u,brief:w,outline:v,loading:S,error:R,reload:J,retry:()=>{z(!0),J().catch(A=>C(A.message)).finally(()=>z(!1))},readArtifact:Y,writeArtifact:re,continueChapter:K,openBook:Z,exportProject:se,bookPath:a,bookReady:s,opening:c,artifact:B,artifactLoading:T,artifactError:P,refreshArtifact:oe,runData:ae}}function Ml(t){return Array.isArray(t?.chapters)?t.chapters:[]}function Hr(t){let e=Ml(t),n=new Map(e.map(i=>[i?.id,i]).filter(([i])=>!!i)),a=(Array.isArray(t?.volumes)&&t.volumes.length?t.volumes:[{title:"\u5168\u4E66",chapters:e}]).map((i,s)=>{let l=Array.isArray(i?.chapters)&&i.chapters.length?i.chapters:(Array.isArray(i?.chapterIds)?i.chapterIds:[]).map(c=>n.get(c)).filter(Boolean);return{volume:i,index:s,chapters:l}});return!a.some(i=>i.chapters.length)&&e.length?[{volume:{title:"\u5168\u4E66"},index:0,chapters:e}]:a}function Dt(t){let e=[];for(let{volume:n,chapters:r}of Hr(t))for(let a of r)e.push({...a,volume:n?.title});return e}function qr(t,{limit:e=80,selectedId:n,currentId:r}={}){let a=Array.isArray(t)?t:[],i=Math.max(0,Math.floor(Number(e)||0)),s=new Set(a.slice(0,i));for(let l of a)(l?.id===n||l?.id===r)&&s.add(l);return a.filter(l=>s.has(l))}var Bl=t=>ue.find(e=>e.id===t)??null,Ui=t=>{let e=ue.findIndex(n=>n.id===t);return e<0?0:e+1};function Fl(t){return ue.find(e=>(t?.stages?.[e.id]?.status??"idle")!=="done")??ue[0]}function Vn(t){let e=t?.pendingReview;if(e){let r=Array.isArray(e.nextStages)?e.nextStages[0]:null,a=Bl(r)??Fl(t);return{kind:"approve",stageId:a?.id??null,index:a?Ui(a.id):0,title:a?.title??"",label:"\u786E\u8BA4\u5E76\u7EE7\u7EED",detail:a?`\u5BA1\u7A3F\u95E8\u505C\u5728\u300C${ue.find(i=>i.id===e.stage)?.title??e.stage}\u300D\uFF0C\u786E\u8BA4\u540E\u63A5\u7740\u70BC\u300C${a.title}\u300D\u3002`:"\u5BA1\u7A3F\u95E8\u505C\u5728\u8FD9\u4E00\u6279\u4EA7\u7269\u4E0A\uFF0C\u786E\u8BA4\u540E\u7EE7\u7EED\u3002",gateStage:e.stage??null}}let n=ue.find(r=>(t?.stages?.[r.id]?.status??"idle")!=="done")??null;return n?{kind:"stage",stageId:n.id,index:Ui(n.id),title:n.title,label:`\u7EE7\u7EED \xB7 ${n.title}`,detail:n.note||"",gateStage:null}:{kind:"done",stageId:null,index:0,title:"",label:"\u5168\u90E8\u5B8C\u6210",detail:"\u4E5D\u6B65\u90FD\u70BC\u5B8C\u4E86\u3002\u53EF\u4EE5\u5BFC\u51FA Markdown / EPUB\uFF0C\u6216\u70B9\u300C\u91CD\u8DD1\u672C\u6B65\u300D\u56DE\u7089\u518D\u6253\u78E8\u3002",gateStage:null}}function Hi(t,e){return e?"\u8FD0\u884C\u4E2D\u2026":t?t.kind==="done"?"\u5168\u90E8\u5B8C\u6210":t.label:"\u7EE7\u7EED"}function qi(t){let e=ue.findIndex(n=>n.id===t);return e<0?"":String(e+1).padStart(2,"0")}var Gi="novel-forge:view:";function Wi(t){return t==="overview"||t==="canon"||ue.some(e=>e.id===t)}function Vi(t,e){if(!t)return null;try{let n=e??globalThis.localStorage;if(!n)return null;let r=n.getItem(`${Gi}${t}`);if(!r)return null;let a=JSON.parse(r);return Wi(a?.stage)?a.stage:null}catch{return null}}function ji(t,e,n){if(!t||!Wi(e))return!1;try{let r=n??globalThis.localStorage;return r?(r.setItem(`${Gi}${t}`,JSON.stringify({stage:e})),!0):!1}catch{return!1}}var ce=_e(require("react"),1);var Ul=["\u96F6","\u4E00","\u4E8C","\u4E09","\u56DB","\u4E94","\u516D","\u4E03","\u516B","\u4E5D","\u5341"],Hl={premise:"\u5B9A\u8C03",bible:"\u5B9A\u8C03",characters:"\u5B9A\u8C03",spine:"\u5B9A\u8C03",outline:"\u9AA8\u67B6",draft:"\u5199\u4F5C",review:"\u5199\u4F5C",revise:"\u5199\u4F5C",blurb:"\u6536\u5C3E"};function Yi(t,e){let n=t?.stages?.[e.id],r=n?.items??{},a=Object.values(r).filter(s=>s==="done").length,i=e.each?Math.max(Object.keys(r).length,Number(t?.params?.chapters)||0):n?1:0;return e.each?{done:a,total:i}:{done:n?.status==="done"?1:0,total:1}}function Zi(t){let e=0,n=0;for(let r of ue){let a=Yi(t,r);e+=a.done,n+=a.total}return{done:e,total:n,percent:n?Math.round(e/n*100):0}}function Xi({project:t,selected:e,onSelect:n,onOverview:r,hasCanon:a=!1,hasLedger:i=!1,onCanon:s}){let l=Ul[ue.length]??String(ue.length),c=Vn(t),d=ce.default.useRef(null);ce.default.useEffect(()=>{d.current?.scrollIntoView?.({block:"nearest"})},[e]);let u="",m=[];return ue.forEach((w,h)=>{let y=t?.stages?.[w.id]?.status??"idle",S=Yi(t,w),z=e===w.id,R=c.kind==="stage"&&c.stageId===w.id,C=c.kind==="approve"&&c.gateStage===w.id,B=Hl[w.id]??"";B&&B!==u&&(u=B,m.push(ce.default.createElement("div",{className:"nf-rail-group",key:`phase-${u}`,role:"presentation"},ce.default.createElement("span",null,u))));let $=Xt[y]??y;m.push(ce.default.createElement("button",{key:w.id,type:"button",ref:z?d:void 0,className:`nf-rail-item nf-grid nf-grid-cols-[14px_minmax(0,1fr)_auto] nf-items-center nf-gap-[8px] nf-w-full nf-text-left nf-p-[9px_18px_9px_16px] nf-relative${z?" is-active":""}${R?" is-next":""}${C?" is-awaiting":""}`,onClick:()=>n(w.id),"aria-current":z?"step":void 0,title:`${w.title} \xB7 ${$}${C?" \xB7 \u5F85\u653E\u884C":R?" \xB7 \u4E0B\u4E00\u6B65":""}${w.note?`\uFF5C${w.note}`:""}`,"data-next":R?"true":void 0},ce.default.createElement(kt,{status:y}),ce.default.createElement("span",{className:"nf-rail-index","aria-hidden":!0},String(h+1).padStart(2,"0")),ce.default.createElement("span",{className:"nf-rail-title nf-truncate"},ce.default.createElement("span",null,w.title),ce.default.createElement("small",null,C?`${$} \xB7 \u5F85\u653E\u884C`:R?`${$} \xB7 \u4E0B\u4E00\u6B65`:$)),w.each?ce.default.createElement("span",{className:"nf-rail-count"},`${S.done}/${S.total||"\u2014"}`):y==="done"?ce.default.createElement("span",{className:"nf-rail-count"},"\u2713"):null))}),ce.default.createElement("nav",{className:"nf-rail nf-min-h-0 nf-overflow-y-auto nf-p-[20px_0_40px]","aria-label":"\u521B\u4F5C\u9636\u6BB5"},ce.default.createElement("button",{type:"button",className:`nf-rail-overview nf-flex nf-items-center nf-gap-[8px] nf-m-[0_12px_10px] nf-p-[8px] nf-w-[calc(100%-24px)] nf-text-left${e==="overview"?" is-active":""}`,onClick:r},"\u603B\u89C8"),ce.default.createElement("div",{className:"nf-rail-head nf-p-[0_18px_12px] nf-flex nf-items-baseline nf-justify-between"},ce.default.createElement("b",null,"\u6D41\u6C34\u7EBF"),ce.default.createElement("span",null,`${l}\u6B65 \xB7 \u4E00\u7AE0\u4E00\u7AE0`)),m,ce.default.createElement("div",{className:"nf-rail-sep",role:"presentation"}),ce.default.createElement("button",{type:"button",className:`nf-rail-item nf-grid nf-grid-cols-[14px_minmax(0,1fr)_auto] nf-items-center nf-gap-[8px] nf-w-full nf-text-left nf-p-[9px_18px_9px_16px] nf-relative nf-rail-canon${e==="canon"?" is-active":""}`,onClick:s,"aria-current":e==="canon"?"page":void 0,title:a?"\u6B63\u5178 \xB7 \u8FDE\u7EED\u6027":i?"v1 \u9879\u76EE\u6CA1\u6709 canon\uFF08\u7528\u8D26\u672C\uFF09":"\u6B63\u5178\u8FD8\u6CA1\u5EFA"},ce.default.createElement(kt,{status:a?"done":"idle"}),ce.default.createElement("span",{className:"nf-rail-index","aria-hidden":!0},"\u2014"),ce.default.createElement("span",{className:"nf-rail-title nf-truncate"},ce.default.createElement("span",null,"\u6B63\u5178 \xB7 \u8FDE\u7EED\u6027"),ce.default.createElement("small",null,a?"\u4E8B\u5B9E \xB7 \u7EBF\u7D22 \xB7 \u4EBA\u7269":i?"v1 \u7528\u8D26\u672C":"\u5C1A\u672A\u5EFA\u7ACB")),a?ce.default.createElement("span",{className:"nf-rail-count"},"v2"):null))}var g=_e(require("react"),1);var De=t=>Array.isArray(t)?t:[];function ql({data:t,fields:e}){return g.default.createElement("dl",{className:"nf-flat-list nf-flex nf-flex-col"},e.filter(n=>t?.[n.key]!==void 0&&t?.[n.key]!==null&&t?.[n.key]!=="").map(n=>{let r=t[n.key];return g.default.createElement("div",{className:"nf-flat-row nf-flex nf-items-baseline nf-gap-[12px] nf-p-[11px_2px]",key:n.key},g.default.createElement("span",{className:"nf-flat-key"},n.label),g.default.createElement("span",{className:`nf-flat-val${n.serif?" serif":""}`,style:n.serif?{fontSize:16,lineHeight:1.9}:void 0},Array.isArray(r)?g.default.createElement("span",{className:"nf-keyline nf-flex nf-flex-wrap nf-gap-[6px] nf-mt-[14px]"},r.map((a,i)=>g.default.createElement("span",{key:`${n.key}-${i}`,className:"nf-badge"},String(a)))):String(r)))}))}var Gl=[{key:"title",label:"\u4E66\u540D",serif:!0},{key:"logline",label:"\u4E00\u53E5\u8BDD",serif:!0},{key:"theme",label:"\u4E3B\u9898"},{key:"promise",label:"\u7C7B\u578B\u627F\u8BFA"},{key:"ending",label:"\u7ED3\u5C40\u65B9\u5411"},{key:"premise",label:"\u6545\u4E8B\u6838",serif:!0}],Wl=[{key:"title",label:"\u4E66\u540D",serif:!0},{key:"tagline",label:"\u4E00\u53E5\u8BDD\u5356\u70B9",serif:!0},{key:"hook",label:"\u94A9\u5B50",serif:!0},{key:"blurb",label:"\u7B80\u4ECB",serif:!0},{key:"description",label:"\u7B80\u4ECB",serif:!0},{key:"tags",label:"\u6807\u7B7E"},{key:"genreTags",label:"\u6807\u7B7E"}];function Ki({data:t}){let e=De(t?.genreTags??t?.tags);return g.default.createElement("div",null,t?.logline?g.default.createElement("blockquote",{className:"nf-quote"},t.logline,g.default.createElement("small",null,"LOGLINE")):null,g.default.createElement(ql,{data:t,fields:t?.blurb||t?.description?Wl:Gl}),e.length?g.default.createElement("div",{className:"nf-keyline nf-flex nf-flex-wrap nf-gap-[6px] nf-mt-[14px]"},e.map((n,r)=>g.default.createElement("span",{key:r,className:"nf-badge nf-badge-accent"},String(n)))):null)}function Vl({data:t,onOpenChapter:e}){let n=Hr(t),r=(i,s,l)=>{let c=i?.id||`ch${String(s+1).padStart(2,"0")}`;return g.default.createElement("button",{key:c,type:"button",className:"nf-chapter-row nf-grid nf-grid-cols-[42px_minmax(0,1fr)_auto] nf-items-center nf-gap-[10px] nf-w-full nf-text-left nf-p-[11px_4px]",onClick:()=>e(c,"beats"),"data-chapter":c},g.default.createElement("span",{className:"nf-chapter-id"},c),g.default.createElement("span",{className:"nf-chapter-title"},i?.title||`\u7B2C ${s+1} \u7AE0`,g.default.createElement("small",null,[i?.goal,i?.hook].filter(Boolean).join(" \xB7 ")||"\uFF08\u8FD8\u6CA1\u6709\u76EE\u6807\u4E0E\u94A9\u5B50\uFF09")),g.default.createElement("span",{className:"nf-chapter-go"},"\u7EC6\u7EB2",g.default.createElement(me.chevron,{width:12,height:12})))},a=0;return g.default.createElement("div",null,n.map(({volume:i,chapters:s},l)=>{let c=s.map((d,u)=>r(d,a+u,l));return a+=s.length,g.default.createElement("section",{className:"nf-volume nf-mt-[22px]",key:l},g.default.createElement("div",{className:"nf-volume-head nf-flex nf-items-baseline nf-gap-[10px] nf-mb-[4px]"},g.default.createElement("b",null,i?.title||`\u7B2C ${l+1} \u5377`),g.default.createElement("span",null,`${s.length} \u7AE0${i?.purpose?` \xB7 ${i.purpose}`:""}`)),c)}),g.default.createElement("p",{className:"nf-muted",style:{marginTop:18,fontSize:11}},`\u5171 ${Dt(t).length} \u7AE0\u3002\u70B9\u4EFB\u610F\u4E00\u7AE0\u8FDB\u53BB\u770B\u7EC6\u7EB2\u3001\u8349\u7A3F\u4E0E\u5BA1\u6821\u3002`))}function jl({data:t}){let e=De(t?.cast);return e.length?g.default.createElement("div",{className:"nf-cast nf-grid nf-grid-cols-2 nf-gap-[12px] [@media(max-width:720px)]:nf-grid-cols-1"},e.map((n,r)=>g.default.createElement("article",{className:"nf-person",key:n?.name||r},g.default.createElement("div",{className:"nf-person-head nf-flex nf-items-baseline nf-gap-[8px] nf-mb-[10px]"},g.default.createElement("b",null,n?.name||"\u65E0\u540D"),g.default.createElement("span",null,n?.role||"")),g.default.createElement("dl",null,n?.want?g.default.createElement(g.default.Fragment,null,g.default.createElement("dt",null,"\u60F3\u8981"),g.default.createElement("dd",null,n.want)):null,n?.fear?g.default.createElement(g.default.Fragment,null,g.default.createElement("dt",null,"\u5BB3\u6015"),g.default.createElement("dd",null,n.fear)):null,n?.secret?g.default.createElement(g.default.Fragment,null,g.default.createElement("dt",null,"\u79D8\u5BC6"),g.default.createElement("dd",null,n.secret)):null,n?.voice?g.default.createElement(g.default.Fragment,null,g.default.createElement("dt",null,"\u8BF4\u8BDD"),g.default.createElement("dd",null,n.voice)):null,n?.arc?g.default.createElement(g.default.Fragment,null,g.default.createElement("dt",null,"\u5F27\u5149"),g.default.createElement("dd",null,n.arc)):null),De(n?.relations).length?g.default.createElement("div",{className:"nf-keyline nf-flex nf-flex-wrap nf-gap-[6px] nf-mt-[14px]",style:{marginTop:10}},De(n.relations).map((a,i)=>g.default.createElement("span",{key:i,className:"nf-badge nf-badge-muted"},`${a?.to??"?"} \xB7 ${a?.kind??"\u5173\u7CFB"}`))):null))):g.default.createElement(nn,{text:t?"```json\n"+JSON.stringify(t,null,2)+"\n```":""})}function Gr({data:t}){let e=De(t?.findings),n=["block","warn","note"].map(a=>({severity:a,items:e.filter(i=>i?.severity===a)})).filter(a=>a.items.length),r=t?.verdict;return g.default.createElement("div",null,r?g.default.createElement("div",{className:"nf-keyline nf-flex nf-flex-wrap nf-gap-[6px] nf-mt-[14px]",style:{marginBottom:18}},g.default.createElement("span",{className:`nf-badge ${r==="pass"?"nf-badge-ok":"nf-badge-accent"}`},r==="pass"?"\u5BA1\u6821\u901A\u8FC7":"\u5EFA\u8BAE\u4FEE\u8BA2"),g.default.createElement("span",{className:"nf-muted",style:{fontSize:11}},`\u5171 ${e.length} \u6761 \xB7 \u786C\u4F24 ${e.filter(a=>a?.severity==="block").length} \u6761`)):null,e.length===0?g.default.createElement("p",{className:"nf-muted"},"\u8FD9\u4E00\u7AE0\u6CA1\u6709\u53D1\u73B0\u786C\u4F24\u3002"):g.default.createElement("div",{className:"nf-findings nf-flex nf-flex-col nf-gap-[16px]"},n.map(a=>g.default.createElement("section",{className:`nf-finding-group ${a.severity}`,key:a.severity},g.default.createElement("header",null,g.default.createElement("span",null,$a[a.severity]??a.severity),g.default.createElement("span",{style:{marginLeft:"auto"}},`${a.items.length} \u6761`)),a.items.map((i,s)=>g.default.createElement("div",{className:"nf-finding",key:s},g.default.createElement("span",{className:"issue"},i?.where?g.default.createElement("span",{className:"where"},i.where):null,i?.issue||"\uFF08\u672A\u5199\u660E\u95EE\u9898\uFF09"),i?.fix?g.default.createElement("span",{className:"fix"},i.fix):null,i?.kind?g.default.createElement("span",{className:"nf-finding-kind",style:{display:"block",marginTop:4,fontSize:10,color:"var(--nf-ink-3)",letterSpacing:".08em"}},i.kind):null))))))}function Yl({data:t}){let e=De(t?.facts),n=De(t?.threads),r=De(t?.timeline),a=t?.characters&&typeof t.characters=="object"?Object.entries(t.characters):[],i=De(t?.canonRules),s=(l,c)=>g.default.createElement("section",null,g.default.createElement("h4",null,l),g.default.createElement("ul",null,c));return g.default.createElement("div",{className:"nf-ledger nf-flex nf-flex-col nf-gap-[22px]"},e.length?s("\u4E8B\u5B9E",e.map((l,c)=>g.default.createElement("li",{key:l?.id||c},g.default.createElement("time",null,l?.chapter||"\u2014"),g.default.createElement("span",null,l?.text||""),l?.status?g.default.createElement("span",{className:"nf-badge nf-badge-muted",style:{marginLeft:"auto"}},l.status):null))):null,n.length?s("\u7EBF\u7D22",n.map((l,c)=>g.default.createElement("li",{key:l?.id||c},g.default.createElement("time",null,l?.opened||"\u2014"),g.default.createElement("span",null,l?.text||""),g.default.createElement("span",{className:"nf-badge nf-badge-muted",style:{marginLeft:"auto"}},l?.status==="closed"?`\u6536\u4E8E ${l?.closedIn??""}`:l?.status||"open")))):null,r.length?s("\u65F6\u95F4\u7EBF",r.map((l,c)=>g.default.createElement("li",{key:c},g.default.createElement("time",null,l?.chapter||"\u2014"),g.default.createElement("span",null,[l?.when,l?.event].filter(Boolean).join(" \xB7 "))))):null,a.length?s("\u4EBA\u7269\u72B6\u6001",a.map(([l,c])=>g.default.createElement("li",{key:l},g.default.createElement("span",{style:{flex:"0 0 64px"}},l),g.default.createElement("span",null,[c?.location,c?.state,De(c?.knows).length?`\u77E5\u9053\uFF1A${De(c.knows).join("\u3001")}`:""].filter(Boolean).join(" \xB7 "))))):null,i.length?s("\u4E16\u754C\u89C4\u5219",i.map((l,c)=>g.default.createElement("li",{key:c},g.default.createElement("span",null,typeof l=="string"?l:JSON.stringify(l))))):null,!e.length&&!n.length&&!r.length&&!a.length&&!i.length?g.default.createElement("p",{className:"nf-muted"},"\u8D26\u672C\u8FD8\u662F\u7A7A\u7684\u2014\u2014\u5199\u5230\u5927\u7EB2\u65F6\u4F1A\u5F00\u59CB\u8BB0\u8D26\u3002"):null)}function Zl({data:t}){let e=De(t?.facts),n=De(t?.notes),r=De(t?.threads),a=t?.entities&&typeof t.entities=="object"?Object.entries(t.entities):[],i=r.filter(d=>d?.status!=="closed"),s=e.slice().reverse().slice(0,12),l=[["\u4E8B\u5B9E",e.length],["\u5907\u6CE8",n.length],["\u672A\u56DE\u6536\u7EBF\u7D22",i.length],["\u4EBA\u7269",a.length]],c=(d,u,m,w)=>g.default.createElement("section",null,g.default.createElement("h4",null,`${d} \xB7 ${u}`),m.length?g.default.createElement("ul",null,m):g.default.createElement("p",{className:"nf-muted"},w));return g.default.createElement("div",{className:"nf-canon nf-flex nf-flex-col nf-gap-[20px]"},g.default.createElement("div",{className:"nf-canon-stats nf-grid nf-grid-cols-4 nf-gap-px [@media(max-width:640px)]:nf-grid-cols-2"},l.map(([d,u])=>g.default.createElement("div",{className:"nf-canon-stat",key:d},g.default.createElement("b",null,at(u)),g.default.createElement("span",null,d)))),g.default.createElement("div",{className:"nf-ledger nf-flex nf-flex-col nf-gap-[22px]"},c("\u672A\u56DE\u6536\u7EBF\u7D22",i.length,i.map((d,u)=>g.default.createElement("li",{key:d?.id||u},g.default.createElement("time",null,d?.opened||"\u2014"),g.default.createElement("span",null,d?.text||"\uFF08\u672A\u8BB0\u5F55\uFF09"),g.default.createElement("span",{className:"nf-badge nf-badge-muted",style:{marginLeft:"auto"}},d?.status||"open"))),"\u6682\u65E0\u672A\u56DE\u6536\u7EBF\u7D22\u3002"),c("\u4EBA\u7269",a.length,a.map(([d,u])=>g.default.createElement("li",{key:d},g.default.createElement("span",{style:{flex:"0 0 64px"}},d),g.default.createElement("span",null,[u?.kind,u?.location,u?.state].filter(Boolean).join(" \xB7 ")||"\u6682\u65E0"))),"\u6682\u65E0\u4EBA\u7269\u3002"),c("\u6700\u8FD1\u4E8B\u5B9E",`${s.length}/${e.length}`,s.map((d,u)=>g.default.createElement("li",{key:d?.id||u},g.default.createElement("time",null,d?.chapter||"\u2014"),g.default.createElement("span",null,[d?.s,d?.p,d?.o].filter(Boolean).join(" \xB7 ")||"\uFF08\u672A\u8BB0\u5F55\uFF09"),d?.status?g.default.createElement("span",{className:"nf-badge nf-badge-muted",style:{marginLeft:"auto"}},d.status):null)),"\u6682\u65E0\u4E8B\u5B9E\u3002")))}var Xl={brief:Ki,blurb:Ki,outline:Vl,characters:jl,review:Gr,ledger:Yl,canon:Zl};function Wr({artifact:t,onOpenChapter:e}){if(!t)return g.default.createElement("p",{className:"nf-muted"},"\uFF08\u8FD8\u6CA1\u6709\u5185\u5BB9\uFF09");let{kind:n,content:r}=t;if(n==="md"||typeof r=="string")return g.default.createElement(nn,{text:r});let a=Xl[t.viewKey||t.key?.split("/")[0]];return a?g.default.createElement(a,{data:r,onOpenChapter:e}):g.default.createElement("pre",{style:{fontFamily:"var(--nf-mono)",fontSize:11,lineHeight:1.7,whiteSpace:"pre-wrap",background:"var(--nf-card-2)",border:"1px solid var(--nf-line)",padding:"14px 16px"}},JSON.stringify(r,null,2))}var W=_e(require("react"),1);var jn=t=>Ke[t]?.title??t??"",Kl=t=>{let e=Math.round(t/6e4);if(e<1)return"\u4E0D\u5230 1 \u5206\u949F";if(e<60)return`${e} \u5206\u949F`;let n=Math.floor(e/60),r=e%60;return r?`${n} \u5C0F\u65F6 ${r} \u5206`:`${n} \u5C0F\u65F6`},Yn=t=>{let e=/^ch(\d+)$/.exec(String(t||""));return e?`\u7B2C ${Number(e[1])} \u7AE0`:t||""};function Ql(t){let e=t?.data??{};switch(t?.type){case"run-start":return{text:`\u5F00\u7089 \xB7 ${(e.stages??[]).length} \u4E2A\u9636\u6BB5${e.autoApprove?"":" \xB7 \u5BA1\u7A3F\u95E8\u5DF2\u5F00"}`,tone:"is-strong"};case"run-end":return{text:`\u6536\u7089 \xB7 ${e.status==="done"?"\u5168\u90E8\u5B8C\u6210":e.status??""}`,tone:"is-strong"};case"run-error":return{text:`\u4E2D\u65AD\uFF1A${e.message??"\u672A\u77E5\u9519\u8BEF"}`,tone:"is-accent"};case"run-paused":return{text:`\u505C\u5728\u300C${jn(e.stage)}\u300D\uFF0C\u7B49\u4F60\u786E\u8BA4`,tone:"is-accent"};case"stage-start":return{text:`\u8FDB\u5165\u300C${jn(e.stage)}\u300D${e.total?` \xB7 ${e.total} \u9879`:""}`,tone:"is-strong"};case"stage-end":return{text:`\u300C${jn(e.stage)}\u300D${e.status==="skipped"?"\u5DF2\u8DF3\u8FC7":"\u5B8C\u6210"}`,tone:""};case"item-start":return{text:`\u5F00\u59CB ${Yn(e.item)}${e.index!=null&&e.total?`\uFF08${e.index+1}/${e.total}\uFF09`:""}`,tone:""};case"item-done":return{text:`${Yn(e.item)} \u5B8C\u6210`,tone:""};case"item-error":return{text:`${Yn(e.item)} \u5931\u8D25\uFF1A${e.message??""}`,tone:"is-accent"};case"artifact":return{text:`\u5199\u5165 ${e.key}${e.bytes?` \xB7 ${e.bytes} \u5B57\u8282`:""}`,tone:""};case"llm":return{text:`\u6A21\u578B\u8FD4\u56DE ${e.chars??"?"} \u5B57${e.phase?` \xB7 ${e.phase}`:""}`,tone:""};case"progress":return{text:`\u8FDB\u5EA6 ${e.done??0}/${e.total??0}`,tone:""};case"log":return{text:e.message??"",tone:e.level==="warn"?"is-warn":""};default:return{text:e.message||t?.type||"\u4E8B\u4EF6",tone:""}}}var Jl=W.default.memo(function({event:e}){let n=W.default.useMemo(()=>Ql(e),[e]);return W.default.createElement("li",{className:`nf-event ${n.tone}`},W.default.createElement("time",null,Gn(e.ts)),W.default.createElement("span",null,n.text))}),ec=24,tc=t=>t.scrollHeight-t.scrollTop-t.clientHeight<ec;function Qi({run:t,events:e,onCancel:n,cancelling:r,error:a}){let i=W.default.useRef(null),s=W.default.useRef(!0),l=W.default.useRef(0),c=W.default.useRef(-1),[d,u]=W.default.useState(0),m=t?.status??"idle",w=t?.progress?.total??0,h=t?.progress?.done??0,v=m==="running",y=t?.current,S=t?.startedAt?new Date(t.startedAt).getTime():0,z=t?.endedAt?new Date(t.endedAt).getTime():Date.now(),R=S&&!Number.isNaN(S)?Math.max(0,z-S):0,C=W.default.useCallback(()=>{let $=i.current;if(!$)return;let T=tc($);s.current=T,T&&u(N=>N&&0)},[]),B=W.default.useCallback(()=>{let $=i.current;s.current=!0,u(0),$&&($.scrollTop=$.scrollHeight)},[]);return W.default.useEffect(()=>{let $=i.current,T=e.length,N=l.current;if(l.current=T,!$)return;N===0&&T>0&&(s.current=!0,u(0));let P=c.current;if(c.current=T?e[T-1].seq??T:-1,s.current){$.scrollTop=$.scrollHeight,u(0);return}if(!T){s.current=!0,u(0);return}let ee=P<0?T:e.reduce((F,U)=>(U.seq??0)>P?F+1:F,0);ee>0&&u(F=>F+ee)},[e]),W.default.createElement("aside",{className:"nf-drawer nf-min-h-0 nf-flex nf-flex-col","aria-label":"\u8FD0\u884C"},W.default.createElement("div",{className:"nf-drawer-head nf-flex-none nf-flex nf-items-center nf-gap-[8px] nf-p-[14px_16px_10px]"},W.default.createElement("b",null,"\u8FD0\u884C"),W.default.createElement("span",{className:"nf-grow"}),W.default.createElement(kt,{status:v?"running":m==="error"?"error":m==="done"?"done":"idle"}),W.default.createElement("span",{className:"nf-muted",style:{fontSize:10}},mr[m]??m)),W.default.createElement("div",{className:"nf-drawer-body nf-min-h-0 nf-overflow-y-auto nf-p-[0_16px_16px] nf-flex nf-flex-col nf-gap-[12px]",ref:i,onScroll:C},d>0?W.default.createElement("button",{type:"button",className:"nf-new-events",onClick:B},`${d} \u6761\u65B0\u4E8B\u4EF6 \u2193`):null,a?W.default.createElement("div",{className:"nf-error"},a):null,W.default.createElement("div",{className:"nf-run-card"},W.default.createElement("div",{className:"nf-run-top nf-flex nf-items-center nf-gap-[7px] nf-mb-[8px]"},W.default.createElement(rn,{tone:v?"accent":"muted"},mr[m]??m),W.default.createElement("span",{className:"nf-grow"}),t?.startedAt?W.default.createElement("span",{className:"nf-muted",style:{fontSize:9.5}},R?`${Gn(t.startedAt)} \xB7 \u7528\u65F6 ${Kl(R)}`:Gn(t.startedAt)):null),W.default.createElement("div",{className:"nf-run-current"},y?.label||(y?.stage?`${jn(y.stage)}${y.item?` \xB7 ${Yn(y.item)}`:""}`:v?"\u6B63\u5728\u51C6\u5907\u2026":"\u6682\u65E0\u8FDB\u884C\u4E2D\u7684\u4EFB\u52A1")),W.default.createElement(an,{value:h,total:w||1,tone:"accent"}),W.default.createElement("div",{className:"nf-run-nums nf-flex nf-justify-between nf-mt-[7px] nf-tabular-nums"},W.default.createElement("span",null,`${h} / ${w||"\u2014"}`),W.default.createElement("span",null,t?.stats?.calls?`\u8C03\u7528 ${t.stats.calls} \u6B21 \xB7 ${vt(t.stats.estTokensIn)} \u8FDB / ${vt(t.stats.estTokensOut)} \u51FA${t.stats.retried?` \xB7 \u91CD\u8BD5 ${t.stats.retried}`:""}`:""),W.default.createElement("span",null,t?.seq?`\u4E8B\u4EF6 ${t.seq}`:""))),W.default.createElement("div",{style:{fontSize:10,letterSpacing:".18em",color:"var(--nf-ink-3)",marginTop:4}},"\u4E8B\u4EF6\u6D41"),e.length?W.default.createElement("ul",{className:"nf-events nf-list-none nf-m-0 nf-p-0 nf-flex nf-flex-col"},e.map(($,T)=>W.default.createElement(Jl,{key:$.seq??T,event:$}))):W.default.createElement("p",{className:"nf-run-empty"},v?"\u7B49\u7B2C\u4E00\u6761\u4E8B\u4EF6\u2026":"\u8FD8\u6CA1\u6709\u8FD0\u884C\u8BB0\u5F55\u3002\u70B9\u53F3\u4E0A\u89D2\u7684\u300C\u7EE7\u7EED\u300D\u5F00\u59CB\u3002")),v||r?W.default.createElement("div",{className:"nf-drawer-foot"},W.default.createElement(I,{size:"sm",variant:"danger",onClick:n,busy:r},W.default.createElement(me.stop,{width:13,height:13}),"\u53D6\u6D88\u8FD0\u884C")):null)}var _=_e(require("react"),1);var Me=_e(require("react"),1),Ji={beats:"beats",draft:"draft",review:"review",summary:"summary"};function wt(t){return(t??"").replace(/\s/g,"").length}function es({chapterId:t,initialTab:e,project:n,notify:r,registerFlush:a,readArtifact:i,writeArtifact:s,continueChapter:l}){let[c,d]=Me.default.useState(e),[u,m]=Me.default.useState({}),[w,h]=Me.default.useState(!0),[v,y]=Me.default.useState(""),[S,z]=Me.default.useState(""),[R,C]=Me.default.useState(!1),[B,$]=Me.default.useState(!1),[T,N]=Me.default.useState(!1),[P,ee]=Me.default.useState("");Me.default.useEffect(()=>{let Z=!0;h(!0),ee("");let J=Object.keys(Ji).map(fe=>{let ae=`${Ji[fe]}/${t}`;return i(ae).then(L=>[fe,L?.content??null]).catch(L=>{let pe=L?.code==="ARTIFACT_MISSING"||/没有这个产物/.test(L?.message??"");return Z&&!pe&&ee(L?.message||"\u53D6\u8FD9\u4E00\u7AE0\u5931\u8D25"),[fe,null]})});return Promise.all(J).then(fe=>{if(!Z)return;let ae=Object.fromEntries(fe);m(ae);let L=typeof ae.draft=="string"?ae.draft:"";y(L),z(L)}).finally(()=>{Z&&h(!1)}),()=>{Z=!1}},[i,t]),Me.default.useEffect(()=>{d(e)},[e,t]);let F=v!==S,U=Me.default.useRef(null);U.current={draft:v,original:S,chapterId:t},Me.default.useEffect(()=>a?a(async()=>{let J=U.current;return!J||J.draft===J.original?!1:(await s({key:`draft/${J.chapterId}`,kind:"md",content:J.draft}),z(J.draft),m(fe=>({...fe,draft:J.draft})),!0)}):void 0,[a,s]);let Y=async()=>{$(!0);try{await s({key:`draft/${t}`,kind:"md",content:v}),z(v),m(Z=>({...Z,draft:v})),C(!1),r("\u8349\u7A3F\u5DF2\u4FDD\u5B58","ok")}catch(Z){r(Z.message,"error")}finally{$(!1)}},re=Number(n?.params?.wordsPerChapter)||3e3,K=wt(S)>0||wt(v)>0,se=K?F?"\u6709\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\uFF1A\u5148\u4FDD\u5B58\u8349\u7A3F\u518D\u7EED\u5199":T?"\u6B63\u5728\u63A5\u7740\u5199\u2026":`\u4ECE\u5DF2\u6709\u6B63\u6587\u7684\u65AD\u70B9\u63A5\u7740\u5199\uFF0C\u76EE\u6807\u7EA6 ${re} \u5B57`:"\u8FD9\u4E00\u7AE0\u8FD8\u6CA1\u6709\u6B63\u6587\uFF1A\u5148\u8DD1\u4E00\u6B21\u8349\u7A3F\uFF0C\u518D\u7EED\u5199";return{tab:c,setTab:d,loaded:u,loading:w,loadError:P,draft:v,setDraft:y,original:S,editing:R,setEditing:C,saving:B,save:Y,continuing:T,continueWriting:async()=>{if(!(!K||T||F)){N(!0),r("\u6B63\u5728\u63A5\u7740\u5199\u8FD9\u4E00\u7AE0\u2026","info");try{let Z=await l(t),J=await i(`draft/${t}`),fe=typeof J?.content=="string"?J.content:v;y(fe),z(fe),m(ae=>({...ae,draft:fe})),C(!1),d("draft"),!Z||Z.afterChars===Z.beforeChars?r("\u8FD9\u4E00\u7AE0\u5DF2\u7ECF\u8FBE\u5230\u76EE\u6807\u5B57\u6570\uFF0C\u6CA1\u6709\u518D\u7EED\u5199","info"):Z.truncated?r(`\u5DF2\u7EED\u5199\u5230 ${wt(fe)} \u5B57\uFF0C\u4ECD\u649E\u8F93\u51FA\u4E0A\u9650\uFF1B\u5199\u51FA\u7684\u90E8\u5206\u5DF2\u4FDD\u5B58\uFF0C\u53EF\u518D\u70B9\u4E00\u6B21`,"ok"):r(`\u5DF2\u7EED\u5199\u5230 ${wt(fe)} \u5B57`,"ok")}catch(Z){r(Z.message,"error")}finally{N(!1)}}},continueTitle:se,hasDraft:K,dirty:F}}var Sn=[{id:"beats",label:"\u7EC6\u7EB2"},{id:"draft",label:"\u8349\u7A3F"},{id:"review",label:"\u5BA1\u6821"},{id:"summary",label:"\u6458\u8981"}];function nc({data:t}){let e=Array.isArray(t?.scenes)?t.scenes:[];return e.length?_.default.createElement("div",{className:"nf-cast nf-grid nf-grid-cols-2 nf-gap-[12px] [@media(max-width:720px)]:nf-grid-cols-1",style:{gridTemplateColumns:"1fr"}},e.map((n,r)=>_.default.createElement("article",{className:"nf-person",key:n?.no??r},_.default.createElement("div",{className:"nf-person-head nf-flex nf-items-baseline nf-gap-[8px] nf-mb-[10px]"},_.default.createElement("b",null,`\u573A\u666F ${n?.no??r+1}`),_.default.createElement("span",null,[n?.where,n?.when].filter(Boolean).join(" \xB7 "))),Array.isArray(n?.cast)&&n.cast.length?_.default.createElement("div",{className:"nf-keyline nf-flex nf-flex-wrap nf-gap-[6px] nf-mt-[14px]",style:{marginBottom:10}},n.cast.map((a,i)=>_.default.createElement("span",{className:"nf-badge nf-badge-muted",key:i},String(a)))):null,_.default.createElement("dl",null,n?.goal?_.default.createElement(_.default.Fragment,null,_.default.createElement("dt",null,"\u76EE\u6807"),_.default.createElement("dd",null,n.goal)):null,n?.obstacle?_.default.createElement(_.default.Fragment,null,_.default.createElement("dt",null,"\u963B\u788D"),_.default.createElement("dd",null,n.obstacle)):null,n?.turn?_.default.createElement(_.default.Fragment,null,_.default.createElement("dt",null,"\u8F6C\u6298"),_.default.createElement("dd",null,n.turn)):null,n?.exit?_.default.createElement(_.default.Fragment,null,_.default.createElement("dt",null,"\u51FA\u70B9"),_.default.createElement("dd",null,n.exit)):null,n?.sensory?_.default.createElement(_.default.Fragment,null,_.default.createElement("dt",null,"\u611F\u5B98"),_.default.createElement("dd",null,n.sensory)):null)))):_.default.createElement(Ge,{title:"\u8FD9\u4E00\u7AE0\u8FD8\u6CA1\u6709\u7EC6\u7EB2"},"\u7EE7\u7EED\u70BC\u5230\u300C\u7AE0\u8282\u8349\u7A3F\u300D\uFF0C\u4F1A\u6309\u7AE0\u751F\u6210\u573A\u666F\u5361\u3002")}function ts({readArtifact:t,writeArtifact:e,continueChapter:n,project:r,chapterId:a,initialTab:i="beats",outline:s,notify:l,onBack:c,registerFlush:d,onOpenChapter:u}){let{tab:m,setTab:w,loaded:h,loading:v,loadError:y,draft:S,setDraft:z,original:R,editing:C,setEditing:B,saving:$,save:T,continuing:N,continueWriting:P,continueTitle:ee,hasDraft:F,dirty:U}=es({chapterId:a,initialTab:i,project:r,notify:l,registerFlush:d,readArtifact:t,writeArtifact:e,continueChapter:n}),Y=L=>{let pe=Sn.findIndex(X=>X.id===m),A=Sn[(pe+L+Sn.length)%Sn.length];w(A.id),document.getElementById(`nf-tab-${A.id}`)?.focus?.()},re=_.default.useRef(null);_.default.useEffect(()=>{re.current?.focus?.({preventScroll:!0})},[a]);let K=_.default.useMemo(()=>Dt(s),[s]),se=K.findIndex(L=>L?.id===a),oe=se>=0?K[se]:null,Z=se>0?K[se-1]:null,J=se>=0&&se<K.length-1?K[se+1]:null,fe=v?{}:{beats:Array.isArray(h.beats?.scenes)&&h.beats.scenes.length?`${h.beats.scenes.length} \u573A`:"",draft:wt(S)?`${wt(S)} \u5B57${U?" \xB7 \u672A\u4FDD\u5B58":""}`:"",review:Array.isArray(h.review?.findings)?`${h.review.findings.length} \u6761`:"",summary:h.summary?"\u6709":""};_.default.useEffect(()=>{let L=pe=>{if(!(pe.isComposing||pe.keyCode===229)&&!(pe.target&&pe.target!==document.body&&!pe.target.closest?.(".nf-root"))){if(pe.key==="Escape"){pe.preventDefault(),c();return}(pe.metaKey||pe.ctrlKey)&&String(pe.key).toLowerCase()==="s"&&C&&U&&(pe.preventDefault(),T())}};return window.addEventListener("keydown",L),()=>window.removeEventListener("keydown",L)},[c,C,U,T]);let ae=()=>v?_.default.createElement("div",{className:"nf-loading"},_.default.createElement(Ot),"\u53D6\u8FD9\u4E00\u7AE0\u2026"):y&&!h[m]&&!(m==="draft"&&S)?_.default.createElement("div",{className:"nf-error"},y):m==="beats"?h.beats?_.default.createElement(nc,{data:h.beats}):_.default.createElement(Ge,{title:"\u8FD8\u6CA1\u6709\u7EC6\u7EB2"},"\u7EE7\u7EED\u70BC\u5230\u300C\u7AE0\u8282\u8349\u7A3F\u300D\uFF0C\u4F1A\u6309\u7AE0\u751F\u6210\u573A\u666F\u5361\u3002"):m==="review"?h.review?_.default.createElement(Gr,{data:h.review}):_.default.createElement(Ge,{title:"\u8FD8\u6CA1\u6709\u5BA1\u6821\u7ED3\u679C"},"\u8349\u7A3F\u5199\u5B8C\u540E\uFF0C\u8FDE\u7EED\u6027\u5BA1\u6821\u4F1A\u9010\u7AE0\u7ED9\u610F\u89C1\u3002"):m==="summary"?h.summary?_.default.createElement("div",{className:"nf-prose"},_.default.createElement(nn,{text:h.summary})):_.default.createElement(Ge,{title:"\u8FD8\u6CA1\u6709\u6458\u8981"},"\u5199\u5B8C\u8349\u7A3F\u4F1A\u540C\u6B65\u751F\u6210\u6458\u8981\uFF0C\u4F9B\u540E\u9762\u51E0\u7AE0\u63A5\u7740\u5199\u3002"):!h.draft&&!S?_.default.createElement(Ge,{title:"\u8FD9\u4E00\u7AE0\u8FD8\u6CA1\u5199"},"\u7EE7\u7EED\u70BC\u5230\u300C\u7AE0\u8282\u8349\u7A3F\u300D\uFF0C\u4F1A\u4E00\u7AE0\u4E00\u7AE0\u5199\u51FA\u6765\u3002"):_.default.createElement("div",null,_.default.createElement("div",{className:"nf-editor-bar"},_.default.createElement("span",{className:"nf-muted",style:{fontSize:11}},`${wt(S)} \u5B57${U?" \xB7 \u6709\u672A\u4FDD\u5B58\u4FEE\u6539":""}`),_.default.createElement("span",{className:"nf-grow"}),C?_.default.createElement(_.default.Fragment,null,_.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>{z(R),B(!1)}},"\u653E\u5F03"),_.default.createElement(I,{size:"sm",variant:"primary",onClick:T,busy:$,disabled:!U,title:"\u4FDD\u5B58\u672C\u7AE0\u8349\u7A3F\uFF08\u2318S\uFF09"},"\u4FDD\u5B58")):_.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>B(!0)},me.pen,"\u7F16\u8F91")),C?_.default.createElement("textarea",{className:"nf-editor",value:S,spellCheck:!1,onChange:L=>z(L.target.value)}):_.default.createElement("div",{className:"nf-prose is-reading"},_.default.createElement(nn,{text:S})));return _.default.createElement("div",{className:"nf-chapter"},_.default.createElement("div",{className:"nf-chapter-head"},_.default.createElement("div",{className:"nf-chapter-crumbs"},_.default.createElement("button",{type:"button",className:"nf-btn nf-btn-quiet nf-btn-sm",onClick:c,title:"\u8FD4\u56DE\u5DE5\u4F5C\u53F0\uFF08Esc\uFF09"},me.back,"\u5DE5\u4F5C\u53F0"),_.default.createElement("span",{className:"nf-chapter-code"},a)),_.default.createElement("div",{className:"nf-chapter-titlerow"},_.default.createElement("h2",{ref:re,tabIndex:-1},oe?.title||`\u7B2C ${a.replace(/^ch0?/,"")} \u7AE0`),_.default.createElement("span",{className:"nf-grow"}),_.default.createElement(I,{size:"sm",variant:"primary",busy:N,disabled:!F||U,title:ee,onClick:P},me.plus,"\u7EED\u5199\u672C\u7AE0")),oe?.where||oe?.when||oe?.pov||Array.isArray(oe?.cast)&&oe.cast.length?_.default.createElement("div",{className:"nf-chapter-sub"},oe?.where?_.default.createElement("span",null,oe.where):null,oe?.when?_.default.createElement("span",null,oe.when):null,oe?.pov?_.default.createElement("span",null,oe.pov):null,Array.isArray(oe?.cast)&&oe.cast.length?_.default.createElement("span",null,`\u51FA\u573A\uFF1A${oe.cast.join("\u3001")}`):null):null),_.default.createElement("div",{className:"nf-tabs nf-flex nf-gap-[2px] nf-mb-[22px]",role:"tablist","aria-label":"\u7AE0\u8282\u5185\u5BB9",onKeyDown:L=>{L.key==="ArrowRight"&&(L.preventDefault(),Y(1)),L.key==="ArrowLeft"&&(L.preventDefault(),Y(-1))}},Sn.map(L=>_.default.createElement("button",{key:L.id,type:"button",role:"tab",id:`nf-tab-${L.id}`,"aria-selected":m===L.id,"aria-controls":"nf-chapter-panel",tabIndex:m===L.id?0:-1,className:`nf-tab${m===L.id?" is-active":""}`,onClick:()=>w(L.id)},L.label,fe[L.id]?_.default.createElement("small",null,fe[L.id]):null))),_.default.createElement("div",{role:"tabpanel",id:"nf-chapter-panel","aria-labelledby":`nf-tab-${m}`},ae()),Z||J?_.default.createElement("nav",{className:"nf-chapter-nav","aria-label":"\u7AE0\u8282\u5207\u6362"},Z?_.default.createElement("button",{type:"button",className:"is-prev",onClick:()=>u?.(Z.id,m)},_.default.createElement("small",null,"\u4E0A\u4E00\u7AE0"),_.default.createElement("span",null,`\u2190 ${Z.title||Z.id}`)):_.default.createElement("span",null),_.default.createElement("span",{className:"nf-chapter-nav-hint"},"Esc \u8FD4\u56DE \xB7 \u2318S \u4FDD\u5B58"),J?_.default.createElement("button",{type:"button",className:"is-next",onClick:()=>u?.(J.id,m)},_.default.createElement("small",null,"\u4E0B\u4E00\u7AE0"),_.default.createElement("span",null,`${J.title||J.id} \u2192`)):null):null)}var Vr="\u6B63\u5728\u8FD0\u884C\uFF0C\u5148\u53D6\u6D88\u6216\u7B49\u5B83\u8DD1\u5B8C";function rc(t){let e=Number(t?.estTokensIn)||0,n=Number(t?.estTokensOut)||0,r=Number(t?.retried)||0;if(!e&&!n)return"";let a=[`${vt(e)} \u8FDB`,`${vt(n)} \u51FA`];return r&&a.push(`\u91CD\u8BD5 ${r}`),a.join(" \xB7 ")}function ac({project:t,brief:e,outline:n,next:r,onOpenStage:a,onOpenChapter:i,book:s}){let[l,c]=f.default.useState(80),d=t?.params??{},u=Dt(n),m=u.find(R=>t?.stages?.draft?.items?.[R.id]!=="done")?.id,w=qr(u,{limit:l,currentId:m}),h=d.chapters??u.length??0,v=t?.stats?.drafted??0,y=t?.stats?.words??0,S=Zi(t),z=r.kind==="approve"?r.gateStage??r.stageId:r.stageId;return f.default.createElement(f.default.Fragment,null,f.default.createElement("div",{className:"nf-main-head nf-flex nf-items-end nf-gap-[12px] nf-mb-[8px]"},f.default.createElement("div",null,f.default.createElement("h2",{className:"nf-main-title"},t?.title||e?.title||"\u672A\u547D\u540D"),f.default.createElement("div",{className:"nf-main-sub"},f.default.createElement("span",{className:"nf-badge"},d.genre||"\u901A\u7528"),f.default.createElement("span",null,`${d.pov||"\u7B2C\u4E09\u4EBA\u79F0\u9650\u77E5"} \xB7 ${d.wordsPerChapter||3e3} \u5B57/\u7AE0`),t?.pendingReview?f.default.createElement("span",{className:"nf-badge nf-badge-accent"},"\u5F85\u786E\u8BA4"):null))),e?.logline?f.default.createElement("blockquote",{className:"nf-quote"},e.logline,f.default.createElement("small",null,"LOGLINE")):null,f.default.createElement("div",{className:`nf-next${r.kind==="done"?" is-done":""}`},f.default.createElement("span",{className:"nf-next-tag"},"\u4E0B\u4E00\u6B65"),f.default.createElement("b",null,r.kind==="done"?"\u5168\u90E8\u5B8C\u6210\uFF0C\u53EF\u4EE5\u5BFC\u51FA":r.kind==="approve"?"\u786E\u8BA4\u5BA1\u7A3F\u95E8":`${qi(r.stageId)} ${r.title}`),f.default.createElement("span",{className:"nf-next-detail"},r.detail),z&&r.kind!=="approve"?f.default.createElement("button",{type:"button",className:"nf-next-go",onClick:()=>a(z)},`\u5148\u770B${Ke[z]?.title??"\u8FD9\u4E00\u6B65"} \u2192`):null),s&&s.path?f.default.createElement("div",{className:"nf-book nf-flex nf-items-center nf-gap-[9px] nf-mt-[18px] nf-p-[7px_12px]"},f.default.createElement(me.book,{width:13,height:13}),f.default.createElement("span",{className:"nf-book-title"},"\u4E66\u7A3F\u5FEB\u7167"),f.default.createElement("span",{className:"nf-book-tag"},s.ready?"Markdown \xB7 Git":"\u672A\u751F\u6210"),f.default.createElement("code",{className:"nf-book-path nf-grow nf-truncate",title:s.path},s.path),f.default.createElement(I,{size:"sm",variant:"accent",busy:s.opening,disabled:!s.ready,title:s.ready?"\u5728\u8BBF\u8FBE / \u8D44\u6E90\u7BA1\u7406\u5668\u4E2D\u6253\u5F00\u4E66\u7A3F\u76EE\u5F55":"\u5148\u8DD1\u5B8C\u4E00\u6B21\u5199\u4F5C\uFF0C\u6216\u7528\u56DE\u586B\u811A\u672C\u8865\u5EFA\u4E66\u7A3F",onClick:s.onOpen},s.ready?"\u6253\u5F00\u76EE\u5F55":"\u8FD8\u6CA1\u751F\u6210")):null,f.default.createElement("div",{className:"nf-stats nf-grid nf-grid-cols-4 nf-gap-px nf-mt-[26px] [@media(max-width:640px)]:nf-grid-cols-2"},f.default.createElement("div",{className:"nf-stat"},f.default.createElement("span",null,"\u5168\u4E66\u8FDB\u5EA6"),f.default.createElement("b",null,`${S.percent}%`),f.default.createElement(an,{value:S.percent,total:100})),f.default.createElement("div",{className:"nf-stat"},f.default.createElement("span",null,"\u5DF2\u5199\u7AE0\u8282"),f.default.createElement("b",null,`${v}`,f.default.createElement("small",null,` / ${h} \u7AE0`))),f.default.createElement("div",{className:"nf-stat"},f.default.createElement("span",null,"\u6B63\u6587"),f.default.createElement("b",null,qn(y))),f.default.createElement("div",{className:"nf-stat"},f.default.createElement("span",null,"\u6A21\u578B\u8C03\u7528"),f.default.createElement("b",null,at(t?.stats?.calls??0),f.default.createElement("small",null," \u6B21")),f.default.createElement("small",{className:"nf-stat-sub"},rc(t?.stats)))),e?.theme||e?.promise||e?.ending?f.default.createElement("section",{className:"nf-section"},f.default.createElement("div",{className:"nf-section-title"},"\u6545\u4E8B\u6838\u5FC3"),f.default.createElement("dl",{className:"nf-flat-list nf-flex nf-flex-col"},e.theme?f.default.createElement("div",{className:"nf-flat-row nf-flex nf-items-baseline nf-gap-[12px] nf-p-[11px_2px]",key:"theme"},f.default.createElement("span",{className:"nf-flat-key"},"\u4E3B\u9898"),f.default.createElement("span",{className:"nf-flat-val"},e.theme)):null,e.promise?f.default.createElement("div",{className:"nf-flat-row nf-flex nf-items-baseline nf-gap-[12px] nf-p-[11px_2px]",key:"promise"},f.default.createElement("span",{className:"nf-flat-key"},"\u7C7B\u578B\u627F\u8BFA"),f.default.createElement("span",{className:"nf-flat-val"},e.promise)):null,e.ending?f.default.createElement("div",{className:"nf-flat-row nf-flex nf-items-baseline nf-gap-[12px] nf-p-[11px_2px]",key:"ending"},f.default.createElement("span",{className:"nf-flat-key"},"\u7ED3\u5C40\u65B9\u5411"),f.default.createElement("span",{className:"nf-flat-val"},e.ending)):null)):null,f.default.createElement("section",{className:"nf-section"},f.default.createElement("div",{className:"nf-section-title"},"\u7AE0\u8282",f.default.createElement("span",{className:"nf-muted",style:{letterSpacing:0,fontSize:11}},u.length?`\u5171 ${u.length} \u7AE0 \xB7 \u70B9\u4E00\u7AE0\u8BFB\u6B63\u6587`:"\u5927\u7EB2\u51FA\u6765\u540E\u5728\u8FD9\u91CC\u5217\u7AE0")),u.length?f.default.createElement("div",{className:"nf-chapter-list"},w.map(R=>{let C=u.indexOf(R)+1,B=R.id||`ch${String(C).padStart(2,"0")}`,$=t?.stages?.draft?.items?.[B];return f.default.createElement("button",{type:"button",className:"nf-chapter-row nf-grid nf-grid-cols-[42px_minmax(0,1fr)_auto] nf-items-center nf-gap-[10px] nf-w-full nf-text-left nf-p-[11px_4px]",key:B,onClick:()=>i(B,$==="done"?"draft":"beats")},f.default.createElement("span",{className:"nf-chapter-id"},B),f.default.createElement("span",{className:"nf-chapter-title"},R.title||`\u7B2C ${C} \u7AE0`),f.default.createElement("span",{className:`nf-badge ${$==="done"?"nf-badge-ok":"nf-badge-muted"}`},$==="done"?"\u5DF2\u5199":Xt[$]??"\u672A\u5199"))}),w.length<u.length?f.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>c(R=>R+80)},`\u5C55\u5F00\u66F4\u591A\u7AE0\u8282\uFF08${u.length-w.length}\uFF09`):null):f.default.createElement("p",{className:"nf-muted"},"\u8FD8\u6CA1\u6709\u5927\u7EB2\u3002\u70B9\u53F3\u4E0A\u89D2\u300C\u7EE7\u7EED\u300D\uFF0C\u5148\u70BC\u6545\u4E8B\u6838\u4E0E\u5927\u7EB2\u3002")))}function ic({project:t,outline:e,stage:n,onOpen:r}){let[a,i]=f.default.useState(80),s=Dt(e),l=t?.stages?.[n.id]?.items??{},c=s.find(u=>l[u.id]!=="done")?.id,d=qr(s,{limit:a,currentId:c});return s.length?f.default.createElement(f.default.Fragment,null,f.default.createElement("div",{className:"nf-chapter-list"},d.map(u=>{let m=s.indexOf(u)+1,w=u.id||`ch${String(m).padStart(2,"0")}`,h=l[w]??"pending",v=n.id==="review"?"review":n.id==="draft"&&h!=="done"?"beats":"draft";return f.default.createElement("button",{key:w,type:"button",className:"nf-chapter-row nf-grid nf-grid-cols-[42px_minmax(0,1fr)_auto] nf-items-center nf-gap-[10px] nf-w-full nf-text-left nf-p-[11px_4px]",onClick:()=>r(w,v)},f.default.createElement("span",{className:"nf-chapter-id"},w),f.default.createElement("span",{className:"nf-chapter-title"},u.title||`\u7B2C ${m} \u7AE0`,f.default.createElement("small",null,[u.goal,u.hook].filter(Boolean).join(" \xB7 "))),f.default.createElement("span",{className:"nf-chapter-tail"},f.default.createElement("span",{className:"nf-badge nf-badge-muted"},Xt[h]??h),f.default.createElement(me.chevron,{width:12,height:12})))})),d.length<s.length?f.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>i(u=>u+80)},`\u5C55\u5F00\u66F4\u591A\u7AE0\u8282\uFF08${s.length-d.length}\uFF09`):null):f.default.createElement(Ge,{title:"\u8FD8\u6CA1\u6709\u7AE0\u8282"},"\u5927\u7EB2\u5B8C\u6210\u540E\uFF0C\u8FD9\u4E00\u9636\u6BB5\u4F1A\u6309\u7AE0\u9010\u4E2A\u63A8\u8FDB\u3002")}function sc({stageId:t,onSelect:e}){let n=ue.findIndex(i=>i.id===t),r=n>0?ue[n-1]:null,a=n>=0&&n<ue.length-1?ue[n+1]:null;return!r&&!a?null:f.default.createElement("nav",{className:"nf-stage-nav","aria-label":"\u9636\u6BB5\u5BFC\u822A"},r?f.default.createElement("button",{type:"button",className:"is-prev",onClick:()=>e(r.id)},f.default.createElement("small",null,"\u4E0A\u4E00\u6B65"),f.default.createElement("span",null,`\u2190 ${r.title}`)):f.default.createElement("span",null),a?f.default.createElement("button",{type:"button",className:"is-next",onClick:()=>e(a.id)},f.default.createElement("small",null,"\u4E0B\u4E00\u6B65"),f.default.createElement("span",null,`${a.title} \u2192`)):null)}function oc({project:t,outline:e,selected:n,onOpenChapter:r,artifact:a,loading:i,error:s,onRetry:l,onSelect:c,onRunStage:d,running:u,starting:m,gate:w}){let h=Ke[n],v=t?.stages?.[n]?.status??"idle",y=!!h&&v!=="done"&&n!=="revise",S=u||m||!!w,z=w?"\u5148\u5904\u7406\u9876\u90E8\u7684\u5BA1\u7A3F\u95E8":u?Vr:m?"\u6B63\u5728\u542F\u52A8\u2026":`\u53EA\u70BC\u300C${h?.title??n}\u300D\u8FD9\u4E00\u6B65`,R=f.default.createElement("div",{className:"nf-main-head nf-flex nf-items-end nf-gap-[12px] nf-mb-[8px]"},f.default.createElement("div",null,f.default.createElement("h2",{className:"nf-main-title"},h?`${ue.findIndex(B=>B.id===n)+1}. ${h.title}`:n),f.default.createElement("div",{className:"nf-main-sub"},f.default.createElement(kt,{status:v}),f.default.createElement("span",null,Xt[v]??v),h?.note?f.default.createElement("span",null,h.note):null)),y&&a?f.default.createElement(I,{size:"sm",variant:"accent",onClick:()=>d(n),disabled:S,title:z},me.play,v==="idle"?"\u70BC\u8FD9\u4E00\u6B65":"\u63A5\u7740\u70BC\u8FD9\u4E00\u6B65"):n==="revise"&&v!=="done"?f.default.createElement("span",{className:"nf-muted",style:{fontSize:11,maxWidth:220,lineHeight:1.6}},"\u4FEE\u8BA2\u4F1A\u8986\u76D6\u8349\u7A3F\uFF1A\u7528\u9876\u680F\u300C\u91CD\u8DD1\u672C\u6B65\u300D\u5E76\u786E\u8BA4\u3002"):null),C;return h?.each?C=f.default.createElement(ic,{project:t,outline:e,stage:h,onOpen:r}):i?C=f.default.createElement("div",{className:"nf-loading"},f.default.createElement(Ot),"\u53D6\u4EA7\u7269\u4E2D\u2026"):s?C=f.default.createElement("div",{className:"nf-error"},s,f.default.createElement("div",{style:{marginTop:10}},f.default.createElement(I,{size:"sm",variant:"quiet",onClick:l},"\u91CD\u8BD5"))):a?C=f.default.createElement(Wr,{artifact:a,onOpenChapter:r}):C=f.default.createElement(Ge,{title:"\u8FD9\u4E00\u9636\u6BB5\u8FD8\u6CA1\u4EA7\u51FA"},h?.note?`\u300C${h.title}\u300D\u4F1A\u5E72\u8FD9\u4EF6\u4E8B\uFF1A${h.note}`:"\u70B9\u4E0B\u9762\u7684\u6309\u94AE\uFF0C\u8BA9\u7089\u5B50\u628A\u5B83\u70BC\u51FA\u6765\u3002",y?f.default.createElement(f.default.Fragment,null,f.default.createElement("div",{style:{marginTop:18}},f.default.createElement(I,{variant:"accent",onClick:()=>d(n),disabled:S,title:z},me.play,`\u70BC\u300C${h?.title??n}\u300D`)),w?f.default.createElement("p",{className:"nf-muted",style:{marginTop:10}},"\u9876\u4E0A\u8FD8\u6709\u4E00\u9053\u5BA1\u7A3F\u95E8\uFF0C\u5148\u786E\u8BA4\u518D\u5355\u72EC\u70BC\u8FD9\u4E00\u6B65\u3002"):null):f.default.createElement("p",{className:"nf-muted",style:{marginTop:14}},n==="revise"?"\u4FEE\u8BA2\u4F1A\u8986\u76D6\u5DF2\u6709\u8349\u7A3F\uFF1A\u7528\u9876\u680F\u300C\u91CD\u8DD1\u672C\u6B65\u300D\u5E76\u5728\u786E\u8BA4\u540E\u6267\u884C\u3002":"\u8FD9\u4E00\u6B65\u6682\u65F6\u6CA1\u6709\u53EF\u5355\u72EC\u542F\u52A8\u7684\u52A8\u4F5C\u3002")),f.default.createElement(f.default.Fragment,null,R,C,f.default.createElement(sc,{stageId:n,onSelect:c}))}function lc({available:t,legacy:e,artifact:n,loading:r,error:a,onRetry:i}){let s=f.default.createElement("div",{className:"nf-main-head nf-flex nf-items-end nf-gap-[12px] nf-mb-[8px]"},f.default.createElement("div",null,f.default.createElement("h2",{className:"nf-main-title"},"\u6B63\u5178 \xB7 \u8FDE\u7EED\u6027"),f.default.createElement("div",{className:"nf-main-sub"},f.default.createElement("span",null,"\u4E8B\u5B9E\u3001\u672A\u56DE\u6536\u7EBF\u7D22\u4E0E\u4EBA\u7269\u72B6\u6001\uFF0C\u8DE8\u7AE0\u4E00\u81F4\u6027\u7684\u5E95\u7A3F")))),l;return e&&!t?l=f.default.createElement(Ge,{title:"v1 \u9879\u76EE\u6CA1\u6709 canon\uFF08\u7528\u8D26\u672C\uFF09"},"\u8FD9\u672C\u4E66\u4ECD\u662F v1 \u8D26\u672C\u5F62\u72B6\u3002\u8DD1\u4E00\u6B21\u300C\u7EE7\u7EED\u300D\u4F1A\u6309 v2 \u6B63\u5178\u91CD\u5EFA\uFF1B\u65E7\u8D26\u672C\u4E0D\u4F1A\u88AB\u5220\u9664\u3002"):r?l=f.default.createElement("div",{className:"nf-loading"},f.default.createElement(Ot),"\u53D6\u6B63\u5178\u4E2D\u2026"):a?l=f.default.createElement("div",{className:"nf-error"},a,f.default.createElement("div",{style:{marginTop:10}},f.default.createElement(I,{size:"sm",variant:"quiet",onClick:i},"\u91CD\u8BD5"))):n?l=f.default.createElement(Wr,{artifact:n}):l=f.default.createElement(Ge,{title:"\u6B63\u5178\u8FD8\u6CA1\u5EFA"},"\u5927\u7EB2\u843D\u7EB8\u540E\uFF0C\u6B63\u5178\u4F1A\u968F\u5199\u4F5C\u81EA\u52A8\u7D2F\u79EF\uFF1B\u4E5F\u53EF\u4EE5\u70B9\u300C\u7EE7\u7EED\u300D\u8BA9\u5B83\u8865\u79CD\u3002"),f.default.createElement(f.default.Fragment,null,s,l)}function cc({onExport:t,busy:e}){let[n,r]=f.default.useState(!1),a=f.default.useRef(null);f.default.useEffect(()=>{if(!n)return;let s=c=>{a.current&&!a.current.contains(c.target)&&r(!1)},l=c=>{c.key==="Escape"&&(r(!1),c.stopPropagation())};return document.addEventListener("mousedown",s),document.addEventListener("keydown",l),()=>{document.removeEventListener("mousedown",s),document.removeEventListener("keydown",l)}},[n]);let i=s=>{r(!1),t(s)};return f.default.createElement("div",{className:"nf-menu-wrap nf-relative",ref:a},f.default.createElement(I,{variant:"quiet",onClick:()=>r(s=>!s),busy:e,"aria-expanded":n,"aria-haspopup":"menu","aria-label":"\u5BFC\u51FA"},me.download,"\u5BFC\u51FA"),n?f.default.createElement("div",{className:"nf-menu",role:"menu"},f.default.createElement("button",{type:"button",role:"menuitem",onClick:()=>i("markdown")},"Markdown",f.default.createElement("small",null,".md \xB7 \u4FBF\u4E8E\u7EE7\u7EED\u7F16\u8F91")),f.default.createElement("button",{type:"button",role:"menuitem",onClick:()=>i("epub")},"EPUB",f.default.createElement("small",null,".epub \xB7 \u9605\u8BFB\u5668\u76F4\u8BFB"))):null)}function ns({projectId:t,onBack:e,notify:n}){let[r,a]=f.default.useState(()=>Vi(t)??"overview"),i=r==="overview"?null:za[r]??null,{project:s,artifacts:l,brief:c,outline:d,loading:u,error:m,retry:w,readArtifact:h,writeArtifact:v,continueChapter:y,openBook:S,exportProject:z,bookPath:R,bookReady:C,opening:B,artifact:$,artifactLoading:T,artifactError:N,refreshArtifact:P,runData:ee}=Fi(t,i),{run:F,events:U,starting:Y,cancelling:re,settling:K,error:se,start:oe,cancel:Z,resume:J,approveReview:fe}=ee,ae=F?.status==="running",L=Vn(s);f.default.useEffect(()=>{ji(t,r)},[t,r]);let[pe,A]=f.default.useState(!1),[X,ye]=f.default.useState(!1),[q,Be]=f.default.useState(!1),on=s?.pendingReview?.at??null;f.default.useEffect(()=>{Be(!1)},[on]);let[Ee,Fe]=f.default.useState(null),[ut,dt]=f.default.useState(!1),Mt=f.default.useRef(null),Bt=f.default.useRef(null),Et=f.default.useRef(null);f.default.useEffect(()=>{if(!ut)return;let V=ze=>{Bt.current&&!Bt.current.contains(ze.target)&&dt(!1)},xe=ze=>{ze.key==="Escape"&&dt(!1)};return document.addEventListener("mousedown",V),document.addEventListener("keydown",xe),()=>{document.removeEventListener("mousedown",V),document.removeEventListener("keydown",xe)}},[ut]),f.default.useEffect(()=>{dt(!1)},[r,Ee]),f.default.useEffect(()=>{ut&&Bt.current?.querySelector(".nf-confirm button")?.focus?.()},[ut]),f.default.useEffect(()=>{Mt.current&&(Mt.current.scrollTop=0)},[r,Ee?.id]);let le=async()=>{if(C)try{await S(),n("\u5DF2\u5728\u6587\u4EF6\u7BA1\u7406\u5668\u4E2D\u6253\u5F00\u4E66\u7A3F\u76EE\u5F55","ok")}catch(V){n(V?.message||"\u6253\u5F00\u76EE\u5F55\u5931\u8D25","error")}},ln=f.default.useCallback(V=>(Et.current=V,()=>{Et.current===V&&(Et.current=null)}),[]),ie=f.default.useCallback(async()=>{let V=Et.current;if(!V)return!0;try{return await V()&&n("\u79BB\u5F00\u524D\u5DF2\u81EA\u52A8\u4FDD\u5B58\u8349\u7A3F","ok"),!0}catch(xe){return n("\u8349\u7A3F\u81EA\u52A8\u4FDD\u5B58\u5931\u8D25\uFF0C\u5DF2\u7559\u5728\u672C\u7AE0\uFF1A"+xe.message,"error"),!1}},[n]),et=async V=>{await ie()&&V()},$e=(V,xe="beats")=>et(()=>Fe({id:V,tab:xe})),it=async V=>{await et(()=>{Fe(null),a(V)})},Ft=async(V,xe)=>{if(await ie())try{await V(),Fe(null),n(xe,"ok")}catch(ze){n(ze.message,"error")}},We=()=>Ft(()=>J(s),"\u5DF2\u5F00\u7089\uFF0C\u7EE7\u7EED\u70BC"),Tn=V=>{if(s?.pendingReview){n("\u5148\u5904\u7406\u9876\u90E8\u7684\u5BA1\u7A3F\u95E8\uFF0C\u518D\u5355\u72EC\u70BC\u8FD9\u4E00\u6B65","error");return}let xe=Ke[V];Ft(()=>oe({from:V,to:V,autoApprove:!s?.params?.reviewGate,window:10}),`\u5DF2\u5F00\u70BC\u300C${xe?.title??V}\u300D`)},cn=()=>{if(dt(!1),r==="overview"||r==="canon")return;if(s?.pendingReview){n("\u5148\u5904\u7406\u9876\u90E8\u7684\u5BA1\u7A3F\u95E8\uFF0C\u518D\u91CD\u8DD1\u8FD9\u4E00\u6B65","error");return}let V=r==="revise"?"draft":r,xe=Object.keys(s?.artifacts??{}).filter(lt=>lt.startsWith(`${V}/`)).map(lt=>lt.slice(V.length+1)).filter(lt=>lt&&!lt.includes("/")),ze={from:r,to:r,force:!0,autoApprove:!s?.params?.reviewGate};xe.length&&(ze.items=xe,ze.window=Math.min(200,Math.max(10,xe.length))),Ft(()=>oe(ze),`\u91CD\u8DD1\u300C${Ke[r]?.title??r}\u300D`)},_n=async()=>{ye(!0);try{if(!await ie())return;await fe({autoApprove:!s?.params?.reviewGate}),Be(!0),Fe(null),n("\u5BA1\u7A3F\u95E8\u5DF2\u653E\u884C\uFF0C\u7EE7\u7EED\u70BC","ok")}catch(V){n(V.message,"error")}finally{ye(!1)}},fn=()=>L.kind==="approve"?_n():We(),Ve=async()=>{try{await Z(),n("\u5DF2\u8BF7\u6C42\u53D6\u6D88\uFF0C\u7B49\u5F53\u524D\u8FD9\u4E00\u6B65\u6536\u5C3E","ok")}catch(V){n(V.message,"error")}},st=async V=>{A(!0);try{let ze=await z(V)??{};n(ze.filename?`\u5DF2\u5BFC\u51FA ${ze.filename}\uFF08\u4FDD\u5B58\u5728 ${ze.path}\uFF09`:"\u5DF2\u5BFC\u51FA","ok")}catch(xe){n(xe.message,"error")}finally{A(!1)}};if(u)return f.default.createElement("div",{className:"nf-loading",style:{padding:"120px 0"}},f.default.createElement(Ot),"\u5F00\u5377\u4E2D\u2026");if(m)return f.default.createElement("div",{style:{maxWidth:640,margin:"80px auto"}},f.default.createElement("div",{className:"nf-error"},m),f.default.createElement("div",{style:{marginTop:14,display:"flex",gap:10}},f.default.createElement(I,{variant:"quiet",onClick:e},"\u8FD4\u56DE\u4E66\u67B6"),f.default.createElement(I,{variant:"primary",onClick:w},"\u91CD\u8BD5")));if(!s)return null;let Re=s.pendingReview,An=s.params??{},Ut=r==="overview"?"\u603B\u89C8":r==="canon"?"\u6B63\u5178 \xB7 \u8FDE\u7EED\u6027":Ke[r]?.title??r,St=!!l.canon,Ht=!!l.ledger,ot=ae||Y||r==="overview"||r==="canon"||!!Ee||!!s?.pendingReview,qt=Ee?f.default.createElement(ts,{projectId:t,readArtifact:h,writeArtifact:v,continueChapter:y,project:s,chapterId:Ee.id,initialTab:Ee.tab,outline:d,notify:n,registerFlush:ln,onOpenChapter:$e,onBack:()=>et(()=>Fe(null))}):r==="overview"?f.default.createElement(ac,{project:s,brief:c,outline:d,next:L,onOpenStage:it,onOpenChapter:$e,book:{path:R,ready:C,opening:B,onOpen:le}}):r==="canon"?f.default.createElement(lc,{available:St,legacy:Ht,artifact:$,loading:T,error:N,onRetry:P}):f.default.createElement(oc,{project:s,outline:d,selected:r,artifact:$,loading:T,error:N,onOpenChapter:$e,onRetry:P,onSelect:it,onRunStage:Tn,running:ae,starting:Y,gate:!!Re});return f.default.createElement("div",{className:"nf-workbench nf-flex-auto nf-min-h-0 nf-grid nf-grid-cols-[252px_minmax(0,1fr)_318px] [@media(max-width:1080px)]:nf-grid-cols-[216px_minmax(0,1fr)]"},f.default.createElement(Xi,{project:s,selected:r,hasCanon:St,hasLedger:Ht,onCanon:async()=>{await et(()=>{Fe(null),a("canon")})},onSelect:it,onOverview:async()=>{await et(()=>{Fe(null),a("overview")})}}),f.default.createElement("main",{className:"nf-main nf-min-h-0 nf-overflow-y-auto nf-overscroll-contain",ref:Mt},f.default.createElement("div",{className:"nf-main-inner nf-max-w-[780px] nf-mx-auto nf-my-0 nf-p-[34px_38px_100px] [@media(max-width:720px)]:nf-p-[24px_20px_80px]"},f.default.createElement("div",{className:"nf-main-top nf-flex nf-items-center nf-flex-wrap nf-gap-[8px] nf-mb-[20px] nf-min-h-[30px]"},f.default.createElement("button",{type:"button",className:"nf-btn nf-btn-quiet nf-btn-sm",onClick:async()=>{await et(e)}},me.back,"\u4E66\u67B6"),f.default.createElement("span",{className:"nf-muted",style:{fontSize:11}},"/"),f.default.createElement("span",{style:{fontSize:12,color:"var(--nf-ink-2)"}},Ee?`\u7B2C ${Ee.id.replace(/^ch0?/,"")} \u7AE0`:Ut),f.default.createElement("span",{className:"nf-grow"}),Ee&&(F?.status==="error"||se)?f.default.createElement(I,{size:"sm",variant:"danger",onClick:We,busy:Y,title:se||"\u4E0A\u4E00\u6B65\u6CA1\u6709\u8DD1\u5B8C"},"\u8FD0\u884C\u4E2D\u65AD \xB7 \u91CD\u8BD5"):null,Re&&q&&!Ee&&!ae?f.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>Be(!1),title:"\u5BA1\u7A3F\u95E8\u8FD8\u505C\u7740\uFF1A\u70B9\u5F00\u91CD\u65B0\u786E\u8BA4"},"\u5F85\u786E\u8BA4"):null,F?.status==="running"||K?f.default.createElement("div",{className:"nf-runbar"},f.default.createElement(kt,{status:K?"idle":"running"}),f.default.createElement("span",{className:"nf-runbar-label"},K?"\u6536\u5C3E\u4E2D\u2026":F?.current?.label||"\u8FD0\u884C\u4E2D\u2026"),f.default.createElement("span",{className:"nf-muted",style:{fontSize:10.5}},`${F?.progress?.done??0} / ${F?.progress?.total||"\u2014"}`),f.default.createElement(I,{size:"sm",variant:"danger",onClick:Ve,disabled:F?.status!=="running",busy:re},"\u53D6\u6D88")):null,f.default.createElement(I,{size:"sm",variant:Ee?"quiet":"primary",onClick:fn,busy:Y||X,disabled:ae||L.kind==="done","aria-label":L.kind==="done"?"\u5168\u90E8\u5B8C\u6210":`\u7EE7\u7EED\u4E0B\u4E00\u6B65\uFF1A${L.kind==="approve"?"\u786E\u8BA4\u5BA1\u7A3F\u95E8":L.title}`,title:ae?Vr:L.detail},me.play,Hi(L,ae)),f.default.createElement("div",{className:"nf-menu-wrap nf-relative",ref:Bt},f.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>dt(V=>!V),disabled:ot,"aria-expanded":ut,"aria-haspopup":"dialog",title:ot?Ee?"\u5148\u8FD4\u56DE\u5DE5\u4F5C\u53F0\u518D\u91CD\u8DD1":s?.pendingReview?"\u5148\u5904\u7406\u9876\u90E8\u7684\u5BA1\u7A3F\u95E8":ae?Vr:"\u5148\u5728\u5DE6\u4FA7\u9009\u4E00\u4E2A\u9636\u6BB5":"\u91CD\u8DD1\u8FD9\u4E00\u6B65\uFF1B\u4F1A\u8986\u76D6\u8FD9\u4E00\u6B65\u5DF2\u6709\u7684\u4EA7\u7269"},me.refresh,"\u91CD\u8DD1\u672C\u6B65"),ut?f.default.createElement("div",{className:"nf-menu nf-confirm",role:"dialog","aria-label":"\u786E\u8BA4\u91CD\u8DD1"},f.default.createElement("b",null,`\u91CD\u8DD1\u300C${Ke[r]?.title??r}\u300D\uFF1F`),f.default.createElement("p",null,"\u8FD9\u4E00\u6B65\u5DF2\u6709\u7684\u4EA7\u7269\u4F1A\u88AB\u91CD\u65B0\u751F\u6210\u8986\u76D6\uFF1B\u7AE0\u8282\u6B63\u6587\u4E0E\u6458\u8981\u4E0D\u4F1A\u4E22\uFF0C\u4F46\u5F53\u524D\u7248\u672C\u4F1A\u88AB\u66FF\u6362\u3002"),f.default.createElement("div",{className:"nf-confirm-actions"},f.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>dt(!1)},"\u53D6\u6D88"),f.default.createElement(I,{size:"sm",variant:"danger",onClick:cn},"\u786E\u8BA4\u91CD\u8DD1"))):null),f.default.createElement(cc,{onExport:st,busy:pe})),(F?.status==="error"||se)&&!Ee?f.default.createElement("div",{className:"nf-banner nf-banner-error nf-flex nf-items-center nf-gap-[12px] nf-p-[10px_22px]",role:"alert"},f.default.createElement("div",null,f.default.createElement("b",null,F?.status==="error"?"\u8FD0\u884C\u4E2D\u65AD":"\u8FD0\u884C\u51FA\u9519"),f.default.createElement("p",null,se||F?.error?.message||"\u4E0A\u4E00\u6B65\u6CA1\u6709\u8DD1\u5B8C\uFF0C\u53EF\u4EE5\u91CD\u8BD5\u3002")),f.default.createElement("div",{style:{display:"flex",gap:8,flexShrink:0,alignItems:"center"}},L.kind==="done"?f.default.createElement("span",{className:"nf-muted",style:{fontSize:11}},"\u6CA1\u6709\u53EF\u91CD\u8BD5\u7684\u6B65\u9AA4\uFF0C\u53EF\u76F4\u63A5\u5BFC\u51FA\u3002"):f.default.createElement(I,{size:"sm",variant:"accent",onClick:We,busy:Y},"\u4ECE\u4E0B\u4E00\u6B65\u91CD\u8BD5"))):null,Re&&!q&&!Ee&&F?.status!=="running"?f.default.createElement("div",{className:"nf-banner nf-flex-none nf-flex nf-items-center nf-gap-[12px] nf-p-[10px_22px]"},f.default.createElement("div",null,f.default.createElement("b",null,`${Ke[Re.stage]?.title??"\u8FD9\u4E00\u6B65"}\u5DF2\u5C31\u7EEA\uFF0C\u7EE7\u7EED\uFF1F`),f.default.createElement("p",null,Re.stage==="outline"?"\u5927\u7EB2\u4E0E\u8D26\u672C\u5DF2\u7ECF\u843D\u7EB8\u3002\u70B9\u53F3\u4E0A\u89D2\u300C\u786E\u8BA4\u5E76\u7EE7\u7EED\u300D\u63A8\u8FDB\uFF1B\u4E5F\u53EF\u4EE5\u5148\u770B\u8FD9\u4E00\u6B65\u6539\u4E24\u7B14\u3002":Re.stage==="draft"?"\u8FD9\u4E00\u6279\u8349\u7A3F\u4E0E\u5BA1\u6821\u5DF2\u7ECF\u5B8C\u6210\u3002\u70B9\u53F3\u4E0A\u89D2\u300C\u786E\u8BA4\u5E76\u7EE7\u7EED\u300D\u7EE7\u7EED\u4FEE\u8BA2\uFF1B\u4E5F\u53EF\u4EE5\u5148\u770B\u8FD9\u4E00\u6B65\u3002":"\u8FD9\u4E00\u6B65\u5DF2\u7ECF\u8DD1\u5B8C\u3002\u70B9\u53F3\u4E0A\u89D2\u300C\u786E\u8BA4\u5E76\u7EE7\u7EED\u300D\u63A8\u8FDB\uFF1B\u4E5F\u53EF\u4EE5\u5148\u770B\u8FD9\u4E00\u6B65\u3002")),f.default.createElement("div",{style:{display:"flex",gap:8,flexShrink:0}},f.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>{Be(!0),Fe(null),a(Re.stage??"overview")}},`\u5148\u770B${Ke[Re.stage]?.title??"\u8FD9\u4E00\u6B65"}`),f.default.createElement(I,{size:"sm",variant:"quiet",onClick:()=>Be(!0)},"\u6536\u8D77\u63D0\u793A"))):null,qt)),f.default.createElement(Qi,{run:F,events:U,error:se,cancelling:re,onCancel:Ve}))}var yt=_e(require("react"),1);function rs(){let[t,e]=yt.default.useState(null);return yt.default.useEffect(()=>{let n=!0;return Ra().then(r=>{n&&e(r)}).catch(()=>{}),()=>{n=!1}},[]),t}function as(t){let[e,n]=yt.default.useState(null),[r,a]=yt.default.useState(!1),[i,s]=yt.default.useState(""),l=e&&Array.isArray(e.active)?e.active:[],c=e&&typeof e.latest=="string"?e.latest:"",d=!!(c&&l.includes(c));yt.default.useEffect(()=>{let m=!0;return Aa().then(w=>{m&&n(w)}).catch(()=>{m&&n(null)}),()=>{m=!1}},[]);let u=yt.default.useCallback(async()=>{if(!r){a(!0);try{let m=d?await dr({enabled:!1,conversationId:c}):await dr({enabled:!0});n(m),s(""),t(d?Ue.toolsClosed:Ue.toolsOpened)}catch(m){let w=m?.code==="NO_SESSION"?Ue.toolsNeedSession:m?.message||"\u5207\u6362\u5BF9\u8BDD\u5DE5\u5177\u5931\u8D25";s(w),t(w,"error")}finally{a(!1)}}},[c,t,r,d]);return{toolsOn:d,toolsBusy:r,toolsError:i,toggleTools:u}}function fc(){return ne.default.createElement("span",{"aria-hidden":!0,style:{width:30,height:30,flex:"none",display:"grid",placeItems:"center",border:"1px solid var(--nf-cinnabar)",color:"var(--nf-cinnabar)",fontFamily:"var(--nf-serif)",fontSize:16,lineHeight:1,background:"var(--nf-cinnabar-soft)",borderRadius:2}},"\u58A8")}var pc="dsh-novel-forge",jr=null;function is(t){jr=t}function uc(){let t=jr&&jr.ctx;if(!t||typeof t.get!="function")return!1;try{let e=t.get("pluginNavigation");if(e&&typeof e.openBundle=="function")return e.openBundle(pc),!0}catch{}return!1}function dc(){let t=rs();if(!t||t.updateAvailable!==!0||typeof t.latest!="string")return null;let e=typeof t.homepage=="string"?t.homepage:"https://github.com/Feahter/dsh-plugins",n=String(Ue.updateTip||"").replace("{version}",`v${t.latest}`);return ne.default.createElement("a",{className:"nf-version",href:e,target:"_blank",rel:"noreferrer",title:n,"aria-label":n,onClick:r=>{r.metaKey||r.ctrlKey||r.shiftKey||r.altKey||uc()&&r.preventDefault()}},ne.default.createElement("span",{className:"nf-version-label"},Ue.updateLabel),ne.default.createElement("span",{className:"nf-version-number"},`\u2191 v${t.latest}`))}function ss({onExit:t}){let[e,n]=ne.default.useState({name:"list"}),[r,a]=ne.default.useState(null),i=ne.default.useCallback((h,v="ok")=>{a({id:Date.now(),message:h,kind:v})},[]),s=ne.default.useCallback(()=>a(null),[]),{toolsOn:l,toolsBusy:c,toolsError:d,toggleTools:u}=as(i),m;e.name==="create"?m=ne.default.createElement("div",{className:"nf-scroll"},ne.default.createElement(Mi,{onCancel:()=>n({name:"list"}),onCreated:h=>n({name:"workbench",projectId:h}),notify:i})):e.name==="workbench"?m=ne.default.createElement(ns,{projectId:e.projectId,onBack:()=>n({name:"list"}),notify:i}):m=ne.default.createElement("div",{className:"nf-scroll"},ne.default.createElement(Ci,{onOpen:h=>n({name:"workbench",projectId:h}),onNew:()=>n({name:"create"}),notify:i}));let w=ne.default.useRef(null);return ne.default.useEffect(()=>{let h=w.current;if(!h||typeof window>"u")return;let v=()=>{let z=h.parentElement;if(!z)return;let R=z.getBoundingClientRect();if(R.width<1||R.height<1)return;let C=Math.max(0,Math.round(R.top)),B=Math.round(R.left),$=Math.round(R.width),T=Math.round(Math.min(R.bottom,window.innerHeight)-C);if(T<120)return;let N=h.getBoundingClientRect();Math.abs(N.top-C)<=1&&Math.abs(N.left-B)<=1&&Math.abs(N.width-$)<=1&&Math.abs(N.height-T)<=1||(h.style.position="fixed",h.style.top=`${C}px`,h.style.left=`${B}px`,h.style.width=`${$}px`,h.style.height=`${T}px`)};v(),window.addEventListener("resize",v);let y=typeof ResizeObserver=="function"?new ResizeObserver(v):null,S=h.parentElement;return y&&S&&y.observe(S),()=>{window.removeEventListener("resize",v),y?.disconnect()}},[]),ne.default.createElement("div",{className:"nf-root",ref:w},ne.default.createElement("header",{className:"nf-top nf-flex-none nf-items-center nf-gap-[12px] nf-h-[58px] nf-px-[22px] nf-relative nf-z-[8] nf-flex"},ne.default.createElement(fc),ne.default.createElement("div",{className:"nf-brand nf-flex nf-flex-col nf-gap-0 nf-leading-[1.2]"},ne.default.createElement("b",null,"\u58A8\u7089"),ne.default.createElement("small",null,"NOVEL FORGE \xB7 \u957F\u7BC7\u6D41\u6C34\u7EBF")),ne.default.createElement("span",{className:"nf-top-rule nf-w-px nf-h-[22px] nf-mx-[4px] nf-my-0"}),ne.default.createElement("span",{style:{fontSize:11,color:"var(--nf-ink-3)",letterSpacing:".06em"}},"\u4E00\u53E5\u8BDD\u8FDB\uFF0C\u957F\u7BC7\u51FA\u3002"),ne.default.createElement("span",{className:"nf-grow"}),ne.default.createElement("div",{className:"nf-top-actions nf-flex nf-items-center nf-gap-[8px]"},ne.default.createElement("button",{type:"button",className:l?"nf-btn nf-btn-sm nf-btn-accent":"nf-btn nf-btn-sm",onClick:u,disabled:c,"aria-pressed":l,"aria-label":l?Ue.toolsOn:Ue.toolsOff,title:d||Ue.toolsHint},l?Ue.toolsOn:Ue.toolsOff),ne.default.createElement("button",{type:"button",className:"nf-icon-btn",onClick:t,"aria-label":Ue.backToChat},me.back,"\u8FD4\u56DE\u5BF9\u8BDD")),ne.default.createElement(dc)),m,ne.default.createElement(Ni,{toast:r,onDismiss:s}))}var mc=String.raw`
.nf-root{
  --nf-paper: #f7f4ee;
  --nf-paper-2: #fbf9f4;
  --nf-card: #fffdf8;
  --nf-card-2: #f1ece1;
  --nf-ink: #1f1d1a;
  --nf-ink-2: #5c574e;
  --nf-ink-3: #746e62;
  --nf-line: #e2dbcd;
  --nf-line-2: #d2c8b5;
  --nf-cinnabar: #b23a2f;
  --nf-cinnabar-2: #8f2c23;
  --nf-magenta: #a83268;
  --nf-cinnabar-soft: rgba(178, 58, 47, .07);
  --nf-radius-sm: 2px; --nf-radius-md: 4px; --nf-radius-lg: 8px;
  --nf-focus-width: 2px; --nf-focus-offset: 2px;
  --nf-space-1: 4px; --nf-space-2: 8px; --nf-space-3: 12px;
  --nf-space-4: 16px; --nf-space-5: 24px; --nf-space-6: 32px;
  --nf-space-7: 40px; --nf-space-8: 48px;
  --nf-text-xs: 12px; --nf-text-sm: 13px; --nf-text-md: 15px;
  --nf-text-lg: 16px; --nf-text-xl: 20px; --nf-text-2xl: 32px; --nf-text-3xl: 40px;
  --nf-dur-fast: 140ms; --nf-dur-base: 220ms; --nf-dur-slow: 300ms;
  --nf-ease-out: cubic-bezier(.16, 1, .3, 1); --nf-ease-in: cubic-bezier(.7, 0, .84, 0);
  --nf-ok: #3f6b4f;
  --nf-warn: #9a6b1f;
  --nf-note: #5e6b7a;
  --nf-shadow: 0 1px 0 rgba(31, 29, 26, .06);
  --nf-serif: "Songti SC", "Noto Serif SC", "Source Han Serif SC", "STSong", serif;
  --nf-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", sans-serif;
  --nf-mono: "SF Mono", ui-monospace, Menlo, Consolas, monospace;
  --nf-ease: cubic-bezier(.2, .8, .2, 1);
  position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden;
  background: var(--nf-paper);
  color: var(--nf-ink); font-family: var(--nf-sans); font-size: var(--nf-text-md); line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}
.nf-root *, .nf-root *::before, .nf-root *::after{ box-sizing: border-box; }
.nf-root button{ font-family: inherit; }
.nf-root :is(button,a,input,textarea,select):focus-visible{
  outline: var(--nf-focus-width) solid var(--nf-cinnabar);
  outline-offset: var(--nf-focus-offset);
}
.nf-root ::selection{ background: rgba(178, 58, 47, .16); }

@media (prefers-color-scheme: dark){
  .nf-root{
    --nf-paper: #16150f;
    --nf-paper-2: #1a1913;
    --nf-card: #1e1c16;
    --nf-card-2: #262319;
    --nf-ink: #ece6d8;
    --nf-ink-2: #a9a294;
    --nf-ink-3: #8a8375;
    --nf-line: #302c22;
    --nf-line-2: #413b2d;
    --nf-cinnabar: #d2604f;
    --nf-cinnabar-2: #e07a68;
    --nf-magenta: #d36b9a;
    --nf-cinnabar-soft: rgba(210, 96, 79, .1);
    --nf-dur-fast: 140ms; --nf-dur-base: 220ms; --nf-dur-slow: 300ms;
    --nf-ease-out: cubic-bezier(.16, 1, .3, 1); --nf-ease-in: cubic-bezier(.7, 0, .84, 0);
    --nf-ok: #7fae8d;
    --nf-warn: #c79a4f;
    --nf-note: #93a1b2;
    --nf-shadow: 0 1px 0 rgba(0, 0, 0, .2), 0 16px 40px -28px #000;
    background: var(--nf-paper);
  }
}
body[data-ds-dark-theme] .nf-root{
  --nf-paper: #16150f;
  --nf-paper-2: #1a1913;
  --nf-card: #1e1c16;
  --nf-card-2: #262319;
  --nf-ink: #ece6d8;
  --nf-ink-2: #a9a294;
  --nf-ink-3: #8a8375;
  --nf-line: #302c22;
  --nf-line-2: #413b2d;
  --nf-cinnabar: #d2604f;
  --nf-cinnabar-2: #e07a68;
  --nf-magenta: #d36b9a;
  --nf-cinnabar-soft: rgba(210, 96, 79, .1);
  --nf-dur-fast: 140ms; --nf-dur-base: 220ms; --nf-dur-slow: 300ms;
  --nf-ease-out: cubic-bezier(.16, 1, .3, 1); --nf-ease-in: cubic-bezier(.7, 0, .84, 0);
  --nf-ok: #7fae8d;
  --nf-warn: #c79a4f;
  --nf-note: #93a1b2;
}

/* ------------------------------------------------------------- 顶栏 */
.nf-top{
  border-bottom: 1px solid var(--nf-line); background: var(--nf-paper);
}
.nf-brand b{
  font-family: var(--nf-serif); font-size: 19px; font-weight: 600; letter-spacing: .18em;
}
.nf-brand small{ font-size: 10px; color: var(--nf-ink-3); letter-spacing: .16em; }
.nf-top-rule{ background: var(--nf-line); }
.nf-grow{ flex: 1 1 auto; min-width: 0; }
.nf-version{
  display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px;
  border-radius: 999px; text-decoration: none; white-space: nowrap; flex: none;
  color: var(--nf-paper); background: var(--nf-cinnabar); font-size: 11.5px; font-weight: 600;
}
.nf-version:hover{ filter: brightness(1.08); }
.nf-version-label{ opacity: .92; font-weight: 500; }
.nf-version-number{ font-variant-numeric: tabular-nums; }

.nf-icon-btn{
  display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent;
  color: var(--nf-ink-2); font-size: 12px; padding: 6px 9px; border-radius: 4px; cursor: pointer;
  transition: color .16s var(--nf-ease), background .16s var(--nf-ease);
}
.nf-icon-btn:hover{ color: var(--nf-ink); background: rgba(31, 29, 26, .05); }
.nf-icon-btn:focus-visible{ outline: var(--nf-focus-width) solid var(--nf-cinnabar); outline-offset: var(--nf-focus-offset); }

/* ------------------------------------------------------------- 通用按钮 */
.nf-btn{
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border: 1px solid var(--nf-line-2); background: transparent; color: var(--nf-ink);
  font-size: 12.5px; padding: 7px 14px; border-radius: 2px; cursor: pointer;
  transition: background .18s var(--nf-ease), border-color .18s var(--nf-ease), color .18s var(--nf-ease), transform .12s var(--nf-ease);
  white-space: nowrap;
}
.nf-btn:hover{ background: rgba(31, 29, 26, .045); border-color: var(--nf-ink-3); }
.nf-btn:active{ transform: translateY(1px); }
.nf-btn:focus-visible{ outline: var(--nf-focus-width) solid var(--nf-cinnabar); outline-offset: var(--nf-focus-offset); }
.nf-btn:disabled{ opacity: .42; cursor: not-allowed; transform: none; }
.nf-btn-sm{ font-size: 11.5px; padding: 4px 10px; }
.nf-btn-primary{
  background: var(--nf-ink); border-color: var(--nf-ink); color: var(--nf-paper);
  letter-spacing: .04em;
}
.nf-btn-primary:hover{ background: var(--nf-ink-2); border-color: var(--nf-ink-2); color: var(--nf-paper); }
.nf-btn-accent{ border-color: var(--nf-cinnabar); color: var(--nf-cinnabar); }
.nf-btn-accent:hover{ background: var(--nf-cinnabar); color: var(--nf-paper); border-color: var(--nf-cinnabar); }
.nf-btn-quiet{ border-color: transparent; color: var(--nf-ink-2); }
.nf-btn-quiet:hover{ color: var(--nf-ink); border-color: transparent; background: rgba(31, 29, 26, .05); }
.nf-btn-danger{ color: var(--nf-cinnabar); border-color: transparent; }
.nf-btn-danger:hover{ background: var(--nf-cinnabar); color: var(--nf-paper); }

.nf-spinner{
  display: inline-block; border: 1.5px solid currentColor; border-right-color: transparent;
  border-radius: 50%; animation: nf-spin .7s linear infinite; vertical-align: -2px;
}
@keyframes nf-spin{ to{ transform: rotate(360deg); } }

/* ------------------------------------------------------------- 书架 */
.nf-body{ flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.nf-scroll{ flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.nf-shelf-head h1{
  margin: 0; font-family: var(--nf-serif); font-size: 27px; font-weight: 600; letter-spacing: .08em;
}
.nf-shelf-head p{ margin: 5px 0 0; color: var(--nf-ink-3); font-size: 12px; letter-spacing: .04em; }
.nf-shelf-head .nf-grow{ flex: 1; }
.nf-hairline{ height: 1px; background: var(--nf-line); margin: 0 0 22px; }


.nf-card{
  background: var(--nf-card); border: 1px solid var(--nf-line); border-radius: 3px;
  box-shadow: var(--nf-shadow);
  transition: border-color .2s var(--nf-ease), transform .2s var(--nf-ease);
}
.nf-card::before{
  content: ''; position: absolute; left: 0; top: 14px; bottom: 14px; width: 2px;
  background: var(--nf-cinnabar); opacity: 0; transition: opacity .2s var(--nf-ease);
}
.nf-card:hover{ border-color: var(--nf-line-2); transform: translateY(-1px); }
.nf-card:hover::before{ opacity: .8; }
.nf-card-top time{ margin-left: auto; color: var(--nf-ink-3); font-size: 10.5px; letter-spacing: .04em; }
.nf-card-title{
  margin: 0 0 6px; font-family: var(--nf-serif); font-size: 20px; font-weight: 600;
  letter-spacing: .03em; line-height: 1.35;
}
.nf-premise{
  margin: 0; color: var(--nf-ink-2); font-size: 12px; line-height: 1.75;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.nf-card-meta{ display: flex; align-items: center; gap: 10px; margin-top: auto; padding-top: 16px; color: var(--nf-ink-3); font-size: 11px; }
.nf-card-meta .nf-grow{ flex: 1; }
.nf-card-nums{ font-size: 10.5px; color: var(--nf-ink-3); letter-spacing: .03em; }
.nf-card-actions{ border-top: 1px dashed var(--nf-line); }
.nf-card-actions .nf-grow{ flex: 1; }

.nf-progress{
  display: block; position: relative; height: 3px; background: var(--nf-line); border-radius: 2px; overflow: hidden;
}
.nf-progress i{ position: absolute; inset: 0 auto 0 0; background: var(--nf-ink); transition: width .5s var(--nf-ease); }
.nf-progress-accent i{ background: var(--nf-cinnabar); }

/* 徽章 */
.nf-badge{
  display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; font-size: 10px;
  border: 1px solid var(--nf-line-2); border-radius: 2px; color: var(--nf-ink-2);
  letter-spacing: .08em; line-height: 1.7; white-space: nowrap;
}
.nf-badge-accent{ color: var(--nf-cinnabar); border-color: color-mix(in srgb, var(--nf-cinnabar) 34%, transparent); }
.nf-badge-ok{ color: var(--nf-ok); border-color: color-mix(in srgb, var(--nf-ok) 34%, transparent); }
.nf-badge-warn{ color: var(--nf-warn); border-color: color-mix(in srgb, var(--nf-warn) 34%, transparent); }
.nf-badge-muted{ color: var(--nf-ink-3); border-color: var(--nf-line); }
.nf-badge-inverse{ background: var(--nf-ink); color: var(--nf-paper); border-color: var(--nf-ink); }

/* 状态点 */
.nf-dot{ display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--nf-line-2); flex: none; }
.nf-dot.is-done{ background: var(--nf-ink); }
.nf-dot.is-running{ background: var(--nf-cinnabar); box-shadow: 0 0 0 3px var(--nf-cinnabar-soft); animation: nf-pulse 1.6s ease-in-out infinite; }
.nf-dot.is-error{ background: var(--nf-cinnabar); }
.nf-dot.is-partial{ background: linear-gradient(90deg, var(--nf-ink) 50%, var(--nf-line-2) 50%); }
.nf-dot.is-paused{ background: var(--nf-warn); }
.nf-dot.is-idle{ background: transparent; border: 1px solid var(--nf-line-2); }
@keyframes nf-pulse{ 0%, 100%{ opacity: 1; } 50%{ opacity: .45; } }

/* 空态 */
.nf-empty-mark{
  border: 1px solid var(--nf-line-2); border-radius: 50%;
  font-family: var(--nf-serif); font-size: 26px; color: var(--nf-cinnabar);
  background: var(--nf-card); box-shadow: inset 0 0 0 5px var(--nf-paper);
}
.nf-empty h2{ margin: 0 0 10px; font-family: var(--nf-serif); font-size: 24px; font-weight: 600; letter-spacing: .06em; }
.nf-empty p{ margin: 0 0 10px; color: var(--nf-ink-2); font-size: 12.5px; line-height: 1.9; }
.nf-sample{
  margin: 24px 0 22px; padding: 14px 16px; border: 1px dashed var(--nf-line-2); border-radius: 3px;
  color: var(--nf-ink-2); font-size: 12px; line-height: 1.8; text-align: left; background: var(--nf-paper-2);
}
.nf-sample b{ display: block; font-size: 10px; letter-spacing: .14em; color: var(--nf-ink-3); margin-bottom: 6px; font-weight: 500; }

.nf-muted{ color: var(--nf-ink-3); }
.nf-fade{ opacity: .55; }

/* ------------------------------------------------------------- 新建 */
.nf-create{ max-width: 900px; margin: 0 auto; padding: 32px 32px 96px; }
.nf-create-head h1{ margin: 0; font-family: var(--nf-serif); font-size: 26px; font-weight: 600; letter-spacing: .06em; }
.nf-create-head p{ margin: 8px 0 0; color: var(--nf-ink-2); font-size: 12px; }
.nf-create-grid{ display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; align-items: start; }
.nf-create-fields{ min-width: 0; margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: 16px; }
.nf-create .nf-btn, .nf-create .nf-select, .nf-create .nf-input{ min-height: 44px; }
.nf-create .nf-btn-sm{ padding-left: 12px; padding-right: 12px; }
@media (max-width: 940px){ .nf-create{ padding: 24px 16px 80px; } }

.nf-template-bar{
  border: 1px solid var(--nf-line); border-radius: 4px; background: var(--nf-paper-2);
  padding: 12px 16px; display: flex; flex-direction: column; gap: 8px;
}
.nf-template-row .nf-label{ flex: none; }
.nf-template-select{ flex: 1 1 220px; min-width: 0; max-width: 360px; }
.nf-template-save .nf-input{ flex: 1 1 200px; min-width: 0; }
.nf-template-undo{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--nf-ink-2); font-size: 11px; }
.nf-template-manage{ color: var(--nf-ink-2); font-size: 11px; }
.nf-template-manage > summary{ cursor: pointer; min-height: 44px; display: flex; align-items: center; }
.nf-template-manage > .nf-btn{ margin-bottom: 8px; }

.nf-label{
  display: flex; align-items: baseline; gap: 8px; font-size: 11px; letter-spacing: .12em;
  color: var(--nf-ink-2); text-transform: none;
}
.nf-label em{ font-style: normal; color: var(--nf-ink-3); font-size: 10px; letter-spacing: .02em; }
.nf-input, .nf-textarea, .nf-select{
  width: 100%; font-family: var(--nf-sans); font-size: 13px; color: var(--nf-ink);
  background: var(--nf-card); border: 1px solid var(--nf-line); border-radius: 2px;
  padding: 9px 11px; outline: none; transition: border-color .16s var(--nf-ease), box-shadow .16s var(--nf-ease);
}
.nf-input:hover, .nf-textarea:hover, .nf-select:hover{ border-color: var(--nf-line-2); }
.nf-input:focus, .nf-textarea:focus, .nf-select:focus{
  border-color: var(--nf-cinnabar); box-shadow: 0 0 0 3px var(--nf-cinnabar-soft);
}
.nf-textarea{ resize: vertical; min-height: 80px; line-height: 1.85; }
.nf-textarea-launch{
  height: min(52vh, 468px); min-height: 300px; overflow: auto; font-family: var(--nf-serif);
  font-size: 15px; line-height: 1.95; letter-spacing: .02em;
}
.nf-create-wrap{ flex-wrap: wrap; }
.nf-create-wrap .nf-input{ min-width: 0; flex: 1 1 160px; }
.nf-create-actions{ display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nf-create-actions .nf-muted{ color: var(--nf-ink-2); font-size: 11px; line-height: 1.7; }
.nf-run-settings > summary{ cursor: pointer; color: var(--nf-ink); min-height: 44px; display: flex; align-items: center; }
.nf-run-settings > .nf-form{ margin-top: 16px; }
.nf-estimate-inline{ position: static; margin-top: 16px; box-shadow: none; }
.nf-launch-issues{
  border-left: 2px solid var(--nf-cinnabar); background: var(--nf-cinnabar-soft);
  padding: 12px 16px; color: var(--nf-ink-2); font-size: 12px; line-height: 1.8;
}
.nf-launch-issues b{ display: block; color: var(--nf-ink); font-weight: 600; margin-bottom: 8px; }
.nf-launch-issues ul{ margin: 0; padding-left: 16px; }
.nf-launch-issues li{ margin: 0 0 8px; }
.nf-launch-issues li span{ display: block; color: var(--nf-ink); }
.nf-launch-issues li em{ display: block; font-style: normal; color: var(--nf-ink-2); }
.nf-launch-issues p{ margin: 8px 0 0; color: var(--nf-ink-2); font-size: 11px; }
.nf-select{ appearance: none; cursor: pointer; padding-right: 30px;
  background-image: linear-gradient(45deg, transparent 50%, var(--nf-ink-3) 50%), linear-gradient(135deg, var(--nf-ink-3) 50%, transparent 50%);
  background-position: calc(100% - 15px) 52%, calc(100% - 11px) 52%;
  background-size: 4px 4px, 4px 4px; background-repeat: no-repeat;
}
.nf-row-3{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
@media (max-width: 560px){ .nf-row-3{ grid-template-columns: minmax(0, 1fr); } }

.nf-switch-row{
  display: flex; align-items: flex-start; gap: 12px; text-align: left; width: 100%;
  border: 1px solid var(--nf-line); background: var(--nf-card); border-radius: 3px;
  padding: 12px 14px; cursor: pointer; color: var(--nf-ink); font-size: 12.5px;
  transition: border-color .16s var(--nf-ease), background .16s var(--nf-ease);
}
.nf-switch-row:hover{ border-color: var(--nf-line-2); }
.nf-switch-row:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }
.nf-switch{ flex: none; width: 30px; height: 17px; border-radius: 9px; background: var(--nf-line-2); position: relative; margin-top: 2px; transition: background .2s var(--nf-ease); }
.nf-switch i{ position: absolute; top: 2px; left: 2px; width: 13px; height: 13px; border-radius: 50%; background: var(--nf-card); transition: transform .2s var(--nf-ease); box-shadow: 0 1px 2px rgba(0,0,0,.2); }
.nf-switch-row.is-on .nf-switch{ background: var(--nf-cinnabar); }
.nf-switch-row.is-on .nf-switch i{ transform: translateX(13px); }
.nf-switch-text{ display: flex; flex-direction: column; gap: 2px; }
.nf-switch-text b{ font-weight: 500; }
.nf-switch-text small{ color: var(--nf-ink-3); font-size: 10.5px; line-height: 1.6; }

.nf-estimate{
  position: sticky; top: 0; background: var(--nf-card); border: 1px solid var(--nf-line);
  border-radius: 3px; padding: 20px; box-shadow: var(--nf-shadow);
}
.nf-estimate h3{
  margin: 0 0 16px; font-family: var(--nf-serif); font-size: 15px; font-weight: 600; letter-spacing: .12em;
  padding-bottom: 12px; border-bottom: 1px solid var(--nf-line);
}
.nf-est-row{ display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 7px 0; font-size: 12px; color: var(--nf-ink-2); }
.nf-est-row b{ font-family: var(--nf-serif); font-size: 15px; font-weight: 600; color: var(--nf-ink); letter-spacing: .02em; }
.nf-est-note{ margin: 14px 0 0; padding-top: 12px; border-top: 1px dashed var(--nf-line); color: var(--nf-ink-3); font-size: 10.5px; line-height: 1.8; }
.nf-est-bar{ margin: 12px 0 2px; }
.nf-actions .nf-grow{ flex: 1; }

/* ------------------------------------------------------------- 工作台 */
.nf-workbench.no-drawer{ grid-template-columns: 252px minmax(0, 1fr); }
/* 窄屏才显示紧凑运行条（宽屏用右侧抽屉）；基础规则须在媒体查询之前，避免同权重覆盖。 */
.nf-runbar{ display: none; }
@media (max-width: 1080px){
  .nf-workbench .nf-drawer{ display: none; }
  .nf-workbench.no-drawer{ grid-template-columns: 216px minmax(0, 1fr); }
  /* 抽屉被隐藏后，顶部紧凑运行条接管进度与取消。 */
  .nf-runbar{
    display: flex; align-items: center; gap: 8px; flex-basis: 100%; order: 10;
    padding: 6px 10px; border: 1px solid var(--nf-line); border-radius: 3px;
    background: var(--nf-paper-2); font-size: 11px; color: var(--nf-ink-2);
  }
  .nf-runbar-label{ min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

/* 阶段轨 */
.nf-rail{
  border-right: 1px solid var(--nf-line);
  background: var(--nf-paper-2);
}
.nf-rail-head b{ font-size: 10px; letter-spacing: .18em; color: var(--nf-ink-3); font-weight: 500; }
.nf-rail-head span{ font-size: 10px; color: var(--nf-ink-3); }
.nf-rail-item{
  border: 0; background: transparent; color: var(--nf-ink);
  cursor: pointer; font-size: 12.5px;
  transition: background .16s var(--nf-ease);
}
.nf-rail-item:hover{ background: rgba(31, 29, 26, .04); }
.nf-rail-item:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: -2px; }
.nf-rail-item.is-active{ background: var(--nf-card); }
.nf-rail-item.is-active::before{ content: ''; position: absolute; left: 0; top: 8px; bottom: 8px; width: 2px; background: var(--nf-cinnabar); }
.nf-rail-title small{ display: block; color: var(--nf-ink-3); font-size: 9.5px; letter-spacing: .06em; line-height: 1.4; }
.nf-rail-item.is-active .nf-rail-title{ font-weight: 600; }
.nf-rail-count{ font-size: 9.5px; color: var(--nf-ink-3); font-variant-numeric: tabular-nums; }
.nf-rail-overview{
  border: 0; border-bottom: 1px dashed var(--nf-line);
  background: transparent; color: var(--nf-ink-2); font-size: 11px; letter-spacing: .14em; cursor: pointer;
}
.nf-rail-overview:hover{ color: var(--nf-ink); }
.nf-rail-overview.is-active{ color: var(--nf-cinnabar); }

/* 主区 */
.nf-eyebrow{ font-size: 10px; letter-spacing: .2em; color: var(--nf-ink-3); }
.nf-main-title{
  margin: 4px 0 0; font-family: var(--nf-serif); font-size: 30px; font-weight: 600; line-height: 1.3;
  letter-spacing: .04em; word-break: break-word;
}
.nf-main-sub{ margin: 8px 0 0; color: var(--nf-ink-2); font-size: 13px; line-height: 1.8; }
.nf-main-actions{ display: flex; align-items: center; gap: 6px; margin-left: auto; padding-bottom: 6px; }

.nf-section{ margin-top: 30px; padding-top: 22px; border-top: 1px solid var(--nf-line); }
.nf-section:first-of-type{ border-top: 0; padding-top: 0; }
.nf-section-title{ margin: 0 0 14px; font-family: var(--nf-serif); font-size: 15px; font-weight: 600; letter-spacing: .12em; }

/* 总览统计 */
.nf-stats{ background: var(--nf-line); border: 1px solid var(--nf-line); }
.nf-stat{ background: var(--nf-card); padding: 14px 14px 12px; }
.nf-stat b{ display: block; font-family: var(--nf-serif); font-size: 21px; font-weight: 600; line-height: 1.2; letter-spacing: .02em; }
.nf-stat span{ display: block; margin-top: 4px; font-size: 9.5px; letter-spacing: .14em; color: var(--nf-ink-3); }
.nf-stat .nf-stat-sub{ display: block; margin-top: 2px; font-size: 9.5px; letter-spacing: .02em; color: var(--nf-ink-3); }

.nf-quote{
  margin: 24px 0 0; padding: 2px 0 2px 16px; border-left: 2px solid var(--nf-cinnabar);
  font-family: var(--nf-serif); font-size: 16px; line-height: 1.95; color: var(--nf-ink);
}
.nf-quote small{ display: block; margin-top: 8px; font-family: var(--nf-sans); font-size: 10px; letter-spacing: .16em; color: var(--nf-ink-3); }

.nf-flat-row{
  border-bottom: 1px dashed var(--nf-line);
  font-size: 12.5px;
}
.nf-flat-row:last-child{ border-bottom: 0; }
.nf-flat-key{ flex: none; width: 68px; color: var(--nf-ink-3); font-size: 10px; letter-spacing: .12em; }
.nf-flat-val{ flex: 1; min-width: 0; line-height: 1.75; }
.nf-flat-val.serif{ font-family: var(--nf-serif); font-size: 14px; }

/* 大纲 */
.nf-volume-head b{ font-family: var(--nf-serif); font-size: 16px; font-weight: 600; letter-spacing: .06em; }
.nf-volume-head span{ color: var(--nf-ink-3); font-size: 10.5px; }
.nf-chapter-row{
  border: 0; border-bottom: 1px solid var(--nf-line);
  background: transparent; color: var(--nf-ink); cursor: pointer; font: inherit;
  transition: background .14s var(--nf-ease);
}
.nf-chapter-row:hover{ background: rgba(31, 29, 26, .035); }
.nf-chapter-row:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: -2px; }
.nf-chapter-tail{ display: flex; align-items: center; gap: 8px; color: var(--nf-ink-3); }
.nf-chapter-id{ font-family: var(--nf-mono); font-size: 10.5px; color: var(--nf-ink-3); letter-spacing: .02em; }
.nf-chapter-title{ font-family: var(--nf-serif); font-size: 14.5px; letter-spacing: .02em; }
.nf-chapter-title small{ display: block; margin-top: 2px; font-family: var(--nf-sans); font-size: 10.5px; color: var(--nf-ink-3); font-weight: 400; letter-spacing: 0; line-height: 1.6;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nf-chapter-go{ color: var(--nf-ink-3); display: inline-flex; align-items: center; gap: 6px; }

/* 人物卡 */
.nf-person{ background: var(--nf-card); border: 1px solid var(--nf-line); border-radius: 3px; padding: 14px 16px; }
.nf-person-head b{ font-family: var(--nf-serif); font-size: 16px; font-weight: 600; letter-spacing: .04em; }
.nf-person-head span{ font-size: 10px; color: var(--nf-ink-3); letter-spacing: .1em; }
.nf-person dl{ margin: 0; display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 4px 8px; font-size: 11.5px; line-height: 1.7; }
.nf-person dt{ color: var(--nf-ink-3); font-size: 10px; letter-spacing: .1em; padding-top: 2px; }
.nf-person dd{ margin: 0; color: var(--nf-ink-2); }

/* 审校 findings */
.nf-finding-group{ border: 1px solid var(--nf-line); border-radius: 3px; background: var(--nf-card); overflow: hidden; }
.nf-finding-group > header{
  display: flex; align-items: center; gap: 8px; padding: 9px 14px; font-size: 10.5px;
  letter-spacing: .14em; border-bottom: 1px solid var(--nf-line); background: var(--nf-paper-2);
}
.nf-finding-group.block > header{ color: var(--nf-cinnabar); }
.nf-finding-group.warn > header{ color: var(--nf-warn); }
.nf-finding-group.note > header{ color: var(--nf-note); }
.nf-finding{ padding: 11px 14px; border-top: 1px dashed var(--nf-line); font-size: 12px; line-height: 1.8; }
.nf-finding:first-of-type{ border-top: 0; }
.nf-finding .where{ font-family: var(--nf-mono); font-size: 10px; color: var(--nf-ink-3); margin-right: 8px; }
.nf-finding .issue{ display: block; }
.nf-finding .fix{ display: block; margin-top: 4px; color: var(--nf-ink-2); }
.nf-finding .fix::before{ content: '改法 · '; color: var(--nf-ink-3); font-size: 10px; letter-spacing: .1em; }

/* 账本 */
.nf-ledger h4{ margin: 0 0 8px; font-size: 10.5px; letter-spacing: .16em; color: var(--nf-ink-3); font-weight: 500; }
.nf-ledger ul{ margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 0; }
.nf-ledger li{ padding: 7px 0; border-bottom: 1px dashed var(--nf-line); font-size: 12px; line-height: 1.75; display: flex; gap: 8px; }
.nf-ledger li:last-child{ border-bottom: 0; }
.nf-ledger li time{ flex: none; font-family: var(--nf-mono); font-size: 10px; color: var(--nf-ink-3); padding-top: 2px; }

/* 正典 */
.nf-canon-stats{ background: var(--nf-line); border: 1px solid var(--nf-line); }
.nf-canon-stat{ background: var(--nf-card); padding: 11px 14px; }
.nf-canon-stat b{ display: block; font-family: var(--nf-serif); font-size: 18px; font-weight: 600; line-height: 1.2; }
.nf-canon-stat span{ display: block; margin-top: 2px; font-size: 9.5px; letter-spacing: .14em; color: var(--nf-ink-3); }

/* 正文（markdown） */
.nf-prose{
  font-family: var(--nf-serif); font-size: 15.5px; line-height: 2; color: var(--nf-ink);
  word-break: break-word;
}
.nf-prose > *:first-child{ margin-top: 0; }
.nf-prose h1, .nf-prose h2, .nf-prose h3, .nf-prose h4{
  font-family: var(--nf-serif); font-weight: 600; line-height: 1.45; letter-spacing: .04em;
  margin: 2em 0 .8em;
}
.nf-prose h1{ font-size: 24px; }
.nf-prose h2{ font-size: 20px; padding-bottom: 8px; border-bottom: 1px solid var(--nf-line); }
.nf-prose h3{ font-size: 16.5px; }
.nf-prose h4{ font-size: 14.5px; }
.nf-prose p{ margin: 0 0 1em; }
.nf-prose ul, .nf-prose ol{ padding-left: 1.4em; margin: 0 0 1em; }
.nf-prose li{ margin: .3em 0; }
.nf-prose blockquote{
  margin: 1.4em 0; padding: 4px 0 4px 18px; border-left: 2px solid var(--nf-cinnabar);
  color: var(--nf-ink-2); font-style: normal;
}
.nf-prose hr{ border: 0; border-top: 1px solid var(--nf-line); margin: 2em 0; }
.nf-prose code{ font-family: var(--nf-mono); font-size: .86em; background: var(--nf-card-2); padding: 1px 5px; border-radius: 2px; }
.nf-prose pre{ background: var(--nf-card-2); border: 1px solid var(--nf-line); padding: 14px 16px; overflow-x: auto; border-radius: 2px; }
.nf-prose pre code{ background: transparent; padding: 0; }
.nf-prose table{ width: 100%; border-collapse: collapse; font-family: var(--nf-sans); font-size: 12px; margin: 0 0 1em; }
.nf-prose th, .nf-prose td{ border: 1px solid var(--nf-line); padding: 7px 9px; text-align: left; }
.nf-prose th{ background: var(--nf-paper-2); font-weight: 500; }
.nf-prose a{ color: var(--nf-cinnabar); text-decoration: none; border-bottom: 1px solid currentColor; }
.nf-prose strong{ font-weight: 600; }
.nf-prose img{ max-width: 100%; }
.nf-prose.is-reading{ font-size: 16.5px; line-height: 2.05; }
.nf-prose.is-reading p{ text-indent: 2em; margin: 0 0 .7em; }
.nf-prose.is-reading p:first-of-type{ text-indent: 0; }

/* 章节视图 */
.nf-chapter-head{ display: flex; flex-direction: column; gap: 8px; margin-bottom: 22px; }
.nf-chapter-crumbs{ display: flex; align-items: center; gap: 8px; }
.nf-chapter-code{ font-family: var(--nf-mono); font-size: 10.5px; color: var(--nf-ink-3); }
.nf-chapter-titlerow{ display: flex; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.nf-chapter-titlerow h2{
  margin: 0; font-family: var(--nf-serif); font-size: 26px; font-weight: 600;
  line-height: 1.3; letter-spacing: .04em; word-break: break-word;
}
.nf-chapter-sub{ display: flex; flex-wrap: wrap; gap: 4px 14px; color: var(--nf-ink-2); font-size: 12px; }
.nf-chapter-titlerow h2:focus{ outline: none; }
.nf-tabs{ border-bottom: 1px solid var(--nf-line); }
.nf-tab{
  border: 0; background: transparent; color: var(--nf-ink-3); font: inherit; font-size: 12px;
  padding: 8px 14px; cursor: pointer; position: relative; letter-spacing: .08em;
}
.nf-tab:hover{ color: var(--nf-ink); }
.nf-tab.is-active{ color: var(--nf-ink); }
.nf-tab.is-active::after{ content: ''; position: absolute; left: 10px; right: 10px; bottom: -1px; height: 1px; background: var(--nf-ink); }
.nf-tab:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: -2px; }
.nf-tab small{ margin-left: 6px; color: var(--nf-ink-3); font-size: 9.5px; }
.nf-chapter-nav{ display: flex; align-items: center; gap: 8px; margin-top: 40px; padding-top: 18px; border-top: 1px solid var(--nf-line); }
.nf-editor{ display: flex; flex-direction: column; gap: 10px; }
.nf-editor textarea{
  width: 100%; min-height: 480px; resize: vertical; font-family: var(--nf-serif);
  font-size: 15.5px; line-height: 2; color: var(--nf-ink); background: var(--nf-card);
  border: 1px solid var(--nf-line); border-radius: 2px; padding: 22px 24px; outline: none;
}
.nf-editor textarea:focus{ border-color: var(--nf-cinnabar); box-shadow: 0 0 0 3px var(--nf-cinnabar-soft); }
.nf-editor-bar{ display: flex; align-items: center; gap: 8px; color: var(--nf-ink-3); font-size: 10.5px; }
.nf-editor-bar .nf-grow{ flex: 1; }

/* 审稿门 */
.nf-banner{
  background: var(--nf-cinnabar-soft); border-bottom: 1px solid color-mix(in srgb, var(--nf-cinnabar) 24%, transparent);
  font-size: 12px; color: var(--nf-ink);
}
.nf-banner b{ font-family: var(--nf-serif); font-size: 13.5px; font-weight: 600; letter-spacing: .04em; }
.nf-banner .nf-grow{ flex: 1; }
.nf-banner-mark{ flex: none; width: 20px; height: 20px; border: 1px solid var(--nf-cinnabar); color: var(--nf-cinnabar); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: var(--nf-serif); font-size: 11px; }

/* 书稿快照：路径一行给足信息，动作靠右，说明压到一行 */
.nf-book{
  background: var(--nf-card); border: 1px solid var(--nf-line); border-left: 2px solid var(--nf-cinnabar);
  border-radius: 3px;
}
.nf-book-top{ display: flex; align-items: center; gap: 7px; color: var(--nf-ink-3); font-size: 11px; }
.nf-book-top .nf-grow{ flex: 1; }
.nf-book-title{ font-family: var(--nf-serif); font-size: 12.5px; color: var(--nf-ink); letter-spacing: .04em; }
.nf-book-tag{ font-size: 10px; letter-spacing: .03em; color: var(--nf-ink-3); border: 1px solid var(--nf-line); border-radius: 2px; padding: 1px 5px; }
.nf-book-path{
  font-size: 11px; color: var(--nf-ink-2);
  background: var(--nf-card-2); border: 1px solid var(--nf-line); border-radius: 2px;
  min-width: 0; padding: 3px 8px;
}
.nf-book-hint{ font-size: 10.5px; line-height: 1.65; color: var(--nf-ink-3); }

/* 运行抽屉 */
.nf-drawer{
  border-left: 1px solid var(--nf-line);
  background: var(--nf-paper-2);
}
.nf-drawer-head b{ font-size: 10px; letter-spacing: .18em; color: var(--nf-ink-3); font-weight: 500; }
.nf-drawer-head .nf-grow{ flex: 1; }
.nf-run-card{ background: var(--nf-card); border: 1px solid var(--nf-line); border-radius: 3px; padding: 12px 13px; }
.nf-run-top .nf-grow{ flex: 1; }
.nf-run-current{ font-family: var(--nf-serif); font-size: 13px; letter-spacing: .02em; margin-bottom: 8px; word-break: break-word; }
.nf-run-nums{ font-size: 10px; color: var(--nf-ink-3); }
.nf-event{ display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 8px; padding: 5px 0; font-size: 11px; line-height: 1.6; color: var(--nf-ink-2); border-bottom: 1px dashed var(--nf-line);
  /* 屏外事件跳过布局与绘制；22px 是单行高度，避免滚动条跳动。 */
  content-visibility: auto; contain-intrinsic-size: 0 22px; }
.nf-new-events{
  position: sticky; top: 0; z-index: 3; align-self: center; flex: none; margin: 2px 0;
  padding: 4px 12px; border: 1px solid var(--nf-cinnabar); border-radius: 999px;
  background: var(--nf-card); color: var(--nf-cinnabar); font: inherit; font-size: 11px;
  cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.08);
}
.nf-new-events:hover{ background: var(--nf-paper-2); }
.nf-event:last-child{ border-bottom: 0; }
.nf-event time{ color: var(--nf-ink-3); font-family: var(--nf-mono); font-size: 9.5px; padding-top: 1px; }
.nf-event.is-accent span{ color: var(--nf-cinnabar); }
.nf-event.is-warn span{ color: var(--nf-warn); }
.nf-event.is-strong span{ color: var(--nf-ink); }
.nf-run-empty{ padding: 18px 6px; color: var(--nf-ink-3); font-size: 11px; line-height: 1.9; text-align: center; }
.nf-drawer-foot{ flex: none; padding: 10px 16px 14px; border-top: 1px solid var(--nf-line); display: flex; gap: 8px; }
.nf-drawer-foot .nf-btn{ flex: 1; }

/* 菜单 */
.nf-menu{
  position: absolute; right: 0; top: calc(100% + 6px); z-index: 30; min-width: 156px;
  background: var(--nf-card); border: 1px solid var(--nf-line-2); border-radius: 3px;
  box-shadow: 0 18px 40px -22px rgba(31, 29, 26, .55); padding: 4px;
}
.nf-menu button{
  display: flex; width: 100%; align-items: center; gap: 8px; border: 0; background: transparent;
  color: var(--nf-ink); font: inherit; font-size: 12px; padding: 8px 10px; cursor: pointer; text-align: left; border-radius: 2px;
}
.nf-menu button:hover{ background: rgba(31, 29, 26, .06); }
.nf-menu button:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: -2px; }
.nf-menu button small{ margin-left: auto; color: var(--nf-ink-3); font-size: 10px; }

/* 错误 / 加载 */
.nf-chapter-list{ display: flex; flex-direction: column; gap: var(--nf-space-1); }
.nf-chapter-row{ border-radius: var(--nf-radius-sm); padding-block: var(--nf-space-3); }
.nf-empty, .nf-loading, .nf-error{ margin-block: var(--nf-space-4); padding: var(--nf-space-4); border-radius: var(--nf-radius-sm); }
.nf-error{
  border: 1px solid color-mix(in srgb, var(--nf-cinnabar) 30%, transparent);
  background: var(--nf-cinnabar-soft); color: var(--nf-ink); font-size: 12px; line-height: 1.8;
}
.nf-loading{ display: flex; align-items: center; gap: var(--nf-space-3); color: var(--nf-ink-2); font-size: 12px; padding-block: var(--nf-space-6); justify-content: center; }
.nf-loading .nf-spinner{ color: var(--nf-cinnabar); }

/* Toast */
.nf-toast{
  position: absolute; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 60;
  display: flex; align-items: center; gap: 10px; max-width: min(640px, 88vw);
  background: var(--nf-ink); color: var(--nf-paper); border-radius: 3px;
  padding: 10px 12px 10px 16px; font-size: 12px; line-height: 1.6;
  box-shadow: 0 18px 40px -18px rgba(0, 0, 0, .6); animation: nf-rise .22s var(--nf-ease);
}
.nf-toast-error{ background: var(--nf-cinnabar-2); color: var(--nf-paper); }
.nf-toast-ok{ background: var(--nf-ink); color: var(--nf-paper); }
.nf-toast-close{ border: 0; background: transparent; color: inherit; opacity: .6; cursor: pointer; font-size: 16px; line-height: 1; padding: 0 2px; }
.nf-toast-close:hover{ opacity: 1; }
@keyframes nf-rise{ from{ opacity: 0; transform: translate(-50%, 4px); } to{ opacity: 1; transform: translate(-50%, 0); } }

/* 滚动条：细，安静 */
.nf-root *{ scrollbar-width: thin; scrollbar-color: var(--nf-line-2) transparent; }
.nf-root *::-webkit-scrollbar{ width: 8px; height: 8px; }
.nf-root *::-webkit-scrollbar-thumb{ background: var(--nf-line-2); border-radius: 4px; border: 2px solid transparent; background-clip: content-box; }
.nf-root *::-webkit-scrollbar-track{ background: transparent; }

@media (prefers-reduced-motion: reduce){
  .nf-root *, .nf-root *::before, .nf-root *::after{ animation: none !important; transition: none !important; }
}


/* 阶段轨分组：只是阅读分界，不改流水线 */
.nf-rail-group{
  display: flex; align-items: center; gap: 8px; margin: 12px 18px 2px;
  font-size: 9px; letter-spacing: .2em; color: var(--nf-ink-3);
}
.nf-rail-group:first-of-type{ margin-top: 2px; }
.nf-rail-group::after{ content: ''; flex: 1; border-top: 1px dashed var(--nf-line); }
.nf-rail-item.is-next small,
.nf-rail-item.is-awaiting small{ color: var(--nf-cinnabar); }

/* 总览的下一步提示条 */
.nf-next{
  display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 12px;
  margin-top: 20px; padding: 10px 14px; border: 1px solid var(--nf-line);
  border-left: 2px solid var(--nf-cinnabar); background: var(--nf-card);
}
.nf-next.is-done{ border-left-color: var(--nf-ok); }
.nf-next-tag{ font-size: 9.5px; letter-spacing: .16em; color: var(--nf-cinnabar); }
.nf-next.is-done .nf-next-tag{ color: var(--nf-ok); }
.nf-next b{ font-family: var(--nf-serif); font-size: 14px; font-weight: 600; letter-spacing: .03em; }
.nf-next-detail{ flex: 1 1 240px; color: var(--nf-ink-2); font-size: 11.5px; line-height: 1.7; }
.nf-next-go{
  margin-left: auto; border: 0; background: transparent; color: var(--nf-cinnabar);
  font: inherit; font-size: 11.5px; padding: 3px 2px; cursor: pointer; white-space: nowrap;
}
.nf-next-go:hover{ text-decoration: underline; }
.nf-next-go:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }

/* 阶段页底部的上一步 / 下一步 */
.nf-stage-nav{
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
  margin-top: 38px; padding-top: 16px; border-top: 1px solid var(--nf-line);
}
.nf-stage-nav button{
  border: 0; background: transparent; color: var(--nf-ink-2); font: inherit;
  text-align: left; padding: 6px 2px; cursor: pointer; max-width: 46%;
}
.nf-stage-nav button.is-next{ text-align: right; margin-left: auto; }
.nf-stage-nav button:hover span{ color: var(--nf-cinnabar); }
.nf-stage-nav button:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }
.nf-stage-nav small{ display: block; font-size: 9px; letter-spacing: .16em; color: var(--nf-ink-3); }
.nf-stage-nav span{ display: block; margin-top: 2px; font-family: var(--nf-serif); font-size: 13.5px; }

/* 章节页底部：上一章 / 下一章 + 快捷键提示 */
.nf-chapter-nav{ justify-content: space-between; }
.nf-chapter-nav button{
  border: 0; background: transparent; color: var(--nf-ink-2); font: inherit;
  text-align: left; padding: 6px 2px; cursor: pointer; max-width: 40%;
}
.nf-chapter-nav button.is-next{ text-align: right; }
.nf-chapter-nav button:hover span{ color: var(--nf-cinnabar); }
.nf-chapter-nav button:focus-visible{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }
.nf-chapter-nav small{ display: block; font-size: 9px; letter-spacing: .16em; color: var(--nf-ink-3); }
.nf-chapter-nav span{ display: block; margin-top: 2px; font-family: var(--nf-serif); font-size: 13.5px; }
.nf-chapter-nav .nf-chapter-nav-hint{
  margin: auto 0; flex: none; font-family: var(--nf-sans); font-size: 9.5px;
  letter-spacing: .04em; color: var(--nf-ink-3);
}

/* 重跑确认浮层 */
.nf-confirm{ width: 264px; padding: 12px 12px 10px; }
.nf-confirm b{ display: block; font-family: var(--nf-serif); font-size: 13.5px; letter-spacing: .03em; }
.nf-confirm p{ margin: 8px 0 10px; font-size: 11.5px; line-height: 1.75; color: var(--nf-ink-2); }
.nf-confirm-actions{ display: flex; justify-content: flex-end; gap: 8px; }
.nf-confirm .nf-btn{ width: auto; display: inline-flex; padding: 4px 10px; }

/* 运行失败的常驻错误条（窄屏没有抽屉时也能看见） */
.nf-banner-error{
  border-top: 1px solid color-mix(in srgb, var(--nf-cinnabar) 24%, transparent);
  background: color-mix(in srgb, var(--nf-cinnabar) 6%, var(--nf-card));
  margin: 0 0 18px;
}
.nf-banner-error p{ margin: 3px 0 0; color: var(--nf-ink-2); font-size: 11.5px; line-height: 1.7; }

/* 新建页：参数摘要与规模预览 */
.nf-summary-meta{ margin-left: 10px; font-size: 10px; letter-spacing: .02em; color: var(--nf-ink-3); font-weight: 400; }
.nf-create-scale{
  margin: 0; padding: 10px 12px; border: 1px dashed var(--nf-line-2); border-radius: 2px;
  background: var(--nf-paper-2); color: var(--nf-ink-2); font-size: 11px; line-height: 1.7;
}

/* 正典入口：与 9 段阶段轨隔开，避免被当成第 10 步 */
.nf-rail-sep{ height: 0; margin: 10px 18px; border-top: 1px dashed var(--nf-line); }
.nf-rail-canon .nf-rail-title small{ color: var(--nf-ink-3); }

/* ------------------------------------------------------------- 墨与纸：整页版面重排 */
.nf-root{
  --nf-ease: var(--nf-ease-out);
  font-size: var(--nf-text-md);
}
.nf-top{
  height: 64px !important; min-height: 64px; padding-inline: 32px !important;
  border-bottom: 0; background: var(--nf-paper-2);
  box-shadow: inset 0 -1px 0 var(--nf-line);
}
.nf-brand b{ font-size: 24px; line-height: 1; letter-spacing: .14em; }
.nf-brand small{ font-size: var(--nf-text-xs); letter-spacing: .12em; line-height: 1.6; }
.nf-top-rule{ height: 28px; margin-inline: 8px; }
.nf-version{ height: 32px; padding-inline: 12px; font-size: var(--nf-text-xs); }
.nf-icon-btn, .nf-btn{ transition-duration: var(--nf-dur-fast); }
.nf-btn{ min-height: 44px; padding: 8px 16px; border-radius: var(--nf-radius-sm); font-size: var(--nf-text-sm); }
.nf-top-actions .nf-btn{ box-shadow: none; }
.nf-top-actions .nf-btn:focus-visible{ outline: var(--nf-focus-width) solid var(--nf-cinnabar); outline-offset: var(--nf-focus-offset); }
.nf-btn-sm{ min-height: 44px; padding: 8px 12px; font-size: var(--nf-text-xs); }
.nf-btn-primary{ box-shadow: inset 0 -2px 0 rgba(255,255,255,.12); }
.nf-btn:active{ transform: translateY(1px); }

.nf-shelf{
  max-width: 1120px !important; padding: 48px 48px 96px !important;
}
.nf-shelf-head{ align-items: flex-end; margin-bottom: 32px !important; gap: 24px; }
.nf-shelf-head h1{ font-size: var(--nf-text-3xl); line-height: 1.1; letter-spacing: .06em; }
.nf-shelf-head p{ margin-top: 12px; font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-hairline{ margin-bottom: 32px; background: var(--nf-line-2); }
.nf-shelf > .nf-grid{
  grid-template-columns: repeat(auto-fill, minmax(340px, 420px)) !important;
  justify-content: start;
  gap: 24px !important;
}
.nf-card{
  min-height: 228px; border: 0; border-left: 3px solid transparent; border-radius: var(--nf-radius-md);
  box-shadow: var(--nf-shadow); transition: border-color var(--nf-dur-fast) var(--nf-ease-out), background var(--nf-dur-fast) var(--nf-ease-out), transform var(--nf-dur-fast) var(--nf-ease-out);
}
.nf-card:hover{ border-color: var(--nf-cinnabar); transform: translateY(-2px); }
.nf-card::before{ display: none; }
.nf-card-title{ font-size: var(--nf-text-xl); line-height: 1.3; }
.nf-premise{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-card-top time, .nf-card-nums, .nf-card-meta{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-card-actions{ border-top: 0; padding-top: 16px !important; }
.nf-badge{ min-height: 24px; padding: 2px 8px; font-size: var(--nf-text-xs); line-height: 1.5; }
.nf-empty{ max-width: 560px; margin-top: 12vh; }
.nf-empty h2{ font-size: var(--nf-text-2xl); line-height: 1.15; }
.nf-empty p, .nf-sample{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-sample{ margin-block: 32px; padding: 16px 20px; border: 0; background: var(--nf-card-2); }
.nf-sample b{ margin-bottom: 8px; font-size: var(--nf-text-xs); }

/* 工作台：rail / canvas / inspector 三个明确纸层 */
.nf-workbench{
  grid-template-columns: 240px minmax(0, 1fr) 300px !important;
  background: var(--nf-paper);
}
.nf-workbench.no-drawer{ grid-template-columns: 240px minmax(0, 1fr) !important; }
.nf-rail{
  border-right: 0; background: var(--nf-paper-2); padding-block: 24px 40px !important;
  box-shadow: inset -1px 0 var(--nf-line);
}
.nf-rail-head{ padding-inline: 24px !important; padding-bottom: 16px !important; }
.nf-rail-head b, .nf-rail-head span, .nf-rail-group{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-rail-overview{ margin-inline: 16px !important; width: calc(100% - 32px) !important; min-height: 44px; padding: 10px 12px !important; font-size: var(--nf-text-sm); }
.nf-rail-item{
  grid-template-columns: 14px 24px minmax(0, 1fr) auto !important;
}
.nf-rail-index{
  color: var(--nf-ink-3); font-family: var(--nf-mono); font-size: var(--nf-text-xs);
  line-height: 1; text-align: center; font-variant-numeric: tabular-nums;
}
.nf-rail-title{ min-width: 0; align-self: center; white-space: nowrap; }
.nf-rail-title > span:first-child{ display: block; line-height: 1.35; }
.nf-rail-title small{
  display: block; margin-top: 2px; color: var(--nf-ink-3); font-size: var(--nf-text-xs);
  font-weight: 500; line-height: 1.35; letter-spacing: .02em;
}
.nf-rail-item.is-next .nf-rail-title small,
.nf-rail-item.is-awaiting .nf-rail-title small{ color: var(--nf-cinnabar); font-weight: 600; }
.nf-rail-count{ align-self: center; }
.nf-rail-group{ margin: 16px 24px 4px; letter-spacing: .14em; }
.nf-rail-sep{ margin: 16px 24px; border-top: 0; height: 1px; background: var(--nf-line); }
.nf-main{ background: var(--nf-paper); }
.nf-main-inner{
  max-width: 900px !important; padding: 48px 48px 96px !important;
}
.nf-main-top{ min-height: 44px !important; margin-bottom: 32px !important; gap: 8px; }
.nf-main-title{ font-size: var(--nf-text-2xl); line-height: 1.1; letter-spacing: .02em; }
.nf-main-sub{ margin-top: 12px; font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-main-sub .nf-badge{ margin-right: 8px; }
.nf-section{ margin-top: 48px; padding-top: 32px; border-top: 0; }
.nf-section-title{ margin-bottom: 16px; font-size: var(--nf-text-lg); line-height: 1.3; letter-spacing: .08em; }
.nf-next{
  display: flex; align-items: center; flex-wrap: nowrap; gap: 8px 12px;
  margin-top: 24px; padding: 12px 16px; border: 0; background: var(--nf-card); box-shadow: var(--nf-shadow);
}
.nf-next-tag, .nf-next b, .nf-next-go{ flex: none; white-space: nowrap; }
.nf-next-detail{ min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nf-book{ margin-top: 24px !important; padding: 12px 16px !important; border: 0; background: var(--nf-card-2); }
.nf-book-top, .nf-book-path, .nf-book-hint{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-stats{ margin-top: 32px !important; background: var(--nf-line); border: 0; gap: 1px !important; }
.nf-stat{ padding: 20px !important; background: var(--nf-card); }
.nf-stat b{ font-size: var(--nf-text-xl); line-height: 1.2; }
.nf-stat span, .nf-stat .nf-stat-sub{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-quote{ max-width: 70ch; margin-top: 32px; padding: 4px 0;
  border-left: 0; font-family: var(--nf-serif); font-size: var(--nf-text-lg);
  line-height: 1.7; color: var(--nf-magenta); }
.nf-quote small{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-flat-row{ padding-block: 16px !important; font-size: var(--nf-text-md); }
.nf-flat-key{ width: 72px; font-size: var(--nf-text-xs); }
.nf-flat-val{ line-height: 1.7; }
.nf-chapter-list{ gap: 0; }
.nf-chapter-row{ min-height: 52px; padding: 12px 4px !important; border-bottom: 1px solid var(--nf-line); transition: background var(--nf-dur-fast) var(--nf-ease-out); }
.nf-chapter-row:hover{ background: var(--nf-card-2); }
.nf-chapter-id{ font-size: var(--nf-text-xs); }
.nf-chapter-title{ font-size: var(--nf-text-md); line-height: 1.5; }
.nf-chapter-title small{ margin-top: 4px; font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-chapter-tail{ gap: 8px; }

/* 阅读区：正文严格收进书刊行宽，编辑与阅读共用同一把尺 */
.nf-prose, .nf-editor textarea{ max-width: 70ch; font-size: var(--nf-text-lg); line-height: 1.65; }
.nf-prose.is-reading{ font-size: var(--nf-text-lg); line-height: 1.7; }
.nf-prose h1{ font-size: var(--nf-text-2xl); line-height: 1.1; }
.nf-prose h2{ font-size: var(--nf-text-xl); line-height: 1.15; }
.nf-prose h3{ font-size: var(--nf-text-lg); line-height: 1.25; }
.nf-prose h4{ font-size: var(--nf-text-md); line-height: 1.35; }
.nf-prose p{ margin-bottom: 16px; }
.nf-chapter-head{ gap: 12px; margin-bottom: 32px; }
.nf-chapter-titlerow h2{ font-size: var(--nf-text-2xl); line-height: 1.1; }
.nf-chapter-code, .nf-chapter-sub{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-tabs{ margin-bottom: 32px !important; }
.nf-tab{ min-height: 44px; padding: 10px 16px; font-size: var(--nf-text-sm); }
.nf-tab small{ font-size: var(--nf-text-xs); }
.nf-editor{ gap: 16px; }
.nf-editor textarea{ min-height: 560px; padding: 24px; border: 0; border-radius: var(--nf-radius-md); background: var(--nf-card); box-shadow: inset 0 0 0 1px var(--nf-line); }
.nf-editor-bar{ min-height: 44px; font-size: var(--nf-text-xs); }
.nf-chapter-nav, .nf-stage-nav{ margin-top: 48px; padding-top: 24px; border-top: 1px solid var(--nf-line); }
.nf-chapter-nav small, .nf-stage-nav small, .nf-chapter-nav-hint{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-chapter-nav span, .nf-stage-nav span{ font-size: var(--nf-text-md); line-height: 1.5; }

/* 检视栏靠纸色分层，不用双边框包住 */
.nf-drawer{ border-left: 0; background: var(--nf-paper-2); padding-top: 8px; box-shadow: inset 1px 0 var(--nf-line); }
.nf-drawer-head{ padding: 16px 20px 12px !important; }
.nf-drawer-head b{ font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-drawer-body{ padding-inline: 20px !important; gap: 16px !important; }
.nf-run-card, .nf-finding-group, .nf-person{ border: 0; border-radius: var(--nf-radius-md); background: var(--nf-card); box-shadow: var(--nf-shadow); }
.nf-run-card{ padding: 16px; }
.nf-run-current{ font-size: var(--nf-text-md); line-height: 1.5; }
.nf-run-nums, .nf-event, .nf-event time, .nf-run-empty{ font-size: var(--nf-text-xs); line-height: 1.7; }
.nf-event{ padding-block: 8px; border-bottom: 0; }
.nf-finding-group > header{ padding: 12px 16px; border-bottom: 0; font-size: var(--nf-text-xs); line-height: 1.6; }
.nf-finding{ padding: 12px 16px; border-top: 0; font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-finding + .nf-finding{ padding-top: 4px; }
.nf-ledger li{ padding-block: 12px; border-bottom: 0; font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-person{ padding: 20px; }
.nf-person-head b{ font-size: var(--nf-text-lg); }
.nf-person-head span, .nf-person dt{ font-size: var(--nf-text-xs); }
.nf-person dl{ gap: 8px; font-size: var(--nf-text-sm); line-height: 1.7; }

/* 状态不是只有颜色：重音、字重和形状同时变化 */
.nf-dot.is-running{ animation: nf-pulse 1.6s var(--nf-ease-in) infinite; box-shadow: 0 0 0 3px var(--nf-cinnabar-soft); }
.nf-dot.is-done{ box-shadow: inset 0 0 0 2px var(--nf-paper); }
.nf-rail-item.is-next .nf-rail-title, .nf-rail-item.is-awaiting .nf-rail-title{ font-weight: 700; }
.nf-rail-item.is-next .nf-dot, .nf-rail-item.is-awaiting .nf-dot{ outline: 2px solid var(--nf-cinnabar); outline-offset: 2px; }
.nf-banner{ padding: 16px 20px !important; background: var(--nf-cinnabar-soft); border: 0; border-left: 3px solid var(--nf-cinnabar); animation: nf-content-in var(--nf-dur-base) var(--nf-ease-out) both; }
.nf-banner b{ font-size: var(--nf-text-md); line-height: 1.4; }
.nf-banner p{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-error, .nf-loading{ font-size: var(--nf-text-sm); line-height: 1.7; }
.nf-toast{ padding: 12px 16px; font-size: var(--nf-text-sm); animation: nf-content-in var(--nf-dur-base) var(--nf-ease-out) both; box-shadow: var(--nf-shadow); }
.nf-menu{ box-shadow: var(--nf-shadow); }

@keyframes nf-page-in{ from{ opacity: 0; transform: translateY(4px); } to{ opacity: 1; transform: translateY(0); } }
@keyframes nf-content-in{ from{ opacity: 0; transform: translateY(4px); } to{ opacity: 1; transform: translateY(0); } }

.nf-shelf-head, .nf-shelf > .nf-grid, .nf-empty,
.nf-main-inner > *{ animation: nf-content-in var(--nf-dur-base) var(--nf-ease-out) both; }

@media (max-width: 1080px){
  .nf-workbench.no-drawer{ grid-template-columns: 216px minmax(0, 1fr) !important; }
  .nf-main-inner{ padding-inline: 32px !important; }
}
@media (max-width: 720px){
  .nf-top{ height: 56px !important; min-height: 56px; padding-inline: 16px !important; }
  .nf-top-rule, .nf-top > .nf-brand small, .nf-top > span[style]{ display: none; }
  .nf-brand b{ font-size: 20px; }
  .nf-top-actions{ gap: 4px !important; }
  .nf-top-actions .nf-btn{ min-width: 44px; padding-inline: 8px; font-size: var(--nf-text-xs); }
  .nf-top-actions .nf-btn svg, .nf-top-actions .nf-icon-btn svg{ margin: 0; }
  .nf-top-actions .nf-icon-btn{ min-height: 44px; padding: 8px; font-size: var(--nf-text-xs); white-space: nowrap; }
  .nf-workbench, .nf-workbench.no-drawer{ grid-template-columns: 1fr !important; grid-template-rows: 68px minmax(0, 1fr); }
  .nf-rail{ display: flex; overflow-x: auto; overflow-y: hidden; gap: 8px; padding: 8px 12px !important; box-shadow: inset 0 -1px var(--nf-line); }
  .nf-root .nf-rail-head, .nf-root .nf-rail-group, .nf-root .nf-rail-sep{ display: none !important; }
  .nf-rail-overview, .nf-rail-item{ flex: 0 0 auto; width: auto !important; min-height: 52px; margin: 0 !important; padding: 8px 12px !important; grid-template-columns: 14px 24px auto !important; border-radius: var(--nf-radius-sm); }
  .nf-rail-item .nf-rail-title small, .nf-rail-item .nf-rail-count{ display: none; }
  .nf-rail-item .nf-rail-title{ white-space: nowrap; }
  .nf-main-inner{ max-width: none !important; padding: 32px 20px 80px !important; }
  .nf-main-top{ margin-bottom: 24px !important; }
  .nf-main-top > .nf-btn{ min-width: 44px; }
  .nf-main-title{ font-size: var(--nf-text-xl); }
  .nf-shelf{ padding: 32px 20px 80px !important; }
  .nf-shelf-head{ align-items: flex-start; flex-direction: column; gap: 16px; }
  .nf-shelf-head .nf-btn{ width: 100%; }
  .nf-shelf-head h1{ font-size: var(--nf-text-2xl); }
  .nf-next{ align-items: center; flex-direction: row; gap: 6px; padding: 10px 12px; }
  .nf-next b{ max-width: 34%; overflow: hidden; text-overflow: ellipsis; }
  .nf-next-detail{ flex: 1 1 auto; }
  .nf-next-go{ margin-left: 0; }
  .nf-stats{ grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
  .nf-stat{ padding: 16px !important; }
  .nf-quote{ font-size: var(--nf-text-md); }
  .nf-prose, .nf-editor textarea{ max-width: none; }
  .nf-editor textarea{ min-height: 480px; padding: 20px; }
  .nf-chapter-titlerow{ align-items: flex-start; gap: 16px; }
  .nf-chapter-titlerow h2{ font-size: var(--nf-text-xl); }
  .nf-chapter-titlerow .nf-btn{ width: 100%; }
  .nf-tabs{ overflow-x: auto; }
  .nf-tab{ flex: 0 0 auto; }
  .nf-chapter-nav .nf-chapter-nav-hint{ display: none; }
}
@media (max-width: 480px){
  .nf-shelf > .nf-grid{ grid-template-columns: 1fr !important; }
  .nf-card{ min-height: 212px; }
  .nf-book{ align-items: flex-start !important; flex-wrap: wrap; }
  .nf-book-path{ flex-basis: 100%; order: 5; }
  .nf-banner{ align-items: flex-start !important; flex-wrap: wrap; }
}

@media (prefers-reduced-motion: reduce){
  .nf-root *, .nf-root *::before, .nf-root *::after{ animation: none !important; transition: none !important; }
}

/* Lead 收口：rail 右侧计数归一到 12px 可读档 */
.nf-rail-count{ font-size: var(--nf-text-xs); }
`;function os(t=document){if(t.getElementById("nf-query"))return;let e=t.createElement("style");e.id="nf-query",e.textContent=`${mc}
:where(.nf-root) .nf-relative {
    position: relative
}
:where(.nf-root) .nf-z-\\[8\\] {
    z-index: 8
}
:where(.nf-root) .nf-m-0 {
    margin: 0px
}
:where(.nf-root) .nf-m-\\[0_12px_10px\\] {
    margin: 0 12px 10px
}
:where(.nf-root) .nf-m-\\[0_auto_22px\\] {
    margin: 0 auto 22px
}
:where(.nf-root) .nf-m-\\[8vh_auto_0\\] {
    margin: 8vh auto 0
}
:where(.nf-root) .nf-mx-\\[4px\\] {
    margin-left: 4px;
    margin-right: 4px
}
:where(.nf-root) .nf-mx-auto {
    margin-left: auto;
    margin-right: auto
}
:where(.nf-root) .nf-my-0 {
    margin-top: 0px;
    margin-bottom: 0px
}
:where(.nf-root) .nf-mb-\\[10px\\] {
    margin-bottom: 10px
}
:where(.nf-root) .nf-mb-\\[20px\\] {
    margin-bottom: 20px
}
:where(.nf-root) .nf-mb-\\[22px\\] {
    margin-bottom: 22px
}
:where(.nf-root) .nf-mb-\\[24px\\] {
    margin-bottom: 24px
}
:where(.nf-root) .nf-mb-\\[30px\\] {
    margin-bottom: 30px
}
:where(.nf-root) .nf-mb-\\[4px\\] {
    margin-bottom: 4px
}
:where(.nf-root) .nf-mb-\\[6px\\] {
    margin-bottom: 6px
}
:where(.nf-root) .nf-mb-\\[8px\\] {
    margin-bottom: 8px
}
:where(.nf-root) .nf-mt-\\[10px\\] {
    margin-top: 10px
}
:where(.nf-root) .nf-mt-\\[14px\\] {
    margin-top: 14px
}
:where(.nf-root) .nf-mt-\\[18px\\] {
    margin-top: 18px
}
:where(.nf-root) .nf-mt-\\[22px\\] {
    margin-top: 22px
}
:where(.nf-root) .nf-mt-\\[26px\\] {
    margin-top: 26px
}
:where(.nf-root) .nf-mt-\\[7px\\] {
    margin-top: 7px
}
:where(.nf-root) .nf-mt-\\[8px\\] {
    margin-top: 8px
}
:where(.nf-root) .nf-flex {
    display: flex
}
:where(.nf-root) .nf-grid {
    display: grid
}
:where(.nf-root) .nf-h-\\[22px\\] {
    height: 22px
}
:where(.nf-root) .nf-h-\\[58px\\] {
    height: 58px
}
:where(.nf-root) .nf-min-h-0 {
    min-height: 0px
}
:where(.nf-root) .nf-min-h-\\[196px\\] {
    min-height: 196px
}
:where(.nf-root) .nf-min-h-\\[30px\\] {
    min-height: 30px
}
:where(.nf-root) .nf-w-\\[58px\\] {
    width: 58px
}
:where(.nf-root) .nf-w-\\[calc\\(100\\%-24px\\)\\] {
    width: calc(100% - 24px)
}
:where(.nf-root) .nf-w-full {
    width: 100%
}
:where(.nf-root) .nf-w-px {
    width: 1px
}
:where(.nf-root) .nf-min-w-0 {
    min-width: 0px
}
:where(.nf-root) .nf-max-w-\\[1020px\\] {
    max-width: 1020px
}
:where(.nf-root) .nf-max-w-\\[520px\\] {
    max-width: 520px
}
:where(.nf-root) .nf-max-w-\\[780px\\] {
    max-width: 780px
}
:where(.nf-root) .nf-flex-1 {
    flex: 1 1 0%
}
:where(.nf-root) .nf-flex-auto {
    flex: 1 1 auto
}
:where(.nf-root) .nf-flex-none {
    flex: none
}
:where(.nf-root) .nf-grow {
    flex-grow: 1
}
:where(.nf-root) .nf-list-none {
    list-style-type: none
}
:where(.nf-root) .nf-grid-cols-2 {
    grid-template-columns: repeat(2, minmax(0, 1fr))
}
:where(.nf-root) .nf-grid-cols-4 {
    grid-template-columns: repeat(4, minmax(0, 1fr))
}
:where(.nf-root) .nf-grid-cols-\\[14px_minmax\\(0\\,1fr\\)_auto\\] {
    grid-template-columns: 14px minmax(0,1fr) auto
}
:where(.nf-root) .nf-grid-cols-\\[252px_minmax\\(0\\,1fr\\)_318px\\] {
    grid-template-columns: 252px minmax(0,1fr) 318px
}
:where(.nf-root) .nf-grid-cols-\\[42px_minmax\\(0\\,1fr\\)_auto\\] {
    grid-template-columns: 42px minmax(0,1fr) auto
}
:where(.nf-root) .nf-flex-col {
    flex-direction: column
}
:where(.nf-root) .nf-flex-wrap {
    flex-wrap: wrap
}
:where(.nf-root) .nf-items-end {
    align-items: flex-end
}
:where(.nf-root) .nf-items-center {
    align-items: center
}
:where(.nf-root) .nf-items-baseline {
    align-items: baseline
}
:where(.nf-root) .nf-justify-center {
    justify-content: center
}
:where(.nf-root) .nf-justify-between {
    justify-content: space-between
}
:where(.nf-root) .nf-gap-0 {
    gap: 0px
}
:where(.nf-root) .nf-gap-\\[10px\\] {
    gap: 10px
}
:where(.nf-root) .nf-gap-\\[12px\\] {
    gap: 12px
}
:where(.nf-root) .nf-gap-\\[14px\\] {
    gap: 14px
}
:where(.nf-root) .nf-gap-\\[16px\\] {
    gap: 16px
}
:where(.nf-root) .nf-gap-\\[18px\\] {
    gap: 18px
}
:where(.nf-root) .nf-gap-\\[20px\\] {
    gap: 20px
}
:where(.nf-root) .nf-gap-\\[22px\\] {
    gap: 22px
}
:where(.nf-root) .nf-gap-\\[2px\\] {
    gap: 2px
}
:where(.nf-root) .nf-gap-\\[4px\\] {
    gap: 4px
}
:where(.nf-root) .nf-gap-\\[6px\\] {
    gap: 6px
}
:where(.nf-root) .nf-gap-\\[7px\\] {
    gap: 7px
}
:where(.nf-root) .nf-gap-\\[8px\\] {
    gap: 8px
}
:where(.nf-root) .nf-gap-\\[9px\\] {
    gap: 9px
}
:where(.nf-root) .nf-gap-px {
    gap: 1px
}
:where(.nf-root) .nf-overflow-y-auto {
    overflow-y: auto
}
:where(.nf-root) .nf-overscroll-contain {
    overscroll-behavior: contain
}
:where(.nf-root) .nf-truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap
}
:where(.nf-root) .nf-p-0 {
    padding: 0px
}
:where(.nf-root) .nf-p-\\[0_16px_16px\\] {
    padding: 0 16px 16px
}
:where(.nf-root) .nf-p-\\[0_18px_12px\\] {
    padding: 0 18px 12px
}
:where(.nf-root) .nf-p-\\[10px_22px\\] {
    padding: 10px 22px
}
:where(.nf-root) .nf-p-\\[11px_2px\\] {
    padding: 11px 2px
}
:where(.nf-root) .nf-p-\\[11px_4px\\] {
    padding: 11px 4px
}
:where(.nf-root) .nf-p-\\[14px_16px_10px\\] {
    padding: 14px 16px 10px
}
:where(.nf-root) .nf-p-\\[18px_18px_14px\\] {
    padding: 18px 18px 14px
}
:where(.nf-root) .nf-p-\\[20px_0_40px\\] {
    padding: 20px 0 40px
}
:where(.nf-root) .nf-p-\\[34px_38px_100px\\] {
    padding: 34px 38px 100px
}
:where(.nf-root) .nf-p-\\[7px_12px\\] {
    padding: 7px 12px
}
:where(.nf-root) .nf-p-\\[8px\\] {
    padding: 8px
}
:where(.nf-root) .nf-p-\\[9px_18px_9px_16px\\] {
    padding: 9px 18px 9px 16px
}
:where(.nf-root) .nf-px-\\[22px\\] {
    padding-left: 22px;
    padding-right: 22px
}
:where(.nf-root) .nf-px-\\[24px\\] {
    padding-left: 24px;
    padding-right: 24px
}
:where(.nf-root) .nf-px-\\[32px\\] {
    padding-left: 32px;
    padding-right: 32px
}
:where(.nf-root) .nf-pb-\\[96px\\] {
    padding-bottom: 96px
}
:where(.nf-root) .nf-pt-\\[10px\\] {
    padding-top: 10px
}
:where(.nf-root) .nf-pt-\\[44px\\] {
    padding-top: 44px
}
:where(.nf-root) .nf-text-left {
    text-align: left
}
:where(.nf-root) .nf-text-center {
    text-align: center
}
:where(.nf-root) .nf-tabular-nums {
    --tw-numeric-spacing: tabular-nums;
    font-variant-numeric: var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)
}
:where(.nf-root) .nf-leading-\\[1\\.2\\] {
    line-height: 1.2
}
@media(max-width:1080px) {
    :where(.nf-root) .\\[\\@media\\(max-width\\:1080px\\)\\]\\:nf-grid-cols-\\[216px_minmax\\(0\\2c 1fr\\)\\] {
        grid-template-columns: 216px minmax(0,1fr)
    }
}
@media(max-width:560px) {
    :where(.nf-root) .\\[\\@media\\(max-width\\:560px\\)\\]\\:nf-grid-cols-1 {
        grid-template-columns: repeat(1, minmax(0, 1fr))
    }
}
@media(max-width:640px) {
    :where(.nf-root) .\\[\\@media\\(max-width\\:640px\\)\\]\\:nf-grid-cols-2 {
        grid-template-columns: repeat(2, minmax(0, 1fr))
    }
}
@media(max-width:720px) {
    :where(.nf-root) .\\[\\@media\\(max-width\\:720px\\)\\]\\:nf-grid-cols-1 {
        grid-template-columns: repeat(1, minmax(0, 1fr))
    }
    :where(.nf-root) .\\[\\@media\\(max-width\\:720px\\)\\]\\:nf-p-\\[24px_20px_80px\\] {
        padding: 24px 20px 80px
    }
}
@media(max-width:860px) {
    :where(.nf-root) .\\[\\@media\\(max-width\\:860px\\)\\]\\:nf-grid-cols-1 {
        grid-template-columns: repeat(1, minmax(0, 1fr))
    }
    :where(.nf-root) .\\[\\@media\\(max-width\\:860px\\)\\]\\:nf-p-\\[28px_18px_80px\\] {
        padding: 28px 18px 80px
    }
}
`,t.head.appendChild(e)}os(document);function hc({onExit:t,runtime:e}){return is(e),ls.default.createElement(ss,{onExit:t})}

    return module.exports;
  },
});
