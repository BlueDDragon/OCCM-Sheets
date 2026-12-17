const assert=require('node:assert/strict');

async function checkNavigation(page,reload){
  const menu=[['/home','홈'],['/explore','탐색하기'],['/notifications','알림'],
    ['/pending-mentions','답장할 멘션'],['/direct_message','채팅'],['/bookmarks','북마크'],['/lists/new','피드 생성']];
  const geometry=()=>page.evaluate(()=>window.menuGeometry());
  const tick=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const initial=await geometry();
  assert.deepEqual(initial,await page.evaluate(()=>window.firstMenu),'Links changed after the first visible frame');
  const nodes=await page.locator('#occ-links a,#occ-tabs a').elementHandles();
  const nav=page.locator('#mastodon nav');
  await nav.evaluate(el=>{el.className='_feat_navigation_panel__list';el.replaceChildren()});
  for(const group of [menu.slice(0,2),menu.slice(2)]){
    await nav.evaluate((el,items)=>{
      for(const [href,label] of items){
        const a=document.createElement('a');
        a.href=href;
        a.title=label;
        if(href==='/home')a.className='active';
        el.append(a);
      }
    },group);
    await tick();
    assert.deepEqual(await geometry(),initial,'Navigation moved while OCCM was mounting');
  }
  assert.deepEqual(await page.locator('#occ-links a').allTextContents(),[...menu.map(x=>x[1]),'GitHub']);
  assert.deepEqual(await page.locator('#occ-tabs a').allTextContents(),
    [reload?'업무 현황':'홈','로컬','연합','알림','DM','관심글','북마크','탐색','검색']);
  assert.equal(await page.locator('#occ-tabs a[aria-current]').innerText(),reload?'업무 현황':'홈');
  await page.waitForSelector('#occ-links a[aria-current][href$="/home"]',{state:'attached'});
  await nav.locator('a').first().evaluate(a=>a.title='홈 타임라인');
  await page.waitForFunction(()=>document.querySelector('#occ-links a')?.textContent==='홈 타임라인');
  for(const node of nodes){
    assert(await node.evaluate(el=>el.isConnected));
    await node.dispose();
  }
}

// Stop the parser after the mount appears, then hold a deferred script.
// Inspect both windows without relying on machine-specific millisecond limits.
module.exports=async function checkStartup(context){
  const page=await context.newPage();
  page.setDefaultTimeout(4000);
  const origin='https://occm.cc';
  let parser, deferred;
  await page.route('**/*',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/parser.js'||path==='/deferred.js'){
      await (path==='/parser.js'?parser:deferred);
      return route.fulfill({contentType:'text/javascript',body:'/* released */'});
    }
    if(path==='/plain')return route.fulfill({contentType:'text/html',body:'<main>로그인</main>'});
    if(path==='/about')return route.fulfill({contentType:'text/html',body:
      '<meta charset="utf-8"><div id="mastodon"><nav class="_feat_navigation_panel__list"><a href="/about" title="정보">정보</a></nav><main>서버 정보</main></div>'});
    await route.fulfill({contentType:'text/html',body:`<!doctype html><html data-color-scheme="dark">
      <head><script type="application/json" id="initial-state">{"meta":{"me":"884021"}}</script>
      <script defer src="/deferred.js"></script><style>body{background:#242733}</style></head>
      <body><div id="mastodon"><nav>메뉴</nav><main><article data-variant="feed"><div class="_comp_status__mainWrapper">본문</div></article></main></div>
      <script src="/parser.js"></script></body></html>`});
  });
  await page.addInitScript(()=>{
    window.leaks=0;
    window.menuGeometry=()=>[...document.querySelectorAll('#occ-links a,#occ-links button,#occ-tabs a,#occ-tabs button')].map(el=>{
      const r=el.getBoundingClientRect();
      return [el.id||el.dataset.key||el.pathname,el.textContent,r.x,r.y,r.width,r.height];
    });
    function check(){
      if(document.getElementById('mastodon') && !document.documentElement.classList.contains('occ-ready')
        && getComputedStyle(document.body).opacity!=='0') window.leaks++;
      if(!document.documentElement.classList.contains('occ-ready'))requestAnimationFrame(check);
      else window.firstMenu=window.menuGeometry();
    }
    requestAnimationFrame(check);
  });
  try{
    for(const reload of [false,true]){
      await page.setViewportSize(reload?{width:360,height:800}:{width:1512,height:768});
      let parse,finish;
      parser=new Promise(r=>parse=r);
      deferred=new Promise(r=>finish=r);
      try{
        if(reload)await page.reload({waitUntil:'commit'});
        else await page.goto(origin+'/home',{waitUntil:'commit'});
        await page.waitForSelector('#mastodon',{state:'attached'});
        await page.waitForFunction(theme=>document.documentElement.dataset.occLoading===theme,reload?'light':'occm');
        assert.deepEqual(await page.evaluate(()=>[document.readyState,getComputedStyle(document.body).opacity,
          getComputedStyle(document.documentElement).backgroundColor]),['loading','0',reload?'rgb(249, 249, 249)':'rgb(24, 30, 37)']);
        parse();
        await page.waitForSelector('html.occ-ready.occ-sheet:not([data-occ-loading]) article[data-occ-row]');
        await page.waitForFunction(()=>window.firstMenu);
        assert.equal(await page.locator('html.occ-dark').count(),reload?0:1);
        assert.deepEqual(await page.evaluate(()=>[document.readyState,getComputedStyle(document.body).opacity,window.leaks]),
          ['interactive','1',0]);
        await checkNavigation(page,reload);
      }finally{parse();finish()}
      await page.waitForLoadState('load');
      if(!reload){
        await page.click('#occ-prefs');
        await page.fill('#occ-settings [name=n0]','업무 현황');
        await page.selectOption('#occ-settings [name=theme]','light');
        await page.click('#occ-settings [type=submit]');
      }
    }
    await page.click('#occ-mode');
    await page.reload();
    await page.waitForSelector('html.occ-ready:not(.occ-sheet):not([data-occ-loading])');
    assert.equal(await page.locator('body').evaluate(e=>getComputedStyle(e).opacity),'1');
    await page.goto(origin+'/about');
    await page.waitForSelector('html.occ-ready #occ-tabs a');
    assert.deepEqual(await page.locator('#occ-links a').allTextContents(),['정보','GitHub']);
    assert.deepEqual(await page.locator('#occ-tabs a').allTextContents(),['정보','검색']);
    await page.goto(origin+'/plain');
    assert.equal(await page.locator('#occ-bar,html[data-occ-loading]').count(),0);
    assert(await page.locator('main').isVisible());
    console.log('Startup canvas, delayed navigation geometry, aliases, reload and non-app page passed');
  }finally{await page.close()}
};
