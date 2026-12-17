// Run with node tests/sections-preview.cjs. No OCCM account or network data needed.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const read=file=>fs.readFileSync(path.join(__dirname,'../OCCM-Sheets',file),'utf8');
const scripts=JSON.parse(read('manifest.json')).content_scripts;
const card=`<div class="explore-suggestions-card"><div class="explore-suggestions-card__source">추천 사용자</div>
<div class="explore-suggestions-card__body"><a class="explore-suggestions-card__link" href="#account">
<span class="explore-suggestions-card__avatar account__avatar"><img width="48" height="48"></span>
<span class="display-name">이름 <span class="display-name__account">@example</span></span></a>
<div class="explore-suggestions-card__actions"><button class="explore-suggestions-card__dismiss-button icon-button" title="다시 보지 않기" onclick="this.closest('.explore-suggestions-card').remove()"><svg></svg></button>
<button class="_comp_button__base"><span class="_comp_button__label">팔로우</span></button></div></div></div>`;
const field=(label,input,hint='')=>`<div class="_comp_form_fields_form_field_wrapper__wrapper">
<div class="_comp_form_fields_form_field_wrapper__labelWrapper"><label>${label}</label>${hint}</div>
<div class="_comp_form_fields_form_field_wrapper__inputWrapper">${input}</div>
<div class="_comp_form_fields_form_field_wrapper__status"></div></div>`;
const policy='<div class="scrollable privacy-policy"><div class="column-title"><p>마지막 업데이트 날짜</p></div><div class="privacy-policy__body prose"><h1>문서 제목</h1><p>문서 내용</p><ol><li>첫 항목</li><li>둘째 항목</li></ol></div></div>';
const savedPosts='<article class="_comp_status__root" data-variant="feed"><div class="_comp_status__mainWrapper"><div class="_comp_status__contentWrapper"><div class="_comp_status_content__text">테스트 본문</div></div></div></article>';
const list=body=>'<div class="scrollable scrollable--flex">'+body+'</div>';
const empty='<div class="empty-column-indicator"><span>표시할 게시물이 없습니다.</span></div>';
const actions=['reply','boost','favourite','share','bookmark','menu'].map(type=>`<button data-status-action="${type}">1</button>`).join('');
const themedPost=list(`<div class="notification__filter-bar">목록 안내</div>
<article class="_comp_status__root" data-variant="feed"><div class="_comp_status__mainWrapper">
<div class="_comp_status__spoiler">경고</div>
<div class="_comp_status__contentWrapper"><div class="_comp_status_content__text">본문 <a href="#sample">링크</a><img width="32" height="32"></div></div>
<footer><div class="_comp_status__actions">${actions}</div></footer></div></article>
<button class="load-more">더보기</button>`);
const homeTools=`<div class="_comp_column_header__rightButtons"><span class="_home_timeline_components_announcements__buttonWrapper"><button title="공지사항"><svg></svg></button></span><button title="설정" onclick="this.insertAdjacentHTML('afterend','<div class=&quot;_comp_menu__card&quot; style=&quot;position:absolute&quot;></div>')"><svg></svg></button></div>`;
const dmStart='<div class="dm-page" data-column-root style="container:dm-page / inline-size"><div class="dm-shell"><div class="dm-shell__list"><div class="dm-chat-room-list">';
const editList=list(`<h2 class="_feat_followers__subtitle">1 계정</h2><div class="item-list"><article>
  <div class="_comp_account_list_item__wrapper"><div class="_comp_account_list_item__main">
  <div class="_comp_lockup__main">테스트 계정</div><span class="_comp_lockup__sideContent"><span class="_comp_account_list_item__button">
  <a class="_comp_button__base _comp_button__sm _comp_button__neutral _comp_button__tonal" href="#edit"><span class="_comp_button__label">수정</span></a>
  </span></span></div></div></article></div>`);
const pages={
'/typography':list(savedPosts.replace('테스트 본문','긴 한글 문장과 English 123을 함께 표시할 때 셀의 경계에서 자연스럽게 줄이 바뀌는지 확인합니다. '.repeat(8))),
'/icons':`<div id="tab-preview"><img alt="파비콘" width="32" height="32"><span>Example Spreadsheet</span></div>
  <script>
    window.addEventListener('load',async()=>{
      const sample=document.querySelector('#tab-preview');
      sample.querySelector('img').src=document.querySelector('head link[rel=icon]').href;
      const faces=await document.fonts.load('500 14px "OCCM Google Sans"','Arial 123');
      sample.dataset.font=faces[0]?.status;
    });
  </script>
  <button onclick="document.querySelectorAll('head link[rel~=icon]').forEach(l=>l.href='/updated.svg')">아이콘 변경</button>
  <button onclick="document.querySelector('head link[sizes=any]').remove();document.head.insertAdjacentHTML('beforeend','<link rel=icon href=/added.svg>')">아이콘 교체</button>`,
'/virtual':`<div id="windowed">${savedPosts.replace('<article','<article data-id="original"')}</div>
<div style="height:1800px"></div>
<script>
  const listNode=document.getElementById('windowed'), original=listNode.innerHTML;
  let away=false;
  window.addEventListener('scroll',()=>{
    if (away===(scrollY>500)) return;
    away=!away;
    listNode.innerHTML=away ? original.replace('original','other').replace('테스트 본문','다른 게시글') :
      original.replace('original','earlier').replace('테스트 본문','추가된 글')+original;
  });
</script>`,
'/@sample/followers':editList,'/@sample/following':editList,
'/multiline':savedPosts.replace('테스트 본문','첫째 줄<br>둘째 줄<br>셋째 줄'),
'/toolbar':`<aside class="_comp_columns_area__birdUiSidebar"><div class="_compose_components_bird_ui_composer__sidebar">
  <form><div class="_feat_compose__textareaWrapper"><textarea class="_feat_compose__textarea"></textarea></div></form>
  </div></aside><div class="_comp_menu__card"><button role="menuitem">설정</button></div>${themedPost}${savedPosts}`,
'/home':savedPosts+`<nav class="_feat_navigation_panel__list" hidden>
  <a href="/home" title="홈">홈</a><a href="/notifications" title="알림">알림</a>
  <button class="_feat_navigation_panel__newPostButton" onclick="document.querySelector('#demo-compose').hidden=false">새 게시물</button>
</nav><form id="demo-compose" class="compose-form" hidden><textarea aria-label="새 글 본문"></textarea></form>`,
'/style-light':themedPost,'/style-dark':themedPost,
'/@buttons':`
<div class="_feat_account_timeline__filtersWrapper"><div><button class="_feat_account_timeline__filterSelectButton" onclick="this.firstChild.data='게시물만'">게시물과 부스트<svg></svg></button></div></div>
<ul class="_comp_account_header__numberFields"><li>가입 <button><time>2024년</time></button></li></ul>
<div class="explore__search-header"><form class="search"><input class="_comp_search__search" value="테스트"><button class="_comp_search__closeButton" type="reset" onclick="this.form.querySelector('input').defaultValue=''"><svg></svg></button></form></div>
<div class="_feat_compose__toolbar"><div class="_feat_compose__flexGrowWrap"><button><span class="_comp_button__label">팔로워</span><svg></svg></button></div></div>
${savedPosts.replace('</div></article>','<footer><div class="_comp_status__actions">'+actions+'</div></footer></div></article>')}
<button class="load-gap">새로고침</button>`,
'/direct_message':'<div class="dm-chat-room-list-header__search"><input></div></div></div><div class="dm-shell__thread"><div class="dm-empty-conversation"><h2>대화 시작하기</h2><button>새 메시지</button></div></div></div></div>', 
'/pending-mentions':list('<div class="notification__filter-bar" style="padding:15px">답장하거나 좋아요하면 이 목록에서 제거됩니다.</div>'+savedPosts+'<button class="load-more" onclick="const notice=this.parentElement.querySelector(\'.notification__filter-bar\');notice.hidden=!notice.hidden">더보기</button>'),
'/@sample/1':list(savedPosts.replace('data-variant="feed"','data-variant="page"')+'<div class="_feat_status__threadEnd">아직 대화에 추가된 내용은 없습니다.</div>'),
'/@sample/1/quotes':list('<div class="follow_requests-unlocked_explanation">원작자가 거부한 인용은 표시되지 않습니다.</div>'+empty),
'/notifications':list('<div class="notification__filter-bar"><button>모두</button><button>멘션</button></div>'+empty),
'/@sample':list('<div class="_comp_empty_state_empty_state__wrapper"><div class="_comp_empty_state_empty_state__content"><h2>게시물이 없습니다.</h2></div><button>확인</button></div>'),
'/search':list(empty),'/explore':list(empty),
'/long-feed':list(savedPosts.repeat(50)),

'/bookmarks':savedPosts,'/favourites':savedPosts,
'/explore/suggestions':'<div class="explore__suggestions scrollable">'+card.repeat(2)+'</div>',
'/lists/new':'<div class="scrollable"><form class="_comp_form_fields_form_stack__stack">'+field('피드 이름','<input>')+field('답글 포함','<select><option>모두 제외</option></select>')+field('구성원을 홈에서 숨기기','<span class="_comp_form_fields_toggle__wrapper"><input type="checkbox"><span class="_comp_form_fields_toggle__toggle"></span></span>','<span class="_comp_form_fields_form_field_wrapper__hint">이 커스텀 피드에 있는 사람의 게시물은 홈 피드에서 숨겨서 같은 게시물이 두 번 보이지 않게 합니다.</span>')+'<div class="actions"><button><span class="_comp_button__label">만들기</span></button></div></form></div>',
'/about':`<div class="scrollable about"><div class="about__header"><div class="image about__header__hero" style="aspect-ratio:1.9"><canvas></canvas><img width="200" height="80"></div><p>서버 주소 <a href="#">연락처</a></p></div>
<div class="about__meta"><div class="about__meta__column"><h4>관리자</h4><div class="account"><a class="account__display-name" href="#sample" style="color:#9588a6">계정</a></div></div></div>
<div class="about__section active"><button class="about__section__title" onclick="this.parentNode.classList.toggle('active');this.nextElementSibling.hidden=!this.nextElementSibling.hidden">서버 규칙</button><div class="about__section__body">규칙 내용</div></div></div>`,
'/terms-of-service':policy,'/privacy-policy':policy};
http.createServer((req,res)=>{
 if(req.url==='/widths'){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   return res.end([375,600,901].map(width=>`<iframe src="/toolbar" width="${width}" height="240"></iframe>`).join('<br>'));
 }
 const storageCase=req.url.match(/^\/storage\/(sync|async|read|missing|normal)$/)?.[1];
 if(storageCase)req.url='/toolbar';
 if(!Object.hasOwn(pages,req.url)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.end(`<!doctype html><html lang="ko" data-color-scheme="${req.url==='/style-dark'?'dark':'light'}"><meta charset="utf-8"><style>body{margin:0;-webkit-font-smoothing:antialiased}.icon-button{box-sizing:content-box}#mastodon,#mastodon > div,.ui,._comp_columns_area__root{min-height:100dvh}._comp_columns_area__root{display:grid}._comp_columns_area__main{grid-column:3} ${scripts.flatMap(s=>s.css).map(read).join('\n')}</style>
 ${req.url==='/icons'?'<link rel="icon" href="/original.svg"><link rel="shortcut icon" href="/other.svg"><link rel="apple-touch-icon" href="/touch.svg">':''}
 <body><div id="mastodon"><div><div class="ui"><div class="_comp_columns_area__root">${req.url==='/@buttons'?`<aside class="_comp_columns_area__navigationWrapper" style="grid-column:2"><button class="_feat_navigation_panel_list_section__title" aria-expanded="false" onclick="this.setAttribute('aria-expanded',this.getAttribute('aria-expanded')!=='true')">커스텀 피드<svg></svg></button><div class="_comp_lockup__sideContent"><button class="_comp_button__iconOnly" aria-label="계정 설정"><svg></svg></button></div></aside>`:''}<main class="_comp_columns_area__main">${req.url==='/direct_message'?dmStart:''}<header class="_comp_column_header__root"><div class="_comp_column_header__layout">
 ${req.url==='/lists/new'?'<div class="_comp_column_header__leftButton"><button title="돌아가기"><svg></svg></button></div>':''}<h1 class="_comp_column_header__title">제목</h1>${req.url==='/home'?homeTools:''}</div></header>${pages[req.url]}</main></div></div></div></div>
 <script>
 window.chrome ??= {};
 chrome.runtime ??= {};
 chrome.runtime.id='preview';
 const scenario=${JSON.stringify(storageCase || '')};
 const stats=document.documentElement.dataset;
 stats.errors='0';stats.writes='0';
 for(const event of ['error','unhandledrejection'])window.addEventListener(event,()=>stats.errors=String(+stats.errors+1));
 chrome.storage={local:{
   get:async()=>{
     if(scenario==='read')throw Error('Extension context invalidated.');
     if(scenario==='missing')delete chrome.runtime.id;
     return {};
   },
   set:data=>{
     stats.writes=String(+stats.writes+1);
     if(scenario==='sync')throw Error('Extension context invalidated.');
     if(scenario==='async')return Promise.reject(Error('Extension context invalidated.'));
     stats.saved=JSON.stringify(data);
   }
 }};
 </script>
 ${scripts.flatMap(s=>s.js||[]).map(f=>'<script>'+read(f)+'</script>').join('')}</body></html>`);
}).listen(17841,'127.0.0.1',()=>console.log('http://127.0.0.1:17841',Object.keys(pages)));
