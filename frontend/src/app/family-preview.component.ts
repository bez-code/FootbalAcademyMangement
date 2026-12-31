import { Component, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Report, ReportDetailComponent } from './report-detail.component';

interface Practice {
  id:number; title:string; team:string; branch:string; coach:string; starts_at:string; minutes:number;
}
interface Dashboard {
  player:number; schedule:Practice[]; history:(Practice & {status:string})[];
  fees:{id:number;plan:string;start:string;end:string;total:number;paid:number;balance:number}[];
  balance:number; reports:Report[];
}
@Component({
  selector:'app-family-preview', standalone:true, imports:[FormsModule,ReportDetailComponent],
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
  playerId = 0;
  dashboard: Dashboard | null = null;
  selected: Report | null = null;
  error = '';
  loading = false;
  private request = 0;
  constructor(private http:HttpClient) {}
  ngOnChanges() {
    if (!this.playerId || !this.players.some(p=>p["id"]===this.playerId)) this.choose(this.players[0]?.["id"] || 0);
  }
  choose(id:number) {
    this.playerId=id; this.dashboard=null; this.selected=null; this.error=''; this.loading=!!id;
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
