const assert=require('node:assert/strict');
const card=`<article><div class="_comp_account_list_item__wrapper">
  <div class="_comp_lockup__wrapper _comp_account_list_item__main">
    <span class="account__avatar"><img></span>
    <div class="_comp_lockup__main"><h3 class="_comp_lockup__title"><a>계정</a></h3>
    <div class="_comp_lockup__subtitle"><span class="_comp_account_list_item__handle">@example@${'test'.repeat(20)}</span></div></div>
    <span class="_comp_lockup__sideContent"><span class="_comp_account_list_item__button"><button><span class="_comp_button__label">언팔로우</span></button></span></span>
  </div>
  <ul class="_comp_number_fields__list"><li>팔로워 <strong>12</strong></li><li>게시물 <strong>124</strong></li></ul>
</div></article>`;
module.exports=async(p,go)=>{
  const original=p.viewportSize();
  for(const route of ['followers','following']){
    await go('/@example/'+route);
    await p.locator('main').evaluate((main,card)=>{
      main.innerHTML=`<div class="_comp_column_header__layout"><h1 class="_comp_column_header__title">계정</h1></div>
      <div class="scrollable"><h2 class="_feat_followers__subtitle">2 계정</h2><div class="item-list">${card.repeat(2)}</div></div>`;
    },card);
    await p.waitForSelector('[data-occ-result][data-occ-index="4"] .occ-fold');
    const edit=p.locator('[data-occ-result][data-occ-index="4"] ._comp_account_list_item__button');
    await edit.evaluate(el=>el.innerHTML='<a class="_comp_button__base" href="#edit"><span class="_comp_button__label">수정</span></a>');
    assert.deepEqual(await edit.locator('a').evaluate(a=>[getComputedStyle(a,'::before').content,getComputedStyle(a,'::after').content]),['"["','"]"']);
    const first=p.locator('[data-occ-result][data-occ-index="3"]');
    await require('./relationship-button.cjs')(first.locator('._comp_account_list_item__button button'));
    for(const width of [1440,360]){
      await p.setViewportSize({width,height:900});
      const checks=await first.evaluate(row=>{
        const rect=s=>row.querySelector(s).getBoundingClientRect();
        const follow=row.querySelector('._comp_account_list_item__button button');
        const info=rect('._comp_lockup__main'),stats=rect('ul'),action=follow.getBoundingClientRect();
        return [row.scrollWidth<=row.clientWidth+1,rect('.occ-fold').right===info.left,
          stats.left===info.left,stats.top>=info.bottom,
          innerWidth>900?action.left>=info.right:action.top>=stats.bottom,
          getComputedStyle(follow,'::before').content==='"["',getComputedStyle(follow,'::after').content==='"]"'];
      });
      assert(checks.every(Boolean),route+' '+width+' '+JSON.stringify(checks));
    }
    await p.setViewportSize(original);
    await p.locator('main .item-list').evaluate((list,html)=>list.insertAdjacentHTML('beforeend',html),card);
    await p.waitForSelector('[data-occ-result][data-occ-index="5"]');
    await require('./account-links.cjs')(p,route);
    await require('./account-emoji.cjs')(p,first);
  }
  console.log('Follower and following rows, actions and dynamic loading passed');
};
