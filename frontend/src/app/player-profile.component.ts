import {FyButton} from './button.component';
import { Component, EventEmitter, Input, Output, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

export interface Skill {
  key:string; label:string; unit:string; lower:boolean; minimum:number|string; maximum:number|string; protocol?:string;
}
export const standard:Skill[]=[
  {key:'sprint20',label:'دوی ۲۰ متر',unit:'ثانیه',lower:true,minimum:1,maximum:999.99},
  {key:'juggling',label:'روپایی پیوسته',unit:'ضربه',lower:false,minimum:0,maximum:99999},
  {key:'controls',label:'کنترل صحیح',unit:'از ۱۰ پاس',lower:false,minimum:0,maximum:10}
];
interface Sample {day:string; values:number[]}
interface Series {
  attendance?:{title:string;day:string;status:string}[]; team:string; season:string; samples:Sample[];
  records:{day:string;values:Record<string,number>}[];
}
interface Profile {name:string;groups:Series[];tests:Skill[]}

@Component({
  selector:'app-player-profile',standalone:true,imports:[FyButton,FormsModule],
  templateUrl:'./player-profile.component.html',styleUrl:'./player-profile.component.css'
})
export class PlayerProfileComponent implements OnInit {
  @Input() observations:Record<string,any>[]=[];
  @Output() assess=new EventEmitter<number>();
  states:Record<string,string>={present:'حاضر',late:'تأخیر',excused:'غیبت موجه',absent:'غایب'};
  @Input() player=0;
  @Input() family=false;
  @Output() closed=new EventEmitter<void>();
  profile?:Profile;
  tests:Skill[]=[];
  draft={label:'',unit:'',lower:false,minimum:0,maximum:100,protocol:''};
  error='';busy=false;
  index=0;
  metric=-1;
  labels=['فنی','تاکتیکی','جسمانی','همکاری'];
  constructor(private http:HttpClient){}
  ngOnInit(){
    if(!this.player){
      this.http.get<Skill[]>('/api/skill-tests/').subscribe({next:t=>this.tests=t,error:()=>this.error='دریافت آزمون‌ها انجام نشد.'});
      return;
    }
    this.http.get<Profile>('/api/'+(this.family?'family/':'')+'players/'+this.player+'/profile/').subscribe({
      next:p=>{this.profile=p;this.tests=[...standard,...p.tests];
        this.index=Math.max(0,p.groups.findIndex(g=>g.samples.length||g.records.length));},
      error:()=>this.error='پروفایل در دسترس نیست.'
    });
  }
  create(){
    if(this.busy)return;
    this.busy=true;this.error='';
    this.http.post<Skill>('/api/skill-tests/',this.draft).subscribe({
      next:t=>{this.tests=[...this.tests,t];this.busy=false;this.draft={label:'',unit:'',lower:false,minimum:0,maximum:100,protocol:''};},
      error:e=>{this.error=e.error?.detail || 'نام، واحد و حدود عددی آزمون را بررسی کنید.';this.busy=false;}
    });
  }
  get group(){return this.profile?.groups[this.index];}
  num(n:number){return n.toLocaleString('fa-IR',{maximumFractionDigits:2});}
  date(day:string){return new Date(day+'T12:00:00Z').toLocaleDateString('fa-IR');}
  radar(v:number[]){return [[125,113-v[0]*16],[125+v[1]*16,113],[125,113+v[2]*16],[125-v[3]*16,113]].map(a=>a.join(',')).join(' ');}
  score(s:Sample){return this.metric<0?s.values.reduce((a,b)=>a+b,0)/4:s.values[this.metric];}
  get points(){
    const samples=this.group?.samples||[];
    if(!samples.length)return [];
    const start=Date.parse(samples[0].day);
    const span=Date.parse(samples[samples.length-1].day)-start;
    return samples.map(s=>({x:span?32+340*(Date.parse(s.day)-start)/span:202,
      y:154-this.score(s)*27,day:s.day,value:this.score(s)}));
  }
  get line(){return this.points.map(p=>p.x+','+p.y).join(' ');}
  get results(){
    return this.tests.flatMap(t=>{
      const rows=(this.group?.records||[]).filter(r=>r.values[t.key]!=null);
      if(!rows.length)return [];
      const best=rows.reduce((a,b)=>(t.lower?b.values[t.key]<a.values[t.key]:b.values[t.key]>a.values[t.key])?b:a);
      return [{...t,best:best.values[t.key],day:best.day,last:rows[rows.length-1].values[t.key]}];
    });
  }
}
