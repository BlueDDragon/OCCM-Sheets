const assert=require('node:assert/strict');

module.exports=async function checkRelationship(button){
  const label=await button.innerText();
  const height=()=>button.evaluate(b=>b.getBoundingClientRect().height);
  const readyHeight=await height();
  assert(readyHeight>0);
  await button.evaluate(b=>{
    b.innerHTML='<span class="_comp_button__label"><div class="loading-indicator" role="progressbar" aria-busy="true"><svg width="50" height="50"></svg></div></span>';
  });
  assert(await button.isHidden(),'Spinner and empty brackets must both be hidden');
  assert.equal(await height(),readyHeight,'Loading should preserve the button height');
  await button.evaluate(b=>b.firstElementChild.textContent='');
  assert(await button.isHidden());
  await button.evaluate((b,text)=>b.firstElementChild.textContent=text,label);
  assert(await button.isVisible());
  assert.deepEqual(await button.evaluate(b=>[getComputedStyle(b,'::before').content,b.innerText,
    getComputedStyle(b,'::after').content]),['"["',label,'"]"']);
};
