const assert=require('node:assert/strict');

module.exports=async p=>{
  const original=p.viewportSize();
  await p.locator('main').evaluate(main=>{
    main.innerHTML=`<a class="_feat_navigation_panel_account_menu_items__accountLink" href="/@me">내 이름</a>
    <article class="_comp_status__root" data-variant="thread">
      <header class="_comp_status_header__root">
        <a class="_comp_status_header__avatar" href="/@me"><img></a>
        <div class="_comp_status_header__accountWrapper">
          <div class="_comp_status_header__name">You to <a class="_comp_status_header__nameLink" href="/@other"><bdi>상대방</bdi></a> + 2 others<span class="_comp_status_header__separator"></span><a class="_comp_status_header__date" href="/@me/123"><time>오늘</time></a></div>
          <p class="_comp_status_header__handle"><a data-main-account-link href="/@me">@me</a></p>
        </div>
      </header>
      <div class="_comp_status__mainWrapper"><div class="_comp_status__contentWrapper">답글 본문</div>
        <footer><div class="_comp_status_meta__meta"><div class="_comp_badge__badge _comp_status_meta__editedBadge" style="background:red;border-radius:8px;padding:4px"><span class="_comp_badge__content">수정됨</span></div>
        <button class="_comp_status_meta__editedButton" onclick="this.dataset.open=1">수정 이력</button></div></footer>
      </div>
    </article>`;
    main.onclick=e=>{
      if(e.target.closest('a')){
        e.preventDefault();
        main.dataset.visited=e.target.closest('a').pathname;
      }
    };
  });
  const row=p.locator('main article[data-occ-row]');
  const author=row.locator('[data-occ-author]');
  await author.waitFor();
  const menu=p.locator('main ._feat_navigation_panel_account_menu_items__accountLink');
  await menu.evaluate(a=>a.remove());
  await p.waitForSelector('[data-occ-author="@me"]');
  await p.locator('main').evaluate(main=>main.insertAdjacentHTML('afterbegin',
    '<a class="_feat_navigation_panel_account_menu_items__accountLink" href="/@me">내 이름</a>'));
  await p.waitForSelector('[data-occ-author="내 이름"]');
  const to=row.locator('[data-occ-to]');
  const badge=row.locator('._comp_status_meta__editedBadge');
  for(const width of [1440,360]){
    await p.setViewportSize({width,height:900});
    assert.equal(await author.evaluate(a=>getComputedStyle(a,'::before').content),'"내 이름"');
    await author.click({position:{x:4,y:6}});
    assert.equal(await p.getAttribute('main','data-visited'),'/@me');
    assert.equal(await row.locator('._comp_status__mainWrapper').getAttribute('data-occ-recipient-label'),'→ 상대방 외 2명');
    if(width>900){
      assert(await to.evaluate(a=>{
        const body=a.closest('article').querySelector('._comp_status__contentWrapper');
        return a.getBoundingClientRect().bottom<=body.getBoundingClientRect().top &&
          getComputedStyle(a,'::after').content==='" 외 2명"';
      }));
      await to.click();
      assert.equal(await p.getAttribute('main','data-visited'),'/@other');
    } else assert(await to.isHidden());
    assert.deepEqual(await badge.evaluate(b=>{
      const c=getComputedStyle(b);
      return [getComputedStyle(b,'::before').content,b.textContent,getComputedStyle(b,'::after').content,
        c.padding,c.borderRadius,c.backgroundColor,c.color===getComputedStyle(b.parentElement).color];
    }),['none','수정됨','none','0px','0px','rgba(0, 0, 0, 0)',true]);
    const history=row.locator('._comp_status_meta__editedButton');
    assert.deepEqual(await history.evaluate(b=>[getComputedStyle(b,'::before').content,
      getComputedStyle(b,'::after').content]),['"["','"]"']);
    await history.click();
    assert.equal(await history.getAttribute('data-open'),'1');
  }
  await p.setViewportSize(original);
  await p.click('#occ-mode');
  assert.equal(await badge.evaluate(b=>getComputedStyle(b).borderRadius),'8px');
  assert(await to.isVisible());
  await p.click('#occ-mode');
  await author.evaluate(a=>{a.href='/@next';a.textContent='@next'});
  await p.waitForSelector('[data-occ-author="@next"]');
  await to.evaluate(a=>a.href='/@next');
  await p.waitForSelector('[data-occ-author]',{state:'detached'});
  assert.equal(await to.count(),0);
  await p.locator('main').evaluate(main=>{main.onclick=null});
  console.log('Direct reply author, recipient, reused rows, edit badge and history passed');
};
