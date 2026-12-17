const assert=require('node:assert/strict');

module.exports=async function checkMobileTabs(page){
  const original=page.viewportSize();
  const tabs=page.locator('#occ-tabs');
  const active=tabs.locator('a[aria-current]');
  const resize=async width=>{
    await page.setViewportSize({width,height:800});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  };
  const inspect=()=>active.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const strip=el.closest('#occ-tabs').getBoundingClientRect();
    return {
      visible:rect.left>=strip.left && rect.right<=strip.right,
      clickable:document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===el
    };
  });
  // A tab can extend past the scrollport, but none of its visible pixels
  // should be under the mode button, even when the tab isn't selected.
  const checkBoundary=async label=>{
    const result=await tabs.evaluate(strip=>{
      const mode=document.querySelector('#occ-mode');
      const m=mode.getBoundingClientRect(),s=strip.getBoundingClientRect();
      const y=m.top+m.height/2;
      const blocked=[];
      for(const link of strip.querySelectorAll('a:not([aria-current])')){
        const r=link.getBoundingClientRect();
        const left=Math.max(s.left,r.left),right=Math.min(s.right,r.right);
        if(right-left<2)continue;
        if(right>m.left || !link.contains(document.elementFromPoint(right-1,y)))blocked.push(link.textContent);
      }
      return {blocked,separate:s.right<=m.left,button:document.elementFromPoint(m.left+m.width/2,y)===mode};
    });
    assert.deepEqual(result,{blocked:[],separate:true,button:true},label);
  };
  await tabs.locator('a[href$="/search"]').click();
  await page.waitForSelector('#occ-tabs a[aria-current][href$="/search"]');
  await resize(360);
  await page.reload();
  await page.waitForSelector('#occ-tabs a[aria-current][href$="/search"]');
  await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
  const gap=await active.evaluate(el=>el.closest('#occ-tabs').getBoundingClientRect().right-el.getBoundingClientRect().right);
  assert(gap>=0,'Search tab clipped by '+(-gap)+'px after reload at 360px');
  assert.deepEqual(await inspect(),{visible:true,clickable:true});
  await checkBoundary('Search after reload at 360px');
  await page.locator('#mastodon').evaluate(app=>{
    app.insertAdjacentHTML('beforeend',`
      <div class="_feat_navigation_panel_mobile_nav__root" style="position:fixed;inset:auto 0 0;height:137px;z-index:100">
        <nav class="_feat_navigation_panel_mobile_nav__list"><a href="/home" title="홈">홈</a></nav>
      </div>`);
  });
  const native=page.locator('._feat_navigation_panel_mobile_nav__root');
  await resize(360);
  const initial=await inspect();
  assert.deepEqual({nativeHidden:await native.isHidden(),...initial},
    {nativeHidden:true,visible:true,clickable:true},'Mobile overlay or selected tab outside the sheet');
  for(const width of [480,600,750,760,1024,1512,360]){
    await resize(width);
    assert.deepEqual(await inspect(),{visible:true,clickable:true},'Search tab at '+width);
    assert.equal(await active.innerText(),'검색');
    await checkBoundary('Search at '+width);
  }
  await tabs.locator('a[href$="/bookmarks"]').click();
  await page.waitForSelector('#occ-tabs a[aria-current][href$="/bookmarks"]');
  assert.deepEqual(await inspect(),{visible:true,clickable:true});
  await page.click('#occ-mode');
  assert(await native.isVisible());
  assert(await tabs.isHidden());
  await page.click('#occ-mode');
  await page.waitForFunction(()=>document.querySelector('#occ-tabs').scrollLeft>0);
  assert(await native.isHidden());
  assert.deepEqual(await inspect(),{visible:true,clickable:true});
  await tabs.evaluate(el=>el.scrollLeft=0);
  await tabs.locator('a[href$="/home"]').click();
  await page.waitForSelector('#occ-tabs a[aria-current][href$="/home"]');
  assert.deepEqual(await inspect(),{visible:true,clickable:true});
  assert.equal(await tabs.evaluate(el=>el.scrollLeft),0);
  await checkBoundary('Home at 360px');
  await tabs.locator('a[href$="/notifications"]').click();
  await page.waitForSelector('#occ-tabs a[aria-current][href$="/notifications"]');
  await checkBoundary('Notifications at 360px');
  const modeLeft=await page.locator('#occ-mode').evaluate(el=>el.getBoundingClientRect().left);
  for(const position of [0,20,42,85,150,250,1000]){
    await tabs.evaluate((strip,x)=>strip.scrollLeft=x,position);
    await checkBoundary('Horizontal scroll '+position);
    assert.equal(await page.locator('#occ-mode').evaluate(el=>el.getBoundingClientRect().left),modeLeft);
  }
  await tabs.evaluate(strip=>strip.scrollLeft=120);
  await tabs.locator('a[href$="/direct_message"]').click();
  await page.waitForSelector('#occ-tabs a[aria-current][href$="/direct_message"]');
  assert.deepEqual(await inspect(),{visible:true,clickable:true});
  await checkBoundary('DM after scroll');
  await native.evaluate(el=>el.remove());
  await page.setViewportSize(original);
  console.log('Mobile search reload at 360px (right gap '+gap+'px), overlay, tab click, resize and original mode restore passed');
};
