const React = require('react');
const { View, Text, FlatList, TouchableOpacity, ActivityIndicator, StyleSheet, Platform } = require('react-native');
const { useSafeAreaInsets } = require('react-native-safe-area-context');
const dataSource = require('@thunkable/data-source');
const tokens = require('../theme/tokens');

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.backgroundColor },
  header: { padding: 20 },
  title: { color: tokens.textPrimary, textAlign: 'right', fontWeight: '700', fontSize: 26 },
  text: { color: tokens.textPrimary, textAlign: 'right', fontSize: 15, lineHeight: 25 },
  muted: { color: tokens.textSecondary, textAlign: 'right', lineHeight: 22 },
  action: { color: tokens.primaryColor, textAlign: 'right', fontWeight: '700', paddingVertical: 12 },
  card: { backgroundColor: tokens.cardColor, borderColor: tokens.borderColor, borderWidth: 1, borderRadius: 20, padding: 16, marginBottom: 12 }
});

function dateLabel(value) {
  const date = new Date(value || '');
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('fa-IR', { timeZone: 'UTC' }) : '—';
}

function FamilyReports(props) {
  const insets = useSafeAreaInsets();
  const auth = dataSource.auth.useUser();
  const userId = auth.user?.id;
  const reports = dataSource.db.useInfiniteQuery(
    ['player_reports', 'published-account', userId || 'signed-out'],
    userId ? dataSource.supabase?.from('player_reports')
      .select('id,player_id,report_period_start,report_period_end,report_content,players(display_name)')
      .eq('is_published', true).order('report_period_end', { ascending: false }).order('id') : null
  );
  const [printError, setPrintError] = React.useState('');
  function printReport(item, name, period) {
    setPrintError('');
    let preview;
    try {
      preview = window.open('', '_blank');
      if (!preview) throw new Error('popup');
      preview.opener = null;
      const doc = preview.document;
      doc.documentElement.dir = 'rtl';
      doc.documentElement.lang = 'fa';
      doc.title = 'گزارش پیشرفت فوتبالیار';
      doc.body.style.cssText = 'font-family:Tahoma,sans-serif;padding:32px;line-height:1.9;color:#172315';
      const title = doc.createElement('h1');
      title.textContent = 'گزارش پیشرفت بازیکن';
      const player = doc.createElement('h2');
      player.textContent = name;
      const dates = doc.createElement('p');
      dates.textContent = period;
      const content = doc.createElement('div');
      content.style.whiteSpace = 'pre-wrap';
      content.textContent = item.report_content || 'متنی برای این گزارش ثبت نشده است.';
      doc.body.append(title, player, dates, content);
      preview.focus();
      preview.print();
    } catch {
      if (preview) preview.close();
      setPrintError('چاپ باز نشد. اجازهٔ باز شدن پنجرهٔ جدید را بررسی کنید.');
    }
  }
  return React.createElement(View, { style: [styles.page, { paddingLeft: insets.left, paddingRight: insets.right }], componentId: 'family-reports-screen' },
    React.createElement(View, { style: styles.header, componentId: 'family-reports-header' },
      React.createElement(TouchableOpacity, { accessibilityRole: 'button', onPress: function() { props.navigation.goBack(); }, componentId: 'family-reports-back' },
        React.createElement(Text, { style: styles.action, componentId: 'family-reports-back-label' }, 'بازگشت')),
      React.createElement(Text, { style: styles.title, componentId: 'family-reports-title' }, 'گزارش‌های پیشرفت'),
      React.createElement(Text, { style: styles.muted, componentId: 'family-reports-description' },
        Platform.OS === 'web' ? 'گزارش‌های منتشرشده را اینجا بخوانید. برای ذخیره، در پنجرهٔ چاپ گزینهٔ «ذخیره به‌صورت PDF» را انتخاب کنید.' : 'گزارش‌های منتشرشده را اینجا بخوانید. برای ذخیره به‌صورت PDF از نسخهٔ وب استفاده کنید.'),
      React.createElement(Text, { style: styles.muted, componentId: 'family-reports-access-note' }, 'مدیریت نقش‌ها و پیوند حساب‌ها، دسترسی مربی به گروه‌های اختصاص‌یافته و اعلام غیبت خانواده هنوز فعال نیست.'),
      printError ? React.createElement(Text, { style: [styles.muted, { color: tokens.dangerColor }], componentId: 'family-reports-print-error' }, printError) : null
    ),
    React.createElement(FlatList, {
      componentId: 'family-reports-list',
      style: { flex: 1, minHeight: 0 },
      contentContainerStyle: { paddingHorizontal: 20, paddingBottom: insets.bottom + 20 },
      data: reports.data || [],
      keyExtractor: function(item) { return String(item.id); },
      onEndReachedThreshold: 0.4,
      onEndReached: function() {
        if (reports.hasNextPage && !reports.isFetchingNextPage && !reports.error) reports.fetchNextPage();
      },
      ListHeaderComponent: reports.error ? React.createElement(Text, { style: [styles.muted, { color: tokens.dangerColor }], componentId: 'family-reports-load-error' }, 'دریافت گزارش‌ها انجام نشد. اتصال خود را بررسی کنید و دوباره صفحه را باز کنید.') : null,
      ListEmptyComponent: reports.isLoading
        ? React.createElement(ActivityIndicator, { color: tokens.primaryColor, componentId: 'family-reports-loading' })
        : reports.error ? null : React.createElement(Text, { style: styles.muted, componentId: 'family-reports-empty' }, 'هنوز گزارش منتشرشده‌ای برای این حساب در دسترس نیست.'),
      ListFooterComponent: reports.isFetchingNextPage ? React.createElement(ActivityIndicator, { color: tokens.primaryColor, componentId: 'family-reports-loading-more' }) : null,
      renderItem: function(info) {
        const item = info.item;
        const name = item.players?.display_name || 'گزارش بازیکن';
        const period = dateLabel(item.report_period_start) + ' تا ' + dateLabel(item.report_period_end);
        return React.createElement(View, { style: styles.card, componentId: 'family-report-' + item.id },
          React.createElement(Text, { style: [styles.text, { fontWeight: '700' }], componentId: 'family-report-name-' + item.id }, name),
          React.createElement(Text, { style: styles.muted, componentId: 'family-report-period-' + item.id }, period),
          React.createElement(Text, { style: [styles.text, { marginTop: 12 }], componentId: 'family-report-content-' + item.id }, item.report_content || 'متنی برای این گزارش ثبت نشده است.'),
          Platform.OS === 'web' ? React.createElement(TouchableOpacity, { accessibilityRole: 'button', onPress: function() { printReport(item, name, period); }, componentId: 'family-report-print-' + item.id },
            React.createElement(Text, { style: styles.action, componentId: 'family-report-print-label-' + item.id }, 'چاپ / ذخیره به‌صورت PDF')) : null
        );
      }
    })
  );
}

module.exports = FamilyReports;