import {HttpClient} from '@angular/common/http';
import {EMPTY, Subject, Subscription, catchError, concatMap, tap} from 'rxjs';

export class PrivateDraft {
  status='';
  private timer?:ReturnType<typeof setTimeout>;
  private read?:Subscription;
  private writes=new Subject<string>();
  private previous='null';
  private ready=false;
  constructor(http:HttpClient,url:string,private snapshot:()=>object|null,restore:(data:any)=>void){
    this.writes.pipe(concatMap(json=>
      (json==='null'?http.delete(url):http.put(url,JSON.parse(json))).pipe(
        tap(()=>{if(json===this.previous)this.status=json==='null'?'':'پیش‌نویس شخصی ذخیره شد'}),
        catchError(()=>{this.previous='';this.status='ذخیره نشد؛ اتصال را بررسی کنید.';return EMPTY})
      )
    )).subscribe();
    this.read=http.get<{payload:any}>(url).subscribe({
      next:r=>{
        if(r.payload){
          this.previous=JSON.stringify(r.payload);
          restore(r.payload);
          this.status='پیش‌نویس شخصی بازیابی شد';
        }
        this.ready=true;
        this.queue();
      },
      error:()=>this.status='بازیابی انجام نشد؛ ذخیره خودکار غیرفعال است.'
    });
  }
  queue(){
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.flush(),650);
  }
  flush(){
    if(!this.ready)return;
    const value=JSON.stringify(this.snapshot());
    if(value===this.previous)return;
    this.previous=value;
    this.status='در حال ذخیره…';
    this.writes.next(value);
  }
  close(){
    clearTimeout(this.timer);
    this.read?.unsubscribe();
    this.flush();
    this.writes.complete();
  }
}
