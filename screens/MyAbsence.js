const React = require('react');
const { View, Text, TextInput, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 27, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 18 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 15, padding: 16, marginBottom: 10 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  text: { color: tokens.textPrimary, textAlign: 'right', fontSize: 15 },
  muted: { color: tokens.textSecondary, textAlign: 'right', marginTop: 5, fontSize: 13 },
  input: { color: tokens.textPrimary, backgroundColor: tokens.backgroundColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 10, padding: 11, textAlign: 'right', marginTop: 8 },
  button: { backgroundColor: tokens.primaryColor, borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 10 },
  buttonText: { color: tokens.onAccentColor, fontWeight: '700' },
  error: { color: tokens.dangerColor, textAlign: 'right', marginVertical: 10 }
});

const STATUS_LABELS = { present: 'حاضر', late: 'تأخیر', absent: 'غایب', excused: 'موجه' };

const MyAbsence = function(props) {
  const auth = dataSource.auth.useUser();
  const userId = auth.user && auth.user.id;
  const links = dataSource.db.useQuery(['guardian_links', 'mine', userId || 'signed-out'],
    userId ? dataSource.supabase?.from('guardian_links').select('player_id, players(display_name)') : null);
  const sessions = dataSource.db.useQuery(['sessions', 'parent-absence'], dataSource.supabase?.from('sessions').select('*').order('scheduled_start', { ascending: false }));
  const [playerId, setPlayerId] = React.useState('');
  const [sessionId, setSessionId] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');
  const insertAbsence = dataSource.db.useInsert('absence_requests', { associatedQueryKeys: [['absence_requests']] });

  const children = (links.data || []).filter(function(l) { return l && l.player_id; });
  const upcoming = (sessions.data || []).filter(function(s) { return s && s.session_status === 'planned'; }).slice(0, 8);

  const submit = function() {
    if (!playerId || !sessionId) { setError('فرزند و جلسه را انتخاب کنید.'); return; }
    if (!reason.trim()) { setError('دلیل غیبت را بنویسید.'); return; }
    setBusy(true); setError(''); setMessage('');
    insertAbsence.mutate({ player_id: playerId, session_id: sessionId, reason: reason.trim(), requested_by: userId })
      .then(function(result) {
        setBusy(false);
        if (result.error) setError('ثبت غیبت انجام نشد. دوباره تلاش کنید.');
        else { setMessage('غیبت با موفقیت ثبت شد. مدیر یا مربی پیگیری می‌کند.'); setReason(''); }
      }, function() { setBusy(false); setError('ارتباط برقرار نشد. دوباره تلاش کنید.'); });
  };

  if (links.isLoading || sessions.isLoading) {
    return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  }
  if (links.error || sessions.error) {
    return React.createElement(View, { style: styles.page }, React.createElement(Text, { style: styles.error }, 'بارگذاری اطلاعات انجام نشد.'));
  }
  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, 'ثبت غیبت با دلیل'),
    React.createElement(Text, { style: styles.subtitle }, 'اگر فرزند شما نمی‌تواند در تمرین حاضر شود، دلیل آن را ثبت کنید تا مربی آگاه شود.'),
    children.length === 0
      ? React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.muted }, 'فرزندی به حساب شما متصل نیست. برای اتصال، با مدیر مدرسه تماس بگیرید.'))
      : null,
    React.createElement(Text, { style: styles.muted }, 'فرزند'),
    children.map(function(link) {
      const name = (link.players && link.players.display_name) || 'بازیکن';
      return React.createElement(TouchableOpacity, { key: link.player_id, onPress: function() { setPlayerId(link.player_id); },
        style: [styles.card, playerId === link.player_id ? { borderColor: tokens.primaryColor } : null] },
        React.createElement(Text, { style: styles.text }, name));
    }),
    React.createElement(Text, { style: [styles.muted, { marginTop: 12 }] }, 'جلسه'),
    upcoming.map(function(session) {
      return React.createElement(TouchableOpacity, { key: session.id, onPress: function() { setSessionId(session.id); },
        style: [styles.card, sessionId === session.id ? { borderColor: tokens.primaryColor } : null] },
        React.createElement(Text, { style: styles.text }, session.session_title || 'جلسه'),
        React.createElement(Text, { style: styles.muted }, session.scheduled_start ? new Date(session.scheduled_start).toLocaleString('fa-IR') : '—'));
    }),
    React.createElement(TextInput, { value: reason, onChangeText: setReason, multiline: true, style: [styles.input, { minHeight: 90, textAlignVertical: 'top' }],
      placeholder: 'دلیل غیبت (مثلاً بیماری، مسافرت و ...)', placeholderTextColor: tokens.textSecondary }),
    busy
      ? React.createElement(ActivityIndicator, { color: tokens.primaryColor, style: { marginTop: 14 } })
      : React.createElement(TouchableOpacity, { onPress: submit, style: styles.button },
          React.createElement(Text, { style: styles.buttonText }, 'ثبت غیبت')),
    message ? React.createElement(Text, { style: { color: tokens.primaryColor, textAlign: 'right', marginTop: 12 } }, message) : null,
    error ? React.createElement(Text, { style: styles.error }, error) : null
  );
};

module.exports = MyAbsence;
