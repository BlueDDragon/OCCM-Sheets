const assert=require('node:assert/strict');
const action=name=>`<button class="_comp_button__iconOnly"><svg></svg><span class="sr-only">${name}</span></button>`;
const header=(list)=>`<header class="_comp_column_header__root ${list?'':'dm-chat-room-header'}"><div class="_comp_column_header__layout">
${list?'':'<div class="_comp_column_header__leftButton">'+action('돌아가기')+'</div>'}
<h1 class="_comp_column_header__title">${list?'DM':'<span class="dm-chat-room-header__identity"><span class="dm-chat-room-header__avatar"><img alt=""></span><span class="dm-chat-room-header__info">대화방</span></span>'}</h1>
<div class="_comp_column_header__rightButtons">${list?'<select class="dm-chat-room-list-header__filter"><option>전체</option></select>':''}${action(list?'새 메시지':'채팅방 설정')}</div></div></header>`;
const room=`<a href="#test" class="dm-chat-room-item"><div class="dm-chat-room-item__avatar"><img alt=""></div><div class="dm-chat-room-item__content"><div class="dm-chat-room-item__top"><span class="dm-chat-room-item__name">대화방</span><span class="dm-chat-room-item__time">어제 12:30</span></div><div class="dm-chat-room-item__bottom"><span class="dm-chat-room-item__preview">최근 메시지 테스트</span></div></div></a>`;
const message=kind=>`<div><div class="dm-message-item dm-message-item--${kind}"><div class="dm-message-item__bubble-wrapper"><div class="dm-message-bubble dm-message-bubble--${kind}">${'abc'.repeat(30)}</div></div><div class="dm-message-item__meta"><time>10:30</time></div></div></div>`;
const fixture=`<div data-column-root class="_comp_column__root dm-page"><div class="dm-shell dm-shell--room-open">
<div class="dm-shell__list"><div class="dm-chat-room-list">${header(true)}<div class="dm-chat-room-list-header__search"><svg></svg><input class="dm-chat-room-list-header__search-input" placeholder="검색"></div>
<div class="dm-chat-room-list__items scrollable">${room.repeat(12)}</div><small class="dm-credit">DM</small></div></div>
<div class="dm-shell__thread"><div class="dm-chat-room-view">${header(false)}<div class="dm-message-list scrollable"><div class="dm-date-separator"><span class="dm-date-separator__text">오늘</span></div>${['own','other','pending','failed'].map(message).join('').repeat(3)}</div>
<div class="dm-message-compose"><div class="dm-message-compose__input-row"><div class="dm-message-compose__field"><div class="dm-message-compose__actions-left"><button class="dm-message-compose__btn" title="이모지"></button><button class="dm-message-compose__btn" title="이미지 첨부"></button></div><textarea rows="1" class="dm-message-compose__input"></textarea></div><button class="dm-message-compose__send" title="보내기"></button></div></div></div></div>
</div></div>`;
async function checkDM(p){
  const original=p.viewportSize();
  const styles=await p.addStyleTag({content:`
    body{margin:0}#mastodon > nav{display:none}
    .dm-shell__list header{position:relative;z-index:10;background:white}
    .dm-page[data-column-root] {height:100dvh;container:dm-page/inline-size;display:flex;flex-direction:column}
    .dm-shell__list,.dm-shell__thread,.dm-chat-room-list,.dm-message-list,.dm-chat-room-view {display:flex;flex-direction:column;flex:auto}
    .dm-shell--room-open .dm-shell__list,.dm-shell:not(.dm-shell--room-open) .dm-shell__thread {display:none}
    @container dm-page (width>=800px){.dm-shell--room-open .dm-shell__list,.dm-shell:not(.dm-shell--room-open) .dm-shell__thread{display:flex}}
    .dm-message-compose{flex:none}.dm-message-item__bubble-wrapper,.dm-message-item__meta,.dm-chat-room-item__bottom{display:flex;flex-direction:column}
    .dm-message-compose__media-preview{display:flex;overflow:auto}
    .dm-message-compose__media-item{position:relative;width:80px;height:80px;overflow:hidden;border-radius:8px;flex:none}
    .dm-message-compose__media-item img{width:100%;height:100%;object-fit:cover}
    .dm-message-compose__media-remove{position:absolute;top:4px;right:4px}
    .dm-shell .sr-only{position:absolute;width:1px;height:1px;overflow:hidden}
    main:has(.dm-page){margin:0 var(--occ-aside) 0 var(--occ-nav);width:auto!important}
  `});
  await p.locator('main').evaluate((main,html)=>main.innerHTML=html,fixture);
  await p.waitForSelector('html[data-occ-dm=both] .dm-chat-room-item');
  await p.waitForSelector('.dm-chat-room-list__items > .occ-fold');
  await p.waitForSelector('.dm-shell [data-occ-heading]');
  assert(await p.locator('.dm-credit').isHidden());
  const avatar=p.locator('.dm-chat-room-list__items > .occ-fold').first();
  const stamp=p.locator('.dm-chat-room-item__time').first();
  const before=await stamp.boundingBox();
  await avatar.click();
  assert.equal((await stamp.boundingBox()).x,before.x);
  const picture=await p.locator('.dm-chat-room-item__avatar').first().boundingBox();
  const control=await avatar.boundingBox();
  assert(picture.y>=control.y+control.height && picture.x>=control.x && picture.x+picture.width<=control.x+control.width);
  await avatar.click();
  for (const width of [1440,360]){
    await p.setViewportSize({width,height:width===360?680:900});
    await p.waitForSelector('html[data-occ-dm='+(width===360?'thread':'both')+']');
    const compose=p.locator('.dm-message-compose');
    await compose.evaluate(el=>{
      el.insertAdjacentHTML('afterbegin',`<div class="dm-message-compose__media-preview">
        <div class="dm-message-compose__media-item">
          <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
          <button type="button" class="dm-message-compose__media-remove" title="이미지 제거"><svg></svg></button>
        </div></div>`);
      el.querySelector('.dm-message-compose__media-remove').onclick=e=>e.currentTarget.closest('.dm-message-compose__media-preview').remove();
    });
    const preview=compose.locator('.dm-message-compose__media-preview');
    const toggle=preview.locator('.occ-fold'),remove=preview.locator('.dm-message-compose__media-remove');
    await toggle.waitFor();
    for(const open of [false,true,false,true]){
      if(await toggle.getAttribute('aria-expanded')!==String(open))await toggle.click();
      assert.equal(await toggle.innerText(),open?'[첨부 미리보기 접기]':'[첨부 미리보기]');
      assert.equal(await preview.locator('img').isVisible(),open);
      const errors=await preview.evaluate(area=>{
        const item=area.querySelector('.dm-message-compose__media-item');
        const del=item.querySelector('.dm-message-compose__media-remove');
        const problems=[];
        if(getComputedStyle(del,'::before').content!=='"[삭제"' || getComputedStyle(del,'::after').content!=='"]"')problems.push('delete label');
        const boxes=[];
        for(const el of item.children){
          const r=el.getBoundingClientRect();
          if(!r.width)continue;
          const name=el.className||el.tagName;
          if(el.scrollWidth>el.clientWidth+1)problems.push(name+' text clipped');
          for(const parent of [item,area]){
            const p=parent.getBoundingClientRect();
            if(r.left<p.left-0.5||r.right>p.right+0.5||r.top<p.top-0.5||r.bottom>p.bottom+0.5)problems.push(name+' outside '+parent.className);
          }
          if(el.matches('button')&&!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))problems.push(name+' blocked');
          if(boxes.some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top))problems.push(name+' overlaps');
          boxes.push(r);
        }
        return problems;
      });
      assert.deepEqual(errors,[],`DM preview ${width}px open=${open}: ${errors.join(', ')}`);
    }
    await remove.click();
    assert.equal(await preview.count(),0);
    assert(await compose.locator('textarea').isVisible());
    const result=await p.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      const errors=[];
      if([...document.querySelectorAll('.dm-message-item')].some(el=>getComputedStyle(el,'::before').content!=='""'))errors.push('message gutter');
      const eq=(label,x,y)=>{if(Math.abs(x-y)>1)errors.push([label,x,y])};
      eq('input bottom',box('.dm-message-compose').bottom,box('#occ-tabs').top);
      eq('body alignment',box('.dm-message-item__bubble-wrapper').left,box('.dm-message-compose__input').left);
      eq('send alignment',box('.dm-message-item__meta').left,box('.dm-message-compose__send').left);
      for(const el of document.querySelectorAll('.dm-message-list,.dm-shell,.dm-chat-room-list__items,.dm-chat-room-view,.dm-message-compose__input-row')){
        eq(el.className,el.scrollWidth,el.clientWidth);
      }
      if(innerWidth>900){
        eq('profile',box('.dm-chat-room-list__items .occ-fold').top,box('.dm-chat-room-item').top);
        eq('new message',box('.dm-shell__list header button').right,box('.dm-shell__thread').left);
        const separator=getComputedStyle(document.querySelector('.dm-shell__list'),'::after');
        const header=getComputedStyle(document.querySelector('.dm-shell__list header'));
        if(separator.width!=='1px'||+separator.zIndex<=+header.zIndex)errors.push('pane separator');
        if(getComputedStyle(document.querySelector(".dm-shell__list select")).borderRightWidth!=="1px")errors.push("filter separator");
        eq('settings',box('.dm-shell__thread ._comp_column_header__rightButtons button').left,box('.dm-message-item__meta').left);
        eq('D',box('#occ-columns span:nth-child(5)').left,box('.dm-shell__thread').left);
        eq('F',box('#occ-columns span:nth-child(7)').left,box('.dm-message-item__bubble-wrapper').left);
      }
      return errors;
    });
    if(process.env.OCC_PREVIEW)await p.screenshot({path:process.env.OCC_PREVIEW+'-dm-'+width+'.png'});
    assert.deepEqual(result,[],width+JSON.stringify(result));
  }
  await p.setViewportSize(original);
  await require('./emoji.cjs').dm(p);
  // DM has a search sidebar, but OCCM renders its post trigger in nav instead.
  await p.evaluate(()=>{
    const main=document.querySelector('main');
    const grid=document.createElement('div');
    grid.className='_comp_columns_area__root';
    grid.style.display='grid';
    const links='<div class="_feat_navigation_panel_footer_links__root">안내</div>';
    grid.innerHTML='<div class="_comp_columns_area__navigationWrapper"><nav class="_feat_navigation_panel__list"><li><button class="_feat_navigation_panel__newPostButton">새 게시물</button></li></nav><div class="_feat_navigation_panel__footer">'+links+'</div></div><div class="_comp_columns_area__birdUiSidebar" style="display:none"><input type="search"><footer class="_comp_columns_area__birdUiSidebarFooter">'+links+'</footer></div>';
    grid.querySelector('button').onclick=()=>grid.dataset.opened='yes';
    main.before(grid);
    grid.lastChild.before(main);
  });
  const post=p.locator('#occ-dm-post');
  await post.waitFor({state:'attached'});
  for(const key of ['nav','side']){
    const control=p.locator('#occ-links [data-key='+key+']');
    if(await control.getAttribute('aria-pressed')==='false') await control.click();
  }
  assert(!await p.isVisible('._feat_navigation_panel__footer > ._feat_navigation_panel_footer_links__root'));
  assert(!await p.isVisible('._comp_columns_area__navigationWrapper ._feat_navigation_panel__newPostButton'));
  assert(await p.isVisible('._comp_columns_area__birdUiSidebar input'));
  assert(await p.isVisible('._comp_columns_area__birdUiSidebarFooter'));
  await post.click();
  assert.equal(await p.getAttribute('._comp_columns_area__root','data-opened'),'yes');
  await p.click('#occ-compose');
  assert(!await post.isVisible());
  await p.click('#occ-links [data-key=nav]');
  await p.evaluate(()=>{
    const grid=document.querySelector('._comp_columns_area__root');
    grid.replaceWith(grid.querySelector('main'));
  });
  await styles.evaluate(e=>e.remove());
}
module.exports={checkDM,fixture};
