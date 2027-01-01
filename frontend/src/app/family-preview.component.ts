import {DrillsComponent} from './drills.component';
import { PlayerProfileComponent, Skill } from './player-profile.component';
import { Component, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Report, ReportDetailComponent } from './report-detail.component';

interface Practice { open?:boolean; version?:number; attending?:boolean|null; busy?:boolean; failed?:boolean;
  id:number; title:string; team:string; branch:string; coach:string; starts_at:string; minutes:number;
}
interface Post {
  id:number; kind:string; title:string; body:string; media_url:string; coach_name:string;
  published_at:string; read_at:string|null; saving?:boolean; failed?:boolean;
}
interface Dashboard {
  tests:Skill[];
  feed:Post[]; can_confirm:boolean;
  player:number; schedule:Practice[]; history:(Practice & {status:string})[];
  fees:{schedule:{amount:number;due:string;balance:number}[];id:number;plan:string;start:string;end:string;total:number;paid:number;balance:number}[];
  balance:number; reports:Report[];
}
@Component({
  selector:'app-family-preview', standalone:true, imports:[DrillsComponent,PlayerProfileComponent,FormsModule,ReportDetailComponent],
  templateUrl:'./family-preview.component.html', styleUrl:'./family-preview.component.css'
})
export class FamilyPreviewComponent implements OnChanges {
  private dates = new Intl.DateTimeFormat('fa-IR', {dateStyle:'medium', timeZone:'UTC'});
  private times = new Intl.DateTimeFormat('fa-IR', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'});
  date(day:string) { return this.dates.format(new Date(day+'T12:00:00Z')); }
  time(value:string) { return this.times.format(new Date(value)); }
  num(n:number) { return n.toLocaleString('fa-IR'); }
  labels:Record<string,string>={present:'حاضر',late:'تأخیر',absent:'غایب',excused:'غیبت موجه',unknown:'ثبت نشده'};
  @Input() players: Record<string, any>[] = [];
  profileOpen=false;
  section=0;
  playerId = 0;
  dashboard: Dashboard | null = null;
  selected: Report | null = null;
  error = '';
  loading = false;
  private request = 0;
  get requiredReply(){
    const now=Date.now();
    return this.dashboard?.schedule.find(s=>s.open&&s.attending==null&&Date.parse(s.starts_at)>now&&Date.parse(s.starts_at)<=now+86400000);
  }
  respond(s:Practice,attending:boolean){
    s.busy=true;s.failed=false;
    this.http.post('/api/family/'+this.playerId+'/reply/'+s.id+'/',{attending,version:s.version}).subscribe({
      next:()=>{s.busy=false;s.attending=attending},error:()=>{s.busy=false;s.failed=true}
    });
  }
  constructor(private http:HttpClient) {}
  ngOnChanges() {
    if (!this.playerId || !this.players.some(p=>p["id"]===this.playerId)) this.choose(this.players[0]?.["id"] || 0);
  }
  confirm(post:Post) {
    if (!this.dashboard?.can_confirm || post.saving || post.read_at) return;
    post.saving=true; post.failed=false;
    this.http.post<{read_at:string}>('/api/family/players/'+this.playerId+'/feed/'+post.id+'/read/',{}).subscribe({
      next:r=>{post.saving=false; post.read_at=r.read_at;},
      error:()=>{post.saving=false; post.failed=true;}
    });
  }
  choose(id:number) {
    this.section=0;this.profileOpen=false;this.playerId=id; this.dashboard=null; this.selected=null; this.error=''; this.loading=!!id;
    const request=++this.request;
    if (!id) return;
    this.http.get<Dashboard>('/api/family/players/'+id+'/').subscribe({
      next:data=>{
        if(request!==this.request) return;
        this.loading=false;
        if(data.player===id) this.dashboard=data;
        else this.error='اطلاعات بازیکن مطابقت ندارد.';
      },
      error:()=>{if(request===this.request){this.loading=false;this.error='اطلاعات در دسترس نیست. دسترسی را با مدیر بررسی کنید.';}}
    });
  }
}
