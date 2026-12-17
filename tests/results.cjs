const assert=require('node:assert/strict');
module.exports=async p=>{
  const main=p.locator('main');
  await main.evaluate(el=>{
    el.insertAdjacentHTML('afterbegin','<div class="scrollable"><div class="empty-column-indicator"><span>검색해보세요.</span></div></div>');
  });
  const empty=main.locator('.empty-column-indicator[data-occ-index="4"]');
  await empty.waitFor({state:'visible',timeout:3000});
  assert.equal(await empty.evaluate(e=>getComputedStyle(e,'::after').content),'"안내"');
  await empty.evaluate(e=>{
    e.outerHTML=`<div class="item-list"><article><div class="search-results__section">
      <div class="search-results__section__header"><h3>프로필</h3><button>모두 보기</button></div>
      <div class="account"><div class="account__wrapper"><div class="account__info-wrapper">
      <a class="account__display-name" href="#profile"><div class="account__avatar-wrapper"><img></div><div class="account__contents">계정</div></a></div>
      <div class="account__relationship"><button class="_comp_button__iconOnly"><svg></svg></button><button>팔로우 요청</button></div></div></div>
      <div class="trends__item"><div class="trends__item__name"><a>#테스트</a>이전 2일 동안 <strong>5</strong> 명의 사용자</div></div>
      </div></article></div>`;
  });
  await main.locator('.trends__item[data-occ-index="6"]').waitFor({state:'visible',timeout:3000});
  await require('./relationship-button.cjs')(main.locator('.account__relationship button:last-child'));
  assert(await main.locator('.account__relationship ._comp_button__iconOnly').isVisible());
  const checks=await main.evaluate(el=>{
    const box=s=>el.querySelector(s).getBoundingClientRect();
    const follow=el.querySelector('.account__relationship button:last-child');
    return [
      box('.account .occ-fold').right===box('.account__display-name').left,
      box('.trends__item a').right===box('.account__display-name').left,
      box('.trends__item strong').left>=box('.account__display-name').left,
      getComputedStyle(follow,'::before').content==='"["',getComputedStyle(follow,'::after').content==='"]"',
      el.querySelector('article[data-occ-row]').dataset.occRow==='7'
    ];
  });
  assert(checks.every(Boolean),JSON.stringify(checks));
  await require('./account-emoji.cjs')(p,main.locator('.account').first());
};
