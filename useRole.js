const React = require('react');
const dataSource = require('@thunkable/data-source');

const ROLE_LABELS = {
  manager: 'مدیر مدرسه',
  coach: 'مربی',
  parent: 'والد / بازیکن'
};

const useRole = function() {
  const auth = dataSource.auth.useUser();
  const userId = auth.user && auth.user.id;
  const roleQuery = dataSource.db.useQuery(
    ['user_roles', 'me', userId || 'signed-out'],
    userId ? dataSource.supabase?.from('user_roles').select('*').eq('user_id', userId) : null
  );
  const row = roleQuery.data && roleQuery.data[0];
  return {
    role: row ? row.role : null,
    isLoading: roleQuery.isLoading,
    error: roleQuery.error,
    refetch: roleQuery.refetch
  };
};

module.exports = { useRole: useRole, ROLE_LABELS: ROLE_LABELS };
