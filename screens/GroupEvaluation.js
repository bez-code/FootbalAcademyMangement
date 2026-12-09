const React = require('react');
const { View, Text, TextInput, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 25, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 6 },
  subtitle: { color: tokens.textSecondary, fontSize: 14, textAlign: 'right', lineHeight: 22, marginBottom: 16 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 15, padding: 15, marginBottom: 10 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  text: { color: tokens.textPrimary, textAlign: 'right', flexShrink: 1, fontSize: 15, fontWeight: '700' },
  muted: { color: tokens.textSecondary, textAlign: 'right', fontSize: 13 },
  scoreRow: { flexDirection: 'row-reverse', gap: 6, marginTop: 6 },
  scoreChip: { flex: 1, minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: tokens.borderColor, backgroundColor: tokens.backgroundColor, justifyContent: 'center', alignItems: 'center' },
  scoreChipActive: { backgroundColor: tokens.primaryColor, borderColor: tokens.primaryColor },
  scoreText: { color: tokens.textPrimary, fontWeight: '700' },
  scoreTextActive: { color: tokens.onAccentColor },
  input: { color: tokens.textPrimary, backgroundColor: tokens.backgroundColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 10, padding: 10, textAlign: 'right', marginTop: 8, fontSize: 14 },
  button: { backgroundColor: tokens.primaryColor, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 12 },
  buttonText: { color: tokens.onAccentColor, fontWeight: '700' },
  savedBadge: { color: tokens.primaryColor, textAlign: 'right', fontWeight: '700', marginTop: 6 },
  error: { color: tokens.dangerColor, textAlign: 'right', marginVertical: 10 }
});

const SCORE_OPTIONS = [1, 2, 3, 4, 5];
const STATUS_LABELS = { present: 'حاضر', late: 'تأخیر', excused: 'موجه' };

const GroupEvaluation = function(props) {
  const sessionId = props.route && props.route.params ? props.route.params.sessionId : null;
  const sessionQuery = dataSource.db.useQuery(['sessions', 'group-eval', sessionId || 'none'],
    sessionId ? dataSource.supabase?.from('sessions').select('*').eq('id', sessionId) : null);
  const attendanceQuery = dataSource.db.useQuery(['attendance', 'group-eval', sessionId || 'none'],
    sessionId ? dataSource.supabase?.from('attendance').select('*').eq('session_id', sessionId) : null);
  const playersQuery = dataSource.db.useQuery(['players', 'group-eval'], dataSource.supabase?.from('players').select('*'));
  const evaluationsQuery = dataSource.db.useQuery(['player_evaluations', 'group-eval', sessionId || 'none'],
    sessionId ? dataSource.supabase?.from('player_evaluations').select('*').eq('session_id', sessionId) : null);
  const insertEvaluation = dataSource.db.useInsert('player_evaluations', { associatedQueryKeys: [['player_evaluations']] });
  const updateSession = dataSource.db.useUpdate('sessions', { associatedQueryKeys: [['sessions']] });
  const [scores, setScores] = React.useState({});
  const [feedbacks, setFeedbacks] = React.useState({});
  const [sessionNote, setSessionNote] = React.useState(null);
  const [noteBusy, setNoteBusy] = React.useState(false);
  const [noteMessage, setNoteMessage] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');

  if (sessionQuery.isLoading || attendanceQuery.isLoading || playersQuery.isLoading || evaluationsQuery.isLoading) {
    return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  }
  const loadError = sessionQuery.error || attendanceQuery.error || playersQuery.error || evaluationsQuery.error;
  const session = sessionQuery.data && sessionQuery.data[0];
  const attendance = attendanceQuery.data || [];
  const evaluations = evaluationsQuery.data || [];
  const present = (playersQuery.data || []).filter(function(player) {
    const record = attendance.find(function(row) { return row.player_id === player.id; });
    return record && record.attendance_status !== 'absent';
  });

  const saveAll = function() {
    const pending = present.filter(function(player) {
      return scores[player.id] && !evaluations.some(function(e) { return e.player_id === player.id; });
    });
    if (pending.length === 0) {
      setError('برای دست‌کم یک بازیکنِ بدون ارزیابی، امتیاز انتخاب کنید.');
      return;
    }
    const invalid = pending.find(function(player) {
      const score = Number(scores[player.id]);
      return !Number.isFinite(score) || score < 1 || score > 5;
    });
    if (invalid) { setError('امتیاز هر بازیکن باید بین ۱ تا ۵ باشد.'); return; }
    setBusy(true); setError(''); setMessage('');
    Promise.all(pending.map(function(player) {
      return insertEvaluation.mutate({
        player_id: player.id,
        session_id: sessionId,
        score: Number(scores[player.id]),
        feedback: (feedbacks[player.id] || '').trim() || null,
        is_published: true
      });
    })).then(function(results) {
      setBusy(false);
      const failed = results.find(function(r) { return r && r.error; });
      if (failed) { setError('ثبت برخی ارزیابی‌ها انجام نشد. دوباره تلاش کنید.'); return; }
      setMessage('ارزیابی ' + pending.length + ' بازیکن با موفقیت ثبت و منتشر شد.');
    }, function() {
      setBusy(false);
      setError('ارتباط برقرار نشد. دوباره تلاش کنید.');
    });
  };

  const noteValue = sessionNote !== null ? sessionNote : (session && session.session_note || '');
  const saveNote = function() {
    if (!sessionId) return;
    setNoteBusy(true); setNoteMessage('');
    updateSession.mutate({ id: sessionId, changes: { session_note: noteValue.trim() || null } }).then(function(result) {
      setNoteBusy(false);
      if (result && result.error) setError('ثبت یادداشت انجام نشد. دوباره تلاش کنید.');
      else setNoteMessage('یادداشت جلسه ذخیره شد.');
    }, function() {
      setNoteBusy(false);
      setError('ارتباط برقرار نشد. دوباره تلاش کنید.');
    });
  };

  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, 'ارزیابی گروهی جلسه'),
    React.createElement(Text, { style: styles.subtitle }, session ? (session.session_title || 'جلسه') + ' · امتیاز و بازخورد همهٔ بازیکنان حاضر را یکجا ثبت کنید.' : 'جلسه پیدا نشد'),
    loadError ? React.createElement(Text, { style: styles.error }, 'بارگذاری اطلاعات با خطا روبه‌رو شد.') : null,
    message ? React.createElement(Text, { style: { color: tokens.primaryColor, textAlign: 'right', fontWeight: '700', marginBottom: 10 } }, message) : null,
    error ? React.createElement(Text, { style: styles.error }, error) : null,
    session ? React.createElement(View, { style: styles.card },
      React.createElement(Text, { style: styles.text }, 'یادداشت کلی جلسه'),
      React.createElement(Text, { style: styles.muted }, 'آنچه در تمرین اجرا شد و نکات کلی برای جلسات بعد — این یادداشت برای کل جلسه ثبت می‌شود.'),
      React.createElement(TextInput, {
        value: noteValue,
        onChangeText: setSessionNote,
        multiline: true,
        placeholder: 'مثلاً تمرین پاس زیر فشار خوب اجرا شد؛ جلسهٔ بعد روی بازی بدون توپ تمرکز کنیم',
        placeholderTextColor: tokens.textSecondary,
        style: [styles.input, { minHeight: 90, textAlignVertical: 'top', marginTop: 8 }]
      }),
      React.createElement(TouchableOpacity, { onPress: saveNote, disabled: noteBusy, style: [styles.button, { marginTop: 10 }] },
        React.createElement(Text, { style: styles.buttonText }, noteBusy ? 'در حال ذخیره...' : 'ذخیرهٔ یادداشت جلسه')),
      noteMessage ? React.createElement(Text, { style: { color: tokens.primaryColor, textAlign: 'right', marginTop: 8, fontWeight: '700' } }, noteMessage) : null
    ) : null,
    present.length === 0
      ? React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.muted }, 'بازیکن حاضری برای این جلسه ثبت نشده است. ابتدا حضور و غیاب را ثبت کنید.'))
      : null,
    present.map(function(player) {
      const record = attendance.find(function(row) { return row.player_id === player.id; });
      const existing = evaluations.find(function(item) { return item.player_id === player.id; });
      return React.createElement(View, { key: player.id, style: styles.card },
        React.createElement(View, { style: styles.row },
          React.createElement(Text, { style: styles.text }, player.display_name),
          React.createElement(Text, { style: styles.muted }, record && STATUS_LABELS[record.attendance_status] ? STATUS_LABELS[record.attendance_status] : '')),
        existing
          ? React.createElement(Text, { style: styles.savedBadge }, 'ارزیابی ثبت شد: ' + existing.score + ' از ۵ ✓')
          : React.createElement(View, null,
              React.createElement(View, { style: styles.scoreRow },
                SCORE_OPTIONS.map(function(score) {
                  const active = Number(scores[player.id]) === score;
                  return React.createElement(TouchableOpacity, {
                    key: score,
                    onPress: function() { setScores(function(old) { return Object.assign({}, old, { [player.id]: String(score) }); }); },
                    style: [styles.scoreChip, active ? styles.scoreChipActive : null]
                  }, React.createElement(Text, { style: [styles.scoreText, active ? styles.scoreTextActive : null] }, String(score)));
                })),
              React.createElement(TextInput, {
                value: feedbacks[player.id] || '',
                onChangeText: function(value) { setFeedbacks(function(old) { return Object.assign({}, old, { [player.id]: value }); }); },
                multiline: true,
                placeholder: 'بازخورد کوتاه (اختیاری)',
                placeholderTextColor: tokens.textSecondary,
                style: styles.input
              }))
      );
    }),
    present.length > 0 ? React.createElement(TouchableOpacity, { onPress: saveAll, disabled: busy, style: styles.button },
      React.createElement(Text, { style: styles.buttonText }, busy ? 'در حال ثبت...' : 'ذخیرهٔ همهٔ ارزیابی‌ها')) : null
  );
};

module.exports = GroupEvaluation;
