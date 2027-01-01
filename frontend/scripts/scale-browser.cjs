const {chromium}=require('playwright-core');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');

(async()=>{
  const base=process.env.SCALE_URL;
  assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const local=path.resolve('.angular/browsers');
  const shell=fs.existsSync(local) && fs.readdirSync(local,{recursive:true})
    .find(p=>/(headless_shell|chrome-headless-shell)(\.exe)?$/.test(p));
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_BIN || (shell?path.join(local,shell):undefined),
    args:process.platform==='darwin'?['--single-process','--disable-gpu']:[]
  });
  const errors=[];
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(20000);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.status()>=400 && r.url().includes('/api/'))errors.push(r.url())});
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:900});
      async function check(label){
        await page.locator('.loading').waitFor({state:'hidden'});
        await page.waitForLoadState('networkidle');
        const result=await page.evaluate(()=>({
          width:document.documentElement.scrollWidth,
          viewport:innerWidth,
          rows:document.querySelectorAll('.records tbody tr').length,
          failure:document.querySelector('.error,[role=alert]')?.innerText
        }));
        console.log(width,label,JSON.stringify(result));
        if(result.width>result.viewport+1 || result.failure)errors.push([width,label,result]);
        assert(!result.failure);
        assert(result.rows<=40);
        if(process.env.SCALE_SHOTS){
          fs.mkdirSync(process.env.SCALE_SHOTS,{recursive:true});
          await page.screenshot({animations:'disabled',path:path.join(process.env.SCALE_SHOTS,width+'-'+label+'.png')});
        }
      }
      const button=name=>page.getByRole('button',{name,exact:true});
      await page.goto(base);
      await check('login');
      await button('ورود یا ثبت‌نام با موبایل').click();
      await check('mobile');
      await button('بازگشت').click();
      for(const user of ['manager0','coach0','family0']){
        await page.locator('[name=user]').fill(user);
        await page.locator('[name=password]').fill(process.env.SCALE_PASSWORD);
        await button('ورود').click();
        const nav=page.locator('.nav-item');
        await nav.first().waitFor();
        await page.locator('.loading').waitFor({state:'hidden'});
        const labels=await nav.allTextContents();
        console.log(user,labels.join('|'));assert(labels.length>=(user==='manager0'?16:1));
        for(let i=0;i<labels.length;i++){
          assert.equal(labels.includes('پنل خانواده'),user==='family0');
          if(!await nav.nth(i).isVisible()){
            await nav.nth(i).locator('xpath=ancestor::div[@class="group"]').locator('.trigger').click();
          }
          await nav.nth(i).click();
          await check(user+'-'+i);
          if(labels[i]==='آمار باشگاه'){
            await page.locator('progress').first().waitFor();
            await check('statistics');
            await button('تفکیک رده سنی').click();
          }
          if(labels[i]==='مربیان'){
            await button('پرونده و حقوق').first().click();
            await check('salary');
            await button('ثبت پرداخت حقوق').click();
            await button('انصراف').click();
          }
          if(user==='manager0' && labels[i]==='بازیکنان'){
            await button('پروفایل').first().click();
            await page.locator('.player-file .address input').fill('Example Avenue');
            await check('player-file');
            const contact=page.waitForResponse(r=>r.url().endsWith('/dossier/') && r.request().method()==='POST');
            await button('ذخیره پروفایل').click();
            assert.equal((await contact).status(),200);
            await page.locator('.policy').first().click();
            await check('insurance');
            await button('انصراف').click();
          }
          if(labels[i]==='جلسات تمرینی'){
            if(user==='manager0'){
              await button('هفته بعد').click();
              assert.equal(await page.locator('.week article').count(),15);
              await check('five-teams');
            }
            await button('نزدیک‌ترین تمرین').click();
            await check('weekly');
            await button('پاسخ‌ها و حضور').first().click();
            await check('responses');
            await button('بستن').last().click();
          }
          if(user==='manager0' && i===0 && width===1440){
            assert(await page.locator('main').evaluate(el=>el.scrollHeight<=el.clientHeight+1));
          }
          if(user==='manager0' && labels[i]==='برنامه تمرین'){
            await button('برنامه‌ریز جلسه').click();
            await check('direct-plan');
            assert.equal(await button('افزودن به جلسه').count(),0);
            await page.getByLabel('تاریخ و جلسه تمرین',{exact:true}).selectOption({index:1});
            await button('افزودن به جلسه').click();
            await page.locator('app-drills article:visible').first().waitFor();
            await button('حذف از جلسه').first().click();
            await page.locator('app-drills article:visible').first().waitFor({state:'hidden'});
          }
          if(user==='coach0' && labels[i]==='جلسات تمرینی'){
            await button('ثبت جلسه تمرینی').click();
            await page.locator('fa-date .pick').click();
            await check('jalali');
            await button('امروز').click();
            await button('تأیید').click();
            assert.match(await page.locator('fa-date .pick').innerText(),/۱۴[۰-۹]{2}/);
            await button('انصراف').click();
          }
          if(user==='manager0' && labels[i]==='گزارش پیشرفت'){
            await button('آزمون‌های اختصاصی').click();
            if(width===1440){
              await page.locator('[name=label]').fill('چابکی با توپ');
              await page.locator('[name=unit]').fill('ثانیه');
              await page.locator('[name=lower]').selectOption({index:1});
              await button('ثبت آزمون').click();
            }
            await page.locator('.result').first().waitFor();
            await check('custom-test');
            await button('بستن').last().click();
          }
          if(user==='coach0' && labels[i]==='برنامه تمرین'){
            await button('تمرین‌ها').click();
            await page.locator('.library .tile').first().click();
            await check('drill-editor');
            await button('＋ کپی فریم').click();
            await button('مخروط').click();
            await page.locator('.studio svg').click({position:{x:70,y:80}});
            await button('ذخیره نسخه جدید').click();
            await button('برنامه‌ریز جلسه').click();
            await page.getByLabel('تاریخ و جلسه تمرین',{exact:true}).selectOption({index:3});
            await page.locator('app-drills input[type=checkbox]').check();
            await button('افزودن به جلسه').click();
            await page.locator('app-drills article:visible').first().waitFor();
            await check('drill-plan');
            await button('اشتراک با خانواده‌ها').click();
            await button('توقف نمایش همه').click();
            await button('انتشار تمرین‌های داخلی').click();
            await page.getByText('تمرین‌ها در پنل خانواده‌های مجاز قرار گرفتند.').waitFor();
            await button('ارزیابی جلسه').click();
            await check('review-open');

            await page.locator('session-review input').first().fill('۷ پاس دقیق از ۱۰ تلاش');
            for(const axis of ['فنی','تاکتیکی','جسمانی','همکاری'])await button(axis+' 4').click();
            await check('rate-session');
            const rating=page.waitForResponse(r=>r.url().endsWith('/evaluations/')&&r.request().method()==='POST');
            await button('ثبت و نفر بعد').click();
            assert.match((await (await rating).json()).feedback,/۷ پاس دقیق/);
            await button('طراحی روی زمین').click();
            const file=page.waitForEvent('download');
            await button('دانلود انیمیشن').click();
            const download=await file;
            assert.equal(await download.failure(),null);
            if(width===1440 && process.env.SCALE_SHOTS){
              await download.saveAs(path.join(process.env.SCALE_SHOTS,'demo.svg'));
              const popup=page.waitForEvent('popup');
              await button('چاپ / PDF').click();
              const sheet=await popup;
              await sheet.locator('article svg').first().waitFor();
              await sheet.pdf({format:'A4',printBackground:true,path:path.join(process.env.SCALE_SHOTS,'demo.pdf')});
              await sheet.close();
            }
          }
          if(user==='coach0' && labels[i]==='گزارش پیشرفت'){
            await button('پروفایل').first().click();
            await page.locator('.charts').waitFor();
            assert(await page.locator('.charts circle').count()>=6);
            await check('player-profile');
            await page.locator('[aria-label="توانایی"]').selectOption({index:1});
            await button('بستن').last().click();
            await button('مشاهده گزارش').first().click();
            await page.getByPlaceholder('کنترل اول به سمت فضای آزاد').fill('پاس رو به جلو');
            await button('رکوردهای فردی').click();
            await page.locator('.metric input').first().fill(width===1440?'4.20':'4.15');
            await page.locator('.metric input').nth(3).fill('8.35');
            await check('custom-entry');
            await button('ذخیره پیش‌نویس').click();
            await page.waitForLoadState('networkidle');
            await button('برنامه رشد').click();
            await check('coach-plan');
            await button('ارزیابی و حضور').click();
            await check('coach-assessment');
            await button('بستن').last().click();
          }
          if(i===0 && user!=='family0'){
            assert(await page.locator('.overview .panel').first().evaluate(panel=>
              getComputedStyle(panel).backgroundImage.includes('gradient')));
          }
          if(user==='family0'){
            if(width===1440){
              await button('طرح تمرین').click();
              await check('invitation');
              const decision=page.waitForResponse(r=>r.url().includes('/reply/'));
              await button('اعلام غیبت موجه').click();
              assert.equal((await decision).status(),200);
              await button('▶ پخش تمرین').first().waitFor();
              await button('تمرین').click();
            }else{
              await page.getByText('غیبت موجه اعلام شد',{exact:true}).waitFor();
              const decision=page.waitForResponse(r=>r.url().includes('/reply/'));
              await button('می‌آیم').first().click();
              assert.equal((await decision).status(),200);
            }
            const response=page.waitForResponse(r=>r.url().endsWith('/plan/'));
            await button('طرح تمرین').click();
            const plan=await response;
            console.log('family plan',plan.url(),(await plan.json()).length);
            await button('▶ پخش تمرین').first().click();
            await button('توقف').first().click();
            await check('family-drills');
            await button('رشد بازیکن').click();
            await button('پروفایل تخصصی').click();
            await page.locator('.charts').waitFor();
            assert.equal(await page.locator('.charts circle').count(),6);
            await check('family-profile');
            await button('بستن').last().click();
            await button('مشاهده گزارش').first().click();
            await check('family-growth');
            await button('رکوردهای فردی').click();
            await check('family-records');
            await button('بستن').last().click();
          }
          if(user==='manager0' && labels[i]==='مطالبات شهریه'){
            await page.locator('.daily button').filter({hasText:'معوق'}).click();
            await page.locator('.records .settle').first().waitFor();
            await check('overdue');
            await button('همه مطالبات').click();
            await page.locator('.settle').first().click();
            await check('collect');
            assert.equal(await page.locator('[name=payer]').count(),0);
            await page.getByRole('spinbutton',{name:/مبلغ پرداخت/}).fill('1');
            const paid=page.waitForResponse(r=>r.url().endsWith('/payments/')&&r.request().method()==='POST');
            await button('تأیید پرداخت').click();
            assert.equal((await paid).status(),201);
            await page.locator('.bill-info').waitFor({state:'hidden'});
            await check('after-collect');
            await button('مشاهده و چاپ رسید').click();
            await button('چاپ رسید').waitFor();
            await button('بستن').last().click();
          }
          if(user==='manager0' && labels[i]==='پرداخت‌ها'){
            await button('ثبت پرداخت').click();
            const payer=page.locator('[name=payer]');
            const option=payer.locator('option').filter({hasText:'بازیکن 0 ردیف 0 ·'});
            await payer.selectOption({label:await option.innerText()});
            const invoices=page.getByRole('combobox',{name:'مطالبه'}).locator('option');
            await invoices.nth(12).waitFor({state:'attached'});
            assert.equal(await invoices.count(),13);
            await check('payment-entry');
            await button('انصراف').click();
          }
          if(user==='manager0' && await page.locator('.pager button.next').count()){
            const next=page.locator('.pager button.next');
            if(await next.isEnabled()){
              const first=page.locator('.records tbody tr').first();
              const old=await first.innerText();
              await next.click();
              await page.locator('.loading').waitFor({state:'hidden'});
              await page.waitForLoadState('networkidle');
              await page.waitForFunction(text=>{const el=document.querySelector('.records tbody tr');return el && el.innerText!==text},old);
            }
          }
        }
        if(user==='manager0'){
          await page.locator('.user-menu summary').click();
          await button('کاربران و دسترسی‌ها').click();
          await page.locator('.account-list button').nth(99).waitFor({state:'attached'});
          await check('accounts');
          await page.getByPlaceholder('جست‌وجوی کاربر').fill('coach0');
          await page.locator('button.row').filter({hasText:'coach0'}).first().click();
          assert.equal(await page.locator('[name=new]').count(),0);
          await check('access-coach');
          if(width===1440)assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
          const saved=page.waitForResponse(r=>r.url().endsWith('/accounts/')&&r.request().method()==='POST');
          await button('ذخیره دسترسی').click();
          assert.equal((await saved).status(),200);
          await page.locator('.card [role=status]').waitFor();
          await button('→ بازگشت به باشگاه').click();
        }
        if(!await button('خروج').isVisible())await page.locator('.user-menu summary').click();
        await button('خروج').click();
        await page.locator('[name=user]').waitFor();
      }

      await page.locator('[name=user]').fill('platform');
      await page.locator('[name=password]').fill(process.env.SCALE_PASSWORD);
      await button('ورود').click();
      await page.locator('.schools').waitFor();
      await check('platform');
      await page.locator('.schools button').nth(1).click();
      await page.locator('.academy').filter({hasText:'آکادمی نمونه 1'}).waitFor();
      await check('switch-club');
      if(!await button('خروج').isVisible())await page.locator('.user-menu summary').click();
        await button('خروج').click();
      await page.locator('[name=user]').waitFor();
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
