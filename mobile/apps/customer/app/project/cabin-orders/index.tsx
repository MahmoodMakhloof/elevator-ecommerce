/**
 * OWNER: agent "customer-projects" — My cabin orders and saved Cabin Studio designs.
 * Two tabs: orders (GET /cabin/orders) and designs (GET /cabin/designs). A
 * draft design can be ordered natively, shared as a read-only web link, or
 * deleted; editing happens in the studio.
 */

import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, FlatList, RefreshControl, Share, View } from 'react-native';
import {
  Button,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  SegmentedTabs,
  apiErrorMessage,
  config,
  projectsApi,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { SignInPrompt } from '../../../src/components/SignInPrompt';
import { CabinOrderCard } from '../../../src/features/projects/cabin/CabinOrderCard';
import { CabinDesignCard } from '../../../src/features/projects/cabin/CabinDesignCard';
import { OrderDesignSheet } from '../../../src/features/projects/cabin/OrderDesignSheet';

type Tab = 'orders' | 'designs';

export default function ProjectCabinOrdersScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'designs' ? 'designs' : 'orders');
  const [orderDesignId, setOrderDesignId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const orders = useApi((signal) => projectsApi.cabinOrders(signal), [], { enabled: signedIn && tab === 'orders' });
  const designs = useApi((signal) => projectsApi.cabinDesigns(signal), [], { enabled: signedIn && tab === 'designs' });
  const active = tab === 'orders' ? orders : designs;

  const share = async (d: projectsApi.CabinDesign) => {
    setBusyId(d.id);
    try {
      const { token } = await projectsApi.shareCabinDesign(d.id);
      await Share.share({ message: `${d.name || t('projects.cabin.untitled')}\n${config.webUrl}/studio/shared/${encodeURIComponent(token)}` });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.cabin.shareFailed')));
    } finally {
      setBusyId(null);
    }
  };

  // «اطلب عروض من مصانع»: a tender draft (category cabin-manufacturing); the
  // customer reviews and publishes it on the tender screen.
  const factoryOffers = async (d: projectsApi.CabinDesign) => {
    setBusyId(d.id);
    try {
      const { tenderId } = await projectsApi.requestCabinFactoryOffers(d.id);
      router.push({ pathname: '/tender/[id]', params: { id: tenderId } });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('projects.cabin.factoryOffersFailed')));
    } finally {
      setBusyId(null);
    }
  };

  const remove = (d: projectsApi.CabinDesign) =>
    Alert.alert(t('projects.cabin.deleteTitle'), t('projects.cabin.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          setBusyId(d.id);
          try {
            await projectsApi.deleteCabinDesign(d.id);
            designs.setData((prev) => prev?.filter((x) => x.id !== d.id));
          } catch (err) {
            toast.error(apiErrorMessage(err, t('projects.cabin.deleteFailed')));
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);

  const title = <Stack.Screen options={{ title: t('projects.screens.cabinOrders') }} />;
  if (!signedIn) return <Screen>{title}<SignInPrompt /></Screen>;

  const studioAction = { label: t('projects.hub.openStudio'), onPress: () => router.push('/project/studio'), icon: 'color-palette-outline' as const };
  const refreshControl = <RefreshControl refreshing={active.refreshing} onRefresh={active.refresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />;
  const listStyle = { padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 };

  return (
    <Screen padded={false}>
      {title}
      <View style={{ padding: theme.spacing.lg, paddingBottom: 0, gap: theme.spacing.md }}>
        <SegmentedTabs<Tab>
          options={[
            { key: 'orders', label: t('projects.cabin.tabOrders') },
            { key: 'designs', label: t('projects.cabin.tabDesigns') },
          ]}
          value={tab}
          onChange={setTab}
        />
        <Button label={t('projects.hub.openStudio')} icon="color-palette-outline" variant="electric" size="sm" onPress={studioAction.onPress} />
      </View>
      {active.loading ? (
        <Loading />
      ) : active.error ? (
        <ErrorState error={active.error} onRetry={active.reload} />
      ) : tab === 'orders' ? (
        <FlatList
          data={orders.data ?? []}
          keyExtractor={(o: projectsApi.CabinOrder) => o.id}
          contentContainerStyle={listStyle}
          refreshControl={refreshControl}
          renderItem={({ item }: { item: projectsApi.CabinOrder }) => (
            <CabinOrderCard order={item} onPress={() => router.push({ pathname: '/project/cabin-orders/[id]', params: { id: item.id } })} />
          )}
          ListEmptyComponent={<EmptyState icon="cube-outline" title={t('projects.cabin.noOrders')} message={t('projects.cabin.noOrdersHint')} action={studioAction} />}
        />
      ) : (
        <FlatList
          data={designs.data ?? []}
          keyExtractor={(d: projectsApi.CabinDesign) => d.id}
          contentContainerStyle={listStyle}
          refreshControl={refreshControl}
          renderItem={({ item }: { item: projectsApi.CabinDesign }) => (
            <CabinDesignCard design={item} busy={busyId === item.id} onOrder={() => setOrderDesignId(item.id)} onShare={() => void share(item)} onDelete={() => remove(item)} onFactoryOffers={() => void factoryOffers(item)} />
          )}
          ListEmptyComponent={<EmptyState icon="color-palette-outline" title={t('projects.cabin.noDesigns')} message={t('projects.cabin.noDesignsHint')} action={studioAction} />}
        />
      )}
      <OrderDesignSheet designId={orderDesignId} onClose={() => setOrderDesignId(null)} />
    </Screen>
  );
}
