/**
 * OWNER: agent "customer-projects" — My service/maintenance requests and maintenance contracts.
 * Requests: GET /service-requests (inspection-led bookings). Contracts:
 * GET /maintenance (monthly subscriptions born from an accepted maintenance quote).
 * The managed booking takes no NEW requests (owner decision 2026-12-06): «طلب جديد»
 * opens the open-market technician request; existing requests and contracts stay here.
 */

import { useState } from 'react';
import { router, Stack } from 'expo-router';
import { FlatList, RefreshControl, View } from 'react-native';
import { Button, EmptyState, ErrorState, Loading, Screen, SegmentedTabs, Text, projectsApi, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { ServiceRequestCard } from '../../../src/features/projects/services/ServiceRequestCard';
import { MaintenanceCard } from '../../../src/features/projects/services/MaintenanceCard';
import { technicianRequestHref } from '../../../src/features/services/technicianRequest';

type Tab = 'requests' | 'contracts';

export default function ProjectServicesScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const [tab, setTab] = useState<Tab>('requests');
  const requests = useApi((signal) => projectsApi.serviceRequests(signal), [], { enabled: signedIn && tab === 'requests' });
  const contracts = useApi((signal) => projectsApi.maintenanceContracts(signal), [], { enabled: signedIn && tab === 'contracts' });
  const active = tab === 'requests' ? requests : contracts;

  const title = <Stack.Screen options={{ title: t('projects.screens.services') }} />;
  if (!signedIn) return <Screen>{title}<SignInPrompt /></Screen>;

  // New requests go to the open market (owner decision 2026-12-06); this screen keeps the existing ones.
  const newRequest = { label: t('projects.services.new'), onPress: () => router.push(technicianRequestHref()), icon: 'add' as const };
  const refreshControl = <RefreshControl refreshing={active.refreshing} onRefresh={active.refresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />;
  const listStyle = { padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 };

  return (
    <Screen padded={false}>
      {title}
      <View style={{ padding: theme.spacing.lg, paddingBottom: 0, gap: theme.spacing.md }}>
        <SegmentedTabs<Tab>
          options={[
            { key: 'requests', label: t('projects.services.tabRequests') },
            { key: 'contracts', label: t('projects.services.tabContracts') },
          ]}
          value={tab}
          onChange={setTab}
        />
        <Text variant="caption" tone="muted">{t('projects.services.openMarketNote')}</Text>
        <Button label={newRequest.label} icon="add" size="sm" onPress={newRequest.onPress} />
      </View>
      {active.loading ? (
        <Loading />
      ) : active.error ? (
        <ErrorState error={active.error} onRetry={active.reload} />
      ) : tab === 'requests' ? (
        <FlatList
          data={requests.data ?? []}
          keyExtractor={(r: projectsApi.ServiceRequest) => r.id}
          contentContainerStyle={listStyle}
          refreshControl={refreshControl}
          renderItem={({ item }: { item: projectsApi.ServiceRequest }) => (
            <ServiceRequestCard request={item} onPress={() => router.push({ pathname: '/project/services/[id]', params: { id: item.id } })} />
          )}
          ListEmptyComponent={<EmptyState icon="construct-outline" title={t('projects.services.empty')} message={t('projects.services.emptyHint')} action={newRequest} />}
        />
      ) : (
        <FlatList
          data={contracts.data ?? []}
          keyExtractor={(c: projectsApi.MaintenanceContract) => c.id}
          contentContainerStyle={listStyle}
          refreshControl={refreshControl}
          renderItem={({ item }: { item: projectsApi.MaintenanceContract }) => (
            <MaintenanceCard contract={item} onPress={() => router.push({ pathname: '/project/maintenance/[id]', params: { id: item.id } })} />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="build-outline"
              title={t('projects.maintenance.empty')}
              message={t('projects.maintenance.emptyHint')}
              action={{ label: t('projects.hub.requestMaintenance'), icon: 'add', onPress: () => router.push(technicianRequestHref({ service: 'maintenance' })) }}
            />
          }
        />
      )}
    </Screen>
  );
}
