const React = require('react');
const { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 26, fontWeight: '700', textAlign: 'right', marginTop: 24 },
  subtitle: { color: tokens.textSecondary, fontSize: 14, textAlign: 'right', marginTop: 6, marginBottom: 18 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 12 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tokens.borderColor },
  text: { color: tokens.textPrimary, textAlign: 'right', fontSize: 15 },
  muted: { color: tokens.textSecondary, textAlign: 'right', fontSize: 13 },
  button: { backgroundColor: tokens.primaryColor, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, marginLeft: 6 },
  buttonText: { color: tokens.onAccentColor, fontWeight: '700' },
  error: { color: tokens.dangerColor, textAlign: 'right', marginVertical: 12 }
});

const Attendance = function(props) {
  const sessionId = props.route && props.route.params ? props.route.params.sessionId : null;
  const sessionQuery = dataSource.db.useQuery(
    ['sessions', 'attendance-session', sessionId || 'none'],
    sessionId ? dataSource.supabase?.from('sessions').select('*').eq('id', sessionId) : null
  );
  const attendanceQuery = dataSource.db.useQuery(
    ['attendance', 'session', sessionId || 'none'],
    sessionId ? dataSource.supabase?.from('attendance').select('*').eq('session_id', sessionId) : null
  );
  const playersQuery = dataSource.db.useQuery(['players', 'attendance'], dataSource.supabase?.from('players').select('*'));
  const updateAttendance = dataSource.db.useUpdate('attendance', { associatedQueryKeys: [['attendance']] });
  const insertAttendance = dataSource.db.useInsert('attendance', { associatedQueryKeys: [['attendance']] });
  const [error, setError] = React.useState('');
  const [busyPlayer, setBusyPlayer] = React.useState('');

  const mark = function(player, status) {
    if (!sessionId || !sessionQuery.data || !sessionQuery.data[0]) return;
    setError('');
    setBusyPlayer(player.id);
    const existing = (attendanceQuery.data || []).find(function(row) { return row.player_id === player.id; });
    const payload = {
      season_id: sessionQuery.data[0].season_id,
      squad_id: sessionQuery.data[0].squad_id,
      session_id: sessionId,
      player_id: player.id,
      attendance_status: status,
      training_completed: status === 'present' || status === 'late'
    };
    const request = existing
      ? updateAttendance.mutate({ id: existing.id, changes: { attendance_status: status, training_completed: payload.training_completed } })
      : insertAttendance.mutate(payload);
    request.then(function(result) {
      setBusyPlayer('');
      if (result.error) setError(result.error.message || 'ثبت حضور انجام نشد.');
    });
  };

  if (sessionQuery.isLoading || attendanceQuery.isLoading || playersQuery.isLoading) {
    return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] },
      React.createElement(ActivityIndicator, { color: tokens.primaryColor }),
      React.createElement(Text, { style: styles.muted }, 'در حال بارگذاری اطلاعات جلسه...'));
  }

  const session = sessionQuery.data && sessionQuery.data[0];
  const players = (playersQuery.data || []).filter(function(player) {
    return (attendanceQuery.data || []).some(function(row) { return row.player_id === player.id; }) ||
      (session && player.id);
  });

  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 36 } },
    React.createElement(Text, { style: styles.title }, 'حضور و غیاب جلسه'),
    React.createElement(Text, { style: styles.subtitle }, session ? session.session_title : 'جلسه انتخاب نشده است'),
    sessionQuery.error || attendanceQuery.error || playersQuery.error
      ? React.createElement(Text, { style: styles.error }, 'بارگذاری اطلاعات با خطا روبه‌رو شد.')
      : null,
    error ? React.createElement(Text, { style: styles.error }, error) : null,
    !sessionId
      ? React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.text }, 'برای ثبت حضور، جلسه را از برنامه انتخاب کنید.'))
      : null,
    session && players.length === 0
      ? React.createElement(View, { style: styles.card }, React.createElement(Text, { style: styles.text }, 'بازیکنی برای نمایش پیدا نشد.'))
      : null,
    players.map(function(player) {
      const record = (attendanceQuery.data || []).find(function(row) { return row.player_id === player.id; });
      return React.createElement(View, { key: player.id, style: styles.card },
        React.createElement(View, { style: styles.row },
          React.createElement(Text, { style: styles.text }, player.display_name),
          React.createElement(Text, { style: styles.muted }, record ? record.attendance_status : 'ثبت‌نشده')),
        React.createElement(View, { style: { flexDirection: 'row-reverse', justifyContent: 'flex-start', marginTop: 8 } },
          [['present', 'حاضر'], ['late', 'تأخیر'], ['absent', 'غایب'], ['excused', 'موجه']].map(function(option) {
            return React.createElement(TouchableOpacity, {
              key: option[0],
              disabled: busyPlayer === player.id,
              onPress: function() { mark(player, option[0]); },
              style: [styles.button, record && record.attendance_status === option[0] ? { opacity: 0.65 } : null]
            }, React.createElement(Text, { style: styles.buttonText }, busyPlayer === player.id ? '...' : option[1]));
          })
        )
      );
    })
  );
};

module.exports = Attendance;