import { View } from 'react-native';
import { Icon, Text, useI18n, useTheme, type projectsApi } from '@montra/core';

const ORDER: projectsApi.ServiceRequestStatus[] = ['PENDING_PAYMENT', 'PAID', 'SCHEDULED', 'INSPECTED', 'QUOTED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED'];
const STEPS = ['payFee', 'visit', 'quote', 'work', 'done'] as const;

/** Where an inspection-led request stands: fee → visit → quote → work → done. */
export function ServiceProgress({ status }: { status: projectsApi.ServiceRequestStatus }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  if (status === 'CANCELLED' || status === 'DECLINED') return null;
  const i = ORDER.indexOf(status === 'RECEIPT_SUBMITTED' ? 'PENDING_PAYMENT' : status);
  const current = i <= 0 ? 0 : i <= 2 ? 1 : i <= 4 ? 2 : i <= 6 ? 3 : 4;
  return (
    <View style={{ gap: theme.spacing.xs }} accessible accessibilityLabel={t('projects.services.progressA11y', { step: t(`projects.services.step.${STEPS[current]}`) })}>
      {STEPS.map((s, idx) => (
        <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 28 }}>
          <Icon name={idx < current ? 'checkmark-circle' : idx === current ? 'ellipse' : 'ellipse-outline'} size={18} color={idx <= current ? c.primary : c.border} />
          <Text variant={idx === current ? 'bodyStrong' : 'caption'}>{t(`projects.services.step.${s}`)}</Text>
        </View>
      ))}
    </View>
  );
}
