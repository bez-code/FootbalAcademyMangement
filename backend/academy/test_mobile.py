from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from .models import Club, ClubAccess, MobileChallenge, MobileIdentity


class MobileTests(TestCase):
    def setUp(self):
        cache.clear()
        self.api = APIClient(enforce_csrf_checks=True)
        self.api.get('/api/session/')
        self.phone = '09120000000'
        mocked = patch('academy.mobile.deliver')
        self.delivery = mocked.start()
        self.addCleanup(mocked.stop)
        self.addCleanup(cache.clear)

    def send(self, code=None, **data):
        url = '/api/mobile/request/' if code is None else '/api/mobile/verify/'
        if code is not None:
            data['code'] = code
        data.setdefault('phone', self.phone)
        return self.api.post(url, data, format='json', HTTP_X_CSRFTOKEN=self.api.cookies['csrftoken'].value)

    def issue(self, **data):
        response = self.send(**data)
        self.assertEqual(response.status_code, 200, response.content)
        code = self.delivery.call_args.args[1]
        self.assertNotIn(code, response.content.decode())
        return code

    def advance(self):
        MobileChallenge.objects.update(requested=timezone.now()-timedelta(seconds=61))

    def test_registration_login_and_replay(self):
        code = self.issue(phone='+۹۸۹۱۲۰۰۰۰۰۰۰')
        self.assertFalse(User.objects.exists())
        self.assertEqual(self.send(code.translate(str.maketrans('0123456789','۰۱۲۳۴۵۶۷۸۹'))).status_code, 200)
        account = self.api.get('/api/session/').json()
        self.assertEqual(account['clubs'], [])
        self.assertFalse(User.objects.get().has_usable_password())
        self.assertEqual(self.api.get('/api/players/', HTTP_X_CLUB='1').status_code, 403)
        self.api.logout()
        self.api.get('/api/session/')
        self.assertEqual(self.send(code).status_code, 400)
        self.advance()
        self.assertEqual(self.send(self.issue()).status_code, 200)
        self.assertEqual(self.api.get('/api/session/').json()['username'], account['username'])
        self.assertEqual(User.objects.count(), 1)

    def test_link_requires_password_and_cannot_login_with_link_code(self):
        user = User.objects.create_user('existing', password='fake-test-pass')
        ClubAccess.objects.create(user=user, club=Club.objects.create(name='A'), role='manager')
        self.api.force_authenticate(user)
        self.assertEqual(self.send(password='wrong').status_code,400)
        code = self.issue(password='fake-test-pass')
        other = APIClient()
        self.assertEqual(other.post('/api/mobile/verify/',{'phone':self.phone,'code':code}).status_code,400)
        self.assertEqual(self.send(code).status_code,200)
        self.assertEqual(MobileIdentity.objects.get().user, user)
        self.api.force_authenticate(None)
        self.api.get('/api/session/')
        self.advance()
        self.assertEqual(self.send(self.issue()).status_code,200)
        self.assertEqual(self.api.get('/api/session/').json()['clubs'][0]['role'],'manager')

    def test_expiry_retry_and_resend(self):
        with patch('academy.mobile.secrets.randbelow', side_effect=[123456,123455,654321]):
            old = self.issue()
            self.assertEqual(self.send().status_code,429)
            self.advance()
            new = self.issue()
        self.assertEqual(self.send(old).status_code,400)
        MobileChallenge.objects.update(expires=timezone.now())
        self.assertEqual(self.send(new).status_code,400)

    def test_attempt_limit(self):
        code = self.issue()
        for _ in range(5):
            self.assertEqual(self.send('111111' if code != '111111' else '222222').status_code,400)
        self.assertEqual(self.send(code).status_code,400)
        self.assertFalse(User.objects.exists())

    def test_invalid_input_and_csrf(self):
        self.assertEqual(self.send(phone='123').status_code,400)
        self.assertEqual(self.api.post('/api/mobile/request/',{'phone':self.phone}).status_code,403)
        self.delivery.assert_not_called()

    def test_delivery_failure_invalidates_challenge(self):
        self.delivery.side_effect = OSError()
        self.assertEqual(self.send().status_code,503)
        self.assertEqual(self.send(self.delivery.call_args.args[1]).status_code,400)

    def test_existing_phone_not_reassigned(self):
        first = User.objects.create_user('first')
        MobileIdentity.objects.create(user=first,phone=self.phone)
        second = User.objects.create_user('second',password='fake-test-pass')
        self.api.force_authenticate(second)
        code = self.issue(password='fake-test-pass')
        self.assertEqual(self.send(code).status_code,400)
        self.assertEqual(MobileIdentity.objects.get().user,first)

    def test_hourly_limit(self):
        for _ in range(5):
            self.issue()
            self.advance()
        self.assertEqual(self.send().status_code,429)
        self.assertEqual(self.delivery.call_count,5)

    def test_disabled_user_cannot_login(self):
        user=User.objects.create_user('inactive',is_active=False)
        MobileIdentity.objects.create(user=user, phone=self.phone)
        self.assertEqual(self.send(self.issue()).status_code,400)
        self.assertIsNone(self.api.get('/api/session/').json()['username'])


class DeliveryTests(TestCase):
    @override_settings(OTP_MODE='console', DEBUG=False)
    def test_console_disabled_without_debug(self):
        from .mobile import deliver
        with self.assertRaises(OSError):
            deliver('09120000000','123456')

    @override_settings(OTP_MODE='gateway', OTP_GATEWAY='https://example.invalid/send', OTP_TOKEN='fake')
    @patch('academy.mobile.build_opener')
    def test_gateway_contract(self, opener):
        from .mobile import deliver
        import json
        send = opener.return_value.open
        send.return_value.__enter__.return_value.status = 202
        deliver('09120000000','012345')
        req = send.call_args.args[0]
        self.assertEqual(req.full_url, 'https://example.invalid/send')
        self.assertEqual(req.get_header('Authorization'),'Bearer fake')
        self.assertEqual(json.loads(req.data),dict(phone='09120000000',code='012345'))
