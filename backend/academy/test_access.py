from django.test import TestCase
from django.contrib.auth.models import User
from rest_framework.test import APIClient
from .models import Club, ClubAccess, Player, ProgressReport, ClubExpense, Branch, Coach


class AccessTests(TestCase):
    def setUp(self):
        self.api = APIClient()
        self.a, self.b = [Club.objects.create(name=x) for x in "AB"]
        self.u = User.objects.create_user("manager")
        self.grant = ClubAccess.objects.create(user=self.u, club=self.a, role="manager")
        self.api.force_authenticate(self.u)
        self.api.credentials(HTTP_X_CLUB=str(self.a.pk))
        self.players = [Player.objects.create(club=c, full_name=str(i), birth_date="2014-01-01")
                        for i,c in enumerate([self.a,self.a,self.b])]

    def post(self, url, **data):
        return self.api.post('/api/'+url+'/', data, format='json')

    def test_denies_anonymous_missing_and_unassigned(self):
        self.assertEqual(APIClient().get('/api/players/').status_code,403)
        for value in ['',str(self.b.pk),'bad']:
            self.api.credentials(HTTP_X_CLUB=value)
            self.assertEqual(self.api.get('/api/players/').status_code,403)
        self.assertEqual(self.post('clubs',name='C').status_code,403)

    def test_lists_summaries_and_foreign_keys(self):
        self.assertEqual(len(self.api.get('/api/players/').json()),2)
        self.assertEqual(self.api.get('/api/summary/').json()['players'],2)
        ClubExpense.objects.create(club=self.b,title='test',category='test',paid_on='2026-01-01',amount=10)
        self.assertEqual(self.api.get('/api/finance-summary/').json()['expenses'],0)
        self.assertEqual(self.post('branches',club=self.b.pk,name='wrong').status_code,400)
        self.assertEqual(self.post('branches',club=self.a.pk,name='right').status_code,201)
        self.assertEqual(Branch.objects.count(),1)
        coach = Coach.objects.create(club=self.b,name='other')
        self.assertEqual(self.post('expenses',club=self.a.pk,title='x',category='x',amount=1,
                                   paid_on='2026-04-02',coach=coach.pk).status_code,400)

    def test_separate_roles_and_revocation(self):
        grant=ClubAccess.objects.create(user=self.u,club=self.b,role='staff',features=['finance'])
        self.api.credentials(HTTP_X_CLUB=str(self.b.pk))
        self.assertEqual(self.api.get('/api/finance-summary/').status_code,200)
        for path in ('accounts','training-sessions','feed-posts','notification-batches'):
            self.assertEqual(self.api.get('/api/'+path+'/').status_code,403)
        self.assertEqual(self.post('players').status_code,403)
        self.assertNotIn('guardian_phone',self.api.get('/api/players/').json()[0])
        grant.delete()
        self.assertEqual(self.api.get('/api/finance-summary/').status_code,403)

    def test_family_reports_and_actions(self):
        self.grant.role='family'
        self.grant.save()
        self.grant.children.add(self.players[0])
        for p in self.players:
            for status in ('draft','published'):
                ProgressReport.objects.create(player=p,status=status,period_start='2026-01-01',period_end='2026-01-31')
            rows=self.api.get('/api/family-reports/',{'player':p.pk}).json()
            self.assertEqual(len(rows),int(p==self.players[0]))
        self.assertEqual(len(self.api.get('/api/players/').json()),1)
        self.assertEqual(self.api.get('/api/progress-reports/').status_code,403)
        self.assertEqual(self.api.get('/api/finance-summary/').status_code,403)
        self.grant.role='manager'
        self.grant.save()
        other=ProgressReport.objects.filter(player=self.players[-1]).first()
        self.assertEqual(self.post(f'progress-reports/{other.id}/publish').status_code,404)

    def test_manage_accounts_without_resetting_another_clubs_user(self):
        other=User.objects.create_user('other')
        ClubAccess.objects.create(user=other,club=self.b,role='manager')
        self.assertEqual(self.post('accounts',username='other',role='staff',password='fictional-long-pass').status_code,400)
        self.assertEqual(self.post('accounts',username='other',role='family',children=[self.players[-1].pk]).status_code,400)
        self.assertEqual(self.post('accounts',username='other',role='staff',features=['training']).status_code,200)
        self.assertEqual(self.post('accounts',username='manager',role='remove').status_code,403)
        self.assertEqual(self.post('accounts',username='other',role='remove').status_code,200)
        self.assertEqual(ClubAccess.objects.get(user=other).club,self.b)

    def test_session_csrf_and_logout(self):
        self.assertEqual(self.post('accounts',username='newuser',role='staff',features=['finance'],
                                   password='fictional-long-pass').status_code,200)
        c=APIClient(enforce_csrf_checks=True)
        url='/api/session/'
        payload={'username':'newuser','password':'fictional-long-pass'}
        self.assertEqual(c.post(url,payload).status_code,403)
        c.get(url)
        result=c.post(url,payload,HTTP_X_CSRFTOKEN=c.cookies['csrftoken'].value)
        self.assertEqual(result.status_code,200,result.content)
        self.assertIn('invoices',result.json()['clubs'][0]['write'])
        c.credentials(HTTP_X_CLUB=str(self.a.pk))
        self.assertEqual(c.get('/api/invoices/').status_code,200)
        self.assertEqual(c.post(url,{'logout':True},format='json',HTTP_X_CSRFTOKEN=c.cookies['csrftoken'].value).status_code,200)
        self.assertEqual(c.get('/api/invoices/').status_code,403)

    def test_staff_cannot_grant_access_or_use_foreign_team(self):
        from .models import Team, Season, NotificationBatch
        self.grant.role = 'staff'
        self.grant.features = ['notify']
        self.grant.save()
        self.assertEqual(self.post('accounts',username='manager',role='manager').status_code,403)
        branch = Branch.objects.create(club=self.b,name='South')
        season = Season.objects.create(club=self.b,name='Season',start_date='2026-01-01',end_date='2026-12-31')
        team = Team.objects.create(branch=branch,season=season,name='Team',age_group=12)
        for endpoint in ['notification-batches','notification-batches/preview']:
            result = self.post(endpoint,club=self.a.pk,teams=[team.pk],channel='sms',title='test',body='sample')
            self.assertEqual(result.status_code,400)
        self.assertFalse(NotificationBatch.objects.exists())
        self.assertEqual(self.api.get('/api/teams/').json(),[])
        self.assertEqual(self.post('teams').status_code,403)

    def test_manager_changes_feature_set_without_new_login(self):
        staff = User.objects.create_user('assistant')
        client = APIClient()
        client.force_authenticate(staff)
        client.credentials(HTTP_X_CLUB=str(self.a.pk))
        for feature in ['training','finance']:
            self.assertEqual(self.post('accounts',username='assistant',role='staff',features=[feature]).status_code,200)
            self.assertEqual(client.get('/api/training-sessions/').status_code,200 if feature=='training' else 403)
            self.assertEqual(client.get('/api/payments/').status_code,200 if feature=='finance' else 403)
