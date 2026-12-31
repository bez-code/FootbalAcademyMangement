import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subscription, timer } from 'rxjs';

interface Message {
  id:number; name:string; player_id:number; title:string; body:string;
  created_at:string; starts_at:string|null; read_at:string|null; busy?:boolean;
}

@Component({
  selector:'app-inbox', standalone:true,
  template:`
    <section>
      <header>
        <button (click)="open=!open" [attr.aria-expanded]="open">
          اعلان‌های خانواده · <b aria-live="polite">{{unread.toLocaleString('fa-IR')}} خوانده‌نشده</b>
          {{open?'▲':'▼'}}
        </button>
        <button (click)="load()">به‌روزرسانی اعلان‌ها</button>
      </header>
      @if(error){<p role="alert">{{error}}</p>}
      @if(open){
        <div>
          @for(m of messages; track m.id){
            <article [class.new]="!m.read_at">
              <small>{{m.name}} · {{stamp(m.created_at)}}</small>
              <h3>{{m.title}}</h3>
              <p>{{m.body}}</p>
              @if(m.starts_at){<p>شروع به وقت تهران · {{stamp(m.starts_at)}}</p>}
              @if(!m.read_at){
                <button [disabled]="m.busy" (click)="read(m)">علامت‌گذاری به‌عنوان خوانده‌شده</button>
              } @else {<small>خوانده شده</small>}
            </article>
          } @empty {<p>اعلانی برای نمایش وجود ندارد.</p>}
        </div>
      }
    </section>
  `,
  styles:[`
    section{margin-bottom:16px;border:1px solid #cce3da;border-radius:16px;background:white;padding:12px}
    header{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px}
    button{color:#08634f;border:0;border-radius:10px;padding:10px;background:#e8f6f0;cursor:pointer}
    div{max-height:26rem;overflow:auto}
    article{padding:14px;border-top:1px solid #ddd;margin-top:10px;overflow-wrap:anywhere}
    .new{border-inline-start:4px solid #087c69;background:#f6faf8}
    h3,p{font-size:15px;margin:6px 0;white-space:pre-wrap}
    small{color:#425f5b}
  `]
})
export class InboxComponent implements OnInit, OnDestroy {
  messages:Message[]=[];
  open=false;
  error='';
  private requests=new Subscription();
  private version=0;
  private clock=new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'});
  constructor(private http:HttpClient){}
  get unread(){return this.messages.filter(m=>!m.read_at).length;}
  stamp(s:string){return this.clock.format(new Date(s));}
  ngOnInit(){
    this.load();
    this.requests.add(timer(60000,60000).subscribe(()=>{if(!document.hidden)this.load();}));
  }
  ngOnDestroy(){this.requests.unsubscribe();}
  load(){
    const n=++this.version;
    this.requests.add(this.http.get<Message[]>('/api/inbox/').subscribe({
      next:rows=>{if(n===this.version){this.messages=rows;this.error='';}},
      error:()=>{if(n===this.version){this.messages=[];this.error='دریافت اعلان‌ها انجام نشد.';}}
    }));
  }
  read(m:Message){
    if(m.busy || m.read_at)return;
    m.busy=true;
    this.requests.add(this.http.post('/api/inbox/'+m.id+'/read/',{}).subscribe({
      next:()=>this.load(),
      error:()=>{m.busy=false;this.error='ثبت وضعیت انجام نشد. اعلان‌ها را به‌روز کنید.';}
    }));
  }
}
