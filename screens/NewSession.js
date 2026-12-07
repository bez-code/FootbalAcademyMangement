const React = require('react');
const { View, Text, TextInput, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 26, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 18 },
  label: { color: tokens.textSecondary, textAlign: 'right', marginTop: 12, marginBottom: 6 },
  input: { color: tokens.textPrimary, backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 12, padding: 13, textAlign: 'right' },
  button: { backgroundColor: tokens.primaryColor, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 20 },
  buttonText: { color: tokens.onAccentColor, fontWeight: '700' },
  error: { color: tokens.dangerColor, textAlign: 'right', marginTop: 12 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
  text: { color: tokens.textPrimary, textAlign: 'right' }
});

const NewSession = function(props) {
  const seasons = dataSource.db.useQuery(['seasons', 'new-session'], dataSource.supabase?.from('seasons').select('*'));
  const squads = dataSource.db.useQuery(['squads', 'new-session'], dataSource.supabase?.from('squads').select('*'));
  const insertSession = dataSource.db.useInsert('sessions', { associatedQueryKeys: [['sessions']] });
  const [title, setTitle] = React.useState('');
  const [date, setDate] = React.useState('');
  const [plan, setPlan] = React.useState('');
  const [squadId, setSquadId] = React.useState('');
  const [seasonId, setSeasonId] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const save = function() {
    if (!title.trim() || !date.trim() || !squadId || !seasonId) {
      setMessage('عنوان، تاریخ و انتخاب فصل و گروه لازم است.');
      return;
    }
    const scheduled = new Date(date);
    if (isNaN(scheduled.getTime())) {
      setMessage('تاریخ را با قالب میلادی YYYY-MM-DD وارد کنید.');
      return;
    }
    setBusy(true);
    setMessage('');
    insertSession.mutate({
      session_title: title.trim(),
      scheduled_start: scheduled.toISOString(),
      training_plan: plan.trim() || null,
      session_type: 'practice',
      season_id: seasonId,
      squad_id: squadId
    }).then(function(result) {
      setBusy(false);
      if (result.error) { setMessage(result.error.message || 'ذخیرهٔ جلسه انجام نشد.'); return; }
      props.navigation.goBack();
    });
  };

  if (seasons.isLoading || squads.isLoading) return React.createElement(View, { style: [styles.page, { justifyContent: 'center' }] }, React.createElement(ActivityIndicator, { color: tokens.primaryColor }));

  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, 'تنظیم جلسهٔ تمرین'),
    React.createElement(Text, { style: styles.label }, 'عنوان جلسه'),
    React.createElement(TextInput, { value: title, onChangeText: setTitle, style: styles.input, placeholder: 'مثلاً کنترل توپ و پاس', placeholderTextColor: tokens.textSecondary }),
    React.createElement(Text, { style: styles.label }, 'تاریخ و ساعت (قالب YYYY-MM-DD HH:mm)'),
    React.createElement(TextInput, { value: date, onChangeText: setDate, style: styles.input, placeholder: '2025-09-20 17:00', placeholderTextColor: tokens.textSecondary }),
    React.createElement(Text, { style: styles.label }, 'فصل'),
    (seasons.data || []).map(function(season) {
      return React.createElement(TouchableOpacity, { key: season.id, onPress: function() { setSeasonId(season.id); }, style: [styles.card, seasonId === season.id ? { borderColor: tokens.primaryColor } : null] },
        React.createElement(Text, { style: styles.text }, season.season_title));
    }),
    React.createElement(Text, { style: styles.label }, 'گروه'),
    (squads.data || []).map(function(squad) {
      return React.createElement(TouchableOpacity, { key: squad.id, onPress: function() { setSquadId(squad.id); setSeasonId(squad.season_id); }, style: [styles.card, squadId === squad.id ? { borderColor: tokens.primaryColor } : null] },
        React.createElement(Text, { style: styles.text }, squad.squad_title + (squad.age_group ? ' · ' + squad.age_group : '')));
    }),
    React.createElement(Text, { style: styles.label }, 'برنامه یا تمرین اختصاص‌یافته'),
    React.createElement(TextInput, { value: plan, onChangeText: setPlan, style: [styles.input, { minHeight: 90, textAlignVertical: 'top' }], multiline: true, placeholder: 'هدف، مهارت و تمرین‌های جلسه', placeholderTextColor: tokens.textSecondary }),
    message ? React.createElement(Text, { style: styles.error }, message) : null,
    React.createElement(TouchableOpacity, { disabled: busy, onPress: save, style: styles.button },
      React.createElement(Text, { style: styles.buttonText }, busy ? 'در حال ذخیره...' : 'ذخیرهٔ جلسه'))
  );
};

module.exports = NewSession;