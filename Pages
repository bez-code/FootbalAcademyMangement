const React = require('react');
const { View, Text, ScrollView, TouchableOpacity, TextInput, StatusBar, Alert, Platform, StyleSheet, useWindowDimensions, LayoutAnimation, ActivityIndicator } = require('react-native');
const { useSafeAreaInsets } = require('react-native-safe-area-context');
const { Ionicons } = require('@react-native-vector-icons/ionicons');
const dataSource = require('@thunkable/data-source');
const { useTheme } = require('../theme/ThemeContext');
const T = require('../theme/tokens');
const LinearGradient = require('expo-linear-gradient').LinearGradient;
const ExpoImage = require('expo-image').Image;
const R = require('react-native-reanimated');
const Haptics = require('expo-haptics');
const DateTimePickerModal = require('react-native-modal-datetime-picker').default;
const Svg = require('react-native-svg');
const TAB_MENU_HEIGHT = Platform.OS === 'web' ? 56 : 49;
const SCROLL_EXTRA_PADDING = 16;
const c = { bg: T.backgroundColor, card: T.cardColor, raised: T.surfaceAltColor, border: T.borderColor, ink: T.textPrimary, muted: T.textSecondary, lime: T.primaryColor, soft: T.accentSoftColor, on: T.onAccentColor, warning: T.warningColor };
const dateText = function(value) {
  if (!value) return 'تاریخ ثبت نشده';
  const d = new Date(value);
  return isNaN(d.getTime()) ? String(value) : new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
};
const localDay = function(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const localDate = function(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date();
  const p = value.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
};
const notice = function(message) { Platform.OS === 'web' ? window.alert(message) : Alert.alert('فوتبالیار', message); };
const confirmDelete = function(action) {
  if (Platform.OS === 'web') { if (window.confirm('این مورد حذف شود؟')) action(); }
  else Alert.alert('حذف مورد', 'این مورد حذف شود؟', [{ text: 'انصراف' }, { text: 'حذف', style: 'destructive', onPress: action }]);
};
const TextLine = function(p) { return React.createElement(Text, { componentId: p.id || 'text-' + String(p.children).slice(0, 12), numberOfLines: p.lines, style: [s.text, p.style] }, p.children); };
const Icon = function(p) { return React.createElement(Ionicons, { name: p.name, size: p.size || 20, color: p.color || c.lime }); };
const Action = function(p) {
  return React.createElement(TouchableOpacity, { componentId: p.id || 'action-' + p.title, activeOpacity: 0.7, disabled: p.disabled, onPress: p.onPress, style: [{ minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', opacity: p.disabled ? 0.5 : 1 }, p.style] },
    p.primary ? React.createElement(LinearGradient, { colors: [T.accentColor, T.accentEndColor], start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, style: [s.primary, p.fillStyle] },
      p.icon ? React.createElement(Icon, { name: p.icon, color: c.on, size: 18 }) : null,
      React.createElement(TextLine, { style: s.primaryText }, p.title)) :
      React.createElement(View, { style: [s.plainAction, p.fillStyle], componentId: 'action-fill-' + p.title },
        p.icon ? React.createElement(Icon, { name: p.icon, color: p.color || c.ink }) : null,
        React.createElement(TextLine, { style: { color: p.color || c.ink, fontSize: 13, fontWeight: '700' } }, p.title))
  );
};
const Pitch = function(p) {
  return React.createElement(Svg.default, { width: p.width || 310, height: p.height || 95, viewBox: '0 0 310 95', componentId: 'illustration-football-pitch' },
    React.createElement(Svg.Rect, { x: 1, y: 1, width: 308, height: 93, rx: 10, fill: c.soft, stroke: c.border }),
    React.createElement(Svg.Rect, { x: 14, y: 11, width: 282, height: 73, rx: 4, fill: 'none', stroke: c.lime, strokeWidth: 1.5 }),
    React.createElement(Svg.Line, { x1: 155, y1: 11, x2: 155, y2: 84, stroke: c.lime, strokeWidth: 1.5 }),
    React.createElement(Svg.Circle, { cx: 155, cy: 47, r: 19, fill: 'none', stroke: c.lime, strokeWidth: 1.5 }),
    React.createElement(Svg.Circle, { cx: 155, cy: 47, r: 2, fill: c.lime }),
    React.createElement(Svg.Path, { d: 'M14 27h33v40H14 M296 27h-33v40h33', fill: 'none', stroke: c.lime, strokeWidth: 1.5 })
  );
};
const Heading = function(p) { return React.createElement(View, { style: s.headingRow, componentId: 'heading-' + p.title }, React.createElement(TextLine, { style: s.sectionTitle }, p.title), p.extra ? React.createElement(TextLine, { style: s.small }, p.extra) : null); };
const Row = function(p) {
  return React.createElement(R.default.View, { entering: R.FadeInDown.duration(250).delay(Math.min(p.index || 0, 8) * 40), layout: R.LinearTransition, componentId: 'animated-row-' + p.id },
    React.createElement(TouchableOpacity, { activeOpacity: 0.7, onPress: p.onPress, style: [s.row, p.style], componentId: 'row-' + p.id },
      p.image ? React.createElement(ExpoImage, { source: { uri: p.image }, contentFit: 'cover', transition: 200, style: s.avatar, componentId: 'photo-' + p.id }) :
        React.createElement(View, { style: s.rowIcon, componentId: 'icon-wrap-' + p.id }, React.createElement(Icon, { name: p.icon || 'football-outline' })),
      React.createElement(View, { style: { flex: 1 }, componentId: 'row-copy-' + p.id }, React.createElement(TextLine, { style: s.rowTitle, lines: 1 }, p.title || 'بدون نام'), React.createElement(TextLine, { style: s.small, lines: 2 }, p.detail || '')),
      p.end ? React.createElement(TextLine, { style: { color: c.lime, fontSize: 12 } }, p.end) : React.createElement(Icon, { name: 'chevron-back', size: 17 })
    )
  );
};
const Empty = function(p) {
  return React.createElement(View, { style: { paddingTop: 32 }, componentId: 'empty-' + p.id },
    React.createElement(LinearGradient, { colors: [c.raised, c.card], style: s.emptyArt }, React.createElement(Pitch, { width: 300, height: 125 })),
    React.createElement(TextLine, { style: s.heroTitle }, p.title),
    React.createElement(TextLine, { style: [s.bodyMuted, { marginTop: 12, marginBottom: 20 }] }, p.description),
    p.action ? React.createElement(Action, { title: p.action, primary: true, onPress: p.onPress, style: { width: '100%' } }) : null
  );
};
const Field = function(p) {
  return React.createElement(View, { style: { marginBottom: 20 }, componentId: 'field-wrap-' + p.label },
    React.createElement(TextLine, { style: s.fieldLabel }, p.label),
    React.createElement(TextInput, { componentId: 'input-' + p.label, style: [s.input, p.multiline ? { height: 95, textAlignVertical: 'top' } : null], placeholderTextColor: c.muted, placeholder: p.placeholder || '', value: p.value, onChangeText: p.onChangeText, keyboardType: p.keyboardType || 'default', autoCapitalize: p.autoCapitalize || 'sentences', autoCorrect: p.autoCorrect === undefined ? true : p.autoCorrect, multiline: !!p.multiline, numberOfLines: p.multiline ? 4 : 1, textAlign: 'right' })
  );
};
const Select = function(p) {
  return React.createElement(View, { style: { marginBottom: 19 }, componentId: 'select-wrap-' + p.label },
    React.createElement(TextLine, { style: s.fieldLabel }, p.label),
    React.createElement(ScrollView, { horizontal: true, showsHorizontalScrollIndicator: false, style: { flexGrow: 'initial' }, contentContainerStyle: { gap: 8 }, componentId: 'select-options-' + p.label },
      p.options.length ? p.options.map(function(option, i) { return React.createElement(Action, { key: String(option.id), id: 'select-' + p.label + '-' + i, title: option.title, onPress: function() { Haptics.selectionAsync(); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); p.onChange(option.id); }, fillStyle: [s.chip, p.value === option.id ? { backgroundColor: c.soft, borderColor: c.lime } : null], color: p.value === option.id ? c.lime : c.muted }); }) : React.createElement(TextLine, { style: s.small }, 'گزینه‌ای ثبت نشده است.')
    )
  );
};
const DateField = function(p) {
  const [open, setOpen] = React.useState(false);
  return React.createElement(View, { style: { marginBottom: 19 }, componentId: 'date-wrap-' + p.label },
    React.createElement(TextLine, { style: s.fieldLabel }, p.label),
    React.createElement(Action, { title: p.value ? dateText(p.value) : 'روز / ماه / سال شمسی', icon: 'calendar-outline', onPress: function() { setOpen(true); }, fillStyle: [s.input, { flexDirection: 'row', justifyContent: 'space-between' }], style: { width: '100%' } }),
    React.createElement(DateTimePickerModal, { isVisible: open, mode: p.mode || 'date', date: p.mode === 'time' ? (p.value || new Date()) : localDate(p.value), onConfirm: function(d) { setOpen(false); Haptics.selectionAsync(); p.onChange(p.mode === 'time' ? d : localDay(d)); }, onCancel: function() { setOpen(false); }, componentId: 'picker-' + p.label })
  );
};
const Header = function(p) {
  return React.createElement(View, { style: s.header, componentId: 'header-' + p.title },
    p.back ? React.createElement(Action, { title: '', icon: 'arrow-forward-outline', onPress: p.back, fillStyle: { width: 48, height: 48 }, id: 'button-back-' + p.title }) : null,
    React.createElement(TextLine, { style: [s.headerTitle, { flex: 1 }], lines: 1 }, p.title),
    p.action ? React.createElement(Action, { title: p.action, onPress: p.onAction, primary: !!p.primaryAction }) : null
  );
};
const Shell = function(p) {
  const insets = useSafeAreaInsets();
  const height = useWindowDimensions().height;
  const bottom = p.tab ? TAB_MENU_HEIGHT + insets.bottom : insets.bottom;
  return React.createElement(View, { style: s.root, componentId: 'screen-' + p.id },
    React.createElement(StatusBar, { backgroundColor: c.bg, barStyle: 'light-content' }),
    p.header || null,
    React.createElement(ScrollView, { style: { height: Math.max(220, height - insets.top - insets.bottom - (p.header ? 65 : 0)) }, contentContainerStyle: { paddingHorizontal: 20, paddingTop: p.header ? 16 : Math.max(16, insets.top + 16), paddingBottom: bottom + SCROLL_EXTRA_PADDING + (p.footer ? 65 : 0) }, componentId: 'scroll-' + p.id }, p.children),
    p.footer ? React.createElement(View, { style: [s.footer, { bottom: bottom }], componentId: 'footer-' + p.id }, React.createElement(Action, { title: p.footer, primary: true, onPress: p.onFooter, disabled: p.footerDisabled, style: { width: '100%' } })) : null
  );
};
const useData = function() {
  const seasons = dataSource.db.useQuery(['seasons'], dataSource.supabase?.from('seasons').select('*'));
  const squads = dataSource.db.useQuery(['squads'], dataSource.supabase?.from('squads').select('*'));
  const coaches = dataSource.db.useQuery(['coaches'], dataSource.supabase?.from('coaches').select('*'));
  const venues = dataSource.db.useQuery(['venues'], dataSource.supabase?.from('venues').select('*'));
  const players = dataSource.db.useQuery(['players'], dataSource.supabase?.from('players').select('*'), { limit: 500 });
  const enrollments = dataSource.db.useQuery(['enrollments'], dataSource.supabase?.from('enrollments').select('*'), { limit: 500 });
  const sessions = dataSource.db.useQuery(['sessions'], dataSource.supabase?.from('sessions').select('*'), { limit: 500 });
  const attendance = dataSource.db.useQuery(['attendance'], dataSource.supabase?.from('attendance').select('*'), { limit: 500 });
  return {
    seasons: { data: seasons.data || [], error: seasons.error, isLoading: seasons.isLoading, refetch: seasons.refetch },
    squads: { data: squads.data || [], error: squads.error, isLoading: squads.isLoading, refetch: squads.refetch },
    coaches: { data: coaches.data || [], error: coaches.error, isLoading: coaches.isLoading, refetch: coaches.refetch },
    venues: { data: venues.data || [], error: venues.error, isLoading: venues.isLoading, refetch: venues.refetch },
    players: { data: players.data || [], error: players.error, isLoading: players.isLoading, refetch: players.refetch },
    enrollments: { data: enrollments.data || [], error: enrollments.error, isLoading: enrollments.isLoading, refetch: enrollments.refetch },
    sessions: { data: sessions.data || [], error: sessions.error, isLoading: sessions.isLoading, refetch: sessions.refetch },
    attendance: { data: attendance.data || [], error: attendance.error, isLoading: attendance.isLoading, refetch: attendance.refetch }
  };
};
const find = function(rows, id) { return rows.find(function(row) { return row && row.id === id; }) || null; };
const nameOf = function(rows, id, key) { const row = find(rows, id); return row ? row[key] || 'بدون نام' : 'تعیین نشده'; };
const countMembers = function(data, squadId) { return data.enrollments.data.filter(function(e) { return e && e.squad_id === squadId && e.membership_status === 'active'; }).length; };
const showError = function(error) { notice('ذخیره انجام نشد: ' + (error && error.message ? error.message : 'دوباره تلاش کنید.')); };
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  text: { color: c.ink, writingDirection: 'rtl' },
  small: { color: c.muted, fontSize: 12, lineHeight: 19 },
  bodyMuted: { color: c.muted, fontSize: 15, lineHeight: 24 },
  heroTitle: { fontSize: 36, lineHeight: 42, fontWeight: '700', marginTop: 20 },
  header: { height: 65, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 10 },
  headerTitle: { fontSize: 21, lineHeight: 28, fontWeight: '700' },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 11 },
  sectionTitle: { fontSize: 19, lineHeight: 26, fontWeight: '700' },
  card: { backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: T.radiusMd, padding: 18 },
  raised: { borderColor: c.border, borderWidth: 1, borderRadius: T.radiusMd, padding: 18, overflow: 'hidden' },
  figure: { color: c.lime, fontSize: 58, lineHeight: 66, fontFamily: 'BarlowCondensed_600SemiBold' },
  primary: { minHeight: 48, minWidth: 120, paddingHorizontal: 16, borderRadius: T.radiusSm, flexDirection: 'row', gap: 7, justifyContent: 'center', alignItems: 'center' },
  primaryText: { color: c.on, fontSize: 15, fontWeight: '700' },
  plainAction: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomColor: c.border, borderBottomWidth: 1, paddingVertical: 10 },
  rowIcon: { width: 38, height: 38, borderRadius: T.radiusSm, backgroundColor: c.soft, justifyContent: 'center', alignItems: 'center' },
  rowTitle: { fontSize: 15, lineHeight: 22, fontWeight: '700' },
  avatar: { width: 44, height: 44, borderRadius: T.radiusPill, backgroundColor: c.raised },
  emptyArt: { height: 164, borderRadius: T.radiusMd, borderWidth: 1, borderColor: c.border, justifyContent: 'center', alignItems: 'center' },
  fieldLabel: { fontSize: 13, fontWeight: '700', marginBottom: 9 },
  input: { minHeight: 54, borderRadius: T.radiusSm, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, color: c.ink, paddingHorizontal: 15, fontSize: 15 },
  chip: { backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: T.radiusPill, paddingHorizontal: 14 },
  footer: { position: 'absolute', left: 0, right: 0, backgroundColor: c.bg, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, borderTopWidth: 1, borderTopColor: c.border }
});
const make = function(type) {
  return function Page(props) {
    const navigation = props.navigation;
    const route = props.route;
    const params = route && route.params ? route.params : {};
    const data = useData();
    const insertSeason = dataSource.db.useInsert('seasons', { associatedQueryKeys: [['seasons']] });
    const updateSeason = dataSource.db.useUpdate('seasons', { associatedQueryKeys: [['seasons']] });
    const deleteSeason = dataSource.db.useDelete('seasons', { associatedQueryKeys: [['seasons']] });
    const insertSquad = dataSource.db.useInsert('squads', { associatedQueryKeys: [['squads']] });
    const updateSquad = dataSource.db.useUpdate('squads', { associatedQueryKeys: [['squads']] });
    const deleteSquad = dataSource.db.useDelete('squads', { associatedQueryKeys: [['squads']] });
    const insertPlayer = dataSource.db.useInsert('players', { associatedQueryKeys: [['players']] });
    const updatePlayer = dataSource.db.useUpdate('players', { associatedQueryKeys: [['players']] });
    const deletePlayer = dataSource.db.useDelete('players', { associatedQueryKeys: [['players']] });
    const insertEnrollment = dataSource.db.useInsert('enrollments', { associatedQueryKeys: [['enrollments']] });
    const insertSession = dataSource.db.useInsert('sessions', { associatedQueryKeys: [['sessions']] });
    const updateSession = dataSource.db.useUpdate('sessions', { associatedQueryKeys: [['sessions']] });
    const deleteSession = dataSource.db.useDelete('sessions', { associatedQueryKeys: [['sessions']] });
    const insertAttendance = dataSource.db.useInsert('attendance', { associatedQueryKeys: [['attendance']] });
    const updateAttendance = dataSource.db.useUpdate('attendance', { associatedQueryKeys: [['attendance']] });
    const deleteAttendance = dataSource.db.useDelete('attendance', { associatedQueryKeys: [['attendance']] });
    const insertCoach = dataSource.db.useInsert('coaches', { associatedQueryKeys: [['coaches']] });
    const updateCoach = dataSource.db.useUpdate('coaches', { associatedQueryKeys: [['coaches']] });
    const deleteCoach = dataSource.db.useDelete('coaches', { associatedQueryKeys: [['coaches']] });
    const insertVenue = dataSource.db.useInsert('venues', { associatedQueryKeys: [['venues']] });
    const updateVenue = dataSource.db.useUpdate('venues', { associatedQueryKeys: [['venues']] });
    const deleteVenue = dataSource.db.useDelete('venues', { associatedQueryKeys: [['venues']] });
    const [title, setTitle] = React.useState('');
    const [age, setAge] = React.useState('');
    const [capacity, setCapacity] = React.useState('20');
    const [start, setStart] = React.useState('');
    const [end, setEnd] = React.useState('');
    const [selectedSeason, setSelectedSeason] = React.useState('');
    const [selectedSquad, setSelectedSquad] = React.useState('');
    const [selectedCoach, setSelectedCoach] = React.useState('');
    const [selectedVenue, setSelectedVenue] = React.useState('');
    const [selectedPlayer, setSelectedPlayer] = React.useState('');
    const [kind, setKind] = React.useState('practice');
    const [sessionDate, setSessionDate] = React.useState('');
    const [sessionTime, setSessionTime] = React.useState(new Date());
    const [search, setSearch] = React.useState('');
    const [filter, setFilter] = React.useState('all');
    const [draftAttendance, setDraftAttendance] = React.useState({});
    const [busy, setBusy] = React.useState(false);
    const [formError, setFormError] = React.useState('');
    const [coachName, setCoachName] = React.useState('');
    const [venueName, setVenueName] = React.useState('');
    const [editId, setEditId] = React.useState('');
    const [editText, setEditText] = React.useState('');
    const currentSeason = data.seasons.data.find(function(x) { return x && x.season_status === 'active'; }) || data.seasons.data[0] || null;
    const seasonId = selectedSeason || (currentSeason && currentSeason.id) || '';
    const squad = find(data.squads.data, params.squadId) || data.squads.data[0] || null;
    const player = find(data.players.data, params.playerId) || data.players.data[0] || null;
    const session = find(data.sessions.data, params.sessionId) || data.sessions.data[0] || null;
    const members = session ? data.enrollments.data.filter(function(e) { return e && e.squad_id === session.squad_id && e.membership_status === 'active'; }).map(function(e) { return find(data.players.data, e.player_id); }).filter(Boolean) : [];
    const activePlayers = data.enrollments.data.filter(function(e) { return e && e.membership_status === 'active' && (!currentSeason || e.season_id === currentSeason.id); });
    const pendingPlayers = data.players.data.filter(function(x) { return x && ['new_request', 'under_review', 'documents_pending', 'accepted'].indexOf(x.enrollment_status) >= 0; });
    const go = function(screen, p) { navigation.navigate(screen, p || {}); };
    const back = function() { navigation.goBack(); };
    const saved = function(destination) {
      setBusy(false); setFormError(''); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      notice('با موفقیت ذخیره شد.');
      if (destination) navigation.navigate(destination);
    };
    const failed = function(err) { setBusy(false); setFormError(err && err.message ? err.message : 'ذخیره انجام نشد. دوباره تلاش کنید.'); showError(err); };
    const submit = function(operation, row, destination) {
      if (busy) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setBusy(true); setFormError('');
      operation.mutate(row).then(function(result) { if (result.error) failed(result.error); else saved(destination); }, failed);
    };
    const seasonOptions = data.seasons.data.filter(Boolean).map(function(x) { return { id: x.id, title: x.season_title || 'بدون نام' }; });
    const squadOptions = data.squads.data.filter(function(x) { return x && (!seasonId || x.season_id === seasonId); }).map(function(x) { return { id: x.id, title: x.squad_title || 'بدون نام' }; });
    const coachOptions = data.coaches.data.filter(Boolean).map(function(x) { return { id: x.id, title: x.display_name || 'بدون نام' }; });
    const venueOptions = data.venues.data.filter(Boolean).map(function(x) { return { id: x.id, title: x.venue_title || 'بدون نام' }; });
    const errorLine = formError ? React.createElement(TextLine, { style: { color: T.dangerColor, marginVertical: 10 } }, formError) : null;
    let content = null;
    let header = null;
    let footer = null;
    let onFooter = null;
    let tab = ['ManagerHome', 'Players', 'Schedule', 'Reports'].indexOf(type) >= 0;

    if (type === 'ManagerHome') {
      const upcoming = data.sessions.data.filter(function(x) { return x && x.session_status === 'planned'; }).sort(function(a, b) { return String(a.scheduled_start).localeCompare(String(b.scheduled_start)); })[0] || null;
      content = React.createElement(View, { componentId: 'home-content' },
        React.createElement(View, { style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, componentId: 'home-topline' },
          React.createElement(View, { componentId: 'home-brand' }, React.createElement(TextLine, { style: { fontSize: 30, fontFamily: 'BarlowCondensed_600SemiBold' } }, 'فوتبالیار'), React.createElement(TextLine, { style: s.small }, 'مدیریت مدرسهٔ فوتبال')),
          React.createElement(View, { style: [s.card, { borderRadius: T.radiusPill, padding: 10 }], componentId: 'home-date-chip' }, React.createElement(TextLine, { style: s.small }, 'امروز، ' + dateText(new Date())))
        ),
        React.createElement(TextLine, { style: s.heroTitle }, 'امروز کنار زمین'),
        React.createElement(TextLine, { style: [s.bodyMuted, { marginBottom: 18 }] }, 'جلسهٔ بعد و کارهای نیازمند پیگیری'),
        upcoming ? React.createElement(LinearGradient, { colors: [c.raised, c.card], style: [s.raised, { borderRadius: 24 }], componentId: 'home-attendance-card' },
          React.createElement(TextLine, { style: { color: c.lime, fontSize: 13 } }, 'تمرین · ' + nameOf(data.squads.data, upcoming.squad_id, 'squad_title')),
          React.createElement(View, { style: { alignItems: 'center', marginVertical: 10 }, componentId: 'home-pitch' }, React.createElement(Pitch, { height: 62 })),
          React.createElement(TextLine, { style: { fontSize: 21, fontWeight: '700' } }, upcoming.session_title || 'جلسهٔ تمرین'),
          React.createElement(TextLine, { style: s.small }, dateText(upcoming.scheduled_start) + ' · ' + nameOf(data.venues.data, upcoming.venue_id, 'venue_title')),
          React.createElement(View, { style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }, componentId: 'home-session-foot' },
            React.createElement(View, { componentId: 'home-count' }, React.createElement(TextLine, { style: s.figure }, String(countMembers(data, upcoming.squad_id))), React.createElement(TextLine, { style: s.small }, 'بازیکن در فهرست')),
            React.createElement(Action, { title: 'ثبت حضور', icon: 'checkmark-circle-outline', primary: true, onPress: function() { go('Attendance', { sessionId: upcoming.id }); } })
          )
        ) : React.createElement(Empty, { id: 'home', title: 'زمین بازی را آماده کنیم', description: 'هنوز جلسه‌ای برنامه‌ریزی نشده است. نخستین فصل و گروه را بسازید.', action: 'ایجاد نخستین فصل', onPress: function() { go('NewSeason'); } }),
        React.createElement(Heading, { title: 'وضعیت امروز' }),
        React.createElement(View, { style: { flexDirection: 'row', gap: 10 }, componentId: 'home-overview' },
          [['مربیان', data.coaches.data.length], ['درخواست ثبت‌نام', pendingPlayers.length]].map(function(x, i) { return React.createElement(View, { key: i, style: [s.card, { flex: 1, padding: 12 }], componentId: 'home-stat-' + i }, React.createElement(TextLine, { style: s.small }, x[0]), React.createElement(TextLine, { style: { fontFamily: 'BarlowCondensed_600SemiBold', fontSize: 35 } }, String(x[1]))); })
        ),
        React.createElement(Heading, { title: 'پیگیری‌های ضروری' }),
        React.createElement(Row, { id: 'requests', icon: 'calendar-outline', title: 'بررسی درخواست‌های ثبت‌نام', detail: pendingPlayers.length + ' درخواست در جریان', onPress: function() { go('Applications'); } }),
        React.createElement(Row, { id: 'seasons', icon: 'football-outline', title: 'فصل‌ها و گروه‌های تمرینی', detail: data.squads.data.length + ' گروه ثبت‌شده', onPress: function() { go('Seasons'); } })
      );
    } else if (type === 'Players') {
      const visible = data.players.data.filter(function(x) { return x && (x.display_name || '').includes(search) && (filter === 'all' || x.enrollment_status === filter); });
      content = React.createElement(View, { componentId: 'players-content' },
        React.createElement(View, { style: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, componentId: 'players-top' },
          React.createElement(TextLine, { style: s.heroTitle }, 'بازیکنان'),
          React.createElement(View, { style: { flexDirection: 'row', alignItems: 'center' }, componentId: 'players-actions' },
            React.createElement(Action, { title: 'درخواست‌ها', color: c.lime, onPress: function() { go('Applications'); } }),
            React.createElement(Action, { title: '', icon: 'add-outline', primary: true, onPress: function() { go('NewApplication'); }, fillStyle: { minWidth: 48 } })
          )
        ),
        React.createElement(LinearGradient, { colors: [c.raised, c.card], style: [s.raised, { marginTop: 15 }], componentId: 'players-summary' },
          React.createElement(TextLine, { style: s.small }, 'بازیکنان فعال فصل جاری'),
          React.createElement(TextLine, { style: s.figure }, String(activePlayers.length)),
          React.createElement(TextLine, { style: s.small }, 'در ' + data.squads.data.length + ' گروه تمرینی · ' + (currentSeason ? currentSeason.season_title : 'فصل ثبت نشده'))
        ),
        React.createElement(TextInput, { value: search, onChangeText: setSearch, placeholder: 'جست‌وجوی نام بازیکن', placeholderTextColor: c.muted, style: [s.input, { marginTop: 18, marginBottom: 12 }], componentId: 'players-search', autoCapitalize: 'words', autoCorrect: false }),
        React.createElement(Select, { label: 'وضعیت', options: [{ id: 'all', title: 'همه' }, { id: 'active', title: 'فعال' }, { id: 'under_review', title: 'در انتظار بررسی' }, { id: 'documents_pending', title: 'تکمیل مدارک' }], value: filter, onChange: setFilter }),
        React.createElement(Heading, { title: 'فهرست بازیکنان', extra: visible.length + ' نفر' }),
        visible.length ? visible.map(function(x, i) { return React.createElement(Row, { key: x.id, id: x.id, index: i, image: i % 2 ? 'IMAGE:youth-football-player-portrait' : 'IMAGE:young-football-player-portrait', title: x.display_name, detail: x.enrollment_status === 'active' ? 'عضو فعال' : 'درخواست در جریان', onPress: function() { go('PlayerDetail', { playerId: x.id }); } }); }) :
          React.createElement(Empty, { id: 'players', title: 'زمین آماده است.', description: 'هنوز بازیکنی در این فهرست نیست. نخستین پرونده را بسازید تا گروه‌بندی را شروع کنید.', action: 'افزودن نخستین بازیکن', onPress: function() { go('NewApplication'); } })
      );
    } else if (type === 'Schedule') {
      const ordered = data.sessions.data.filter(Boolean).slice().sort(function(a, b) { return String(a.scheduled_start).localeCompare(String(b.scheduled_start)); });
      content = React.createElement(View, { componentId: 'schedule-content' },
        React.createElement(View, { style: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, componentId: 'schedule-top' },
          React.createElement(TextLine, { style: { fontSize: 30, fontWeight: '700' } }, 'برنامه'),
          React.createElement(View, { style: { flexDirection: 'row' }, componentId: 'schedule-actions' }, React.createElement(Action, { title: 'گروه‌ها', onPress: function() { go('Squads'); } }), React.createElement(Action, { title: 'ساخت جلسه', primary: true, icon: 'add-outline', onPress: function() { go('NewSession'); } }))
        ),
        React.createElement(TextLine, { style: s.heroTitle }, 'این هفته، روی زمین'),
        React.createElement(TextLine, { style: s.bodyMuted }, 'جلسه‌های تمرین و مسابقه'),
        React.createElement(Heading, { title: 'جلسه‌ها', extra: ordered.length + ' جلسه' }),
        ordered.length ? ordered.map(function(x, i) {
          return React.createElement(R.default.View, { key: x.id, entering: R.FadeInDown.duration(250).delay(Math.min(i, 8) * 40), layout: R.LinearTransition, componentId: 'schedule-animated-' + x.id },
            React.createElement(TouchableOpacity, { activeOpacity: 0.7, onPress: function() { go('SessionDetail', { sessionId: x.id }); }, componentId: 'schedule-session-' + x.id },
              React.createElement(LinearGradient, { colors: [c.raised, c.card], style: [s.raised, { marginBottom: 10 }], componentId: 'session-card-' + x.id },
                React.createElement(TextLine, { style: { color: c.lime, fontSize: 13 } }, (x.session_kind === 'match' ? 'مسابقه' : 'تمرین') + ' · ' + nameOf(data.squads.data, x.squad_id, 'squad_title')),
                React.createElement(TextLine, { style: { fontSize: 21, fontWeight: '700', marginTop: 15 } }, x.session_title || 'جلسه'),
                React.createElement(TextLine, { style: [s.small, { marginTop: 6 }] }, dateText(x.scheduled_start) + ' · ' + nameOf(data.venues.data, x.venue_id, 'venue_title')),
                React.createElement(TextLine, { style: { color: c.lime, fontSize: 23, marginTop: 12, fontFamily: 'BarlowCondensed_600SemiBold' } }, x.scheduled_start ? new Date(x.scheduled_start).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : '—')
              )
            )
          );
        }) : React.createElement(Empty, { id: 'schedule', title: 'زمین هنوز خالی‌ست', description: 'هنوز جلسه‌ای ثبت نشده است. تمرین یا مسابقهٔ نخست را برای یکی از گروه‌ها برنامه‌ریزی کنید.', action: 'ساخت جلسه', onPress: function() { go('NewSession'); } })
      );
    } else if (type === 'Reports') {
      const attendanceRows = data.attendance.data.filter(Boolean);
      const present = attendanceRows.filter(function(x) { return x.attendance_status === 'present'; }).length;
      const pct = attendanceRows.length ? Math.round(100 * present / attendanceRows.length) : null;
      const remaining = data.squads.data.reduce(function(sum, x) { return sum + Math.max(0, Number(x.capacity || 0) - countMembers(data, x.id)); }, 0);
      content = React.createElement(View, { componentId: 'reports-content' },
        React.createElement(TextLine, { style: s.heroTitle }, 'گزارش‌ها'),
        React.createElement(TextLine, { style: [s.bodyMuted, { marginBottom: 18 }] }, 'شاخص‌ها بر پایهٔ داده‌های ثبت‌شدهٔ حساب شما'),
        React.createElement(LinearGradient, { colors: [c.raised, c.card], style: s.raised, componentId: 'reports-hero' },
          React.createElement(TextLine, { style: { color: c.lime, fontSize: 13 } }, 'حضور ثبت‌شده'),
          React.createElement(TextLine, { style: [s.figure, { color: c.ink }] }, pct === null ? '—' : pct + '٪'),
          React.createElement(TextLine, { style: s.bodyMuted }, attendanceRows.length ? present + ' مورد حاضر از ' + attendanceRows.length + ' وضعیت ثبت‌شده' : 'برای محاسبهٔ نرخ حضور، ابتدا حضور جلسه‌ها را ثبت کنید.'),
          React.createElement(View, { style: { height: 7, borderRadius: 9, backgroundColor: c.border, marginTop: 18 }, componentId: 'report-track' }, pct !== null ? React.createElement(View, { style: { width: pct + '%', height: 7, backgroundColor: c.lime, borderRadius: 9 }, componentId: 'report-fill' }) : null),
          React.createElement(TextLine, { style: [s.small, { marginTop: 10 }] }, 'منبع: جدول حضور · همهٔ جلسه‌های ثبت‌شده')
        ),
        React.createElement(Heading, { title: 'حضور به تفکیک گروه' }),
        data.squads.data.length ? data.squads.data.map(function(x, i) {
          const rows = attendanceRows.filter(function(a) { return a.squad_id === x.id; });
          const n = rows.filter(function(a) { return a.attendance_status === 'present'; }).length;
          return React.createElement(Row, { key: x.id, id: 'report-' + x.id, index: i, title: x.squad_title, detail: rows.length + ' وضعیت ثبت‌شده', end: rows.length ? Math.round(n * 100 / rows.length) + '٪' : '—', onPress: function() { go('SquadDetail', { squadId: x.id }); } });
        }) : React.createElement(TextLine, { style: s.small }, 'هنوز گروهی برای گزارش وجود ندارد.'),
        React.createElement(Heading, { title: 'جذب و ظرفیت فصل' }),
        React.createElement(View, { style: { flexDirection: 'row', gap: 10 }, componentId: 'report-two-stats' },
          [['درخواست‌های ثبت‌نام', pendingPlayers.length], ['ظرفیت باقی‌مانده', remaining]].map(function(x, i) { return React.createElement(View, { key: i, style: [s.card, { flex: 1, padding: 13 }], componentId: 'report-stat-' + i }, React.createElement(TextLine, { style: s.small }, x[0]), React.createElement(TextLine, { style: { fontSize: 35, fontFamily: 'BarlowCondensed_600SemiBold' } }, String(x[1]))); })
        ),
        React.createElement(TextLine, { style: [s.small, { marginTop: 13 }] }, 'ظرفیت باقی‌مانده = مجموع ظرفیت گروه‌ها منهای عضویت‌های فعال؛ درخواست‌ها در آن حساب نشده‌اند.')
      );
    } else if (type === 'Seasons') {
      header = React.createElement(Header, { title: 'فصل‌ها', back, action: 'فصل جدید', onAction: function() { go('NewSeason'); } });
      content = React.createElement(View, { componentId: 'seasons-content' },
        React.createElement(TextLine, { style: s.figure }, String(data.seasons.data.length) + ' فصل'),
        React.createElement(TextLine, { style: s.bodyMuted }, 'برنامه و گروه‌های هر فصل با سابقه‌ای جداگانه نگهداری می‌شوند.'),
        React.createElement(Heading, { title: 'فصل‌ها' }),
        data.seasons.data.length ? data.seasons.data.filter(Boolean).map(function(x, i) { return React.createElement(Row, { key: x.id, id: x.id, index: i, icon: 'calendar-outline', title: x.season_title, detail: dateText(x.start_on) + ' تا ' + dateText(x.end_on), end: x.season_status === 'active' ? 'فعال' : 'پایان‌یافته', onPress: function() { go('Squads'); } }); }) : React.createElement(TextLine, { style: s.small }, 'هنوز فصلی ثبت نشده است.'),
        React.createElement(TextLine, { style: [s.small, { marginTop: 20 }] }, 'ساخت فصل تازه، سوابق فصل‌های پیش را تغییر نمی‌دهد.')
      );
      footer = 'ایجاد فصل جدید'; onFooter = function() { go('NewSeason'); };
    } else if (type === 'NewSeason') {
      header = React.createElement(Header, { title: 'فصل جدید', back });
      content = React.createElement(View, { componentId: 'new-season-content' },
        React.createElement(TextLine, { style: [s.bodyMuted, { marginBottom: 27 }] }, 'بازهٔ فصل را مشخص کنید. گروه‌ها و برنامه‌ها را پس از ثبت به آن اضافه کنید.'),
        React.createElement(Field, { label: 'نام فصل', value: title, onChangeText: setTitle, placeholder: 'مثلاً فصل پاییز ۱۴۰۴', autoCapitalize: 'words' }),
        React.createElement(DateField, { label: 'تاریخ آغاز', value: start, onChange: setStart }),
        React.createElement(DateField, { label: 'تاریخ پایان', value: end, onChange: setEnd }),
        React.createElement(View, { style: s.card, componentId: 'season-history-note' }, React.createElement(TextLine, { style: s.rowTitle }, 'سابقهٔ فصل‌های قبلی حفظ می‌شود'), React.createElement(TextLine, { style: s.small }, 'ساخت فصل تازه، عضویت بازیکنان و گزارش‌های پیشین را تغییر نمی‌دهد.')),
        errorLine
      );
      footer = busy ? 'در حال ذخیره...' : 'ثبت فصل';
      onFooter = function() {
        if (!title.trim() || !start || !end || end <= start) { setFormError('نام فصل و بازهٔ زمانی معتبر را وارد کنید.'); return; }
        submit(insertSeason, { season_title: title.trim(), start_on: start, end_on: end, season_status: 'planned' }, 'Seasons');
      };
    } else if (type === 'Squads') {
      header = React.createElement(Header, { title: 'گروه‌ها', back, action: 'گروه جدید', onAction: function() { go('NewSquad'); }, primaryAction: true });
      const seasonSquads = data.squads.data.filter(function(x) { return x && (!currentSeason || x.season_id === currentSeason.id); });
      const remaining = seasonSquads.reduce(function(sum, x) { return sum + Math.max(0, Number(x.capacity || 0) - countMembers(data, x.id)); }, 0);
      content = React.createElement(View, { componentId: 'squads-content' },
        React.createElement(Action, { title: 'فصل‌ها', color: c.lime, onPress: function() { go('Seasons'); } }),
        React.createElement(TextLine, { style: s.small }, 'فصل جاری · ' + (currentSeason ? currentSeason.season_title : 'بدون فصل')),
        React.createElement(TextLine, { style: s.heroTitle }, 'جایی برای رشد هر بازیکن'),
        React.createElement(LinearGradient, { colors: [c.raised, c.card], style: [s.raised, { marginTop: 18 }], componentId: 'squads-capacity' },
          React.createElement(TextLine, { style: s.small }, 'ظرفیت باقی‌ماندهٔ فصل'),
          React.createElement(TextLine, { style: s.figure }, String(remaining)),
          React.createElement(TextLine, { style: s.bodyMuted }, 'جای خالی در ' + seasonSquads.length + ' گروه')
        ),
        React.createElement(Heading, { title: 'گروه‌های فعال', extra: seasonSquads.length + ' گروه' }),
        seasonSquads.length ? seasonSquads.map(function(x, i) { return React.createElement(Row, { key: x.id, id: x.id, index: i, icon: 'people-outline', title: x.squad_title, detail: (x.age_band || '') + ' · مربی ' + nameOf(data.coaches.data, x.coach_id, 'display_name'), end: Math.max(0, Number(x.capacity || 0) - countMembers(data, x.id)) + ' جای خالی', onPress: function() { go('SquadDetail', { squadId: x.id }); } }); }) : React.createElement(TextLine, { style: s.small }, 'هنوز گروهی برای این فصل ساخته نشده است.')
      );
    } else if (type === 'NewSquad') {
      header = React.createElement(Header, { title: 'گروه جدید', back });
      content = React.createElement(View, { componentId: 'new-squad-content' },
        React.createElement(TextLine, { style: [s.bodyMuted, { marginBottom: 22 }] }, 'مشخصات گروه و مربی مسئول را برای فصل انتخاب‌شده تعیین کنید.'),
        React.createElement(Field, { label: 'نام گروه', value: title, onChangeText: setTitle, placeholder: 'نام گروه', autoCapitalize: 'words' }),
        React.createElement(Field, { label: 'ردهٔ سنی', value: age, onChangeText: setAge, placeholder: 'مثلاً زیر ۱۲ سال' }),
        React.createElement(Field, { label: 'ظرفیت بازیکن', value: capacity, onChangeText: function(x) { setCapacity(x.replace(/[^0-9]/g, '')); }, keyboardType: 'numeric' }),
        React.createElement(Select, { label: 'فصل', options: seasonOptions, value: seasonId, onChange: setSelectedSeason }),
        React.createElement(Select, { label: 'مربی مسئول', options: coachOptions, value: selectedCoach, onChange: setSelectedCoach }),
        React.createElement(TextLine, { style: s.small }, 'مربی یا زمین تازه را در بخش گروه‌ها اضافه کنید.'),
        errorLine
      );
      footer = busy ? 'در حال ذخیره...' : 'ثبت گروه';
      onFooter = function() {
        if (!title.trim() || !age.trim() || !seasonId || !Number(capacity)) { setFormError('نام، ردهٔ سنی، فصل و ظرفیت معتبر لازم است.'); return; }
        submit(insertSquad, { squad_title: title.trim(), age_band: age.trim(), capacity: Number(capacity), season_id: seasonId, coach_id: selectedCoach || null }, 'Squads');
      };
    } else if (type === 'Applications') {
      header = React.createElement(Header, { title: 'درخواست‌های ثبت‌نام', back, action: 'درخواست جدید', onAction: function() { go('NewApplication'); } });
      content = React.createElement(View, { componentId: 'applications-content' },
        React.createElement(TextLine, { style: s.heroTitle }, 'هر درخواست، یک مسیر روشن'),
        React.createElement(TextLine, { style: s.bodyMuted }, 'از دریافت درخواست تا بررسی ظرفیت و تعیین گروه'),
        React.createElement(View, { style: [s.card, { marginTop: 20 }], componentId: 'applications-count' }, React.createElement(TextLine, { style: s.figure }, String(pendingPlayers.length)), React.createElement(TextLine, { style: s.rowTitle }, 'درخواست در جریان')),
        React.createElement(Heading, { title: 'فهرست خصوصی', extra: 'جدیدترین ابتدا' }),
        pendingPlayers.length ? pendingPlayers.map(function(x, i) { return React.createElement(Row, { key: x.id, id: x.id, index: i, image: i % 2 ? 'IMAGE:junior-football-player-portrait' : 'IMAGE:young-football-player-portrait', title: x.display_name, detail: x.enrollment_status === 'documents_pending' ? 'تکمیل مدارک' : 'نیازمند بررسی', onPress: function() { go('ApplicationDetail', { playerId: x.id }); } }); }) : React.createElement(TextLine, { style: s.small }, 'درخواستی در جریان نیست.'),
        React.createElement(TextLine, { style: [s.small, { marginTop: 18 }] }, 'این فهرست در حساب شما نگهداری می‌شود؛ فقط افراد مجاز به آن دسترسی دارند.')
      );
    } else if (type === 'NewApplication') {
      header = React.createElement(Header, { title: 'درخواست جدید', back });
      content = React.createElement(View, { componentId: 'new-application-content' },
        React.createElement(TextLine, { style: s.heroTitle }, 'شروع عضویت'),
        React.createElement(TextLine, { style: [s.bodyMuted, { marginBottom: 24 }] }, 'برای بررسی درخواست، اطلاعات اولیهٔ بازیکن کافی است. گروه پس از بررسی ظرفیت تعیین می‌شود.'),
        React.createElement(Heading, { title: 'اطلاعات بازیکن' }),
        React.createElement(Field, { label: 'نام و نام خانوادگی بازیکن', value: title, onChangeText: setTitle, placeholder: 'نام بازیکن', autoCapitalize: 'words' }),
        React.createElement(Field, { label: 'ردهٔ سنی درخواستی', value: age, onChangeText: setAge, placeholder: 'مثلاً زیر ۱۲ سال' }),
        React.createElement(View, { style: s.card, componentId: 'application-privacy' }, React.createElement(TextLine, { style: s.small }, 'پروندهٔ بازیکن در حساب شما ذخیره می‌شود. اطلاعات سرپرست تا فراهم‌شدن ساختار امن و مجوزهای لازم جمع‌آوری نمی‌شود.')),
        errorLine
      );
      footer = busy ? 'در حال ثبت...' : 'ثبت درخواست';
      onFooter = function() {
        if (!title.trim()) { setFormError('نام بازیکن را وارد کنید.'); return; }
        submit(insertPlayer, { display_name: title.trim(), enrollment_status: 'new_request' }, 'Applications');
      };
    } else if (type === 'ApplicationDetail') {
      header = React.createElement(Header, { title: 'بررسی درخواست', back, action: 'تخصیص به گروه', onAction: function() { if (player) go('AssignPlayer', { playerId: player.id }); } });
      content = React.createElement(View, { componentId: 'application-detail-content' },
        React.createElement(TextLine, { style: s.small }, 'پروندهٔ خصوصی · نگهداری در حساب شما'),
        React.createElement(View, { style: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 18 }, componentId: 'applicant-identity' },
          React.createElement(ExpoImage, { source: { uri: 'IMAGE:youth-football-player-portrait' }, style: { width: 70, height: 70, borderRadius: T.radiusMd }, contentFit: 'cover', componentId: 'applicant-photo' }),
          React.createElement(TextLine, { style: { fontSize: 30, fontWeight: '700' } }, player ? player.display_name : 'درخواستی انتخاب نشده است')
        ),
        React.createElement(View, { style: s.card, componentId: 'application-status-panel' },
          React.createElement(TextLine, { style: { color: c.lime, fontSize: 13 } }, 'وضعیت درخواست'),
          React.createElement(TextLine, { style: [s.sectionTitle, { marginTop: 14 }] }, player && player.enrollment_status === 'documents_pending' ? 'تکمیل مدارک' : 'گام بعد: بررسی ظرفیت گروه'),
          React.createElement(TextLine, { style: s.bodyMuted }, 'پیش از فعال‌شدن عضویت، گروه مناسب و مربی مسئول را تعیین کنید. سوابق عضویت قبلی حفظ می‌شود.')
        ),
        React.createElement(Heading, { title: 'مسیر تخصیص' }),
        React.createElement(Row, { id: 'received', icon: 'checkmark-circle-outline', title: 'درخواست دریافت شد', detail: 'پروندهٔ اولیه ثبت شده است.' }),
        React.createElement(Row, { id: 'review', icon: 'people-outline', title: 'بررسی گروه و ظرفیت', detail: 'گروه مناسب را از میان گزینه‌های دارای ظرفیت انتخاب کنید.' }),
        React.createElement(Select, { label: 'به‌روزرسانی وضعیت', options: [{ id: 'new_request', title: 'درخواست جدید' }, { id: 'under_review', title: 'در انتظار بررسی' }, { id: 'documents_pending', title: 'تکمیل مدارک' }, { id: 'accepted', title: 'پذیرفته‌شده' }, { id: 'withdrawn', title: 'انصراف' }], value: filter === 'all' ? (player ? player.enrollment_status : '') : filter, onChange: setFilter }),
        errorLine
      );
      footer = busy ? 'در حال ذخیره...' : 'ثبت تغییرات درخواست';
      onFooter = function() { if (player) submit(updatePlayer, { id: player.id, changes: { enrollment_status: filter === 'all' ? player.enrollment_status : filter } }); };
    } else if (type === 'AssignPlayer') {
      header = React.createElement(Header, { title: 'تخصیص بازیکن', back });
      const options = data.squads.data.filter(function(x) { return x && x.season_id === seasonId && countMembers(data, x.id) < Number(x.capacity || 0); }).map(function(x) { return { id: x.id, title: x.squad_title + ' · ' + (Number(x.capacity || 0) - countMembers(data, x.id)) + ' جای خالی' }; });
      content = React.createElement(View, { componentId: 'assign-content' },
        React.createElement(TextLine, { style: s.bodyMuted }, 'فصل و گروه را انتخاب کنید. سوابق عضویت قبلی محفوظ می‌ماند.'),
        React.createElement(View, { style: [s.card, { marginTop: 18, marginBottom: 24 }], componentId: 'assign-player-card' }, React.createElement(TextLine, { style: s.sectionTitle }, player ? player.display_name : 'بازیکنی انتخاب نشده است')),
        React.createElement(Select, { label: 'فصل عضویت', options: seasonOptions, value: seasonId, onChange: function(x) { setSelectedSeason(x); setSelectedSquad(''); } }),
        React.createElement(Select, { label: 'گروه دارای ظرفیت', options, value: selectedSquad, onChange: setSelectedSquad }),
        React.createElement(View, { style: s.card, componentId: 'assign-history-note' }, React.createElement(TextLine, { style: s.rowTitle }, 'سابقهٔ عضویت حفظ می‌شود'), React.createElement(TextLine, { style: s.small }, 'تخصیص جدید، عضویت‌های قبلی بازیکن را بازنویسی نمی‌کند.')),
        errorLine
      );
      footer = busy ? 'در حال ثبت...' : 'ثبت تخصیص';
      onFooter = function() {
        if (!player || !seasonId || !selectedSquad) { setFormError('بازیکن، فصل و گروه دارای ظرفیت را انتخاب کنید.'); return; }
        submit(insertEnrollment, { player_id: player.id, season_id: seasonId, squad_id: selectedSquad, membership_status: 'active', started_on: localDay(new Date()) }, 'Players');
      };
    } else if (type === 'PlayerDetail') {
      header = React.createElement(Header, { title: 'پروندهٔ ' + (player ? player.display_name : 'بازیکن'), back });
      const history = player ? data.enrollments.data.filter(function(x) { return x && x.player_id === player.id; }) : [];
      const own = player ? data.attendance.data.filter(function(x) { return x && x.player_id === player.id; }) : [];
      const ownPresent = own.filter(function(x) { return x.attendance_status === 'present'; }).length;
      const latest = history[history.length - 1] || null;
      content = React.createElement(View, { componentId: 'player-detail-content' },
        React.createElement(View, { style: { flexDirection: 'row', alignItems: 'center', gap: 16 }, componentId: 'player-identity' },
          React.createElement(ExpoImage, { source: { uri: 'IMAGE:youth-football-player-portrait' }, style: { width: 100, height: 112, borderRadius: T.radiusMd }, contentFit: 'cover', componentId: 'player-profile-photo' }),
          React.createElement(View, { style: { flex: 1 }, componentId: 'player-identity-copy' }, React.createElement(TextLine, { style: { color: c.lime, fontSize: 12 } }, 'پروندهٔ بازیکن'), React.createElement(TextLine, { style: { fontSize: 30, fontWeight: '700' } }, player ? player.display_name : 'بازیکنی ثبت نشده است'), React.createElement(TextLine, { style: s.small }, player && player.enrollment_status === 'active' ? 'عضویت فعال' : 'درخواست در جریان'))
        ),
        React.createElement(Heading, { title: 'گروه فعلی' }),
        React.createElement(View, { style: s.card, componentId: 'player-current-group' },
          React.createElement(TextLine, { style: { color: c.lime, fontSize: 12 } }, latest ? nameOf(data.seasons.data, latest.season_id, 'season_title') : 'بدون فصل'),
          React.createElement(TextLine, { style: { fontSize: 21, fontWeight: '700', marginTop: 6 } }, latest ? nameOf(data.squads.data, latest.squad_id, 'squad_title') : 'هنوز گروهی تخصیص داده نشده است.')
        ),
        React.createElement(Heading, { title: 'خلاصهٔ حضور' }),
        React.createElement(LinearGradient, { colors: [c.raised, c.card], style: s.raised, componentId: 'player-attendance-summary' },
          React.createElement(TextLine, { style: s.figure }, own.length ? Math.round(ownPresent * 100 / own.length) + '٪' : '—'),
          React.createElement(TextLine, { style: s.small }, own.length ? ownPresent + ' حاضر از ' + own.length + ' وضعیت ثبت‌شده' : 'هنوز حضوری ثبت نشده است.')
        ),
        React.createElement(Heading, { title: 'سابقهٔ عضویت' }),
        history.length ? history.map(function(x, i) { return React.createElement(Row, { key: x.id, id: x.id, index: i, icon: 'time-outline', title: nameOf(data.squads.data, x.squad_id, 'squad_title'), detail: nameOf(data.seasons.data, x.season_id, 'season_title') + ' · از ' + dateText(x.started_on) }); }) : React.createElement(TextLine, { style: s.small }, 'سابقهٔ عضویتی ثبت نشده است.'),
        player ? React.createElement(Action, { title: 'تخصیص به گروه', primary: true, style: { marginTop: 20 }, onPress: function() { go('AssignPlayer', { playerId: player.id }); } }) : null
      );
    } else if (type === 'SquadDetail') {
      header = React.createElement(Header, { title: squad ? 'گروه ' + squad.squad_title : 'گروه', back });
      const groupPlayers = squad ? data.enrollments.data.filter(function(x) { return x && x.squad_id === squad.id && x.membership_status === 'active'; }).map(function(x) { return find(data.players.data, x.player_id); }).filter(Boolean) : [];
      const free = squad ? Math.max(0, Number(squad.capacity || 0) - groupPlayers.length) : 0;
      content = React.createElement(View, { componentId: 'squad-detail-content' },
        React.createElement(LinearGradient, { colors: [c.raised, c.card], style: s.raised, componentId: 'squad-hero' },
          React.createElement(TextLine, { style: s.small }, squad ? squad.age_band : 'ردهٔ سنی ثبت نشده'),
          React.createElement(TextLine, { style: s.figure }, String(free)),
          React.createElement(TextLine, { style: s.bodyMuted }, 'جای خالی از ' + (squad ? squad.capacity : 0) + ' نفر'),
          React.createElement(View, { style: { height: 6, backgroundColor: c.border, borderRadius: 9, marginTop: 15 }, componentId: 'squad-capacity-track' }, squad && Number(squad.capacity) > 0 ? React.createElement(View, { style: { width: Math.min(100, 100 * groupPlayers.length / Number(squad.capacity)) + '%', height: 6, borderRadius: 9, backgroundColor: c.lime }, componentId: 'squad-capacity-fill' }) : null),
          React.createElement(TextLine, { style: [s.small, { marginTop: 9 }] }, groupPlayers.length + ' بازیکن عضو')
        ),
        React.createElement(Heading, { title: 'مربی مسئول' }),
        React.createElement(Row, { id: 'squad-coach', image: 'IMAGE:football-coach-portrait', title: squad ? nameOf(data.coaches.data, squad.coach_id, 'display_name') : 'مربی تعیین نشده', detail: 'مربی مسئول گروه' }),
        React.createElement(Heading, { title: 'اعضای گروه', extra: groupPlayers.length + ' بازیکن' }),
        groupPlayers.length ? groupPlayers.map(function(x, i) { return React.createElement(Row, { key: x.id, id: x.id, index: i, image: i % 2 ? 'IMAGE:young-football-player-training-portrait' : 'IMAGE:young-football-player-portrait', title: x.display_name, detail: 'عضو فعال', onPress: function() { go('PlayerDetail', { playerId: x.id }); } }); }) : React.createElement(TextLine, { style: s.small }, 'هنوز بازیکنی در این گروه عضو نیست.')
      );
      footer = 'افزودن بازیکن'; onFooter = function() { go('Players'); };
    } else if (type === 'SessionDetail') {
      header = React.createElement(Header, { title: session ? session.session_title : 'جزئیات جلسه', back });
      content = React.createElement(View, { componentId: 'session-detail-content' },
        React.createElement(LinearGradient, { colors: [c.raised, c.card], style: s.raised, componentId: 'session-detail-hero' },
          React.createElement(TextLine, { style: { color: c.lime, fontSize: 13 } }, session ? (session.session_kind === 'match' ? 'مسابقه' : 'تمرین') + ' · ' + nameOf(data.squads.data, session.squad_id, 'squad_title') : 'جلسه‌ای ثبت نشده است'),
          React.createElement(TextLine, { style: s.figure }, session && session.scheduled_start ? new Date(session.scheduled_start).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : '—'),
          React.createElement(TextLine, { style: s.bodyMuted }, session ? dateText(session.scheduled_start) : 'تاریخ ثبت نشده'),
          React.createElement(View, { style: { height: 1, backgroundColor: c.border, marginVertical: 16 }, componentId: 'session-divider' }),
          React.createElement(TextLine, { style: s.small }, 'محل تمرین: ' + (session ? nameOf(data.venues.data, session.venue_id, 'venue_title') : '—'))
        ),
        React.createElement(Heading, { title: 'هدف جلسه' }),
        React.createElement(TextLine, { style: s.bodyMuted }, 'هدف تمرین را مربی متناسب با نیاز و ردهٔ سنی گروه تعیین می‌کند.'),
        React.createElement(Heading, { title: 'فهرست بازیکنان', extra: members.length + ' نفر' }),
        members.length ? members.map(function(x, i) { return React.createElement(Row, { key: x.id, id: x.id, index: i, image: i % 2 ? 'IMAGE:youth-football-player-portrait' : 'IMAGE:young-football-player-portrait', title: x.display_name, detail: 'بازیکن گروه', onPress: function() { go('PlayerDetail', { playerId: x.id }); } }); }) : React.createElement(TextLine, { style: s.small }, 'هنوز بازیکنی برای این جلسه در گروه عضو نیست.')
      );
      footer = 'ثبت حضور'; onFooter = function() { if (session) go('Attendance', { sessionId: session.id }); };
    } else if (type === 'Attendance') {
      header = React.createElement(Header, { title: 'ثبت حضور', back });
      const recorded = session ? data.attendance.data.filter(function(x) { return x && x.session_id === session.id; }) : [];
      content = React.createElement(View, { componentId: 'attendance-content' },
        React.createElement(LinearGradient, { colors: [c.raised, c.card], style: s.raised, componentId: 'attendance-session-summary' },
          React.createElement(TextLine, { style: { color: c.lime, fontSize: 13 } }, session ? nameOf(data.squads.data, session.squad_id, 'squad_title') : 'بدون جلسه'),
          React.createElement(TextLine, { style: { fontSize: 21, fontWeight: '700', marginTop: 7 } }, session ? session.session_title : 'جلسه‌ای انتخاب نشده است'),
          React.createElement(TextLine, { style: s.small }, session ? dateText(session.scheduled_start) + ' · ' + nameOf(data.venues.data, session.venue_id, 'venue_title') : '')
        ),
        React.createElement(Heading, { title: 'فهرست بازیکنان', extra: recorded.length + ' از ' + members.length + ' ثبت‌شده' }),
        React.createElement(TextLine, { style: s.small }, 'برای هر بازیکن یک وضعیت انتخاب کنید؛ موارد ثبت‌نشده باقی می‌مانند.'),
        members.length ? members.map(function(x, i) {
          const old = recorded.find(function(a) { return a.player_id === x.id; });
          const value = draftAttendance[x.id] || (old && old.attendance_status) || '';
          return React.createElement(R.default.View, { key: x.id, entering: R.FadeInDown.duration(250).delay(Math.min(i, 8) * 40), layout: R.LinearTransition, style: { borderBottomWidth: 1, borderBottomColor: c.border, paddingVertical: 13 }, componentId: 'attendance-row-' + x.id },
            React.createElement(View, { style: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 10 }, componentId: 'attendance-identity-' + x.id },
              React.createElement(ExpoImage, { source: { uri: i % 2 ? 'IMAGE:young-football-player-portrait' : 'IMAGE:youth-football-player-portrait' }, contentFit: 'cover', style: s.avatar, componentId: 'attendance-photo-' + x.id }),
              React.createElement(TextLine, { style: s.rowTitle }, x.display_name)
            ),
            React.createElement(View, { style: { flexDirection: 'row', gap: 5 }, componentId: 'attendance-options-' + x.id },
              [['present', 'حاضر'], ['absent', 'غایب'], ['late', 'دیررس'], ['excused', 'موجه']].map(function(option) {
                return React.createElement(TouchableOpacity, { key: option[0], activeOpacity: 0.7, onPress: function() { Haptics.selectionAsync(); setDraftAttendance(function(prev) { return Object.assign({}, prev, { [x.id]: option[0] }); }); }, style: { flex: 1, minHeight: 48, borderRadius: T.radiusSm, borderWidth: 1, borderColor: value === option[0] ? c.lime : c.border, backgroundColor: value === option[0] ? c.lime : c.card, justifyContent: 'center', alignItems: 'center' }, componentId: 'attendance-' + x.id + '-' + option[0] },
                  React.createElement(TextLine, { style: { fontSize: 12, color: value === option[0] ? c.on : c.muted, fontWeight: value === option[0] ? '700' : '400' } }, option[1])
                );
              })
            )
          );
        }) : React.createElement(TextLine, { style: [s.small, { marginTop: 20 }] }, 'بازیکنی برای ثبت حضور در این گروه وجود ندارد.'),
        errorLine
      );
      footer = busy ? 'در حال ذخیره...' : 'ذخیرهٔ حضور';
      onFooter = function() {
        if (!session || !Object.keys(draftAttendance).length || busy) { setFormError('ابتدا وضعیت دست‌کم یک بازیکن را انتخاب کنید.'); return; }
        setBusy(true);
        const entries = Object.keys(draftAttendance);
        Promise.all(entries.map(function(id) {
          const old = recorded.find(function(a) { return a.player_id === id; });
          return old ? updateAttendance.mutate({ id: old.id, changes: { attendance_status: draftAttendance[id] } }) :
            insertAttendance.mutate({ season_id: session.season_id, squad_id: session.squad_id, session_id: session.id, player_id: id, attendance_status: draftAttendance[id] });
        })).then(function(results) {
          const error = results.find(function(result) { return result.error; });
          if (error) failed(error.error);
          else { setDraftAttendance({}); saved(); }
        }, failed);
      };
    } else if (type === 'NewSession') {
      header = React.createElement(Header, { title: 'ساخت جلسه', back });
      content = React.createElement(View, { componentId: 'new-session-content' },
        React.createElement(TextLine, { style: s.heroTitle }, 'یک جلسهٔ تازه'),
        React.createElement(TextLine, { style: s.bodyMuted }, 'زمان و گروه را مشخص کنید تا برنامهٔ تمرین آماده شود.'),
        React.createElement(Select, { label: 'نوع جلسه', options: [{ id: 'practice', title: 'تمرین' }, { id: 'match', title: 'مسابقه' }, { id: 'assessment', title: 'ارزیابی' }, { id: 'event', title: 'رویداد' }], value: kind, onChange: setKind }),
        React.createElement(DateField, { label: 'تاریخ', value: sessionDate, onChange: setSessionDate }),
        React.createElement(DateField, { label: 'ساعت شروع', mode: 'time', value: sessionTime, onChange: setSessionTime }),
        React.createElement(Select, { label: 'گروه', options: squadOptions, value: selectedSquad, onChange: setSelectedSquad }),
        React.createElement(Select, { label: 'زمین', options: venueOptions, value: selectedVenue, onChange: setSelectedVenue }),
        React.createElement(Field, { label: 'موضوع جلسه', value: title, onChangeText: setTitle, placeholder: 'موضوع تمرین یا مسابقه' }),
        React.createElement(TextLine, { style: s.small }, 'از ثبت جلسه‌های هم‌زمان برای یک گروه یا زمین خودداری کنید.'),
        errorLine
      );
      footer = busy ? 'در حال ثبت...' : 'ثبت جلسه';
      onFooter = function() {
        const chosen = find(data.squads.data, selectedSquad);
        if (!chosen || !sessionDate || !title.trim()) { setFormError('گروه، تاریخ و موضوع جلسه لازم است.'); return; }
        const parts = sessionDate.split('-').map(Number);
        const dt = new Date(parts[0], parts[1] - 1, parts[2], sessionTime.getHours(), sessionTime.getMinutes());
        const clash = data.sessions.data.some(function(x) { return x && x.session_status !== 'cancelled' && x.scheduled_start === dt.toISOString() && (x.squad_id === chosen.id || (selectedVenue && x.venue_id === selectedVenue)); });
        if (clash) { setFormError('برای این گروه یا زمین در همین زمان جلسه‌ای ثبت شده است.'); return; }
        submit(insertSession, { season_id: chosen.season_id, squad_id: chosen.id, venue_id: selectedVenue || null, session_kind: kind, session_title: title.trim(), scheduled_start: dt.toISOString(), session_status: 'planned' }, 'برنامه');
      };
    }
    const readFailure = [data.seasons, data.squads, data.coaches, data.venues, data.players, data.enrollments, data.sessions, data.attendance].find(function(q) { return q.error; });
    if (readFailure) {
      return React.createElement(Shell, { id: type, header: header, tab: tab },
        React.createElement(View, { style: { paddingVertical: 24 }, componentId: 'data-error-' + type },
          React.createElement(TextLine, { style: { color: T.dangerColor, marginBottom: 12 } }, 'بارگذاری اطلاعات انجام نشد. اتصال خود را بررسی کنید.'),
          React.createElement(Action, { title: 'تلاش دوباره', onPress: function() { readFailure.refetch(); } })));
    }
    const loading = [data.seasons, data.squads, data.coaches, data.venues, data.players, data.enrollments, data.sessions, data.attendance].some(function(q) { return q.isLoading; });
    if (loading) return React.createElement(Shell, { id: type, header: header, tab: tab },
      React.createElement(ActivityIndicator, { color: c.lime, componentId: 'data-loading-' + type }));
    return React.createElement(Shell, { id: type, header, tab, footer, onFooter, footerDisabled: busy }, content);
  };
};
module.exports = make;