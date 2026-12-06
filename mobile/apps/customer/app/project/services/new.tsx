/**
 * OWNER: agent "customer-projects" — former entry to the managed booking.
 * Owner decision 2026-12-06: Montra does not install or maintain elevators;
 * new requests go to the open market («اطلب فني»). Old links and pushes that
 * still open /project/services/new?type=… land on the technician request with
 * the matching service pre-selected (NEW_INSTALLATION → installation,
 * MAINTENANCE_CONTRACT → maintenance, REPAIR → repair, MODERNIZATION → modernization).
 * The paused form lives in src/features/projects/services/ManagedBookingForm.tsx.
 */

import { Redirect, useLocalSearchParams } from 'expo-router';
import { serviceSlugForType, technicianRequestHref } from '../../../src/features/services/technicianRequest';

export default function ProjectServicesNewRedirect() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  return <Redirect href={technicianRequestHref({ service: serviceSlugForType(type) })} />;
}
