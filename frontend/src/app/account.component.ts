import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AppComponent } from './app.component';

type Club = {id:number,name:string,role:string,read:string[],write:string[]};
type Profile = {can_link:boolean,username:string,platform:boolean,clubs:Club[]};
type Account = {username:string,role:string,features:string[],teams:number[],children:number[]};
@Component({
  selector:'app-portal', standalone:true, imports:[FormsModule,AppComponent],
  templateUrl:'./account.component.html', styleUrl:'./account.component.css'
})
export class AccountComponent {
  profile?:Profile;
  club?:Club;
  accounts:Account[]=[];
  teams:{id:number,name:string,branch_name:string,season_name:string}[]=[];
  toggleTeam(id:number,checked:boolean) {
    this.form.teams=checked ? [...this.form.teams,id] : this.form.teams.filter(x=>x!==id);
  }
  players:{id:number,full_name:string}[]=[];
  roles:Record<string,string>={manager:'مدیر باشگاه',staff:'کارمند',family:'خانواده یا بازیکن'};
  options = [{id:'members',name:'مدیریت اعضا'},{id:'training',name:'مربی تیم · تمرین و گزارش'},
    {id:'finance',name:'امور مالی'},{id:'feed',name:'فید آموزشی'},{id:'notify',name:'اطلاع‌رسانی'}];
  loginName=''; password=''; newClub=''; error=''; managing=false; busy=false;
  form:Account={username:'',role:'staff',features:[],teams:[],children:[]};
  constructor(private http:HttpClient) {
    http.get<Profile>('/api/session/').subscribe({next:p=>{
      this.profile=p;
      this.club=p.clubs?.find(c=>String(c.id)===sessionStorage.getItem('club'));
      if (!this.club && p.clubs?.length===1) {
        this.club=p.clubs[0];sessionStorage.setItem('club',String(this.club.id));
      }
    },error:()=>this.error='اتصال به سرور برقرار نشد.'});
  }
  select(id:string) { sessionStorage.setItem('club',id); location.reload(); }
  fail= (e:any)=>{this.busy=false;this.error=e.error?.detail || e.error?.[0] || 'اطلاعات و مجوز دسترسی را بررسی کنید.';};
  mobile=false; phone=''; code=''; sent=false; local=false; linkPassword='';
  switchMode(){
    this.mobile=!this.mobile; this.error=''; this.code=''; this.sent=false;
    this.password=''; this.linkPassword='';
  }
  otp(resend=false){
    if(this.busy) return;
    this.error='';this.busy=true;
    const verify=this.sent && !resend;
    const payload=verify ? {phone:this.phone,code:this.code} : {phone:this.phone,password:this.linkPassword};
    this.http.post<{local:boolean}>('/api/mobile/'+(verify?'verify':'request')+'/',payload).subscribe({
      next:r=>{
        if(verify){ location.reload();return; }
        this.busy=false;this.local=r.local;this.sent=true;this.code='';
      },
      error:e=>{
        this.fail(e);
        if(e.status===429)this.error='تعداد درخواست‌ها زیاد است. برای ارسال مجدد حداقل یک دقیقه صبر کنید.';
      }
    });
  }
  session(logout=false) {
    this.busy=true;
    this.http.post('/api/session/',logout?{logout:true}:{username:this.loginName,password:this.password})
      .subscribe({next:()=>this.select(''),error:this.fail});
  }
  createClub() {
    this.busy=true;
    this.http.post<Club>('/api/clubs/',{name:this.newClub}).subscribe({next:c=>this.select(String(c.id)),error:this.fail});
  }
  edit(a?:Account) {
    this.error=''; this.password='';
    this.form=a?structuredClone(a):{username:'',role:'staff',features:[],teams:[],children:[]};
  }
  manage() {
    this.managing=!this.managing;this.edit();
    if (!this.managing) return;
    this.http.get<Account[]>('/api/accounts/').subscribe({next:r=>this.accounts=r,error:this.fail});
    this.http.get<typeof this.teams>('/api/teams/').subscribe({next:r=>this.teams=r,error:this.fail});
    this.http.get<typeof this.players>('/api/players/').subscribe({next:r=>this.players=r,error:this.fail});
  }
  save(remove=false) {
    if(remove && !confirm('دسترسی این حساب به همین باشگاه قطع شود؟')) return;
    this.busy=true;
    const body={...this.form,role:remove?'remove':this.form.role,password:this.password||undefined};
    this.http.post<Account[]>('/api/accounts/',body).subscribe({next:r=>{
      this.accounts=r;this.busy=false;this.edit();
    },error:this.fail});
  }
}
