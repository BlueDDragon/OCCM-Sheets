const assert=require('node:assert/strict');
module.exports=async p=>{
  const original=p.viewportSize();
  await p.locator('main').evaluate(main=>main.insertAdjacentHTML('afterbegin',`
    <div class="_comp_column_header__layout"><div class="_comp_column_header__leftButton"><button>뒤로</button></div><h1 class="_comp_column_header__title">계정</h1></div>
    <div class="scrollable"><div>
    <div class="_comp_account_header__header"><img></div>
    <div class="_comp_account_header__barWrapper">
      <div class="_comp_account_header__avatarWrapper"><a href="#photo"><span class="account__avatar"><img></span></a></div>
      <div class="_comp_account_header__displayNameWrapper"><div class="_comp_account_header__nameWrapper">
        <h1>계정</h1><button class="_comp_account_header__handleHelpButton">@example@occm.cc</button></div>
        <div class="_comp_account_header__buttonsDesktop"><button class="_comp_account_header__followButton"><span class="_comp_button__label">팔로우</span></button></div></div>
      <ul class="_comp_account_header__numberFields"><li>팔로워 <a>123</a></li><li>팔로잉 45</li><li>게시물 30</li><li>가입 <span><button type="button"><time datetime="2022-11-29">2022년</time></button></span></li></ul>
      <div class="_comp_account_header__bioButtonsWrapper"><div class="_comp_account_bio__bio"><p>한 줄</p><p>두 줄</p></div>
        <dl class="_comp_account_header__fieldList"><div class="_comp_account_header__fieldItem"><dt>주소</dt><dd><a href="#">${'example'.repeat(20)}</a></dd></div></dl></div>
    </div></div>
    <div class="_comp_tab_list__tabList"><a>활동</a><a>미디어</a><a>추천</a></div>
    <div class="_feat_account_timeline__filtersWrapper"><div><button>게시물</button></div></div>
    <div class="_feat_account_timeline__tagsWrapper"><div><button>#태그</button></div></div></div>`));
  await p.addStyleTag({content:'._comp_account_header__avatarWrapper .account__avatar{width:133.5px!important;height:133.5px!important;border-radius:50%}'});
  await p.waitForSelector('article[data-occ-row="10"]');
  const year=p.locator('[data-occ-profile=stats] button:has(time)');
  assert.deepEqual(await year.evaluate(b=>[getComputedStyle(b,'::before').content,b.innerText,
    getComputedStyle(b,'::after').content]),['"["','2022년','"]"']);
  assert.equal(await p.locator('._comp_account_header__handleHelpButton').evaluate(b=>getComputedStyle(b,'::before').content),'none');
  await require('./relationship-button.cjs')(p.locator('._comp_account_header__followButton'));
  // OCCM supplies ordinary text, including nested translated labels, not just emoji images.
  await p.evaluate(()=>{
    document.querySelector('main ._comp_column_header__title').innerHTML='<bdi>계정🌙</bdi>';
    document.querySelector('main ._comp_account_header__nameWrapper h1').innerHTML='<span class="_comp_account_header__name">계정🌙</span>';
    document.querySelector('main ._comp_account_bio__bio p').textContent='한 줄💔';
    document.querySelector('main dt').innerHTML='<span class="translate">💔주소</span>';
    document.querySelector('main dd a').append('👍🏽');
  });
  const profileEmoji=p.locator('main .occ-fold[data-kind=emoji]');
  await p.waitForFunction(()=>document.querySelectorAll('main .occ-fold[data-kind=emoji]').length===5);
  assert.deepEqual(await profileEmoji.allTextContents(),Array(5).fill('[이모지]'));
  assert.equal(await p.locator('main a .occ-fold[data-kind=emoji]').count(),0);
  const bio=p.locator('main ._comp_account_bio__bio p').first();
  assert.equal(await bio.innerText(),'한 줄[이모지]');
  await bio.locator('button').click();
  assert((await bio.innerText()).includes('💔'));
  await p.click('#occ-collapse');
  assert.equal(await bio.innerText(),'한 줄[이모지]');
  await p.click('#occ-mode');
  assert.equal(await bio.innerText(),'한 줄💔');
  assert.equal(await p.locator('main dt').innerText(),'💔주소');
  await p.click('#occ-mode');
  await bio.locator('button').waitFor();
  await bio.evaluate(el=>el.firstChild.data='변경👨‍👩‍👧‍👦');
  await p.waitForFunction(()=>document.querySelector('main ._comp_account_bio__bio p').innerText==='변경[이모지]');
  assert.equal(await profileEmoji.count(),5);
  const checkToolbar=async label=>{
    // Compare idle buttons even when the previous action clicked the profile toggle.
    await p.mouse.move(0,0);
    assert.equal(await p.innerText('#occ-tools #occ-collapse + #occ-profile'),label);
    assert(await p.locator('#occ-profile').evaluate(b=>{
      const a=b.previousElementSibling;
      const left=a.getBoundingClientRect(),right=b.getBoundingClientRect();
      return left.top===right.top && right.left-left.right===2 &&
        ['height','font','backgroundColor','color','borderRadius','padding'].every(k=>
          getComputedStyle(a)[k]===getComputedStyle(b)[k]);
    }));
  };
  for(const width of [1440,360]){
    await p.setViewportSize({width,height:900});
    await checkToolbar('소개 접기');
    const result=await p.evaluate(()=>{
      const box=s=>document.querySelector('main '+s).getBoundingClientRect();
      const name=box('._comp_account_header__nameWrapper');
      const actions=box('._comp_account_header__buttonsDesktop button');
      return [box('li:nth-child(3)').left>=box('dt').left,
        box('dt').right===name.left,box('dd').left===name.left,
        actions.left>=name.right||actions.top>=name.bottom,
        ...[...document.querySelectorAll('main [data-occ-profile]')].map(e=>e.scrollWidth<=e.clientWidth+1)];
    });
    assert(result.every(Boolean),width+' '+JSON.stringify(result));
    const toggle=p.locator('[data-occ-profile=identity] > .occ-fold');
    await toggle.click();
    assert(await toggle.evaluate(button=>{
      const root=button.parentElement, img=root.querySelector('._comp_account_header__avatarWrapper img');
      const rect=img.getBoundingClientRect(),cell=button.getBoundingClientRect();
      const stats=root.querySelector('ul').getBoundingClientRect();
      return rect.width>0 && rect.width<=64 && rect.height===rect.width &&
        rect.left>=cell.left && rect.right<=cell.right && rect.top>=cell.bottom &&
        rect.bottom<=stats.top && getComputedStyle(img).objectFit==='contain';
    }),width+' avatar bounds');
    await toggle.click();
    assert(await p.locator('._comp_account_header__avatarWrapper').isHidden());
    if(process.env.OCC_PREVIEW)await p.screenshot({path:process.env.OCC_PREVIEW+'-profile-'+width+'.png'});
  }
  await p.setViewportSize(original);
  await p.click('#occ-profile');
  await p.waitForSelector('article[data-occ-row="8"]');
  assert(await p.locator('main dt').isHidden());
  await checkToolbar('소개 펼치기');
  await p.click('#occ-profile');
  await p.waitForSelector('article[data-occ-row="10"]');
  await p.locator('main ._comp_account_header__fieldList').evaluate(el=>el.remove());
  await p.waitForSelector('article[data-occ-row="9"]');
  // Familiar followers arrive separately, after the rest of the profile.
  await p.locator('main ._comp_account_header__numberFields').evaluate(stats=>{
    stats.insertAdjacentHTML('afterend',`<div class="_comp_familiar_followers__wrapper _comp_account_header__familiarFollowers">
      <div class="avatar-group"><a><img></a></div><span><a>첫 번째</a>, <a>두 번째</a> 님 외 내가 아는 0 명이 팔로우함</span>
    </div>`);
  });
  const familiar=p.locator('main [data-occ-profile=familiar][data-occ-index="5"]');
  await familiar.waitFor({state:'visible'});
  await p.waitForSelector('article[data-occ-row="10"]');
  for (const width of [1440,360]) {
    await p.setViewportSize({width,height:900});
    assert(await familiar.evaluate(row=>{
      const message=row.querySelector(':scope > span');
      return message.getBoundingClientRect().left===document.querySelector('main ._comp_account_header__nameWrapper').getBoundingClientRect().left &&
        message.clientWidth>160 && message.scrollWidth<=message.clientWidth+1 && row.offsetHeight<130;
    }));
  }
  await p.setViewportSize(original);
  const tabs=p.locator('main [data-occ-profile=tabs] a');
  for(let i=0;i<3;i++){
    const active=await tabs.evaluateAll((links,index)=>{
      links.forEach((link,n)=>{
        link.classList.toggle('active',n===index);
        if(n===index)link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      });
      return links.map(link=>getComputedStyle(link).boxShadow.includes('-2px'));
    },i);
    assert.deepEqual(active,[0,1,2].map(n=>n===i));
  }
  await p.locator('main article[data-occ-row]').evaluate(post=>{
    const list=document.createElement('div');
    list.className='item-list';
    post.before(list);
    list.append(post);
    list.insertAdjacentHTML('beforeend','<article><button class="_feat_account_timeline__pinnedViewAllButton"><svg></svg><span class="_comp_button__label">고정된 게시물 모두 보기</span></button></article>');
    list.append(post.cloneNode(true));
    list.querySelector('._feat_account_timeline__pinnedViewAllButton').onclick=e=>e.currentTarget.parentElement.remove();
  });
  const pin=p.locator('[data-occ-profile=pinned][data-occ-index="11"] button');
  await p.waitForSelector('article[data-occ-row="12"]');
  for(const width of [1440,360]){
    await p.setViewportSize({width,height:900});
    assert(await pin.evaluate(b=>{
      const label=b.querySelector('span');
      return getComputedStyle(label,'::before').content==='"["' &&
        getComputedStyle(label,'::after').content==='"]"' &&
        !b.querySelector('svg').getClientRects().length && b.scrollWidth<=b.clientWidth+1 &&
        b.getBoundingClientRect().left===document.querySelector('main [data-occ-profile=tabs] a').getBoundingClientRect().left;
    }));
  }
  await pin.click();
  await p.waitForSelector('article[data-occ-row="11"]');
  assert.equal(await p.locator('[data-occ-profile=pinned]').count(),0);
  await p.setViewportSize(original);
  console.log('Profile rows, fields, compact actions and bio renumbering passed');
};
