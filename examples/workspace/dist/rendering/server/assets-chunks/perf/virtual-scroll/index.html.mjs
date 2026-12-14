export default `<!DOCTYPE html><html lang="en"><head>
    <meta charset="utf-8">
    <title>Rendering</title>
    <base href="/">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="icon" type="image/x-icon" href="favicon.ico">
  <link rel="stylesheet" href="styles-5INURTSO.css" media="print" data-beasties-media="all"><noscript><link rel="stylesheet" href="styles-5INURTSO.css"></noscript><style ng-app-id="ng">nav[_ngcontent-ng-c608073564]{display:flex;flex-wrap:wrap;gap:.5rem 1rem;padding:.75rem 1rem;border-bottom:1px solid #d9dde3}main[_ngcontent-ng-c608073564]{padding:0 1rem 2rem;max-width:60rem}</style><style ng-app-id="ng">.viewport[_ngcontent-ng-c1172594893]{height:400px;border:1px solid #d9dde3}.row[_ngcontent-ng-c1172594893]{height:40px;box-sizing:border-box;padding:0 .75rem;display:flex;align-items:center;border-bottom:1px solid #eef0f3}</style><style ng-app-id="ng">cdk-virtual-scroll-viewport {
  display: block;
  position: relative;
  transform: translateZ(0);
}

.cdk-virtual-scrollable {
  overflow: auto;
  will-change: scroll-position;
  contain: strict;
  overflow-anchor: none;
  scroll-behavior: auto;
}

.cdk-virtual-scroll-content-wrapper {
  position: absolute;
  top: 0;
  left: 0;
  contain: content;
}
[dir=rtl] .cdk-virtual-scroll-content-wrapper {
  right: 0;
  left: auto;
}

.cdk-virtual-scroll-orientation-horizontal .cdk-virtual-scroll-content-wrapper {
  min-height: 100%;
}
.cdk-virtual-scroll-orientation-horizontal .cdk-virtual-scroll-content-wrapper > dl:not([cdkVirtualFor]), .cdk-virtual-scroll-orientation-horizontal .cdk-virtual-scroll-content-wrapper > ol:not([cdkVirtualFor]), .cdk-virtual-scroll-orientation-horizontal .cdk-virtual-scroll-content-wrapper > table:not([cdkVirtualFor]), .cdk-virtual-scroll-orientation-horizontal .cdk-virtual-scroll-content-wrapper > ul:not([cdkVirtualFor]) {
  padding-left: 0;
  padding-right: 0;
  margin-left: 0;
  margin-right: 0;
  border-left-width: 0;
  border-right-width: 0;
  outline: none;
}

.cdk-virtual-scroll-orientation-vertical .cdk-virtual-scroll-content-wrapper {
  min-width: 100%;
}
.cdk-virtual-scroll-orientation-vertical .cdk-virtual-scroll-content-wrapper > dl:not([cdkVirtualFor]), .cdk-virtual-scroll-orientation-vertical .cdk-virtual-scroll-content-wrapper > ol:not([cdkVirtualFor]), .cdk-virtual-scroll-orientation-vertical .cdk-virtual-scroll-content-wrapper > table:not([cdkVirtualFor]), .cdk-virtual-scroll-orientation-vertical .cdk-virtual-scroll-content-wrapper > ul:not([cdkVirtualFor]) {
  padding-top: 0;
  padding-bottom: 0;
  margin-top: 0;
  margin-bottom: 0;
  border-top-width: 0;
  border-bottom-width: 0;
  outline: none;
}

.cdk-virtual-scroll-spacer {
  height: 1px;
  transform-origin: 0 0;
  flex: 0 0 auto;
}
[dir=rtl] .cdk-virtual-scroll-spacer {
  transform-origin: 100% 0;
}
</style></head>
  <body><!--nghm--><script type="text/javascript" id="ng-event-dispatch-contract">(()=>{function p(t,n,r,o,e,i,f,m){return{eventType:t,event:n,targetElement:r,eic:o,timeStamp:e,eia:i,eirp:f,eiack:m}}function u(t){let n=[],r=e=>{n.push(e)};return{c:t,q:n,et:[],etc:[],d:r,h:e=>{r(p(e.type,e,e.target,t,Date.now()))}}}function s(t,n,r){for(let o=0;o<n.length;o++){let e=n[o];(r?t.etc:t.et).push(e),t.c.addEventListener(e,t.h,r)}}function c(t,n,r,o,e=window){let i=u(t);e._ejsas||(e._ejsas={}),e._ejsas[n]=i,s(i,r),s(i,o,!0)}window.__jsaction_bootstrap=c;})();
</script><script>window.__jsaction_bootstrap(document.body,"ng",["click"],[]);</script>
    <app-root ng-version="22.3.0" _nghost-ng-c608073564="" ngh="2" ng-server-context="ssg"><nav _ngcontent-ng-c608073564="" aria-label="Examples"><a _ngcontent-ng-c608073564="" routerlink="/" href="/" jsaction="click:;">Home</a><a _ngcontent-ng-c608073564="" routerlink="/defer" href="/defer" jsaction="click:;">20 · @defer</a><a _ngcontent-ng-c608073564="" routerlink="/legacy-dynamic" href="/legacy-dynamic" jsaction="click:;">20 · legacy lazy</a><a _ngcontent-ng-c608073564="" routerlink="/admin" href="/admin" jsaction="click:;">20 · lazy route</a><a _ngcontent-ng-c608073564="" routerlink="/ssr/product/1" href="/ssr/product/1" jsaction="click:;">21 · prerendered product</a><a _ngcontent-ng-c608073564="" routerlink="/ssr/browser-only" href="/ssr/browser-only" jsaction="click:;">21 · browser-only</a><a _ngcontent-ng-c608073564="" routerlink="/ssr/hydration" href="/ssr/hydration" jsaction="click:;">21 · hydration</a><a _ngcontent-ng-c608073564="" routerlink="/ssr/transfer" href="/ssr/transfer" jsaction="click:;">21 · HTTP transfer cache</a><a _ngcontent-ng-c608073564="" routerlink="/perf/images" href="/perf/images" jsaction="click:;">22 · images</a><a _ngcontent-ng-c608073564="" routerlink="/perf/virtual-scroll" href="/perf/virtual-scroll" jsaction="click:;">22 · virtual scroll</a></nav><main _ngcontent-ng-c608073564=""><router-outlet _ngcontent-ng-c608073564=""></router-outlet><app-virtual-list _nghost-ng-c1172594893="" ngh="1"><h1 _ngcontent-ng-c1172594893="">CDK virtual scroll</h1><p _ngcontent-ng-c1172594893="">20000 orders in the model.</p><cdk-virtual-scroll-viewport _ngcontent-ng-c1172594893="" itemsize="40" data-testid="viewport" class="cdk-virtual-scroll-viewport viewport cdk-virtual-scrollable cdk-virtual-scroll-orientation-vertical" ngh="0"><div class="cdk-virtual-scroll-content-wrapper"><!----></div><div class="cdk-virtual-scroll-spacer"></div></cdk-virtual-scroll-viewport></app-virtual-list><!----></main></app-root>
  <script src="main-TV35XTJZ.js" type="module"></script>
<link rel="modulepreload" href="chunk-CbvampZn.js">


<script id="ng-state" type="application/json">{"__nghData__":[{},{"n":{"5":"4f2"},"t":{"5":"t0"},"c":{"5":[]}},{"c":{"22":[{"i":"c1172594893","r":1}]}}]}</script><script>document.querySelectorAll('link[data-beasties-media]').forEach(function(l){l.media=l.getAttribute('data-beasties-media');l.removeAttribute('data-beasties-media')})</script></body></html>`;