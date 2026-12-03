const React = require('react');
const { View, Text, TextInput, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } = require('react-native');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor, padding: 18 },
  title: { color: tokens.textPrimary, fontSize: 26, fontWeight: '700', textAlign: 'right', marginTop: 24, marginBottom: 6 },
  subtitle: { color: tokens.textSecondary, fontSize: 14, textAlign: 'right', lineHeight: 22, marginBottom: 18 },
  label: { color: tokens.textPrimary, fontWeight: '700', textAlign: 'right', marginBottom: 8, marginTop: 6 },
  input: { color: tokens.textPrimary, backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 10, padding: 12, textAlign: 'right', marginBottom: 12 },
  row: { flexDirection: 'row-reverse', gap: 8, marginBottom: 14 },
  chip: { borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: tokens.cardColor },
  chipActive: { backgroundColor: tokens.primaryColor, borderColor: tokens.primaryColor },
  chipText: { color: tokens.textPrimary, fontWeight: '700' },
  chipTextActive: { color: tokens.onAccentColor },
  button: { backgroundColor: tokens.primaryColor, borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 8 },
  buttonText: { color: tokens.onAccentColor, fontWeight: '700' },
  message: { color: tokens.primaryColor, textAlign: 'right', marginTop: 12 },
  error: { color: tokens.dangerColor, textAlign: 'right', marginTop: 12 },
  note: { color: tokens.textSecondary, textAlign: 'right', fontSize: 13, lineHeight: 21, marginTop: 22 }
});

const ROLE_OPTIONS = [
  { id: 'manager', title: 'مدیر' },
  { id: 'coach', title: 'مربی' },
  { id: 'parent', title: 'والد / بازیکن' }
];

const RoleAdmin = function() {
  const [email, setEmail] = React.useState('');
  const [coachName, setCoachName] = React.useState('');
  const [role, setRole] = React.useState('parent');
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');

  const submit = function() {
    if (!email.trim()) { setError('ایمیل کاربر را وارد کنید.'); return; }
    setBusy(true);
    setError('');
    setMessage('');
    dataSource.supabase.rpc('set_user_role', {
      p_email: email.trim(),
      p_role: role,
      p_coach_name: coachName.trim() || null
    }).then(function(result) {
      setBusy(false);
      if (result && result.error) {
        const detail = result.error.message || '';
        setError(detail.indexOf('User not found') >= 0
          ? 'کاربری با این ایمیل پیدا نشد. ابتدا باید با همان ایمیل حساب بسازد.'
          : 'ثبت نقش انجام نشد. دوباره تلاش کنید.');
      } else {
        setMessage('نقش کاربر با موفقیت ثبت شد.');
      }
    }, function() {
      setBusy(false);
      setError('ارتباط برقرار نشد. دوباره تلاش کنید.');
    });
  };

  return React.createElement(ScrollView, { style: styles.page, contentContainerStyle: { paddingBottom: 40 } },
    React.createElement(Text, { style: styles.title }, 'مدیریت دسترسی‌ها'),
    React.createElement(Text, { style: styles.subtitle }, 'نقش هر کاربر را با ایمیل تعیین کنید. کاربر باید قبلاً در سامانه حساب ساخته باشد.'),
    React.createElement(Text, { style: styles.label }, 'ایمیل کاربر'),
    React.createElement(TextInput, { value: email, onChangeText: setEmail, placeholder: 'user@example.com', placeholderTextColor: tokens.textSecondary, keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, style: styles.input }),
    React.createElement(Text, { style: styles.label }, 'نقش'),
    React.createElement(View, { style: styles.row },
      ROLE_OPTIONS.map(function(option) {
        return React.createElement(TouchableOpacity, {
          key: option.id,
          onPress: function() { setRole(option.id); },
          style: [styles.chip, role === option.id ? styles.chipActive : null]
        }, React.createElement(Text, { style: [styles.chipText, role === option.id ? styles.chipTextActive : null] }, option.title));
      })
    ),
    role === 'coach' ? React.createElement(View, null,
      React.createElement(Text, { style: styles.label }, 'نام مربی'),
      React.createElement(TextInput, { value: coachName, onChangeText: setCoachName, placeholder: 'نام و نام خانوادگی مربی', placeholderTextColor: tokens.textSecondary, style: styles.input })
    ) : null,
    busy
      ? React.createElement(ActivityIndicator, { color: tokens.primaryColor, style: { marginTop: 16 } })
      : React.createElement(TouchableOpacity, { onPress: submit, style: styles.button },
          React.createElement(Text, { style: styles.buttonText }, 'ثبت نقش')),
    message ? React.createElement(Text, { style: styles.message }, message) : null,
    error ? React.createElement(Text, { style: styles.error }, error) : null,
    React.createElement(Text, { style: styles.note }, 'نخستین حساب ساخته‌شده در سامانه می‌تواند خودش نقش مدیر را فعال کند؛ پس از آن، نقش مربی و مدیر فقط از همین صفحه توسط مدیر تعیین می‌شود.')
  );
};

module.exports = RoleAdmin;
