const assert=require('node:assert/strict');
const icon=name=>`<button type="button" aria-label="${name}"><svg width="20" height="20"></svg></button>`;
const form=`<div class="_comp_column__root">
<header class="_comp_column_header__root"><div class="_comp_column_header__layout"><div class="_comp_column_header__leftButton">${icon("뒤로")}</div><h1 class="_comp_column_header__title">새 게시물</h1></div></header>
<div class="scrollable"><form class="_feat_compose__root">
<div class="_feat_compose__toolbar"><div class="_feat_compose__flexGrowWrap"><button type="button">팔로워</button></div>${icon('예약하기')+icon('설정')}</div>
<div class="_feat_compose__textareaWrapper"><div class="_feat_compose__sensitiveWrapper"><input class="_feat_compose__sensitive" placeholder="내용 경고"></div>
<textarea style="height:32px!important" class="_feat_compose__textarea" placeholder="게시물 작성"></textarea><div class="_feat_compose__textareaMirror" style="position:absolute;visibility:hidden"></div></div>
<footer class="_feat_compose__footer">${['첨부','에모지 추가','설문 추가','게시물 형식 변경'].map(icon).join('')}
<div class="_feat_compose__flexGrowWrap"><span class="_feat_compose__counter">0 / 2,000</span><button type="submit">게시</button></div></footer>
</form></div></div>`;
const poll=`<div class="_feat_compose__attachments"><div class="_compose_components_attachments__poll">
<ol>${'<li class="_compose_components_attachments__pollOption"><input type="text"></li>'.repeat(4)}</ol>
<div class="_compose_components_attachments__pollAddNew"><button type="button">다른 옵션 추가</button></div>
<div class="_compose_components_attachments__pollMultipleToggle"><label>여러 선택 항목 허용</label><input type="checkbox"></div>
<div class="_compose_components_attachments__pollControls"><span>기간 <select><option>12 시간</option></select></span><button type="button">투표 삭제</button></div>
</div></div>`;
module.exports=async p=>{
  const orig=p.viewportSize();
  await p.addStyleTag({content:'#mastodon,#mastodon > div:has(> .ui){min-height:100dvh;display:flex;align-items:center;flex-direction:column;justify-content:center;width:100%} .ui{width:100%}'});
  await p.addStyleTag({content:'body {margin:0} #mastodon>nav {display:none} ._comp_column__root{height:100vh} ._comp_column_header__layout h1 {margin:0} ._feat_compose__toolbar button {display:flex;align-items:center;justify-content:center}'});
  await p.locator('main').evaluate((m,s)=>{
    const outer=document.createElement('div');
    outer.innerHTML='<div class="ui"></div>';
    m.before(outer);
    outer.firstChild.append(m);
    m.innerHTML=s;
  },form);
  await p.waitForSelector('main [data-occ-tool="첨부"]');
  assert.equal(await p.locator('main [data-occ-tool]').count(),6);
  for(const [width,height,size] of [[1440,900,14],[360,680,24]]){
    await p.setViewportSize({width,height});
    await p.evaluate(n=>document.documentElement.style.setProperty('--occ-size',n+'px'),size);
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const text=p.locator('main textarea');
    await text.fill('테스트\n'.repeat(50));
    await text.evaluate(e=>e.style.setProperty('height','1800px','important'));
    const measurements=await p.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      const field=box('main textarea'), footer=box('main footer');
      return [Math.abs(field.bottom-footer.top),Math.abs(field.x-box('main input').x),
        Math.abs(footer.bottom-box('#occ-tabs').top),field.height,
        ...[...document.querySelectorAll('main form,main .scrollable,main footer')].map(e=>e.scrollWidth-e.clientWidth)];
    });
    if(process.env.OCC_PREVIEW)await p.screenshot({path:process.env.OCC_PREVIEW+"-publish-"+width+".png"});
    assert(measurements.every((v,i)=>i===3?v>=100:v<2),width+' '+JSON.stringify(measurements));
    assert.equal(await p.inputValue('#occ-draft'),'');
    const checks=await p.evaluate(html=>{
      const wrap=document.querySelector('main ._feat_compose__textareaWrapper');
      wrap.insertAdjacentHTML('beforeend',html);
      wrap.querySelector('li input').focus();
      const side=document.createElement('div');
      side.className='_compose_components_bird_ui_composer__sidebar';
      side.style.cssText='position:fixed;top:0;right:0;width:222px';
      side.innerHTML=html;
      document.querySelector('#mastodon').append(side);
      const find=s=>document.querySelector(s);
      const rect=s=>find(s).getBoundingClientRect();
      const header=find('main [data-occ-heading]');
      const results=[
        window.scrollY===0,
        getComputedStyle(header,'::before').content==='"1"',
        Math.abs(rect('main h1').left-rect('main textarea').left)<1,
        Math.abs(rect('main ._comp_column_header__leftButton').right-rect('main h1').left)<1,
        rect('main textarea').bottom<=rect('main ._feat_compose__attachments').top+1,
        rect('main textarea').height>=95,
        Math.abs(rect('main ._compose_components_attachments__poll').left-rect('main textarea').left)<1,
        getComputedStyle(find('main footer'),'::before').content==='"6"',
        rect('main ._compose_components_attachments__poll').bottom<=rect('main footer').top+1,
        ...[...document.querySelectorAll('._compose_components_attachments__poll')].map(el=>
          el.querySelector('input').clientWidth>120 && el.scrollWidth<=el.clientWidth+1)
      ];
      side.remove();
      wrap.querySelector('._feat_compose__attachments').remove();
      return results;
    },poll);
    assert(checks.every(Boolean),width+' '+JSON.stringify(checks));
    if(width>900){
      const alignment=await p.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        const boundary=rect('#occ-columns span:nth-child(9)');
        const schedule=rect('main [data-occ-tool="예약"]');
        const leftCell='main ._feat_compose__toolbar > ._feat_compose__flexGrowWrap';
        return [schedule.left===boundary.left,schedule.right===boundary.right,
          rect('main footer button[type=submit]').left===boundary.right,
          ...[leftCell,'main [data-occ-tool="예약"]','main ._feat_compose__counter'].map(s=>
            getComputedStyle(document.querySelector(s)).borderRightWidth==='1px')];
      });
      assert(alignment.every(Boolean),JSON.stringify(alignment));
    }
    await require('./attachments.cjs')(p,width);
  }
  await p.setViewportSize(orig);
  console.log('Standalone post sheet, autosize bounds and separate draft passed');
};
