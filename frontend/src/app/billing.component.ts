import {PersianDateComponent} from './persian-date.component';
import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';

type Row = Record<string,any>;
@Component({
  selector:'app-billing', standalone:true, imports:[PersianDateComponent,FormsModule],
  templateUrl:'./billing.component.html', styleUrl:'./billing.component.css'
})
export class BillingComponent implements OnInit {
  @Input() club=0;
  @Input() plans:Row[]=[];
  @Input() teams:Row[]=[];
  @Input() players:Row[]=[];
  @Input() reporting=false;
  @Output() changed=new EventEmitter<string>();
  rows:Row[]=[];
  draft={cycle_days:0,plan:0,team:0,player:null,start:'',end:'',installments:1,interval:30,discount:0,percent:0};
  busy=false;
  error='';
  composing=false;
  constructor(private http:HttpClient){}
  get query(){return '?club='+this.club;}
  get plan(){return this.plans.find(p=>p['id']===this.draft.plan);}
  get net(){
    const unit=this.plan?.['unit_amount'] || 0;
    return unit-this.draft.discount-Math.floor(unit*this.draft.percent/100);
  }
  get groups(){
    return Array.from(new Set(this.rows.map(r=>r['branch']))).map(branch=>{
      const rows=this.rows.filter(r=>r['branch']===branch);
      const total=(key:string)=>rows.reduce((sum,r)=>sum+r[key],0);
      return {branch,rows,billed:total('billed'),paid:total('paid'),balance:total('balance'),spent:total('spent')};
    });
  }
  name(rows:Row[],id:number){
    const row=rows.find(p=>p['id']===id);
    return row?.['name'] || row?.['full_name'] || '—';
  }
  date(d:string){return new Date(d+'T12:00:00Z').toLocaleDateString('fa-IR',{timeZone:'UTC'});}
  n(value:number){return value.toLocaleString('fa-IR');}
  ngOnInit(){
    if(!this.club)return;
    this.http.get<Row[]>((this.reporting?'/api/tuition-report/':'/api/billing/')+this.query)
      .subscribe({next:r=>this.rows=r,error:e=>this.fail(e)});
  }
  fail(e:any){
    this.busy=false;
    this.error=e.error && typeof e.error==='object' && !(e.error instanceof Blob)
      ? Object.values(e.error).flat().join(' · ') : 'عملیات انجام نشد.';
  }
  submit(action:'create'|'issue'|'stop',id?:number){
    if(this.busy)return;
    if(action==='stop' && !confirm('صدور بعدی متوقف شود؟ مطالبات قبلی حفظ می‌شوند.'))return;
    if(action==='create' && !confirm('صدور خودکار از ابتدای بازه فعال شود؟ دوره‌های گذشته و ماه‌های ناقص نیز محاسبه می‌شوند.'))return;
    this.busy=true;this.error='';
    const part=action==='create'?'':id+'/'+action+'/';
    this.http.post<{created:number}>('/api/billing/'+part+this.query,action==='create'?
      {...this.draft,cycle_days:this.plan?.['kind']==='custom'?this.draft.cycle_days:0}:{}).subscribe({
      next:r=>this.changed.emit(action==='create'?'برنامه فعال شد. برای اجرا پیش از نوبت خودکار، «صدور اکنون» را بزنید.':
        action==='stop'?'برنامه متوقف شد.':this.n(r.created)+' مطالبه جدید ثبت شد.'),
      error:e=>this.fail(e)
    });
  }
  download(){
    this.busy=true;
    this.http.get('/api/tuition-report/'+this.query+'&export=xlsx',{responseType:'blob'}).subscribe({
      next:blob=>{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(blob);link.download='football-yar.xlsx';link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);this.busy=false;
      },error:e=>this.fail(e)
    });
  }
}
