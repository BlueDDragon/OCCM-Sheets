const assert=require('node:assert/strict');
const row=`<article><div class="account"><div class="account__wrapper"><div class="account__info-wrapper">
  <a class="account__display-name" href="#account"><div class="account__avatar-wrapper"><span class="account__avatar"><img></span></div>
  <div class="account__contents">계정 이름<div class="account__details">팔로워 12명</div></div></a></div>
  <div class="account__relationship"><button class="_comp_button__iconOnly"><svg></svg></button>
  <button><span class="_comp_button__label">팔로우</span></button></div></div></div></article>`;
module.exports=async(p,go)=>{
  const original=p.viewportSize();
  for(const route of ['favourites','reblogs']){
    await go('/@example/123/'+route);
    await p.locator('main').evaluate((main,html)=>{
      main.innerHTML=`<div class="_comp_column_header__layout"><h1 class="_comp_column_header__title">사용자 목록</h1></div>
        <div class="scrollable"><div class="item-list">${html}</div></div>`;
    },row);
    const count=p.locator('main .occ-reaction-count[data-occ-index="2"]');
    assert.equal(await count.innerText(),'표시된 계정 1개');
    const first=p.locator('[data-occ-result][data-occ-index="3"]');
    const toggle=first.locator('.occ-fold');
    for(const width of [1440,360]){
      await p.setViewportSize({width,height:800});
      const left=await first.locator('.account__contents').evaluate(e=>e.getBoundingClientRect().left+parseFloat(getComputedStyle(e).paddingLeft));
      await toggle.click();
      const checks=await first.evaluate((el,left)=>{
        const box=s=>el.querySelector(s).getBoundingClientRect();
        const img=box('img'),btn=box('.occ-fold'),name=box('.account__contents');
        return [img.width>0,img.x>=btn.x,img.right<=btn.right,img.y>=btn.bottom,
          img.bottom<=el.getBoundingClientRect().bottom,name.x+parseFloat(getComputedStyle(el.querySelector(".account__contents")).paddingLeft)===left,
          innerWidth>900||box('.account__relationship').top>=name.bottom,el.scrollWidth<=el.clientWidth+1];
      },left);
      assert(checks.every(Boolean),route+' '+width+' '+JSON.stringify(checks));
      await toggle.click();
    }
    await p.setViewportSize(original);
    await p.locator('main .item-list').evaluate((list,html)=>list.insertAdjacentHTML('beforeend',html),row);
    await p.waitForSelector('main [data-occ-result][data-occ-index="4"]');
    assert.equal(await count.innerText(),'표시된 계정 2개');
    await require('./account-links.cjs')(p,route);
    await require('./account-emoji.cjs')(p,first);
    await p.click('#occ-mode');
    assert(await count.isHidden());
    await p.click('#occ-mode');
    await p.locator('main .item-list').evaluate(list=>list.outerHTML='<div class="empty-column-indicator"><span>없음</span></div>');
    await p.waitForSelector('.empty-column-indicator[data-occ-index="3"]');
    assert.equal(await count.innerText(),'표시된 계정 0개');
  }
  console.log('Reaction account rows, avatars, pagination and empty lists passed');
};
