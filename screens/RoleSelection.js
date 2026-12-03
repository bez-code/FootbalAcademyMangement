const React = require('react');
const { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, justifyContent: 'center', padding: 24 },
  title: { color: tokens.textPrimary, fontSize: 26, fontWeight: '700', textAlign: 'right', marginBottom: 8 },
  subtitle: { color: tokens.textSecondary, fontSize: 14, textAlign: 'right', lineHeight: 22, marginBottom: 26 },
  option: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 14, padding: 18, marginBottom: 12 },
  optionTitle: { color: tokens.textPrimary, fontSize: 17, fontWeight: '700', textAlign: 'right' },
  optionDetail: { color: tokens.textSecondary, fontSize: 13, textAlign: 'right', marginTop: 6, lineHeight: 20 },
  error: { color: tokens.dangerColor, textAlign: 'right', marginTop: 10 }
});

const OPTIONS = [
  { id: 'manager', title: 'مدیر مدرسه', detail: 'دسترسی کامل به همهٔ بخش‌ها؛ فقط برای نخستین حساب یا با تعیین مدیر' },
  { id: 'coach', title: 'مربی', detail: 'مشاهدهٔ جلسات و بازیکنان گروه خودم، ثبت حضور و ارزیابی' },
  { id: 'parent', title: 'والد / بازیکن', detail: 'مشاهدهٔ برنامه، حضور، گزارش‌ها و وضعیت مالی فرزند' }
];

const RoleSelection = function() {
  const [busy, setBusy] = React.useState('');
  const [error, setError] = React.useState('');

  const claim = function(role) {
    setBusy(role);
    setError('');
    dataSource.supabase.rpc('claim_initial_role', { p_role: role }).then(function(result) {
      setBusy('');
      if (result && result.error) {
        const detail = result.error.message || '';
        setError(detail.indexOf('Not authorized') >= 0
          ? 'فعلاً فقط نقش والد برای حساب‌های جدید فعال است. نقش مربی یا مدیر را مدیر مدرسه تعیین می‌کند.'
          : 'ثبت نقش انجام نشد. دوباره تلاش کنید.');
      }
    }, function() {
      setBusy('');
      setError('ارتباط برقرار نشد. دوباره تلاش کنید.');
    });
  };

  return React.createElement(View, { style: styles.page },
    React.createElement(Text, { style: styles.title }, 'این حساب با چه نقشی فعال شود؟'),
    React.createElement(Text, { style: styles.subtitle }, 'نقش تعیین‌شده قابل تغییر توسط خود شما نیست؛ مدیر مدرسه می‌تواند آن را تغییر دهد.'),
    OPTIONS.map(function(option) {
      return React.createElement(TouchableOpacity, {
        key: option.id,
        disabled: busy !== '',
        onPress: function() { claim(option.id); },
        style: styles.option
      },
        React.createElement(Text, { style: styles.optionTitle }, busy === option.id ? 'در حال ثبت...' : option.title),
        React.createElement(Text, { style: styles.optionDetail }, option.detail)
      );
    }),
    error ? React.createElement(Text, { style: styles.error }, error) : null
  );
};

module.exports = RoleSelection;
