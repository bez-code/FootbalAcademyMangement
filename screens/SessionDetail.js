const React = require('react');
const { View, Text, TextInput, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 26, fontWeight: '700', textAlign: 'right', marginTop: 24 },
  subtitle: { color: tokens.textSecondary, textAlign: 'right', marginTop: 6, marginBottom: 16 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 15, padding: 15, marginBottom: 10 },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  text: { color: tokens.textPrimary, textAlign: 'right', flexShrink: 1 },
  muted: { color: tokens.textSecondary, textAlign: 'right', fontSize: 13 },
  input: { color: tokens.textPrimary, backgroundColor: tokens.backgroundColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 10, padding: 11, textAlign: 'right', marginTop: 8 },
  button: { backgroundColor: tokens.primaryColor, borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 10 },
  buttonText: { color: tokens.onAccentColor, fontWeight: '700' },
  error: { color: tokens.dangerColor, textAlign: 'right', marginVertical: 10 }
});

const SessionDetail = function(props) {
  const sessionId = props.route && props.route.params ? props.route.params.sessionId : null;
  const sessionQuery = dataSource.db.useQuery(['sessions', 'detail', sessionId || 'none'], sessionId ? dataSource.supabase?.from('sessions').select('*').eq('id', sessionId) : null);
  const attendanceQuery = dataSource.db.useQuery(['attendance', 'session-detail', sessionId || 'none'], sessionId ? dataSource.supabase?.from('attendance').select('*').eq('session_id', sessionId) : null);
  const playersQuery = dataSource.db.useQuery(['players', 'session-detail'], dataSource.supabase?.from('players').select('*'));
  const evaluationsQuery = dataSource.db.useQuery(['player_evaluations', 'session-detail', sessionId || 'none'], sessionId ? dataSource.supabase?.from('player_evaluations').select('*').eq('session_id', sessionId) : null);
  const insertEvaluation = dataSource.db.useInsert('player_evaluations', { associatedQueryKeys: [['player_evaluations']] });
  const updateAttendance = dataSource.db.useUpdate('attendance', { associatedQueryKeys: [['attendance']] });
  const [scores, setScores] = React.useState({});
  const [feedback, setFeedback] = React.useState({});
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState('');

  const saveEvaluation = function(player) {
    const score = Number(scores[player.id]);
    if (!Number.isFinite(score) || score < 1 || score > 5) {
      setError('برای امتیاز، عددی بین ۱ تا ۵ وارد کنید.');
      return;
    }
    setError('');
    setBusy(player.id);
    insertEvaluation.mutate({
      player_id: player.id,
      session_id: sessionId,
      score: score,
      feedback: (feedback[player.id] || '').trim() || null,
      is_published: true
    }).then(function(result) {
      setBusy('');
      if (result.error) setError(result.error.message || 'ثبت ارزیابی انجام نشد.');
    });
  };

  const markCompleted = function(player, completed) {
    const record = (attendanceQuery.data || []).find(function(row) { return row.player_id === player.id; });
    if (!record) {
      setError('ابتدا حضور بازیکن را در همین جلسه ثبت کنید.');
      return;
    }
    updateAttendance.mutate({ id: record.id, changes: { training_completed: completed } }).then(function(result) {
      if (result.error) setError(result.error.message || 'ثبت وضعیت تمرین انجام نشد.');
    });
  };

  if (sessionQuery.isLoading || attendanceQuery.isLoading || playersQuery.isLoading || evaluationsQuery.isLoading) {
    return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));
  }
  const session = sessionQuery.data && sessionQuery.data[0];
  const attendance = attendanceQuery.data || [];
  const players = (playersQuery.data || []).filter(function(player) {
    return attendance.some(function(row) { return row.player_id === player.id; });
  });
  const evaluations = evaluationsQuery.data || [];

  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, session ? session.session_title : 'جزئیات جلسه'),
    React.createElement(Text, { style: styles.subtitle }, session ? new Date(session.scheduled_start).toLocaleString('fa-IR') : 'جلسه پیدا نشد'),
    sessionQuery.error || attendanceQuery.error || playersQuery.error || evaluationsQuery.error
      ? React.createElement(Text, { style: styles.error }, 'بارگذاری اطلاعات جلسه با خطا روبه‌رو شد.')
      : null,
    session && session.training_plan ? React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.text }, 'برنامه: ' + session.training_plan)) : null,
    React.createElement(TouchableOpacity, { onPress: function() { props.navigation.navigate('GroupEvaluation', { sessionId: sessionId }); }, style: styles.button },
      React.createElement(Text, { style: styles.buttonText }, 'ارزیابی گروهی بازیکنان این جلسه')),
    error ? React.createElement(Text, { style: styles.error }, error) : null,
    players.length === 0
      ? React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.muted }, 'بازیکنی برای این جلسه ثبت نشده است. حضور بازیکنان را ابتدا ثبت کنید.'))
      : null,
    players.map(function(player) {
      const record = attendance.find(function(row) { return row.player_id === player.id; });
      const evaluation = evaluations.find(function(item) { return item.player_id === player.id; });
      return React.createElement(View, { key: player.id, style: styles.card },
        React.createElement(View, { style: styles.row },
          React.createElement(Text, { style: styles.text }, player.display_name),
          React.createElement(Text, { style: styles.muted }, record ? record.attendance_status : '—')),
        React.createElement(TouchableOpacity, { onPress: function() { markCompleted(player, !(record && record.training_completed)); }, style: styles.button },
          React.createElement(Text, { style: styles.buttonText }, record && record.training_completed ? 'تمرین انجام شد ✓' : 'ثبت انجام تمرین')),
        evaluation
          ? React.createElement(Text, { style: styles.muted }, 'امتیاز ثبت‌شده: ' + evaluation.score + ' از ۵')
          : React.createElement(View, null,
              React.createElement(TextInput, { value: scores[player.id] || '', onChangeText: function(value) { setScores(function(old) { const next = Object.assign({}, old); next[player.id] = value; return next; }); }, keyboardType: 'numeric', placeholder: 'امتیاز ۱ تا ۵', placeholderTextColor: tokens.textSecondary, style: styles.input }),
              React.createElement(TextInput, { value: feedback[player.id] || '', onChangeText: function(value) { setFeedback(function(old) { const next = Object.assign({}, old); next[player.id] = value; return next; }); }, placeholder: 'بازخورد سازنده برای بازیکن و والد', placeholderTextColor: tokens.textSecondary, style: styles.input }),
              React.createElement(TouchableOpacity, { onPress: function() { saveEvaluation(player); }, disabled: busy === player.id, style: styles.button },
                React.createElement(Text, { style: styles.buttonText }, busy === player.id ? 'در حال ثبت...' : 'ثبت و انتشار ارزیابی'))
            ),
        React.createElement(TouchableOpacity, { onPress: function() { props.navigation.navigate('PlayerDetail', { playerId: player.id }); }, style: { paddingVertical: 10 } },
          React.createElement(Text, { style: { color: tokens.primaryColor, textAlign: 'right', fontWeight: '700' } }, 'رفتن به پروندهٔ بازیکن'))
      );
    })
  );
};

module.exports = SessionDetail;