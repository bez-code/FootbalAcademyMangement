import {FyButton} from './button.component';
import {PersianDateComponent} from './persian-date.component';
import {DrillsComponent} from './drills.component';
import { PlayerProfileComponent, Skill } from './player-profile.component';
import { Component, Input, OnInit, ViewChild, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { AttendanceComponent } from './attendance.component';
import { Report, ReportDetailComponent } from './report-detail.component';
import { FamilyPreviewComponent } from './family-preview.component';
import { FeedComponent } from './feed.component';
import { BillingComponent } from './billing.component';
import { InboxComponent } from './inbox.component';
import { NotificationsComponent } from './notifications.component';

type Resource = 'clubs' | 'branches' | 'seasons' | 'teams' | 'players' | 'memberships' | 'fee-plans' | 'invoices' | 'payments' | 'coaches' | 'training-sessions' | 'evaluations' | 'progress-reports' | 'expenses';
type Page = 'statistics' | 'dashboard' | 'family' | 'drills' | 'feed' | 'notifications' | Resource;
type Row = Record<string, any>;
type Field = { key: string; label: string; type: 'text' | 'date' | 'datetime-local' | 'number' | 'select'; options?: Resource | 'kind' | 'feeKind'; optional?: boolean; min?: number };

@Component({
  selector: 'app-root',
  standalone: true,
  imports:[FyButton,PersianDateComponent,DrillsComponent,PlayerProfileComponent,CommonModule, FormsModule, AttendanceComponent, ReportDetailComponent, FamilyPreviewComponent, FeedComponent, NotificationsComponent, InboxComponent, BillingComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  receipt:Row|null=null;
  paidReceipt:Row|null=null;
  adjustment:Row|null=null;
  correction=false;
  reason='';
  adjustError='';
  printReceipt(){window.print();}
  startAdjustment(row:Row,correct:boolean){
    this.adjustment={...row};this.reason='';this.correction=correct;this.adjustError='';
  }
  adjust(){
    const row=this.adjustment;
    if(!row || !this.reason.trim() || this.saving)return;
    const change=this.correction?{amount:row['amount'],paid_on:row['paid_on'],reference:row['reference']}:{};
    this.saving=true;
    this.http.post('/api/payments/'+row['id']+'/reverse/',{reason:this.reason,...change}).subscribe({
      next:()=>{this.saving=false;this.adjustment=null;this.notice='سوابق پرداخت به‌روز شد.';this.load();},
      error:e=>{this.saving=false;this.adjustError=Array.isArray(e.error)?e.error.join(' '):'مبلغ، تاریخ و دلیل را بررسی کنید.';}
    });
  }
  moving:Row|null=null;
  newStart='';
  moveError='';
  localError(message:string){return message.replace(/(\d{4}-\d{2}-\d{2}) (\d\d:\d\d) تهران، میلادی/,(_,day,time)=>this.date(day)+' ساعت '+time+' تهران')}
  move(){
    if(!this.moving || !this.newStart || this.saving)return;
    this.saving=true;
    this.http.post('/api/training-sessions/'+this.moving['id']+'/reschedule/', {starts_at:this.newStart}).subscribe({
      next:()=>{this.saving=false;this.moving=null;this.notice='زمان جلسه ثبت شد.';this.load();},
      error:e=>{this.saving=false;this.moveError=this.localError(e.error?.detail || 'یک زمان آینده برای جلسه انتخاب کنید.');}
    });
  }
  page: Page = 'dashboard';
  resources: Resource[] = ['clubs', 'branches', 'seasons', 'teams', 'players', 'memberships', 'fee-plans', 'invoices', 'payments', 'coaches', 'training-sessions', 'evaluations', 'progress-reports', 'expenses'];
  data: Record<Resource, Row[]> = { clubs: [], branches: [], seasons: [], teams: [], players: [], memberships: [], 'fee-plans': [], invoices: [], payments: [], coaches: [], 'training-sessions': [], evaluations: [], 'progress-reports': [], expenses: [] };
  nav: {id: Page; label: string; icon: string}[] = [
    {id:'dashboard', label:'داشبورد', icon:'grid'},
    {id:'players', label:'بازیکنان', icon:'users'},
    {id:'teams', label:'تیم‌ها', icon:'flag'},
    {id:'statistics', label:'آمار باشگاه', icon:'grid'},
    {id:'training-sessions', label:'جلسات تمرینی', icon:'calendar'},
    {id:'coaches', label:'مربیان', icon:'users'},

    {id:'progress-reports', label:'گزارش پیشرفت', icon:'calendar'},
    {id:'family', label:'پنل خانواده', icon:'users'},
    {id:'drills',label:'برنامه تمرین',icon:'flag'},
    {id:'feed', label:'فید آموزشی', icon:'calendar'},
    {id:'notifications', label:'اطلاع‌رسانی', icon:'link'},
    {id:'fee-plans', label:'الگوهای شهریه', icon:'calendar'},
    {id:'invoices', label:'مطالبات شهریه', icon:'grid'},
    {id:'payments', label:'پرداخت‌ها', icon:'link'},
    {id:'expenses', label:'هزینه‌های باشگاه', icon:'grid'},
    {id:'branches', label:'شعبه‌ها', icon:'building'},
    {id:'seasons', label:'فصل‌های ورزشی', icon:'calendar'},
    {id:'clubs', label:'باشگاه‌ها', icon:'building'}
  ];
  labels: Record<Resource, string> = {clubs:'باشگاه', branches:'شعبه', seasons:'فصل', teams:'تیم', players:'بازیکن', memberships:'عضویت', 'fee-plans':'الگوی شهریه', invoices:'مطالبه', payments:'پرداخت', coaches:'مربی', 'training-sessions':'جلسه تمرینی', evaluations:'ارزیابی', 'progress-reports':'گزارش پیشرفت', expenses:'هزینه'};
  fields: Record<Resource, Field[]> = {
    expenses: [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'title',label:'عنوان هزینه',type:'text'},
      {key:'category',label:'دسته هزینه',type:'text'},{key:'amount',label:'مبلغ (تومان)',type:'number'},
      {key:'paid_on',label:'تاریخ پرداخت',type:'date'},{key:'branch',label:'شعبه',type:'select',options:'branches',optional:true},
      {key:'team',label:'تیم هزینه',type:'select',options:'teams',optional:true},
      {key:'coach',label:'مربی',type:'select',options:'coaches',optional:true},{key:'reference',label:'شناسه رسید',type:'text',optional:true}],
    evaluations: [{key:'session',label:'جلسه',type:'select',options:'training-sessions'},{key:'player',label:'بازیکن',type:'select',options:'players'},{key:'technical',label:'فنی از ۵',type:'number'},{key:'tactical',label:'تاکتیکی از ۵',type:'number'},{key:'physical',label:'جسمانی از ۵',type:'number'},{key:'teamwork',label:'همکاری از ۵',type:'number'},{key:'feedback',label:'بازخورد مربی',type:'text',optional:true}],
    'progress-reports': [{key:'team',label:'تیم گزارش',type:'select',options:'teams',optional:true},{key:'player',label:'بازیکن',type:'select',options:'players'},{key:'period_start',label:'شروع دوره',type:'date'},{key:'period_end',label:'پایان دوره',type:'date'}],
    coaches: [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'name',label:'نام مربی',type:'text'}],
    'training-sessions': [{key:'team',label:'تیم',type:'select',options:'teams'},{key:'coach',label:'مربی',type:'select',options:'coaches'},{key:'title',label:'عنوان جلسه',type:'text'},{key:'starts_at',label:'زمان شروع به وقت تهران',type:'datetime-local'},{key:'duration_minutes',label:'مدت به دقیقه',type:'number'},{key:'venue',label:'نام زمین',type:'text',optional:true},{key:'training_plan',label:'برنامه تمرین',type:'text',optional:true}],
    'fee-plans': [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'name',label:'نام الگو',type:'text'},{key:'kind',label:'نوع شهریه',type:'select',options:'feeKind'},{key:'unit_amount',label:'مبلغ واحد (تومان)',type:'number'},{key:'sessions_per_package',label:'تعداد جلسات بسته',type:'number',optional:true}],
    invoices: [{key:'player',label:'بازیکن',type:'select',options:'players'},{key:'team',label:'تیم برای گزارش مالی',type:'select',options:'teams',optional:true},{key:'installments',label:'تعداد اقساط',type:'number'},{key:'interval',label:'فاصله اقساط (روز)',type:'number'},{key:'due_on',label:'سررسید اول (پیش‌فرض شروع دوره)',type:'date',optional:true},{key:'plan',label:'الگوی شهریه',type:'select',options:'fee-plans'},{key:'period_start',label:'شروع دوره',type:'date'},{key:'period_end',label:'پایان دوره',type:'date'},{key:'quantity',label:'تعداد واحد',type:'number'},{key:'discount',label:'تخفیف کل (تومان)',type:'number',min:0},{key:'description',label:'توضیح',type:'text',optional:true}],
    payments: [{key:'invoice',label:'مطالبه',type:'select',options:'invoices'},{key:'amount',label:'مبلغ پرداخت (تومان)',type:'number'},{key:'paid_on',label:'تاریخ پرداخت',type:'date'},{key:'reference',label:'شناسه رسید',type:'text',optional:true}],
    clubs: [{key:'name',label:'نام باشگاه',type:'text'}],
    branches: [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'name',label:'نام شعبه',type:'text'}],
    seasons: [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'name',label:'نام فصل',type:'text'},{key:'start_date',label:'شروع فصل',type:'date'},{key:'end_date',label:'پایان فصل',type:'date'}],
    teams: [{key:'branch',label:'شعبه',type:'select',options:'branches'},{key:'season',label:'فصل',type:'select',options:'seasons'},{key:'name',label:'نام تیم',type:'text'},{key:'age_group',label:'رده سنی',type:'number'}],
    players: [{key:'club',label:'باشگاه',type:'select',options:'clubs'},{key:'full_name',label:'نام و نام خانوادگی',type:'text'},{key:'birth_date',label:'تاریخ تولد',type:'date'},{key:'insurance_until',label:'اعتبار بیمه ورزشی تا',type:'date'},{key:'guardian_name',label:'نام ولی',type:'text',optional:true},{key:'guardian_email',label:'ایمیل ولی',type:'text',optional:true},{key:'guardian_phone',label:'شماره همراه ولی',type:'text',optional:true}],
    memberships: [{key:'player',label:'بازیکن',type:'select',options:'players'},{key:'team',label:'تیم',type:'select',options:'teams'},{key:'start_date',label:'شروع عضویت',type:'date'},{key:'end_date',label:'پایان عضویت',type:'date',optional:true},{key:'kind',label:'نوع عضویت',type:'select',options:'kind'}]
  };
  selectedClub = 0;
  modal: Resource | null = null;
  attendanceSession: Row | null = null;
  profileId:number|null=null;
  selectedReport: Report | null = null;
  form: Row = {};
  loading = false;
  saving = false;
  error = '';
  formError = '';
  notice = '';
  finance: {invoiced:number; paid:number; outstanding:number; expenses:number; tuition_net:number} | null = null;
  private api = '/api/';
  constructor(private http: HttpClient) {}
  @Output() manageAccess=new EventEmitter<void>();
  @Input() access?: {id:number,role:string,read:string[],write:string[]};
  canWrite(key:string) {return !this.access || this.access.write.includes(key);}
  ngOnInit() {
    const a=this.access;
    if(a){
      this.selectedClub=a.id;
      if(a.role==='staff' && a.write.includes('training-sessions')){
        this.fields['progress-reports'][0].optional=false;
      }
      const aliases:Record<string,string>={drills:'progress-reports',feed:'feed-posts',notifications:'notification-batches',family:'progress-reports'};
      this.resources=this.resources.filter(r=>a.read.includes(r));
      this.nav=this.nav.filter(n=>a.role==='family'? n.id==='family':
        n.id==='statistics'?a.role==='manager':n.id==='players'&&a.write.includes('evaluations')?true:n.id==='dashboard'||(n.id==='family' ? false : this.canWrite(aliases[n.id]||n.id)));
      if(a.role==='family') this.page='family';
    }
    if(!a)this.nav=this.nav.filter(n=>n.id!=='family'&&n.id!=='statistics');
    this.load();
  }
  get coaching(){ return this.access?.role==='staff' && this.canWrite('training-sessions'); }
  private tehran=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran'});
  weekStart(day:string){
    const t=Date.parse(day);
    return t-(new Date(t).getUTCDay()+1)%7*86400000;
  }
  week=this.weekStart(this.tehran.format(new Date()));
  reportFilter='';
  nearestWeek(){
    const dates=this.filtered.map(s=>Date.parse(s['starts_at'])).sort((a,b)=>a-b);
    const nearest=dates.find(t=>t>=Date.now())??dates[dates.length-1];
    if(nearest)this.week=this.weekStart(this.tehran.format(nearest));
  }
  teamFilter=0;archive=false;
  get calendar(){
    const days=Array.from({length:7},(_,i)=>({date:new Date(this.week+i*86400000).toISOString().slice(0,10),items:[] as Row[]}));
    for(const s of this.filtered){
      const t=Date.parse(s['starts_at']);
      if(t<this.week-86400000||t>this.week+8*86400000)continue;
      days.find(d=>d.date===this.tehran.format(t))?.items.push(s);
    }
    for(const d of days)d.items.sort((a,b)=>Date.parse(a['starts_at'])-Date.parse(b['starts_at']));
    return days;
  }
  nowDay(){return this.tehran.format(new Date())}
  clock=new Intl.DateTimeFormat('fa-IR',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tehran'});
  timeOf(s:Row){return this.clock.format(new Date(s['starts_at']))}
  insuranceFilter=''; insured?:Row; until=''; detailError='';
  cover(p:Row){
    const d=p['insurance_until'];
    if(!d)return 'ثبت نشده';
    const days=(Date.parse(d)-Date.parse(this.nowDay()))/86400000;
    return days<0?'منقضی':days<=30?'تا ۳۰ روز':'معتبر';
  }
  renew(p:Row){
    this.saving=true;
    this.http.post('/api/insurance/'+p['id']+'/',{until:this.until}).subscribe({
      next:()=>{p['insurance_until']=this.until;this.insured=undefined;this.saving=false;this.notice='تاریخ بیمه ثبت شد.'},
      error:()=>{this.saving=false;this.detailError='تاریخ ثبت نشد.'}
    });
  }
  coach?:Row;card:any;username='';days=30;metrics:any[]=[];segment='team';
  reportStats(){
    const days=this.days;
    this.metrics=[];this.detailError='';
    this.http.get<any[]>('/api/stats/?days='+days).subscribe({next:r=>{if(days===this.days)this.metrics=r},
      error:()=>this.detailError='دریافت آمار انجام نشد.'});
  }
  showCoach(c:Row,link=false){
    this.coach=c;this.detailError='';this.card=null;
    const url='/api/coach-card/'+c['id']+'/';
    (link?this.http.post(url,{username:this.username}):this.http.get(url)).subscribe({
      next:r=>{if(c===this.coach){this.card=r;this.username=this.card.username||''}},
      error:e=>this.detailError=e.status===404?'نام کاربری پیدا نشد. ابتدا در دسترسی‌ها مربی را به این باشگاه اضافه کنید.':e.error?.[0] || 'برای این حساب نقش مربی و تیم تعیین کنید و دوباره تلاش کنید.'
    })
  }
  roundShare(n:number,total:number){return Math.round(100*n/total)}
  contact?:Row;
  fileRow?:Row;
  personalFields=[
    ['full_name','نام و نام خانوادگی','text'],['birth_date','تاریخ تولد','date'],['national_id','کد ملی · اختیاری','tel'],
    ['guardian_name','نام ولی','text'],['guardian_phone','همراه ولی','tel'],['second_phone','تماس دوم خانواده','tel'],
    ['guardian_email','ایمیل ولی','email'],['height','قد (سانتی‌متر)','number'],['weight','وزن (کیلوگرم)','number'],['address','نشانی · اختیاری','text']
  ];
  editContact(row:Row){
    this.fileRow=row;this.contact=undefined;this.detailError='';
    this.http.get<Row>(this.api+'players/'+row['id']+'/dossier/').subscribe({
      next:r=>{if(this.fileRow===row)this.contact=r},
      error:e=>{if(this.fileRow===row)this.detailError=e.error?.detail||'پرونده باز نشد. دسترسی مدیریت اعضا را بررسی کنید.'}
    });
  }
  saveContact(row:Row,person:Row){
    this.saving=true;this.detailError='';
    const data={...person};
    for(const key of ['national_id','guardian_phone','second_phone']){
      data[key]=String(person[key]||'').replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[ -]/g,'');
    }
    this.http.post<Row>(this.api+'players/'+row['id']+'/dossier/',data).subscribe({
      next:r=>{
        row['full_name']=r['full_name'];row['birth_date']=r['birth_date'];
        this.contact=this.fileRow=undefined;this.saving=false;this.notice='پروفایل بازیکن ذخیره شد.';
      },error:e=>{
        this.saving=false;
        const hints:Record<string,string>={national_id:'کد ملی باید ۱۰ رقم باشد.',guardian_email:'ایمیل ولی را اصلاح کنید.',
          full_name:'نام و نام خانوادگی را وارد کنید.',height:'قد را به سانتی‌متر وارد کنید.',weight:'وزن را با حداکثر یک رقم اعشار وارد کنید.',
          birth_date:'تاریخ تولد را بررسی کنید.',guardian_phone:'شماره همراه ولی را اصلاح کنید.',second_phone:'تماس دوم باید ۷ تا ۱۵ رقم باشد.',address:'نشانی حداکثر ۴۰۰ نویسه است.'};
        this.detailError=hints[Object.keys(e.error||{})[0]]||e.error?.detail||'ذخیره انجام نشد. اتصال را بررسی کنید.';
      }
    });
  }
  get coachWork(){
    const list=this.data['training-sessions'].filter(s=>s['coach']===this.coach?.['id']);
    return {next:list.filter(s=>Date.parse(s['starts_at'])>Date.now()).sort((a,b)=>Date.parse(a['starts_at'])-Date.parse(b['starts_at']))[0],
      missing:list.filter(s=>Date.parse(s['starts_at'])<=Date.now()&&!s['coach_status'])};
  }
  get salaries(){return this.data.expenses.filter(e=>e['coach']===this.coach?.['id']&&e['category']==='حقوق مربی')}
  get paidSalary(){return this.salaries.reduce((n,e)=>n+Number(e['amount']),0)}
  salary(c:Row){
    this.coach=undefined;this.open('expenses');
    Object.assign(this.form,{coach:c['id'],title:'حقوق '+c['name'],category:'حقوق مربی',paid_on:this.nowDay()});
  }
  reviews(p:Row){return this.data.evaluations.filter(e=>e['player']===p['id'])}
  get daily(){
    const today=this.tehran.format(new Date());
    return this.rows('training-sessions').filter(s=>this.tehran.format(new Date(s['starts_at']))===today)
      .sort((a,b)=>Date.parse(a['starts_at'])-Date.parse(b['starts_at']));
  }
  bucket='';
  dues?:{today:number;late:number;debtors:number};
  private dueVersion=0;
  dueList(bucket:string){
    if(this.page!=='invoices')this.filterPlayer=0;
    this.search='';this.menu='';this.page='invoices';this.bucket=bucket;this.showPage(1);
  }
  get practices(){
    const sessions = this.rows('training-sessions').slice().sort((a,b)=>a['starts_at'].localeCompare(b['starts_at']));
    const upcoming = sessions.filter(s=>Date.parse(s['starts_at'])>=Date.now());
    return {title:upcoming.length?'تمرین‌های پیش رو':'تمرین‌های اخیر',items:(upcoming.length?upcoming:sessions.reverse()).slice(0,4)};
  }
  get drafts(){return this.rows('progress-reports').filter(r=>r['status']==='draft');}
  get groups(){
    return [
      {name:'خانه',ids:['dashboard','family']},{name:'آمار',ids:['statistics']},
      {name:'اعضای باشگاه',ids:['players','teams','memberships','coaches']},
      {name:'تمرین و رشد',ids:['drills','training-sessions','evaluations','progress-reports']},
      {name:'امور مالی',ids:['invoices','payments','expenses']},
      {name:'ارتباطات',ids:['feed','notifications']},
      {name:'تنظیمات',ids:['fee-plans','branches','seasons','clubs']}
    ].map(g=>({...g,items:this.nav.filter(n=>g.ids.includes(n.id))})).filter(g=>g.items.length);
  }
  menu='';
  get paidRatio(){
    return this.finance?.invoiced?Math.round(this.finance.paid*100/this.finance.invoiced):0;
  }
  tablePage=1;
  readonly pageSize=40;
  financialCount=0;
  filterPlayer=0;
  unpaid:Row[]=[];
  paymentPlayer=0;
  private generation=0;
  private selectorVersion=0;
  get financial(){return this.page==='invoices'||this.page==='payments';}
  search='';
  get filtered(){
    let items=this.rows(this.currentResource);
    if(this.page==='progress-reports'&&this.reportFilter)items=items.filter(r=>r['status']===this.reportFilter);
    if(this.page==='players'&&this.insuranceFilter)items=items.filter(p=>this.cover(p)===this.insuranceFilter);
    if(this.page==='training-sessions'&&this.teamFilter)items=items.filter(p=>p['team']===this.teamFilter);
    const q=this.search.trim();
    return !q?items:items.filter(row=>String(row['player_name']||row['full_name']||'').includes(q));
  }
  get totalRows(){return this.financial?this.financialCount:this.filtered.length;}
  get tableRows(){
    const rows=this.filtered;
    return this.financial?rows:rows.slice((this.tablePage-1)*this.pageSize,this.tablePage*this.pageSize);
  }
  load(){
    const version=++this.generation;
    this.loading=true;this.error='';this.tablePage=1;
    if(this.canWrite('invoices')) this.loadFinanceSummary(this.selectedClub);
    const calls=Object.fromEntries(this.resources.filter(r=>r!=='payments' && r!=='invoices')
      .map(r=>[r,this.http.get<Row[]>(this.api+r+'/')]));
    forkJoin(calls).subscribe({
      next: result=>{
        if(version!==this.generation)return;
        this.data={...this.data,...result} as Record<Resource,Row[]>;
        this.loading=false;
        if(this.financial)this.showPage(1);
      },
      error:()=>{this.loading=false;this.error='ارتباط با بک‌اند برقرار نشد. اجرای Django را بررسی کنید.';}
    });
  }
  showPage(n:number){
    this.tablePage=n;
    if(!this.financial)return;
    const version=++this.generation;
    const resource=this.currentResource;
    this.loading=true;this.error='';
    const filter=this.filterPlayer?'&player='+this.filterPlayer:'';
    this.http.get<{count:number;results:Row[]}>(this.api+(resource==='invoices'&&this.bucket?'collections/?bucket='+this.bucket+'&page=':resource+'/?page=')+n+filter).subscribe({
      next:r=>{
        if(version!==this.generation)return;
        if(n>1&&!r.results.length){this.showPage(Math.max(1,Math.ceil(r.count/this.pageSize)));return}
        this.data[resource]=r.results;this.financialCount=r.count;this.loading=false;
      },
      error:()=>{
        if(version!==this.generation)return;
        this.data[resource]=[];this.financialCount=0;this.loading=false;this.error='دریافت صفحه مالی انجام نشد.';
      }
    });
  }
  selectPayer(id:number){
    this.paymentPlayer=id;
    const version=++this.selectorVersion;
    this.unpaid=[];delete this.form['invoice'];this.formError='';
    if(!id)return;
    this.http.get<Row[]>(this.api+'invoices/?player='+id).subscribe({
      next:rows=>{
        if(version!==this.selectorVersion)return;
        this.unpaid=rows.filter(r=>r['balance']>0);
        if(!this.unpaid.length)this.formError='مطالبه باز برای این بازیکن وجود ندارد.';
      },
      error:()=>{if(version===this.selectorVersion)this.formError='دریافت مطالبات انجام نشد.';}
    });
  }
  loadFinanceSummary(club: number) {
    const seq=++this.dueVersion;
    if(club)this.http.get<{today:number;late:number;debtors:number}>(this.api+'collections/').subscribe({
      next:d=>{if(seq===this.dueVersion)this.dues=d},
      error:()=>{if(seq===this.dueVersion)this.dues=undefined}
    });
    this.finance = null;
    this.http.get<{invoiced:number; paid:number; outstanding:number; expenses:number; tuition_net:number}>(this.api + 'finance-summary/' + (club ? '?club=' + club : ''))
      .subscribe({next: value => { if (club === this.selectedClub) this.finance = value; }, error: () => { this.finance = null; }});
  }
  openReport(row: Row) { this.selectedReport = row as Report; }
  @ViewChild('studio') studio?:{selectSession(id:number):void};
  startSession=0;
  directInvoice:Row|null=null;
  sessionDesk(row:Row){
    this.go('drills');
    this.startSession=row['id'];
  }
  playerLedger(row:Row){
    this.bucket='';this.menu='';this.page='invoices';this.filterPlayer=row['id'];this.search='';this.notice='';
    this.showPage(1);
  }
  collect(row:Row){
    ++this.selectorVersion;
    this.paidReceipt=null;this.modal='payments';this.directInvoice=row;this.paymentPlayer=row['player'];
    this.formError='';this.unpaid=[row];
    this.form={invoice:row['id'],amount:row['due_amount']??row['balance'],
      paid_on:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran'}).format(new Date())};
  }
  go(page: Page) {
    this.bucket='';
    this.insuranceFilter='';this.reportFilter='';
    if(page==='statistics')this.reportStats();
    this.startSession=0;this.paidReceipt=null;
    this.menu='';
    if(!this.nav.some(n=>n.id===page))return;
    this.search='';this.page=page;this.notice='';this.filterPlayer=0;this.tablePage=1;
    if(!this.loading && !this.error)this.showPage(1);
    else this.load();
  }
  member?:Row;endDate='';
  playerTeams(p:Row){return this.data.memberships.filter(m=>m['player']===p['id'])}
  saveEnd(m:Row){
    this.saving=true;
    this.http.post<{end_date:string}>('/api/membership-end/'+m['id']+'/',{end_date:this.endDate}).subscribe({
      next:r=>{m['end_date']=r.end_date;this.saving=false;this.member=undefined;this.notice='پایان عضویت ثبت شد.'},
      error:()=>{this.saving=false;this.detailError='تاریخ باید از امروز و شروع عضویت زودتر نباشد.'}
    });
  }
  get title() { return this.nav.find(n => n.id === this.page)?.label || ''; }
  get currentResource(): Resource { return this.page==='statistics'||this.page === 'dashboard' || this.page === 'family' || this.page === 'drills' || this.page === 'feed' || this.page === 'notifications' ? 'players' : this.page; }
  get clubName() { return this.data.clubs.find(c => c['id'] === this.selectedClub)?.['name'] || 'همه باشگاه‌ها'; }
  clubOf(r: Resource, row: Row): number {
    if (r === 'clubs') return row['id'];
    if (r === 'training-sessions') {
      const team = this.data.teams.find(t => t['id'] === row['team']);
      return team ? this.clubOf('teams', team) : 0;
    }
    if (r === 'teams') return this.data.branches.find(b => b['id'] === row['branch'])?.['club'] || 0;
    if (r === 'memberships') return this.data.players.find(p => p['id'] === row['player'])?.['club'] || 0;
    if (r === 'evaluations' || r === 'progress-reports') return this.data.players.find(p => p['id'] === row['player'])?.['club'] || 0;
    if (r === 'invoices') return this.data.players.find(p => p['id'] === row['player'])?.['club'] || 0;
    if (r === 'payments') {
      const invoice = this.data.invoices.find(i => i['id'] === row['invoice']);
      return invoice ? this.clubOf('invoices', invoice) : 0;
    }
    return row['club'];
  }
  rows(r: Resource): Row[] {
    if(this.access && this.access.id===this.selectedClub)return this.data[r];
    return this.data[r].filter(row => !this.selectedClub || this.clubOf(r, row) === this.selectedClub);
  }
  get stats() {
    return [
      {label:'بازیکنان', value:this.rows('players').length, icon:'users', caption:'پرونده ثبت‌شده'},
      {label:'تیم‌ها', value:this.rows('teams').length, icon:'flag', caption:'تیم تعریف‌شده'},
      {label:'شعبه‌ها', value:this.rows('branches').length, icon:'building', caption:'شعبه ثبت‌شده'},
      {label:'عضویت‌ها', value:this.rows('memberships').length, icon:'link', caption:'عضویت تیمی'}
    ];
  }
  number(n: number) { return n.toLocaleString('fa-IR'); }
  today = new Intl.DateTimeFormat('fa-IR', {weekday:'long', day:'numeric', month:'long', year:'numeric'}).format(new Date());
  private dates=new Intl.DateTimeFormat('fa-IR', {dateStyle:'medium',timeZone:'UTC'});
  private times=new Intl.DateTimeFormat('fa-IR', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'});
  date(value: string) {
    if (!value) return '—';
    return this.dates.format(new Date(value + 'T12:00:00Z'));
  }
  nameOf(r: Resource, id: number) {
    const row = this.data[r].find(x => x['id'] === id);
    return row?.['name'] || row?.['full_name'] || '—';
  }
  teamCount(id: number) { return this.data.memberships.filter(m => m['team'] === id).length; }
  open(r: Resource) {
    this.paidReceipt=null;this.directInvoice=null;this.modal = r; this.form = {}; this.formError = '';
    if (this.selectedClub) this.form['club'] = this.selectedClub;
    if (r === 'payments') this.selectPayer(this.filterPlayer);
    if (r === 'memberships') this.form['kind'] = 'primary';
    if (r === 'fee-plans') this.form['kind'] = 'monthly';
    this.repeatDays=[];
    if (r === 'training-sessions') this.form['duration_minutes'] = 60;
    if (r === 'evaluations') for (const key of ['technical','tactical','physical','teamwork']) this.form[key] = 3;
    if (r === 'invoices') { if(this.filterPlayer)this.form['player']=this.filterPlayer;this.form['installments']=1; this.form['interval']=30; this.form['quantity'] = 1; this.form['discount'] = 0; }
  }
  expenseClubChanged() {
    if (this.modal === 'expenses') {
      delete this.form['team']; delete this.form['branch']; delete this.form['coach'];
    }
  }
  options(f: Field): {value: string | number; label: string}[] {
    if (f.options === 'feeKind') return [{value:'monthly',label:'ماهانه'},{value:'attendance',label:'به‌ازای هر حضور'},{value:'course',label:'دوره ثابت'},{value:'sessions',label:'بسته جلسات'},{value:'custom',label:'توافقی'}];
    if (f.options === 'invoices') return this.unpaid.map(x => ({
      value:x['id'], label:x['player_name'] + ' · ' + x['plan_name'] + ' · ' + this.date(x['period_start']) + ' · ' + this.number(x['balance']) + ' تومان · #' + this.number(x['id'])
    }));
    if (f.options === 'kind') return [{value:'primary',label:'اصلی'},{value:'guest',label:'مهمان'}];
    if (!f.options) return [];
    let rows = this.rows(f.options);
    if(f.options==='fee-plans') rows=rows.filter(x=>x['kind']!=='attendance');
    if(this.modal==='progress-reports' && f.key==='player' && this.form['team']){
      const ids=new Set(this.data.memberships.filter(m=>m['team']===this.form['team']).map(m=>m['player']));
      rows=rows.filter(p=>ids.has(p['id']));
    }
    if(this.modal==='expenses' && f.options==='teams' && this.form['branch'])rows=rows.filter(t=>t['branch']===this.form['branch']);
    if(f.options==='teams') return rows.map(t=>({value:t['id'],label:[t['branch_name'],t['name'],t['season_name']].join(' · ')}));
    if (this.modal === 'expenses' && (f.key === 'branch' || f.key === 'coach')) {
      rows = rows.filter(x => x['club'] === this.form['club']);
    }
    return rows.map(x => ({value:x['id'],label:x['name'] || x['full_name'] || x['title']}));
  }
  get invoiceTotal(){
    const plan=this.data['fee-plans'].find(x=>x['id']===this.form['plan']);
    if(!plan)return null;
    return plan['unit_amount']*this.form['quantity']-(this.form['discount']||0);
  }
  repeatDays:number[]=[];
  toggleDay(day:number){
    this.repeatDays=this.repeatDays.includes(day)?this.repeatDays.filter(d=>d!==day):[...this.repeatDays,day];
  }
  save(thenPay=false) {
    if (!this.modal || this.saving) return;
    const r = this.modal;
    const payload = {...this.form};
    if(r==='training-sessions'){
      if(this.repeatDays.length)payload['weekdays']=this.repeatDays;
      else delete payload['repeat_until'];
    }
    for (const f of this.fields[r]) {
      if (f.optional && !payload[f.key]) delete payload[f.key];
      if (!f.optional && (payload[f.key] == null || payload[f.key] === '')) {
        this.formError = 'لطفاً همه فیلدهای ضروری را تکمیل کنید.'; return;
      }
    }
    this.saving = true; this.formError = '';
    this.http.post<Row>(this.api + r + '/', payload).subscribe({
      next: row => {
        this.saving=false;this.modal=null;
        if(r==='training-sessions' && this.page==='drills' && this.studio && (row['created_count']??1)===1){
          this.data[r]=[row,...this.data[r]];
          this.studio.selectSession(row['id']);
          this.notice='جلسه ساخته شد. تمرین‌ها را همین‌جا بچینید.';
          return;
        }
        if(r==='invoices'){
          this.page='invoices';this.filterPlayer=row['player'];
          this.bucket='';this.notice='مطالبه ثبت شد.';this.showPage(1);this.loadFinanceSummary(this.selectedClub);
          if(thenPay && row['balance']>0)this.collect(row);
          return;
        }
        if(r==='payments' && this.directInvoice){
          this.directInvoice=null;
          this.paidReceipt=row;this.notice='پرداخت ثبت شد · رسید شماره '+this.number(row['id']);
          this.showPage(this.tablePage);this.loadFinanceSummary(this.selectedClub);
          return;
        }
        if(r==='progress-reports')this.openReport(row);
        this.notice=row['created_count']?this.number(row['created_count'])+' جلسه ثبت شد.':'اطلاعات با موفقیت ثبت شد.';
        this.page=r==='evaluations'||r==='memberships'?(this.page==='teams'?'teams':'players'):r;
        if(r==='training-sessions'){this.week=this.weekStart(this.tehran.format(new Date(row['starts_at'])));this.teamFilter=0;}this.load();
      },
      error: err => {
        this.saving = false;
        const detail = err.error;
        this.formError = detail && typeof detail === 'object'
          ? detail.guardian_email?'ایمیل ولی را به شکل name@example.com وارد کنید.':this.localError(Object.values(detail).flat().join(' · '))
          : 'ثبت اطلاعات انجام نشد. دوباره تلاش کنید.';
      }
    });
  }
  display(r: Resource, row: Row, col: string): string {
    if(col==='teams')return this.playerTeams(row).filter(m=>!m['end_date']||m['end_date']>=this.nowDay()).map(m=>m['team_name']).join('، ')||'—';
    if(col==='insurance_until')return !this.canWrite('players')?'—':this.cover(row)+' · '+this.date(row[col]);
    if(col==='state')return row['reversed_at']?'برگشت خورده · '+row['reason']:row['replaces']?'جایگزین رسید '+row['replaces']:'ثبت شده';
    if(col==='criterion')return row['development']?.criterion||'نیاز به معیار';
    if(col==='review')return row['development']?.review?this.date(row['development'].review):'تعیین نشده';
    if(col==='action')return row['next_steps']||'نیاز به برنامه';
    if (col === 'goal') return row['development']?.goal || '—';
    if (col === 'status') return row[col] === 'published' ? 'منتشرشده' : 'پیش‌نویس';
    if (['technical','tactical','physical','teamwork'].includes(col)) return this.number(row[col]);
    if (col === 'starts_at' && row[col]) return this.times.format(new Date(row[col]));
    if (col === 'duration_minutes') return this.number(row[col]) + ' دقیقه';
    if (col === 'branch_name' || col === 'coach_name') return String(row[col] || '—');
    if (col === 'team') return this.nameOf('teams',row[col]);
    if (col === 'club') return this.nameOf('clubs', row[col]);
    if (col === 'branch') return this.nameOf('branches', row[col]);
    if (col === 'season') return this.nameOf('seasons', row[col]);
    if (col === 'kind') {
      const kinds: Record<string,string> = {primary:'اصلی', guest:'مهمان', monthly:'ماهانه', attendance:'هر حضور', course:'دوره ثابت', sessions:'بسته جلسات', custom:'توافقی'};
      return kinds[row[col]] || row[col];
    }
    if (['unit_amount','total_amount','paid_amount','balance','amount','discount'].includes(col)) return this.number(row[col]) + ' تومان';
    if (col === 'invoice' && row['invoice_label']) return row['invoice_label'];
    if (col === 'invoice') {
      const i = this.data.invoices.find(x => x['id'] === row[col]);
      return i ? i['player_name'] + ' · #' + this.number(i['id']) : '—';
    }
    if (col.includes('date') || ['period_start','period_end','paid_on'].includes(col)) return this.date(row[col]);
    if (col === 'age_group') return 'زیر ' + this.number(row[col]) + ' سال';
    return String(row[col] ?? '—');
  }
  columns: Record<Resource, {key:string; label:string}[]> = {
    expenses: [{key:'title',label:'عنوان'},{key:'team',label:'تیم'},{key:'category',label:'دسته'},{key:'amount',label:'مبلغ'},
      {key:'paid_on',label:'تاریخ'},{key:'branch_name',label:'شعبه'},{key:'coach_name',label:'مربی'},{key:'club',label:'باشگاه'}],
    evaluations: [{key:'player_name',label:'بازیکن'},{key:'session_title',label:'جلسه'},{key:'technical',label:'فنی'},{key:'tactical',label:'تاکتیکی'},{key:'physical',label:'جسمانی'},{key:'teamwork',label:'همکاری'}],
    'progress-reports': [{key:'team_name',label:'تیم'},{key:'player_name',label:'بازیکن'},{key:'period_end',label:'تا تاریخ'},{key:'goal',label:'هدف دوره'},{key:'action',label:'تمرین بعدی'},{key:'criterion',label:'معیار موفقیت'},{key:'review',label:'بازبینی'},{key:'status',label:'وضعیت'}],
    coaches: [{key:'name',label:'نام مربی'},{key:'club',label:'باشگاه'}],
    'training-sessions': [{key:'title',label:'جلسه'},{key:'team_name',label:'تیم'},{key:'coach_name',label:'مربی'},{key:'starts_at',label:'زمان'},{key:'duration_minutes',label:'مدت'}],
    'fee-plans': [{key:'name',label:'نام الگو'},{key:'kind',label:'نوع'},{key:'unit_amount',label:'مبلغ واحد'},{key:'sessions_per_package',label:'جلسات بسته'},{key:'club',label:'باشگاه'}],
    invoices: [{key:'player_name',label:'بازیکن'},{key:'plan_name',label:'الگو'},{key:'period_start',label:'شروع دوره'},{key:'total_amount',label:'مبلغ نهایی'},{key:'paid_amount',label:'پرداخت‌شده'},{key:'balance',label:'مانده'}],
    payments: [{key:'id',label:'رسید'},{key:'state',label:'وضعیت'},{key:'invoice',label:'مطالبه'},{key:'amount',label:'مبلغ'},{key:'paid_on',label:'تاریخ پرداخت'},{key:'reference',label:'شناسه رسید'}],
    clubs: [{key:'name',label:'نام باشگاه'}],
    branches: [{key:'name',label:'نام شعبه'},{key:'club',label:'باشگاه'}],
    seasons: [{key:'name',label:'نام فصل'},{key:'start_date',label:'شروع'},{key:'end_date',label:'پایان'},{key:'club',label:'باشگاه'}],
    teams: [{key:'name',label:'نام تیم'},{key:'age_group',label:'رده سنی'},{key:'branch',label:'شعبه'},{key:'season',label:'فصل'}],
    players: [{key:'full_name',label:'نام بازیکن'},{key:'birth_date',label:'تاریخ تولد'},{key:'teams',label:'عضویت تیم'},{key:'insurance_until',label:'بیمه ورزشی'}],
    memberships: [{key:'player_name',label:'بازیکن'},{key:'team_name',label:'تیم'},{key:'kind',label:'نوع عضویت'},{key:'start_date',label:'شروع'}]
  };
}
