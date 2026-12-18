// Run with Node and Playwright installed. Uses a temporary Chrome profile, no account.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
(async()=>{
  const context = await chromium.launchPersistentContext('',{
    channel:'chrome', ignoreDefaultArgs:['--disable-extensions'],
    args:['--enable-unsafe-extension-debugging'],viewport:{width:1440,height:900}
  });
  try {
    const session = await context.browser().newBrowserCDPSession();
    await session.send('Extensions.loadUnpacked',{path:path.resolve(__dirname,'../OCCM-Sheets')});
    await require('./startup.cjs')(context);
    const p = await context.newPage();
    p.setDefaultTimeout(4000);
    const fixture = `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><title>Home</title>
      <style>body{margin:0}</style><body>
      <div id="mastodon"><nav class="_feat_navigation_panel__list">
      <a href="/home">홈</a><a href="/notifications">알림</a>
      <button class="_feat_navigation_panel__newPostButton" onclick="document.querySelector('form').hidden=false">작성</button></nav>
      <form hidden class="_feat_compose_trigger__composeForm"><textarea></textarea><button type="submit">게시</button></form>
      <main><article class="_comp_status__root" data-variant="feed">
      <div class="_comp_status__mainWrapper"><div class="_comp_status__spoiler" aria-controls="post"><button>내용 보기</button></div>
      <div inert id="post" class="_comp_status__contentWrapper"><div class="_comp_status_content__text">테스트 본문</div></div>
      <footer><div class="_comp_status__actions"><button data-status-action="boost" aria-pressed="false">2</button>
      <button data-status-action="favourite" aria-pressed="true">3</button></div></footer></div></article></main></div>
      <script>
        const route=()=>document.querySelector('main').dataset.page=location.pathname;
        window.addEventListener('popstate',route);
        document.querySelector('nav').onclick=e=>{
          const link=e.target.closest('a');
          if(!link)return;
          e.preventDefault();
          history.pushState({},'',link.href);
          route();
        };
      </script></body></html>`;
    await p.route('**/*',route=>route.fulfill({contentType:'text/html',body:fixture.replace('<title>', '<script type="application/json" id="initial-state">'+JSON.stringify({meta:{me:new URL(route.request().url()).searchParams.get('account')}})+'</script><title>')}));
    await p.goto('https://occm.cc/home');
    await p.waitForSelector('#occ-tabs a[aria-current]');
    const repo='https://github.com/BlueDDragon/OCCM-Sheets';
    await context.route('https://github.com/**',route=>route.fulfill({body:'Repository'}));
    const checkRepo=async (selector,label)=>{
      const link=p.locator(selector);
      assert.equal(await link.innerText(),label);
      const opened=p.waitForEvent('popup',{timeout:4000});
      await link.click();
      const tab=await opened;
      try {
        assert.equal(tab.url(),repo);
        assert(await tab.evaluate(()=>window.opener===null));
      } finally { await tab.close(); }
    };
    await checkRepo('#occ-links > a','GitHub');
    await p.click('#occ-prefs');
    assert.equal(await p.innerText('#occ-about span'),'OCCM Sheets v'+require('../OCCM-Sheets/manifest.json').version);
    await checkRepo('#occ-settings footer a','[GitHub]');
    assert(await p.isVisible('#occ-settings'));
    await p.keyboard.press('Escape');
    await context.unroute('https://github.com/**');
    console.log('GitHub links, isolated new tabs and manifest version passed');
    assert.deepEqual(await p.evaluate(()=>{
      const strip=document.querySelector('#occ-columns');
      const tab=document.querySelector('#occ-tabs a[aria-current]');
      return [strip.firstElementChild.offsetWidth,strip.offsetHeight,tab.offsetHeight,getComputedStyle(tab).fontWeight];
    }),[46,24,37,'700']);
    assert.deepEqual(await p.locator('#occ-tabs a').allTextContents(),['홈','로컬','연합','알림','DM','관심글','북마크','검색']);
    await p.waitForSelector('article[data-occ-row="1"]');
    assert.deepEqual(await p.evaluate(()=>{
      const a=getComputedStyle(document.querySelector('#occ-columns .current'));
      const one=getComputedStyle(document.querySelector('article'),'::before');
      return [a.fontSize,a.fontWeight,one.fontWeight,a.backgroundColor===one.backgroundColor];
    }),['11px','700','700',true]);
    for(const [key,expected] of [['plus','14'],['clear','13.33'],['minus','13'],['clear','13.33']]){
      await p.click('#occ-'+key);
      assert.equal(await p.innerText('#occ-tools output'),expected);
    }
    assert.deepEqual(await p.locator('#occ-columns span').first().evaluate(c=>{
      const css=getComputedStyle(c);
      return [css.borderRightWidth,css.borderBottomWidth];
    }),['5px','4px']);
    await p.click('#occ-add');
    assert(await p.isVisible('form textarea'));
    await p.click('#occ-compose');
    await p.fill('form textarea','작업 중');
    await p.keyboard.press('Enter');
    assert.equal(await p.inputValue('form textarea'),'작업 중\n');
    assert.equal(await p.locator('#occ-value').count(),0);
    const color = action=>p.locator('[data-status-action='+action+']').evaluate(e=>getComputedStyle(e).backgroundColor);
    const inactive = await color('boost');
    await p.locator('[data-status-action=boost]').evaluate(e=>e.setAttribute('aria-pressed','true'));
    assert.notEqual(await color('boost'),inactive);
    assert.equal(await color('boost'),await color('favourite'));
    const spoiler = await p.locator('._comp_status__spoiler').boundingBox();
    const content = await p.locator('#post').boundingBox();
    assert(spoiler.y+spoiler.height<=content.y);
    await p.locator('#post').evaluate(e=>{
      e.closest('article').dataset.id='original';
      e.inert=false;
    });
    await p.click('._comp_status_content__text');
    assert.equal(await p.innerText('#occ-address'),'B1');
    assert.equal(await p.inputValue('#occ-draft'),'');
    assert.equal(await p.inputValue('#occ-preview'),'테스트 본문');
    assert(await p.locator('#occ-preview').evaluate(e=>e.readOnly));
    // A virtualized row can be replaced by an unrelated post at the same index.
    const originalPost=await p.locator('article[data-id=original]').evaluate(row=>{
      const replacement=row.cloneNode(true);
      replacement.dataset.id='other';
      replacement.querySelector('#post').removeAttribute('id');
      replacement.querySelector('[data-occ-active]').removeAttribute('data-occ-active');
      replacement.querySelector('._comp_status_content__text').textContent='다른 글';
      row.replaceWith(replacement);
      return row.outerHTML;
    });
    assert.equal(await p.inputValue('#occ-preview'),'테스트 본문');
    assert.equal(await p.locator('[data-occ-active]').count(),0);
    await p.locator('main').evaluate((main,html)=>main.insertAdjacentHTML('beforeend',html),originalPost);
    await p.waitForSelector('article[data-id=original] [data-occ-active]');
    assert.equal(await p.innerText('#occ-address'),'B2');
    await p.locator('article[data-id=other]').evaluate(row=>row.remove());
    await p.locator('#post').evaluate(e=>e.inert=true);
    await p.waitForFunction(()=>!document.querySelector('[data-occ-active]'));
    assert(!await p.isVisible('#occ-preview'));
    await p.click('#occ-mode');
    assert(!await p.isVisible('#occ-tabs'));
    assert.equal(await p.inputValue('form textarea'),'작업 중\n');
    await p.click('#occ-mode');
    await p.fill('form textarea','');
    const chromeNodes=await p.evaluateHandle(()=>[document.querySelector('#occ-bar'),...document.querySelectorAll('#occ-tabs a,#occ-links a')]);
    const tabGeometry=()=>p.locator('#occ-tabs a').evaluateAll(links=>links.map(a=>[a.offsetLeft,a.offsetWidth]));
    const initialTabs=await tabGeometry();
    assert.deepEqual(await p.locator('#occ-tabs button svg').evaluateAll(icons=>icons.map(e=>e.getBoundingClientRect().width)),[16,16]);
    assert.equal(await p.locator('#occ-clear svg').evaluate(e=>e.getBoundingClientRect().width),18);
    assert(initialTabs.every(([,width])=>width>=56));
    const assertSheet=async href=>{
      await p.waitForSelector('main[data-page="'+href+'"]');
      await p.waitForSelector('#occ-tabs a[aria-current][href$="'+href+'"]');
      assert(await chromeNodes.evaluate(nodes=>nodes.every(n=>n.isConnected)));
      assert.deepEqual(await tabGeometry(),initialTabs);
      assert.equal(await p.locator('#occ-tabs [aria-current]').evaluate(a=>getComputedStyle(a).borderRadius),'0px');
    };
    for (const href of ['/public/local','/public','/favourites','/search','/home']) {
      await p.click('#occ-tabs a[href$="'+href+'"]');
      await p.waitForURL('https://occm.cc'+href);
      await assertSheet(href);
    }
    await p.goBack();
    await assertSheet('/search');
    await p.goForward();
    await assertSheet('/home');
    await p.click('#occ-links a[href$="/notifications"]');
    await assertSheet('/notifications');
    await chromeNodes.dispose();
    await require('./mobile-tabs.cjs')(p);
    console.log('Tabs, compose, CW, active reactions and original view passed');
    const go = async url=>{
      await p.goto('https://occm.cc'+url);
      await p.waitForSelector('article[data-occ-row]');
    };
    await go('/pending-mentions');
    await p.locator('main').evaluate(main=>{
      const list=document.createElement('div');
      list.className='scrollable';
      list.innerHTML='<div class="notification__filter-bar" style="padding:15px">안내 문구</div>';
      list.append(main.querySelector('article'));
      list.insertAdjacentHTML('beforeend','<div class="_feat_status__threadEnd">마지막 안내</div>');
      list.insertAdjacentHTML('beforeend','<div class="column__alert" role="status" aria-live="polite" style="position:sticky;height:86px;padding:16px;box-sizing:border-box"></div>');
      main.append(list);
    });
    const notice=p.locator('.notification__filter-bar');
    await p.waitForSelector('._feat_status__threadEnd[data-occ-index="3"]');
    const threadAlert=p.locator('._feat_status__threadEnd + .column__alert');
    const threadGap=()=>threadAlert.evaluate(el=>el.parentElement.getBoundingClientRect().bottom-el.previousElementSibling.getBoundingClientRect().bottom);
    assert.equal(await threadGap(),0,'Empty thread status must not extend the white sheet');
    await threadAlert.evaluate(el=>el.textContent='새 답글이 있습니다.');
    assert(await threadAlert.isVisible());
    assert.equal(await threadGap(),86);
    await threadAlert.evaluate(el=>el.textContent='');
    assert.equal(await threadGap(),0);
    assert.equal(await notice.getAttribute('data-occ-index'),'1');
    assert.equal(await notice.evaluate(n=>getComputedStyle(n,'::after').content),'"안내"');
    assert(await notice.evaluate(n=>{
      const column=document.querySelector('#occ-columns').children[2];
      return parseFloat(getComputedStyle(n).paddingLeft)===column.offsetLeft-
        document.querySelector('#occ-columns').children[0].offsetLeft+4 && n.offsetHeight===25;
    }));
    await notice.evaluate(n=>n.hidden=true);
    await p.waitForSelector('._feat_status__threadEnd[data-occ-index="2"]');
    assert.equal(await p.locator('main article').getAttribute('data-occ-row'),'1');
    await notice.evaluate(n=>n.hidden=false);
    await p.waitForSelector('._feat_status__threadEnd[data-occ-index="3"]');
    for (const route of ['/bookmarks','/favourites']) {
      await go(route);
      await p.evaluate(()=>{
        const row=document.querySelector('article');
        row.insertAdjacentHTML('beforebegin','<header class="_comp_column_header__root"><div class="_comp_column_header__layout"><h1 class="_comp_column_header__title">목록</h1></div></header>');
        const second=row.cloneNode(true);
        second.querySelector('#post').inert=false;
        row.after(second);
      });
      await p.waitForSelector('article[data-occ-row="3"]');
      assert.equal(await p.locator('main [data-occ-heading=title] > #occ-find').count(),1);
      assert.equal(await p.locator('#occ-tools #occ-find').count(),0);
      const fav=route==='/favourites';
      assert.equal(await p.locator('#occ-find input').getAttribute('placeholder'),fav?'관심글에서 검색':'북마크에서 검색');
      assert.equal(await p.innerText('#occ-find button'),'검색');
      await p.fill('#occ-find input','테스트');
      await p.click('#occ-find button');
      assert(await p.locator('#occ-find').evaluate(f=>{
        const cell=s=>f.querySelector(s).getBoundingClientRect();
        const cols=[...document.querySelectorAll('#occ-columns > span')].map(e=>e.getBoundingClientRect());
        return cell('output').right===cell('input').left && cell('input').right===cell('button').left &&
          cols.some(r=>r.left===cell('input').left) && cols.some(r=>r.left===cell('button').left) &&
          cell('button').right===f.parentElement.getBoundingClientRect().right;
      }));
      assert.equal(await p.innerText('#occ-find output'),'1 / 1');
      assert.equal(await p.locator('[data-occ-found]').getAttribute('data-occ-row'),'3');
      await p.fill('#occ-find input','미일치');
      await p.press('#occ-find input','Enter');
      assert.equal(await p.innerText('#occ-find output'),'0건');
    }
    for (const route of ['/explore','/search']) {
      await go(route);
      await p.locator('main').evaluate(main=>{
        main.insertAdjacentHTML('afterbegin',`
          <div class="_comp_column_header__layout"><h1 class="_comp_column_header__title">검색</h1></div>
          <div class="explore__search-header"><form class="search">
          <input class="_comp_search__search"><svg class="_comp_search__searchIcon"></svg>
          <div class="search__popout" style="display:block">추천</div></form></div>
          <div class="_comp_tab_list__root"><button>게시물</button></div>`);
      });
      await p.waitForSelector('[data-occ-heading=search][data-occ-index="2"]');
      assert.equal(await p.locator('main ._comp_tab_list__root').first().getAttribute('data-occ-index'),'3');
      assert(await p.locator('main form.search').evaluate(form=>{
        const input=form.querySelector('input').getBoundingClientRect();
        const menu=form.querySelector('.search__popout').getBoundingClientRect();
        return input.left-form.closest('main').getBoundingClientRect().left===document.querySelector('#occ-columns span:nth-child(3)').getBoundingClientRect().left-document.querySelector('#occ-columns').getBoundingClientRect().left &&
          menu.left===input.left && menu.top>=input.bottom && menu.width===input.width;
      }));
      if(route==='/search') await require('./emoji.cjs').search(p);
      await require('./results.cjs')(p);
    }
    await go('/@example');
    await require('./profile.cjs')(p);
    await require('./followers.cjs')(p,go);
    await require('./reactions.cjs')(p,go);
    await go('/notifications');
    await p.locator('main').evaluate(el=>el.innerHTML='<div class="notification-group notification-group--unread notification-group--favourite"><div class="notification-group__main">테스트</div></div>');
    await p.waitForSelector('[data-occ-type="관심글"]');
    assert.equal(await p.locator('.notification-group').evaluate(e=>getComputedStyle(e).display),'grid');
    await go('/publish');
    await require('./publish.cjs')(p);
    await go('/direct_message/1');
    assert.equal(await p.innerText('#occ-tabs [aria-current]'),'DM');
    await require('./dm.cjs').checkDM(p);
    await p.locator('main').evaluate(el=>el.innerHTML='<div class="dm-message-item dm-message-item--own"><div class="dm-message-item__bubble-wrapper"><div class="dm-message-bubble">메시지<div class="dm-message-bubble__attachments">첨부</div></div></div></div><div class="dm-message-compose"><textarea class="dm-message-compose__input"></textarea></div><div class="dialog-modal"><button>확인</button></div>');
    await p.waitForSelector('.occ-fold');
    assert(!await p.isVisible('.dm-message-bubble__attachments'));
    await p.click('.occ-fold');
    assert(await p.isVisible('.dm-message-bubble__attachments'));
    await p.fill('.dm-message-compose__input','메시지');
    assert.equal(await p.inputValue('#occ-draft'),'');
    assert.equal(await p.locator('.dialog-modal').evaluate(e=>getComputedStyle(e).borderRadius),'8px');
    await p.click('#occ-mode');
    assert.equal(await p.inputValue('.dm-message-compose__input'),'메시지');
    assert(!await p.isVisible('.occ-fold'));
    console.log('Saved search, notifications, DM and dialog passed');
    // Separate page loads model two account sessions and a logged-out visit.
    const accountPage = async id=>{
      await p.goto('https://occm.cc/home?account='+id);
      await p.waitForSelector('#occ-prefs');
    };
    await accountPage(101);
    await p.click('#occ-prefs');
    await p.fill('[name=n0]','현황');
    await p.fill('[name=w0]','215');
    await p.fill('[name=height]','85');
    await p.selectOption('[name=theme]','dark');
    await p.uncheck('[name=cards]');
    await p.uncheck('[name=images]');
    await p.selectOption('[name=toggleKey]','O');
    await p.click('#occ-settings [type=submit]');
    assert(await p.isVisible('#occ-settings [role=alert]'));
    await p.selectOption('[name=toggleKey]','G');
    await p.click('#occ-settings [type=submit]');
    assert.equal(await p.innerText('#occ-tabs [aria-current]'),'현황');
    assert(await p.isVisible('html.occ-dark'));
    assert.equal(await p.locator('#occ-columns span').nth(1).evaluate(e=>e.offsetWidth),215);
    const grip = p.locator('.occ-grip').first();
    const rect = await grip.boundingBox();
    await p.mouse.move(rect.x+4,rect.y+8);
    await p.mouse.down();
    await p.mouse.move(rect.x+34,rect.y+8);
    await p.mouse.up();
    assert.equal(await p.locator('#occ-columns span').nth(1).evaluate(e=>e.offsetWidth),245);
    await p.keyboard.press('Alt+Shift+g');
    assert(!await p.isVisible('#occ-bar'));
    await p.keyboard.press('Alt+Shift+g');
    await p.click('#occ-menu input');
    await p.keyboard.press('Alt+Shift+g');
    assert(await p.isVisible('#occ-bar'));
    await p.keyboard.press('Escape');
    await accountPage(202);
    assert.equal(await p.innerText('#occ-tabs [aria-current]'),'홈');
    assert(!await p.isVisible('html.occ-dark'));
    await p.emulateMedia({colorScheme:'dark'});
    await p.waitForSelector('html.occ-dark');
    await p.emulateMedia({colorScheme:'light'});
    await p.waitForSelector('html:not(.occ-dark)');
    await accountPage(101);
    assert.equal(await p.innerText('#occ-tabs [aria-current]'),'현황');
    assert.equal(await p.locator('#occ-columns span').nth(1).evaluate(e=>e.offsetWidth),245);
    await p.evaluate(()=>{
      document.querySelector('#post').inert=false;
      document.querySelector('#post').insertAdjacentHTML('beforeend','<div class="_comp_card__root">link</div><div class="media-gallery">photo</div>');
      document.querySelector('main').insertAdjacentHTML('beforeend','<div class="dm-message-bubble"><div class="dm-message-bubble__attachments">DM</div></div>');
    });
    await p.waitForSelector('.occ-fold');
    assert(await p.isVisible('.media-gallery'));
    assert(await p.isVisible('._comp_card__root'));
    assert(!await p.isVisible('.dm-message-bubble__attachments'));
    await p.keyboard.press('Alt+Shift+o');
    await p.click('#occ-reset');
    await p.click('#occ-settings [type=submit]');
    assert(!await p.isVisible('.media-gallery'));
    assert(!await p.isVisible('._comp_card__root'));
    assert.equal(await p.innerText('#occ-tabs [aria-current]'),'홈');
    console.log('Preferences, drag, account isolation, theme, hotkeys and media passed');
    await p.evaluate(()=>{
      const host=document.querySelector('main'), row=host.querySelector('article');
      const batch=document.createDocumentFragment();
      for(let i=0;i<150;i++) batch.append(row.cloneNode(true));
      host.append(batch);
    });
    await p.waitForSelector('[data-occ-row="151"]',{state:'attached'});
    await p.waitForFunction(()=>document.querySelectorAll('article .occ-fold').length===302);
    await p.evaluate(()=>{
      const rows=document.querySelectorAll('article');
      for(const row of [...rows].slice(0,-1)) row.remove();
      const unknown=document.createElement('article');
      unknown.dataset.variant='feed';
      unknown.innerText='Unknown layout';
      document.querySelector('main').append(unknown);
    });
    await p.waitForFunction(()=>document.querySelector('article').dataset.occRow==='1');
    assert.equal(await p.locator('[data-occ-row]').count(),1);
    assert.equal(await p.locator('article .occ-fold').count(),2);
    console.log('Dynamic row numbering, media controls and unknown layout fallback passed');
    await accountPage(303);
    await p.evaluate(()=>{
      const style=document.createElement('style');
      style.textContent='html[data-color-scheme=dark],html[data-color-scheme=dark] body {color-scheme:dark;background:#15202b;color:#f7f9f9} html[data-color-scheme=dark] .announcements {background:#1e2732;color:#f7f9f9}';
      document.head.append(style);
      document.querySelector('main').insertAdjacentHTML('afterbegin','<div class="announcements__root"><div class="announcements">공지</div></div><div class="compose-form"><textarea></textarea></div>');
      document.body.insertAdjacentHTML('beforeend','<div class="dialog-modal">대화상자</div><div class="_comp_menu__card">메뉴</div>');
    });
    await p.evaluate(schedule=>document.body.insertAdjacentHTML('beforeend',`
      <div hidden id="modal-fixtures">
        ${schedule}
        <div class="dm-new-chat-modal"><div class="dm-new-chat-modal__content"></div></div>
        <div class="dm-room-settings-modal"><div class="dm-room-settings-modal__content"></div></div>
        <div class="account-switcher__manage-modal"></div>
        <div class="account-switcher__confirm-modal"><button class="account-switcher__confirm-button account-switcher__confirm-button--danger">제거</button></div>
      </div>`),require("./dialogs.cjs").schedule());
    const palette = async (theme,site,os,expected)=>{
      await p.emulateMedia({colorScheme:os});
      await p.evaluate(value=>document.documentElement.dataset.colorScheme=value,site);
      await p.click('#occ-prefs');
      await p.selectOption('#occ-settings [name=theme]',theme);
      await p.click('#occ-settings [type=submit]');
      await p.waitForSelector('body[data-color-scheme='+expected+']');
      const scrollProbe=await p.evaluateHandle(()=>{
        const probe=document.createElement('div');
        probe.className='scrollable';
        probe.style.cssText='position:fixed;left:8px;top:200px;height:160px;width:150px;overflow:scroll;z-index:2147483647';
        probe.innerHTML='<div style="height:1000px"></div>';
        document.body.append(probe);
        return probe;
      });
      await p.mouse.move(154,215);
      const scrollColors=await scrollProbe.evaluate(el=>{
        const colors=[getComputedStyle(el).scrollbarColor,getComputedStyle(el,'::-webkit-scrollbar-thumb').backgroundColor];
        el.remove();
        return colors;
      });
      assert.equal(scrollColors[0],expected==='dark'?'rgb(120, 137, 155) rgb(34, 43, 53)':'rgb(166, 177, 189) rgb(244, 246, 248)');
      assert((expected==='dark'?['rgb(120, 137, 155)','rgb(162, 179, 197)']:['rgb(166, 177, 189)','rgb(123, 140, 158)']).includes(scrollColors[1]));
      await p.click('#occ-prefs');
      await p.focus('#occ-settings select[name=theme]');
      const styles = await p.evaluate(()=>{
        const css=sel=>getComputedStyle(document.querySelector(sel));
        const bg=sel=>css(sel).backgroundColor;
        const surface=bg('#occ-settings');
        return {
          scroll:css('html').scrollbarColor,
          surfaces:['._compose_components_schedule__modal','.account-switcher__manage-modal',
            '.account-switcher__confirm-modal','.dm-new-chat-modal__content','.dm-room-settings-modal__content']
            .every(sel=>bg(sel)===surface && css(sel).borderRadius==='8px'),
          overlay:bg('.dm-new-chat-modal'),save:bg('#occ-settings [type=submit]'),
          confirm:bg('#modal-fixtures ._comp_button__solid'),field:css('#occ-settings [name=theme]').borderTopColor,
          danger:css('.account-switcher__confirm-button--danger').color
        };
      });
      assert(styles.surfaces);
      assert.equal(styles.scroll,expected==='dark'?'rgb(120, 137, 155) rgb(34, 43, 53)':'rgb(166, 177, 189) rgb(244, 246, 248)');
      assert.equal(styles.overlay,'rgba(0, 0, 0, 0.58)');
      assert.equal(styles.save,expected==='dark'?'rgb(168, 199, 250)':'rgb(11, 87, 208)');
      assert.equal(styles.confirm,styles.save);
      assert.equal(styles.field,styles.save);
      assert.equal(styles.danger,expected==='dark'?'rgb(255, 180, 171)':'rgb(179, 38, 30)');
      if(process.env.OCC_PREVIEW) await p.locator('#occ-settings').screenshot({path:process.env.OCC_PREVIEW+'-'+expected+'.png'});
      const colors=await p.evaluate(()=>['html','body','#occ-bar','#occ-tabs','#occ-mode','#occ-settings','#mastodon','.announcements','.announcements__root','.compose-form textarea','.dialog-modal','._comp_menu__card','article[data-occ-row]'].map(sel=>{
        const css=getComputedStyle(document.querySelector(sel));
        return [sel,css.colorScheme,css.backgroundColor,css.color];
      }));
      for(const [sel,scheme,bg,fg] of colors) {
        assert.equal(scheme,expected,sel);
        if(['html','body','#mastodon'].includes(sel))
          assert.equal(bg,expected==='dark'?'rgb(24, 30, 37)':'rgb(249, 249, 249)',sel);
        if(sel.startsWith('.announcements') || sel==='article[data-occ-row]') assert.equal(bg,'rgba(0, 0, 0, 0)');
        else assert.equal(Number(bg.match(/\d+/)[0])<128,expected==='dark',sel+' '+bg);
        assert.equal(Number(fg.match(/\d+/)[0])>128,expected==='dark',sel+' '+fg);
      }
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('html').getAttribute('data-color-scheme'),site);
      const fill=expected==='dark'?'rgb(55, 61, 69)':'rgb(243, 245, 247)';
      const post=p.locator('article[data-occ-row]').first();
      assert.equal(await post.evaluate(e=>getComputedStyle(e,'::before').backgroundColor),'rgba(0, 0, 0, 0)');
      const metrics=await post.evaluate(row=>{
        const css=selector=>getComputedStyle(row.querySelector(selector));
        const body=css('._comp_status__contentWrapper');
        return [body.paddingLeft,body.paddingRight,body.fontSize,css('[data-status-action]').fontSize,
          getComputedStyle(row).borderBottomColor,getComputedStyle(document.querySelector('#occ-columns span')).borderRightColor];
      });
      assert.deepEqual(metrics.slice(0,2),['4px','4px']);
      assert.equal(metrics[2],metrics[3]);
      assert.deepEqual(metrics.slice(4),expected==='dark'
        ? ['rgb(70, 83, 99)','rgb(88, 104, 122)']
        : ['rgb(225, 225, 225)','rgb(196, 199, 197)']);
      assert.equal(await color('favourite'),fill);
      await p.hover('[data-status-action=boost]');
      assert.equal(await color('boost'),fill);
      assert.equal(await post.evaluate(e=>getComputedStyle(e).backgroundColor),fill);
      await p.mouse.move(0,0);
      assert.equal(await color('boost'),'rgba(0, 0, 0, 0)');
      assert.equal(await color('favourite'),fill);
    };
    await palette('occm','dark','light','dark');
    await p.evaluate(()=>document.documentElement.dataset.colorScheme='light');
    await p.waitForSelector('body[data-color-scheme=light]');
    await palette('occm','light','dark','light');
    await palette('light','dark','dark','light');
    await palette('dark','light','light','dark');
    await palette('os','dark','light','light');
    await require('./dialogs.cjs').checkDialogs(p);
    const oldSize=p.viewportSize();
    await p.setViewportSize({width:360,height:640});
    const oldFontSize=await p.evaluate(()=>document.documentElement.style.getPropertyValue('--occ-size'));
    await p.evaluate(()=>document.documentElement.style.setProperty('--occ-size','24px'));
    await p.evaluate(()=>document.querySelector('#occ-prefs').click());
    assert(await p.locator('#occ-settings').evaluate(d=>{
      const box=d.getBoundingClientRect();
      return box.left>=0 && box.right<=innerWidth && box.top>=0 && box.bottom<=innerHeight &&
        [...d.querySelectorAll('.occ-content,footer,.occ-pair,.occ-widths')].every(el=>el.scrollWidth<=el.clientWidth+1);
    }));
    if(process.env.OCC_PREVIEW) await p.locator('#occ-settings').screenshot({path:process.env.OCC_PREVIEW+'-small.png'});
    assert(await p.locator('#occ-about a').evaluate(a=>{
      const r=a.getBoundingClientRect();
      return r.top>=document.querySelector('#occ-cancel').getBoundingClientRect().bottom &&
        a.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }),'GitHub link must remain accessible below the settings actions');
    await p.keyboard.press('Escape');
    await p.evaluate(value=>document.documentElement.style.setProperty('--occ-size',value),oldFontSize);
    await p.setViewportSize(oldSize);
    console.log('Dialog surfaces, focus, action colors and compact settings at 24px passed');
    await p.click('#occ-mode');
    assert.equal(await p.locator('body').getAttribute('data-color-scheme'),null);
    assert.equal(await p.locator('html').getAttribute('data-color-scheme'),'dark');
    console.log('Account, system, fixed themes, live switch and original palette passed');
    await accountPage(501);
    await p.locator('main').evaluate(main=>{
      main.innerHTML=`<div class="_comp_account_header__header"><img class="parallax"></div>
        <div class="account__avatar-wrapper"><a href="/@abc"><div class="account__avatar"><img></div></a></div>
        <article data-variant="feed" class="_comp_status__root">
        <div class="_comp_status__mainWrapper"><div class="_comp_status__contentWrapper">
        <div class="_comp_status_content__text">본문<img class="emojione" alt="별"><img class="emojione" alt="꽃"></div>
        <div class="_comp_status_attachments__galleryWrapper"><div class="media-gallery" style="min-height:20px">
          <a class="media-gallery__item"><img></a><a class="media-gallery__item"><img></a>
          <a class="media-gallery__item"><img></a></div></div>
        <div class="_comp_card__root"><a href="https://example.org/"><img></a></div>
        <div class="attachment-list"><ul><li>file A</li><li>file B</li></ul></div>
        <div class="video-player"><video></video></div><audio></audio>
        </div></div></article>
        <div class="announcements"><a href="/test"><img id="late-image"></a></div>
        <div class="dm-message-compose__media-preview"><img><button>삭제</button></div>
        <div class="late-bg"></div><div class="emoji-picker-dropdown__menu"><img></div>
        <div class="media-modal"><img></div><div contenteditable="true"><img></div>`;
      document.body.insertAdjacentHTML('beforeend','<div role="dialog" id="portal"><img></div>');
    });
    const buttons = p.locator('main .occ-fold');
    await p.waitForSelector('#portal .occ-fold');
    assert.deepEqual(await buttons.allTextContents(),['[배너]','[프로필]','[이모지]','[이모지]','[이미지 3장]','[링크 카드]','[첨부파일 2개]','[동영상]','[오디오]','[이미지]','[첨부 미리보기]']);
    assert.equal(await p.locator('main a .occ-fold,main button .occ-fold').count(),0);
    assert.equal(await p.innerText('.occ-source'),'example.org');
    const dmRemove=p.locator('.dm-message-compose__media-preview button:not(.occ-fold)');
    assert.deepEqual(await dmRemove.evaluate(b=>[getComputedStyle(b,'::before').content,b.innerText,
      getComputedStyle(b,'::after').content]),['"["','삭제','"]"']);
    await dmRemove.evaluate(b=>{
      b.title='첨부파일 제거';
      b.innerHTML='<svg></svg>';
      b.onclick=()=>b.dataset.clicked='yes';
    });
    assert.equal(await dmRemove.evaluate(b=>getComputedStyle(b,'::before').content),'"[삭제"');
    await dmRemove.click();
    assert.equal(await dmRemove.getAttribute('data-clicked'),'yes');
    assert(!await p.isVisible('.dm-message-compose__media-preview img'));
    await p.locator('[data-kind=images]').first().press('Space');
    assert(await p.isVisible('.media-gallery'));
    assert(!await p.isVisible('._comp_card__root'));
    await p.locator('._comp_status__contentWrapper').evaluate(el=>el.inert=true);
    await p.waitForSelector('.media-gallery',{state:'hidden'});
    await p.locator('._comp_status__contentWrapper').evaluate(el=>el.inert=false);
    assert(!await p.isVisible('.media-gallery'));
    await p.locator('.late-bg').evaluate(el=>el.style.backgroundImage='url("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==")');
    await p.waitForSelector('.late-bg.occ-folded',{state:'attached'});
    await p.click('.announcements .occ-fold');
    assert.equal(await p.locator('#late-image').getAttribute('data-occ-kind'),'images');
    await p.click('#occ-collapse');
    assert.equal(await p.locator('.occ-fold[aria-expanded=true]').count(),0);
    await p.click('#occ-mode');
    assert(!await p.isVisible('.occ-source'));
    assert(await p.isVisible('.media-gallery'));
    await p.click('#occ-mode');
    await p.locator('main').evaluate(main=>{
      const tile='<article><div class="media-gallery__item"><canvas></canvas><a class="media-gallery__item-thumbnail" href="/@user/123"><img></a></div></article>';
      main.innerHTML='<div class="account-gallery__container">'+tile+tile+tile.replace('123','456')+'</div>';
    });
    const grid=p.locator('.account-gallery__container');
    await grid.locator('.occ-fold').first().waitFor();
    assert.deepEqual(await grid.locator('.occ-fold').allTextContents(),['[이미지 2장]','[이미지]']);
    assert.equal(await grid.locator('canvas:visible').count(),0);
    await grid.locator('.occ-fold').first().click();
    assert.equal(await grid.locator('canvas:visible').count(),2);
    await p.click('#occ-collapse');
    assert.equal(await grid.locator('canvas:visible').count(),0);
    console.log('Media labels, grouping, controls, CW, late backgrounds, portals and restore passed');
    await require('./thread-author.cjs')(p);
    await p.locator('main').evaluate(main=>{
      const badge='<div class="_comp_status_prepend__badge" style="position:absolute;width:20px"><span>비공개 답글</span></div>';
      main.innerHTML=[badge,'<div class="_comp_status_prepend__root">'+badge.replace('답글','메시지')+'<a>답글 대상</a></div>'].map(label=>
        '<article class="_comp_status__root" data-variant="thread">'+label+
        '<header class="_comp_status_header__root"><a class="_comp_status_header__avatar" href="#"><img></a>'+
        '<div class="_comp_status_header__name"><a class="_comp_status_header__nameLink" href="#">긴 이름 테스트<img class="emojione">글자<img class="emojione"></a>'+
        '<a class="_comp_status_header__date"><time>12월 15일 오후 11시 45분</time></a></div></header>'+
        '<div class="_comp_status__mainWrapper"><div class="_comp_status__contentWrapper">본문</div></div></article>').join('');
    });
    const rows=p.locator('main article[data-occ-row]');
    await rows.first().locator('.occ-name-tools').waitFor();
    for (const width of [1440,901]) {
      await p.setViewportSize({width,height:900});
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      for(const row of await rows.all()) {
        const check=()=>row.evaluate(a=>{
          const box=s=>a.querySelector(s).getBoundingClientRect();
          const label=box('._comp_status_prepend__badge'),body=box('._comp_status__contentWrapper');
          const name=box('._comp_status_header__nameLink'),time=box('time'),tools=box('.occ-name-tools');
          const avatar=box('._comp_status_header__avatar'),profile=box('.occ-fold[data-kind=avatars]');
          return {badge:label.left>=name.right && label.bottom<=body.top && label.width>55,
            date:time.right<=box('._comp_status_header__date').right+1,
            tools:tools.top>=Math.max(profile.bottom,avatar.bottom) && tools.right<=name.right+1};
        });
        for(const expanded of [false,true]) {
          if(expanded) await row.locator('.occ-fold[data-kind=avatars]').click();
          assert.deepEqual(await check(),{badge:true,date:true,tools:true});
        }
      }
      await p.click('#occ-collapse');
    }
    await rows.first().evaluate(a=>{
      const body=a.querySelector('._comp_status__contentWrapper');
      body.insertAdjacentHTML('beforeend',`
        <div class="_comp_status__spoiler"><div class="_comp_callout_redesign__content">
        <div class="_comp_callout_redesign__textWrapper"><div>경고 테스트</div></div></div>
        <button onclick="this.textContent='숨기기'"><span class="_comp_button__label">게시물 보기</span></button></div>
        <div class="_comp_status__hashtags"><button style="background:red;border-radius:40px"><span>#테스트</span></button><button>더보기</button></div>
        <button class="_comp_status_content__readMore"><span>전체 게시물 보기</span><svg></svg></button>
        <div class="_comp_status_content__text"><a class="mention" href="#test">@test</a></div>
        <button title="숨기기"><svg></svg><span class="sr-only">숨기기</span></button>
        <div class="media-gallery"><img></div>`);
    });
    const post=rows.first();
    await post.locator('[data-occ-body-button=link]').waitFor();
    await post.locator('.occ-fold[data-kind=images]').waitFor();
    const styles=await post.evaluate(a=>{
      const style=sel=>{
        const el=a.querySelector(sel),s=getComputedStyle(el);
        return [getComputedStyle(el,'::before').content,getComputedStyle(el,'::after').content,s.color,s.fontWeight,s.borderRadius,s.backgroundColor];
      };
      return ['._comp_status__hashtags button','.mention','._comp_status_content__readMore','._comp_status__spoiler button',
        '.occ-fold[data-kind=images]','._comp_status_prepend__badge','._comp_callout_redesign__textWrapper','[data-occ-icon-text]'].map(style);
    });
    for(const i of [0,1,2,3,4]){
      assert.deepEqual(styles[i].slice(2),[styles[4][2],'400','0px','rgba(0, 0, 0, 0)']);
      assert.deepEqual(styles[i].slice(0,2),[2,3].includes(i)?['"["','"]"']:['none','none']);
    }
    assert.deepEqual(styles[5].slice(0,2),['"["','"]"']);
    assert.equal(styles[6][0],'"[CW]"');
    assert.notEqual(styles[6][2],styles[4][2]);
    assert.equal(styles[7][0],'"[숨기기"');
    await post.locator('._comp_status__spoiler button').click();
    assert.equal(await post.locator('._comp_status__spoiler button').innerText(),'숨기기');
    await p.click('#occ-mode');
    assert.equal(await post.locator('._comp_status_content__readMore').evaluate(b=>getComputedStyle(b,'::before').content),'none');
    await p.click('#occ-mode');
    console.log('Body actions, hashtag links, warnings, badges, native clicks and original mode passed');
    for(const row of await rows.all()) {
      assert.equal(await row.evaluate(a=>{
        const body=a.querySelector('._comp_status__contentWrapper');
        const badge=a.querySelector('._comp_status_prepend__badge');
        return badge.getBoundingClientRect().left-body.getBoundingClientRect().left-
          parseFloat(getComputedStyle(body).paddingLeft);
      }),0,'Thread badge must line up with the start of the post text');
      assert.equal(await row.locator('._comp_status__contentWrapper').evaluate(el=>getComputedStyle(el,'::before').content),'"↳ 답글"');
    }
    await rows.last().evaluate(a=>{
      a.querySelector('._comp_status__contentWrapper').insertAdjacentHTML('beforeend',
        '<div class="_comp_status_attachments__cardMedia" style="border:1px solid"><a class="status-card" href="https://example.org/">test</a></div>');
      a.querySelector('._comp_status__mainWrapper').insertAdjacentHTML('beforeend',
        '<footer><div class="_comp_status_meta__meta" >정보</div></footer>');
    });
    const frame=rows.last().locator('._comp_status_attachments__cardMedia');
    const cardToggle=frame.locator('.occ-fold');
    await cardToggle.waitFor();
    for(const [step,width] of ['0px','1px','0px'].entries()) {
      assert.equal(await frame.evaluate(e=>getComputedStyle(e).borderTopWidth),width);
      if(step<2) await cardToggle.click();
    }
    assert(await rows.last().evaluate(a=>getComputedStyle(a.querySelector('._comp_status_meta__meta')).borderTop===getComputedStyle(a).borderBottom));
    await post.evaluate(a=>{
      a.querySelector('._comp_status_header__nameLink').textContent='닉🌸';
      a.querySelector('._comp_status__mainWrapper').innerHTML=`
        <div class="_comp_status__spoiler" style="display:flex">
          <div class="_comp_callout_redesign__content" style="margin-left:-24px"><div class="_comp_callout_redesign__textWrapper"><div>테스트</div></div></div>
          <div class="_comp_callout_redesign__actions"><button style="display:flex"><span style="padding:0 4px" class="_comp_button__label">게시물 보기</span></button></div>
        </div>
        <div class="_comp_status__contentWrapper"><div class="_comp_status_content__root" style="padding:0 2px">
        <div class="_comp_status_content__text"><p>한글👍🏽👨‍👩‍👧‍👦🇰🇷1️⃣❤️ 123 → 나</p></div></div></div>`;
      a.querySelector('._comp_status_header__nameLink').after(' → 나');
    });
    const line=post.locator('._comp_status_content__text p');
    const emojiButtons=line.locator('.occ-fold');
    await emojiButtons.first().waitFor();
    assert.deepEqual(await emojiButtons.allTextContents(),Array(5).fill('[이모지]'));
    assert.equal(await post.locator('.occ-name-tools .occ-fold').count(),1);
    assert.equal(await line.innerText(),'한글'+'[이모지]'.repeat(5)+' 123 → 나');
    await emojiButtons.first().click();
    assert((await line.innerText()).includes('👍🏽'));
    await p.click('#occ-collapse');
    assert(!(await line.innerText()).includes('👍🏽'));
    assert.deepEqual(await post.evaluate(a=>{
      const el=q=>a.querySelector(q),box=q=>el(q).getBoundingClientRect();
      const x=box('._comp_status_content__text').x;
      return [getComputedStyle(el('._comp_status__mainWrapper'),'::before').gridRowStart,
        getComputedStyle(el('._comp_status__spoiler')).gridRowStart,
        box('._comp_callout_redesign__textWrapper').x-x,box('._comp_status__spoiler button').x-x,
        getComputedStyle(el('._comp_button__label')).paddingLeft,
        box('._comp_status__spoiler').bottom<=box('._comp_status__contentWrapper').top];
    }),['3','4',0,0,'0px',true]);
    await p.click('#occ-mode');
    assert.equal(await line.textContent(),'한글👍🏽👨‍👩‍👧‍👦🇰🇷1️⃣❤️ 123 → 나');
    assert.equal(await post.locator('._comp_status_header__nameLink').textContent(),'닉🌸');
    await p.click('#occ-mode');
    await emojiButtons.first().waitFor();
    await line.evaluate(p=>p.firstChild.data='수정😀');
    await p.waitForFunction(()=>document.querySelector('._comp_status_content__text p')?.innerText==='수정[이모지]');
    await line.evaluate(p=>p.textContent='일반 본문');
    assert.equal(await line.innerText(),'일반 본문');
    await line.evaluate(p=>p.insertAdjacentHTML('beforeend','<span class="emojione emoji-loading"></span>'));
    await emojiButtons.first().waitFor();
    assert.equal(await line.innerText(),'일반 본문[이모지]');
    await line.evaluate(p=>p.querySelector('.emoji-loading').outerHTML='<img class="emojione custom-emoji" alt="별">');
    await p.waitForFunction(()=>document.querySelector('._comp_status_content__text p img')?.hasAttribute('data-occ-closed'));
    assert.deepEqual(await emojiButtons.allTextContents(),['[이모지]']);
    console.log('Unicode emoji, nickname, mode restore, dynamic edits, CW order and bracket spacing passed');
    console.log('Thread badges, dates, reply label, card frame and metadata divider passed');
    await p.evaluate(()=>{
      document.querySelector('#mastodon').insertAdjacentHTML('beforeend',
        '<aside class="_comp_columns_area__birdUiSidebar"><div class="_compose_components_bird_ui_composer__sidebar">'+
        '<form onsubmit="event.preventDefault();this.dataset.submitted=Number(this.dataset.submitted||0)+1">'+
        '<div class="_feat_compose__toolbar"><div class="_feat_compose__flexGrowWrap"><button type="button"><span class="_comp_button__label">팔로워 (+ 멘션한 사람)</span><svg style="width:100%;height:auto"></svg></button></div>'+
        '<button type="button"><span class="sr-only">예약하기</span></button><button type="button"><span class="sr-only">설정</span></button></div>'+
        '<div class="_feat_compose__textareaWrapper"><div class="_comp_autosuggest__mirror" style="position:absolute;width:100%;padding:8px;margin:0 -8px"></div>'+
        '<textarea class="_feat_compose__textarea">기존 초안</textarea></div><button type="submit">게시</button></form></div></aside>');
    });
    const quick=p.locator('#occ-draft'),native=p.locator('._feat_compose__textarea');
    await quick.waitFor();
    assert.equal(await quick.inputValue(),'기존 초안');
    const count=p.locator('#occ-count');
    assert.equal(await p.innerText('#occ-compose'),'[보조 패널]');
    const publish=p.locator('#occ-publish');
    assert.equal(await publish.innerText(),'[게시]');
    assert(await publish.evaluate(e=>e.nextElementSibling.id==='occ-compose'));
    assert(await publish.isEnabled());
    assert.equal(await count.innerText(),'5 / 2,000');
    assert(await quick.evaluate(e=>document.activeElement!==e));
    await quick.fill('');
    assert.equal(await count.innerText(),'0 / 2,000');
    await quick.fill('첫 줄');
    assert.equal(await count.innerText(),'3 / 2,000');
    assert(await quick.evaluate(e=>getComputedStyle(e).outlineStyle==='none'));
    await p.hover('#occ-compose');
    assert(await p.locator('#occ-compose').evaluate(e=>{
      const css=getComputedStyle(e);
      return css.backgroundColor==='rgba(0, 0, 0, 0)' && css.color===getComputedStyle(document.body).color;
    }));
    await quick.press('Enter');
    await p.keyboard.insertText('두 번째 줄');
    assert(await p.locator('#occ-formula').evaluate(e=>{
      const rule=getComputedStyle(e,'::before');
      return e.offsetHeight>29 && parseFloat(rule.height)===e.offsetHeight && rule.borderLeftWidth==='1px';
    }));
    await rows.first().locator('._comp_status__contentWrapper').click();
    assert.equal(await quick.inputValue(),'첫 줄\n두 번째 줄');
    assert.equal(await native.inputValue(),await quick.inputValue());
    await p.click('#occ-compose');
    assert(await native.isVisible());
    assert(await native.evaluate(e=>document.activeElement!==e));
    assert.deepEqual(await p.locator('aside [data-occ-tool]').evaluateAll(es=>es.map(e=>e.dataset.occTool)),['예약','설정']);
    const visibilityLabel=p.locator('aside ._feat_compose__flexGrowWrap ._comp_button__label');
    assert(await visibilityLabel.isVisible());
    assert.deepEqual(await visibilityLabel.evaluate(e=>[
      getComputedStyle(e,'::before').content,e.textContent,getComputedStyle(e,'::after').content,
      getComputedStyle(e.parentElement.querySelector('svg')).display
    ]),['"["','팔로워 (+ 멘션한 사람)','"]"','none']);
    assert(await p.locator('aside').evaluate(e=>e.scrollWidth<=e.clientWidth));
    await native.fill('패널에서 수정');
    assert.equal(await count.innerText(),'7 / 2,000');
    await native.evaluate(e=>e.form.insertAdjacentHTML('beforeend','<span class="_feat_compose__counter">1234/2000</span>'));
    await p.waitForFunction(()=>document.querySelector('#occ-count').textContent==='1,234 / 2,000');
    await p.setViewportSize({width:390,height:840});
    assert(await p.locator('#occ-formula').evaluate(e=>e.scrollWidth<=e.clientWidth));
    await p.setViewportSize({width:901,height:900});
    assert.equal(await quick.inputValue(),'패널에서 수정');
    await quick.press('Escape');
    assert.equal(await p.locator('form[data-submitted]').count(),0);
    await p.click('#occ-mode');
    assert.equal(await native.inputValue(),'패널에서 수정');
    await p.click('#occ-mode');
    assert.equal(await quick.inputValue(),'패널에서 수정');
    const submit=p.locator('aside button[type=submit]');
    await submit.evaluate(b=>b.disabled=true);
    await p.waitForSelector('#occ-publish:disabled');
    await submit.evaluate(b=>{b.disabled=false;b.textContent='수정'});
    assert(await publish.isDisabled());
    await submit.evaluate(b=>b.textContent='보내기');
    assert(await publish.isDisabled());
    await native.evaluate(e=>{
      e.form.style.backgroundImage='linear-gradient(red, blue)';
      e.form.insertAdjacentHTML('afterbegin','<header class="_feat_compose__header"><h2>새 개인 답글</h2><button type="button"><svg></svg></button></header>');
      e.form.querySelector('._feat_compose__toolbar').insertAdjacentHTML('afterbegin','<div class="notice">멘션한 모든 사람에게 보입니다. 암호화되지 않습니다.</div>');
      e.parentElement.insertAdjacentHTML('afterbegin',
        '<figure class="_feat_compose__reply"><figcaption class="_feat_compose__replyAccount"><a>@'+
        'account'.repeat(16)+'</a></figcaption><a class="_feat_compose__replyText"><blockquote><p>'+
        'longmention'.repeat(14)+'</p></blockquote></a></figure>');
    });
    await p.waitForSelector('#occ-publish:enabled');
    assert.equal(await publish.innerText(),'[보내기]');
    assert(await native.evaluate(e=>{
      const f=e.form, reply=f.querySelector('figure');
      return getComputedStyle(f).backgroundImage==='none' && getComputedStyle(reply,'::before').content==='none' &&
        getComputedStyle(f.querySelector('header button'),'::before').content==='"[닫기]"' &&
        [...f.querySelectorAll('header,.notice,figure,figcaption,blockquote')].every(n=>
          n.scrollWidth<=n.clientWidth+1 && getComputedStyle(n).fontSize===getComputedStyle(e).fontSize);
    }));
    await submit.evaluate(b=>b.textContent='게시');
    assert.equal(await publish.innerText(),'[보내기]');
    await submit.evaluate(b=>{b.textContent='보내기';b.form.setAttribute('aria-busy','true')});
    await p.waitForSelector('#occ-publish:disabled');
    await submit.evaluate(b=>b.form.removeAttribute('aria-busy'));
    await quick.fill('@test 답글');
    await publish.evaluate(b=>{b.click();b.click()});
    assert.equal(await native.inputValue(),'@test 답글');
    assert.equal(await native.evaluate(e=>e.form.dataset.submitted),'1');
    await native.evaluate(e=>{
      e.form.style.backgroundImage='';
      delete e.form.dataset.submitted;
      e.form.querySelectorAll('header,.notice,figure').forEach(n=>n.remove());
    });
    assert.equal(await publish.innerText(),'[게시]');
    console.log('Sidebar reply layout, native send, busy state and return to post passed');
    await submit.evaluate(b=>b.textContent='게시');
    await p.waitForSelector('#occ-publish:enabled');
    await p.click('#occ-links [data-key=side]');
    assert(!await native.isVisible());
    await quick.fill('모의 게시 테스트');
    await publish.evaluate(b=>{b.click();b.click()});
    assert.equal(await native.evaluate(e=>e.form.dataset.submitted),'1');
    assert.equal(await p.locator('form[data-submitted]').count(),1);
    assert.equal(await native.inputValue(),'모의 게시 테스트');
    await p.click('#occ-compose');
    assert(await native.isVisible());
    await p.click('#occ-compose');
    assert(!await native.isVisible());
    assert.equal(await p.getAttribute('#occ-compose','aria-expanded'),'false');
    await p.click('#occ-compose');
    assert(await native.isVisible());
    assert.equal(await native.inputValue(),'모의 게시 테스트');
    await p.evaluate(()=>{
      document.querySelector('#mastodon').insertAdjacentHTML('afterbegin',
        '<div class="_comp_columns_area__navigationWrapper"><nav class="_feat_navigation_panel__root"><div class="_feat_navigation_panel_header__logoLockupWrapper"><button onclick="this.dataset.native=1"><span>메뉴 접기</span></button></div><ul class="_feat_navigation_panel__list"><li><a class="_feat_navigation_panel_navigation_link__link"><span class="_feat_navigation_panel_navigation_link__label">홈</span></a></li></ul></nav></div>');
    });
    await p.setViewportSize({width:1512,height:900});
    if(!await p.locator('html.occ-nav').count()) await p.click('#occ-menu-toggle');
    await p.click('#occ-plus');
    const panelFonts=await p.evaluate(()=>['._feat_navigation_panel_navigation_link__label','._feat_compose__textarea','[data-occ-tool]','._comp_status__contentWrapper'].map(k=>getComputedStyle(document.querySelector(k)).fontSize));
    assert.equal(new Set(panelFonts).size,1);
    for(const width of [1512,1280,1100,901]){
      await p.setViewportSize({width,height:900});
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const bodyWidth=await p.locator('#occ-columns > span').nth(2).evaluate(e=>e.offsetWidth);
      assert(bodyWidth>=(width>=1280?300:155),String([width,bodyWidth]));
    }
    await p.waitForSelector('button[data-occ-collapse]');
    await p.click('._feat_navigation_panel_header__logoLockupWrapper button span');
    assert.equal(await p.locator('html.occ-nav,[data-native]').count(),0);
    await p.click('#occ-minus');
    await p.click('#occ-compose');
    await native.evaluate(e=>e.closest('aside').remove());
    console.log('Paired drawer widths, native collapse, sidebar toggle and font sizes passed');
    await quick.waitFor({state:'hidden'});
    assert.equal(await quick.inputValue(),'');
    assert(await publish.isHidden());
    console.log('Draft sync, native submit, disabled state, double click, panel isolation and editor removal passed');
    await p.setViewportSize({width:1440,height:900});
    await p.locator('main').evaluate(main=>main.insertAdjacentHTML('afterbegin',
      '<header class="_comp_column_header__root"><div class="_comp_column_header__layout">'+
      '<h1 class="_comp_column_header__title">알림</h1><div class="_comp_column_header__rightButtons"><button>설정</button></div></div>'+
      '<div class="_comp_column_header__extraStickyContent"><div class="notification__filter-bar">'+
      '<button class="active">모두</button><button>멘션</button><button onclick="this.className=&quot;active&quot;">읽지 않음</button></div></div></header>'));
    const filter=p.locator('.notification__filter-bar');
    await p.waitForSelector('article[data-occ-row="3"]');
    await p.locator('._comp_column_header__rightButtons').evaluate(e=>{
      e.insertAdjacentHTML('afterbegin','<span class="_home_timeline_components_announcements__buttonWrapper"><button><svg></svg></button></span>');
    });
    const titleXs=()=>p.locator('._comp_column_header__rightButtons > :is(button,span)').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().x));
    await p.waitForSelector('._comp_column_header__rightButtons [data-occ-label="공지사항"]');
    // Wait for the column ResizeObserver after returning from the 901px viewport.
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const xs=await titleXs();
    await p.locator('._comp_column_header__rightButtons').evaluate(e=>e.insertAdjacentHTML('beforeend','<div class="_comp_menu__card" style="position:absolute"><input checked type="checkbox" class="_comp_form_fields_toggle__input"><span class="_comp_form_fields_toggle__toggle"></span></div>'));
    assert.deepEqual(await titleXs(),xs);
    await p.locator('._comp_menu__card').first().evaluate(e=>e.remove());
    await p.evaluate(()=>document.body.style.margin='0');
    await p.locator('._comp_column_header__root').evaluate(e=>e.insertAdjacentHTML('afterend','<div class="announcements__root"><div class="announcements"><div class="announcements__slides"><div class="announcements__slide active"><div class="announcements__content"><p>공지 💔</p></div></div><div class="announcements__slide">이전</div></div></div></div>'));
    await p.waitForSelector('article[data-occ-row="4"]');
    assert.equal(await p.getAttribute('.announcements__root','data-occ-index'),'3');
    assert.equal(await p.locator('.announcements__slide:visible').count(),1);
    assert.equal((await p.locator('.announcements__slides').boundingBox()).width,(await p.locator('#occ-columns > span').nth(2).boundingBox()).width);
    await p.locator('.announcements__slide.active').evaluate(slide=>{
      slide.insertAdjacentHTML('beforeend',`<div class="reactions-bar">
        <button class="reactions-bar__item" style="transform:scale(.5)" aria-pressed="false">
          <span class="reactions-bar__item__emoji">😭</span><span class="reactions-bar__item__count"><span class="animated-number"><span>7</span></span></span>
        </button>
        <button class="_comp_button__iconOnly" aria-expanded="false"><svg></svg><span class="sr-only" style="position:absolute;clip-path:inset(50%);width:1px;overflow:hidden">에모지 추가</span></button>
      </div>`);
      const [item,add]=slide.querySelectorAll('.reactions-bar button');
      item.onclick=()=>{item.setAttribute('aria-pressed','true');item.querySelector('.animated-number span').textContent='8'};
      add.onclick=()=>add.setAttribute('aria-expanded','true');
    });
    await require('./emoji.cjs').folded(p.locator('.announcements__content'));
    const bar=p.locator('.announcements .reactions-bar');
    assert.equal(await bar.locator('.occ-fold').count(),0);
    const item=bar.locator('.reactions-bar__item'),add=bar.locator('._comp_button__iconOnly');
    assert.deepEqual(await item.evaluate(b=>[getComputedStyle(b,'::before').content,getComputedStyle(b,'::after').content,
      getComputedStyle(b).transform,getComputedStyle(b).borderRadius,getComputedStyle(b).backgroundColor]),
      ['"[이모지"','"]"','none','0px','rgba(0, 0, 0, 0)']);
    assert.equal(await add.evaluate(b=>getComputedStyle(b,'::before').content),'"[이모지 추가]"');
    assert(await add.locator('svg').isHidden());
    for(const width of [360,1440]){
      await p.setViewportSize({width,height:900});
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      assert(await bar.evaluate(el=>{
        const [reaction,add]=[...el.children].map(e=>e.getBoundingClientRect());
        return el.scrollWidth<=el.clientWidth+1 && reaction.width>0 && add.width>0 &&
          (reaction.right<=add.left || reaction.bottom<=add.top);
      }),width+' announcement controls');
      if(process.env.OCC_PREVIEW) await bar.screenshot({path:process.env.OCC_PREVIEW+'-reactions-'+width+'.png'});
    }
    await item.hover();
    assert.equal(await item.getAttribute('title'),'😭');
    await item.click();
    assert.equal(await item.getAttribute('aria-pressed'),'true');
    assert.equal(await item.locator('.animated-number').innerText(),'8');
    await add.click();
    assert.equal(await add.getAttribute('aria-expanded'),'true');
    await item.locator('.reactions-bar__item__emoji').evaluate(e=>e.innerHTML='<img class="emojione" alt=":custom:">');
    await item.hover();
    assert.equal(await item.getAttribute('title'),':custom:');
    assert.equal(await bar.locator('.occ-fold').count(),0);
    await p.mouse.move(0,0);
    await p.click('#occ-mode');
    assert.equal(await item.evaluate(b=>getComputedStyle(b,'::before').content),'none');
    assert.equal(await item.getAttribute('title'),null);
    await p.click('#occ-mode');
    await p.locator('.announcements__root').evaluate(e=>e.remove());
    await p.waitForSelector('article[data-occ-row="3"]');
    console.log('Stable header positions and announcement numbering passed');
    assert.deepEqual(await p.locator('[data-occ-heading]').evaluateAll(els=>els.map(e=>e.dataset.occIndex)),['1','2']);
    await filter.getByText('읽지 않음').click();
    assert.notEqual(await filter.getByText('읽지 않음').evaluate(e=>getComputedStyle(e).boxShadow),'none');
    for(const width of [1440,901,390]){
      await p.setViewportSize({width,height:850});
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const boxes=await filter.evaluate(e=>[...e.children].map(c=>c.getBoundingClientRect().width));
      assert(boxes.every(n=>n>=70));
      if(width>900) assert.equal(boxes[0],(await p.locator('._comp_column_header__title').boundingBox()).width);
    }
    await filter.evaluate(e=>e.remove());
    await p.waitForSelector('article[data-occ-row="2"]');
    await p.locator('._comp_column_header__root').evaluate(e=>e.remove());
    await p.waitForSelector('article[data-occ-row="1"]');
    console.log('Sheet headings, dynamic filter numbering and narrow layouts passed');
    await p.setViewportSize({width:1512,height:900});
    await p.locator('main').evaluate(main=>{
      document.body.style.margin='0';
      const layout=document.createElement('div');
      layout.className='_comp_columns_area__root';
      layout.style.display='grid';
      main.before(layout);
      layout.append(main);
      main.style.gridColumn='3';
      main.className='_comp_columns_area__main';
      main.style.borderInline='1px solid black';
      main.innerHTML=`
        <div class="_comp_column_header__layout"><h1 class="_comp_column_header__title">알림</h1></div>
        <div class="notification__filter-bar"><button>모두</button><button>멘션</button></div>
        <div class="_feat_notifications_v2__unreadBar"><span>읽지 않음 0개</span></div>
        <div class="notification-group notification-group--favourite" role="button">
          <div class="notification-group__main" style="container-type:inline-size;overflow:hidden">
            <div class="notification-group__main__header">
              <div class="notification-group__main__header__wrapper"><div class="avatar-group"><img></div>
                <div class="notification-group__actions"><button class="_comp_button__base _comp_button__solid" style="background:blue;padding:8px;height:32px">
                  <span class="_comp_button__label"><div class="loading-indicator" role="progressbar" aria-busy="true" aria-label="불러오는 중..."><svg width="50" height="50"></svg></div></span></button></div>
              </div>
              <h2 class="notification-group__main__header__label"><span>테스트</span><time>오후 4시</time></h2>
            </div>
            <div class="_comp_card__root"><div class="_comp_status_quote__body">본문</div></div>
          </div>
        </div>
        <div class="notification-ungrouped" role="button" style="padding-top:16px">
          <article class="_comp_status__root" data-variant="feed">
            <header class="_comp_status_header__root"><a href="#" class="_comp_status_header__avatar"><img></a>
            <a class="_comp_status_header__nameLink">작성자</a><a class="_comp_status_header__date">시간</a></header>
            <div class="_comp_status__mainWrapper"><div class="_comp_status__contentWrapper">멘션</div></div>
          </article>
        </div>`;
    });
    await p.waitForSelector('article[data-occ-row="5"]');
    assert.equal(await p.locator('[data-occ-heading=unread]').getAttribute('data-occ-index'),'3');
    const unreadBar=p.locator('[data-occ-heading=unread]');
    await unreadBar.evaluate(bar=>{
      bar.firstElementChild.textContent='읽지 않음 3개';
      const button=document.createElement('button');
      button.innerHTML='<span class="_comp_button__label">모두 읽음으로 표시</span>';
      button.style.cssText='background:blue;border:1px solid;height:32px';
      button.onclick=()=>{
        bar.firstElementChild.textContent='읽지 않음 0개';
        button.remove();
      };
      bar.append(button);
    });
    const markRead=unreadBar.locator('button');
    assert.deepEqual(await markRead.evaluate(b=>[
      getComputedStyle(b,'::before').content,b.innerText,getComputedStyle(b,'::after').content,
      getComputedStyle(b).backgroundColor,getComputedStyle(b).borderTopWidth,
      b.getBoundingClientRect().left>=b.previousElementSibling.getBoundingClientRect().right
    ]),['"["','모두 읽음으로 표시','"]"','rgba(0, 0, 0, 0)','0px',true]);
    await markRead.click();
    assert.equal(await unreadBar.innerText(),'읽지 않음 0개');
    assert.equal(await p.locator('.notification-group').getAttribute('data-occ-index'),'4');
    await p.waitForSelector('.notification-ungrouped header .occ-fold');
    const followAction=p.locator('.notification-group__actions button');
    const buttonHeight=()=>followAction.evaluate(el=>el.getBoundingClientRect().height);
    const loadingHeight=await buttonHeight();
    assert(await followAction.isHidden(),'Notification spinner must not flash a solid button');
    assert(loadingHeight>0);
    await followAction.evaluate(el=>{
      el.classList.replace('_comp_button__solid','_comp_button__tonal');
      el.firstElementChild.textContent='언팔로우';
    });
    await followAction.waitFor({state:'visible'});
    assert(Math.abs(await buttonHeight()-loadingHeight)<0.5,'Follow button height changed after loading');
    const actionStyle=()=>followAction.evaluate(el=>[
      getComputedStyle(el,'::before').content,el.textContent.trim(),getComputedStyle(el,'::after').content,
      getComputedStyle(el).backgroundColor,getComputedStyle(el).padding
    ]);
    assert.deepEqual(await actionStyle(),['"["','언팔로우','"]"','rgba(0, 0, 0, 0)','0px']);
    await followAction.evaluate(el=>el.onclick=()=>el.firstElementChild.textContent='팔로우');
    await followAction.click();
    assert.deepEqual(await actionStyle(),['"["','팔로우','"]"','rgba(0, 0, 0, 0)','0px']);
    assert(await p.isVisible('._comp_status_quote__body'));
    const checkGrid=async()=>{
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const aligned=await p.evaluate(()=>{
        const box=e=>{const r=e.getBoundingClientRect();return [r.left,r.right]};
        const cols=[...document.querySelectorAll('#occ-columns > span')].map(box);
        const groups=[['._comp_column_header__title','.notification__filter-bar button','[data-occ-heading=unread] span','.notification-group__main__header__wrapper','._comp_status_header__nameLink'],
          ['.notification-group__main__header__label span','._comp_status__contentWrapper'],
          ['.notification-group__main__header__label time','._comp_status_header__date']];
        return groups.flatMap((group,i)=>group.map(sel=>[sel,box(document.querySelector(sel)),cols[i+1]]));
      });
      for(const [sel,actual,expected] of aligned) assert.deepEqual(actual,expected,sel);
    };
    await checkGrid();
    await p.click('#occ-links [data-key=side]');
    await checkGrid();
    const grip111=p.locator('#occ-columns .occ-grip').first();
    const handle111=await grip111.boundingBox();
    await p.mouse.move(handle111.x+3,handle111.y+5);
    await p.mouse.down();
    await p.mouse.move(handle111.x+36,handle111.y+5);
    await p.mouse.up();
    await checkGrid();
    await p.setViewportSize({width:1040,height:850});
    await checkGrid();
    console.log('Unread count, grouped notifications, inline mention toggles and column edges passed');
    await p.evaluate(()=>{
      document.querySelector('[data-occ-heading=title]').insertAdjacentHTML('beforeend',
        '<div class="_comp_column_header__rightButtons"><button aria-label="공지 열기" style="aspect-ratio:1"><svg></svg></button><button title="알림 설정 열기"><svg></svg></button></div>');
      const style=document.createElement('style');
      style.textContent='article::before{opacity:.15;mask-image:linear-gradient(black,transparent);position:absolute} ._comp_status__mainWrapper::after{content:"";border-left:2px solid}';
      document.head.append(style);
      const link=document.querySelector('article ._comp_status_header__nameLink');
      link.outerHTML='<p class="_comp_status_header__name">'+link.outerHTML+' → 나 </p>';
    });
    await p.waitForSelector('[data-occ-recipient]');
    assert.deepEqual(await p.locator('[data-occ-label]').evaluateAll(es=>es.map(e=>e.dataset.occLabel)),['공지사항','설정']);
    assert.equal(await p.locator('[data-occ-label] svg:visible').count(),0);
    assert.deepEqual(await p.locator('[data-occ-label]').evaluateAll(es=>es.map(e=>getComputedStyle(e,'::after').content)),['"[공지사항]"','"[설정]"']);
    const testSize=async()=>{
      const size=await p.locator('#occ-tools output').first().innerText();
      const headers=await p.evaluate(()=>[
        getComputedStyle(document.querySelector('#occ-columns')).fontSize,
        getComputedStyle(document.querySelector('article'),'::before').fontSize
      ]);
      assert.deepEqual(headers,['11px','11px']);
      const popupSize=Math.max(14,Number(size));
      const typography=await p.evaluate(()=>{
        const style=(selector,pseudo)=>getComputedStyle(document.querySelector(selector),pseudo);
        return [
          style('#occ-settings').fontSize,style('#occ-settings-title').fontSize,
          style('#occ-address').getPropertyValue('-webkit-font-smoothing'),
          style('main article').getPropertyValue('-webkit-font-smoothing'),style('main h1').letterSpacing,
          [style('#occ-columns'),style('article','::before'),style('#occ-tabs')]
            .every(s=>s.fontFamily.split(',')[0].includes('OCCM Google Sans'))
        ];
      });
      assert.deepEqual(typography,[popupSize+'px',(popupSize+6)+'px','auto','auto','normal',true]);
      const values=await p.evaluate(()=>[...document.querySelectorAll('main h1,main [data-occ-label],.notification__filter-bar button,._comp_status_header__nameLink,._comp_status_header__date,._comp_status__contentWrapper,main .occ-fold,.notification-group time,._comp_status_quote__body')].map(e=>getComputedStyle(e).fontSize));
      assert.deepEqual([...new Set(values)],[size+'px']);
    };
    await p.click('#occ-clear');
    for(const [button,steps] of [['minus',4],['plus',14]]) {
      await p.locator('#occ-'+button).evaluate((b,n)=>{for(let i=0;i<n;i++) b.click()},steps);
      await testSize();
      await checkGrid();
    }
    assert.deepEqual(await p.locator('article[data-occ-recipient]').evaluate(a=>{
      const number=getComputedStyle(a,'::before');
      return [number.content,number.opacity,number.maskImage,number.position,
        getComputedStyle(a.querySelector('._comp_status__mainWrapper'),'::after').content,
        getComputedStyle(a.querySelector('._comp_status__mainWrapper'),'::before').content];
    }),['"5"','1','none','static','none','"→ 나"']);
    await p.hover('#occ-links [data-key=side]');
    assert.equal(await p.locator('#occ-links [data-key=side]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
    await p.evaluate(()=>{
      document.querySelector('._comp_status__contentWrapper').insertAdjacentHTML('beforeend',
        '<a class="unhandled-link"><span class="invisible">https://</span>example.org/path<span class="invisible">/123</span></a>');
      document.querySelector('.avatar-group').classList.remove('occ-folded');
      const gap=document.createElement('button');
      gap.className='load-more load-gap';
      gap.textContent='…';
      gap.onclick=()=>gap.remove();
      document.querySelector('.notification-ungrouped').before(gap);
    });
    await p.waitForSelector('article[data-occ-row="6"]');
    assert.deepEqual(await p.locator('.load-gap').evaluate(e=>[e.dataset.occIndex,getComputedStyle(e,'::after').content]),['5','"[새로고침]"']);
    assert.equal(await p.locator('.avatar-group').evaluate(e=>getComputedStyle(e).display),'none');
    assert.deepEqual(await p.locator('.unhandled-link .invisible').evaluateAll(es=>es.map(e=>getComputedStyle(e).fontSize)),['0px','0px']);
    assert.deepEqual(await p.locator('article[data-occ-recipient]').evaluate(a=>{
      const body=a.querySelector('._comp_status__contentWrapper');
      const label=getComputedStyle(body.parentElement,'::before');
      return [Math.round(Math.abs(body.getBoundingClientRect().top-a.getBoundingClientRect().top-parseFloat(label.lineHeight)-6)),getComputedStyle(body).borderLeftWidth];
    }),[0,'0px']);
    await p.evaluate(()=>document.querySelector('article').insertAdjacentHTML('afterbegin',
      '<div class="_comp_status_prepend__root"><i class="_comp_status_prepend__replyIcon"></i><a>테스트님에게 답장</a></div>'));
    for (const text of ['→ 팔로워','→ 팔로워 외 1명','→ 팔로워 외 12명','→ 나']) {
      await p.evaluate(t=>document.querySelector('._comp_status_header__name').lastChild.data=t,text);
      const result=await p.locator('article[data-occ-recipient]').evaluate(a=>{
        const reply=a.querySelector('._comp_status_prepend__root');
        const body=a.querySelector('._comp_status__contentWrapper');
        const label=getComputedStyle(body.parentElement,'::before');
        const style=s=>[s.color,s.fontWeight,s.fontSize,s.lineHeight,s.padding,s.margin];
        const gap=body.getBoundingClientRect().top-reply.getBoundingClientRect().bottom;
        return [label.content,style(label),style(getComputedStyle(reply)),Math.round(Math.abs(gap-parseFloat(label.lineHeight)-6))];
      });
      assert.equal(result[0],JSON.stringify(text));
      assert.deepEqual(result[1],result[2]);
      assert.equal(result[3],0);
    }
    await p.evaluate(()=>document.querySelector('._comp_status_header__name').lastChild.remove());
    assert.equal(await p.locator('[data-occ-recipient-label]').count(),0);
    console.log('Recipient changes, reply order, spacing and typography passed');
    await p.click('.load-gap');
    await p.waitForSelector('article[data-occ-row="5"]');
    await p.evaluate(()=>{
      document.querySelector('[data-occ-heading=title]').insertAdjacentHTML('afterbegin',
        '<div class="_comp_column_header__leftButton"><button>뒤로</button></div>');
      history.pushState({},'', '/@test/123');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await p.waitForSelector('html[data-occ-thread]');
    assert.deepEqual(await p.locator('._comp_column_header__leftButton,._comp_column_header__title').evaluateAll(es=>es.map(e=>getComputedStyle(e).gridColumnStart)),['2','3']);
    console.log('Menu, shortened URL, folded avatar, reply spacing, refresh row and thread header passed');
    await p.click('#occ-mode');
    assert.equal(await p.locator('[data-occ-label] svg:visible').count(),2);
    await p.click('#occ-mode');
    await p.evaluate(()=>{
      const menu='<div class="_comp_menu__card" style="position:fixed;top:165px;left:4px;z-index:200"><div class="_comp_menu__scrollableInnerCard">'+
        '<div class="_comp_menu__itemGroupLabel">설정</div><button class="_comp_menu__item" role="menuitemradio" aria-checked="true"><svg class="_comp_menu__itemIcon"></svg>선택</button>'+
        '<button class="_comp_menu__item" role="menuitemcheckbox" onclick="this.dataset.test=1">알림<span class="_comp_menu__itemTrailingContent"><input type="checkbox"></span></button>'+
        '<hr class="_comp_menu__itemDivider"><a class="_comp_menu__item" href="#test">주소</a>'+
        '<button class="_comp_menu__item _comp_menu__itemDestructive">주의 항목</button></div></div>';
      document.querySelector('._comp_column_header__rightButtons').insertAdjacentHTML('beforeend',menu);
      document.body.insertAdjacentHTML('beforeend','<div class="dropdown-menu"><div class="dropdown-menu__item"><button>메뉴</button></div></div>');
    });
    const popup=p.locator('._comp_column_header__rightButtons ._comp_menu__card');
    const entries=popup.locator('._comp_menu__item');
    for (const width of [1040,390]) {
      await p.setViewportSize({width,height:800});
      const menuState=await entries.evaluateAll(es=>es.map(e=>{
        const s=getComputedStyle(e);
        return [s.fontSize,s.borderRadius,s.height,s.color,getComputedStyle(e,'::before').content,e.scrollWidth<=e.clientWidth+1];
      }));
      assert.equal(new Set(menuState.map(v=>v[2])).size,1);
      assert(menuState.every(v=>v[0]==='24px'&&v[1]==='0px'&&v[4].includes('occ-option')&&v[5]));
      assert.notEqual(menuState[2][3],menuState[3][3]);
      assert((await popup.boundingBox()).width<=width);
    }
    assert.equal(await entries.first().evaluate(e=>getComputedStyle(e,'::after').content),'"✓"');
    await entries.nth(1).click();
    assert.equal(await entries.nth(1).getAttribute('data-test'),'1');
    assert.equal(await p.locator('.dropdown-menu__item > button').evaluate(e=>getComputedStyle(e,'::before').content),'counter(occ-option)');
    await p.click('#occ-mode');
    assert.equal(await entries.first().evaluate(e=>getComputedStyle(e,'::before').content),'none');
    console.log('Popup rows, checkmark, warning color, compact viewport, native click and restoration passed');
    console.log('Text title controls, 10–24px sheet sizes, thread connector and mention numbering passed');
  } finally {await context.close()}
})();
