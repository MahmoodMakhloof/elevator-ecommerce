import { pushDataFor, pushRouteFor } from '../notifications/notification-push-route';
import { serviceReporterSide } from './service-reports.service';

describe('services push routes (data.screen)', () => {
  it('a new job opens the provider job screen', () => {
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_CREATED', metadata: { kind: 'SERVICE_JOB_NEW', providerJobId: 'j1' }, link: '/provider/jobs/j1' }, 'customer')).toEqual({
      screen: 'provider-job',
      id: 'j1',
    });
  });

  it('an instant job offered to / running with a technician opens the provider-instant screen', () => {
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_CREATED', metadata: { kind: 'SERVICE_INSTANT_OFFER', providerInstantJobId: 'j9' }, link: '/provider/instant/j9' }, 'customer')).toEqual({
      screen: 'provider-instant',
      id: 'j9',
    });
    // The customer side of the same lifecycle opens the normal job screen.
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_UPDATED', metadata: { kind: 'SERVICE_INSTANT', serviceJobId: 'j9' } }, 'customer')).toEqual({ screen: 'service-job', id: 'j9' });
  });

  it('offers and expiry open the customer job; the rating reminder opens the rating', () => {
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_UPDATED', metadata: { kind: 'SERVICE_OFFER', serviceJobId: 'j2' } }, 'customer')).toEqual({ screen: 'service-job', id: 'j2' });
    expect(pushDataFor({ id: 'n1', type: 'SERVICE_REQUEST_UPDATED', metadata: { kind: 'SERVICE_RATE', serviceJobId: 'j2', offerId: 'o9' } }, 'customer')).toEqual({
      jobId: 'j2',
      screen: 'rate-provider',
      id: 'o9',
      notificationId: 'n1',
    });
    expect(pushDataFor({ type: 'SERVICE_REQUEST_UPDATED', metadata: { kind: 'SERVICE_RATE', serviceProviderId: 'p1' } }, 'customer')).toEqual({
      rate: '1',
      screen: 'provider-profile',
      id: 'p1',
    });
  });

  it('subscription notices open the subscription screen, not the wallet', () => {
    expect(pushRouteFor({ type: 'PAYMENT_RECEIVED', metadata: { kind: 'PROVIDER_SUBSCRIPTION', providerSubscriptionId: 's1' }, link: '/provider/subscription' }, 'customer')).toEqual({
      screen: 'provider-subscription',
      id: 's1',
    });
  });

  it('maintenance contracts open «عقودي» (customer) or «عقود الصيانة» (provider); deal questions open the job / profile', () => {
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_UPDATED', metadata: { kind: 'SERVICE_CONTRACT_PROPOSED', serviceContractId: 'c1', contractRole: 'customer' } }, 'customer')).toEqual({ screen: 'service-contract', id: 'c1' });
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_UPDATED', metadata: { kind: 'SERVICE_CONTRACT_ACCEPTED', serviceContractId: 'c1', contractRole: 'provider' } }, 'customer')).toEqual({ screen: 'provider-contract', id: 'c1' });
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_UPDATED', metadata: { kind: 'SERVICE_DEAL', serviceJobId: 'j3' } }, 'customer')).toEqual({ screen: 'service-job', id: 'j3' });
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_UPDATED', metadata: { kind: 'SERVICE_DEAL', serviceProviderId: 'p2' } }, 'customer')).toEqual({ screen: 'provider-profile', id: 'p2' });
  });

  it('the existing Montra service requests keep their route', () => {
    expect(pushRouteFor({ type: 'SERVICE_REQUEST_UPDATED', metadata: { serviceRequestId: 'sr1' } }, 'customer')).toEqual({ screen: 'service-request', id: 'sr1' });
  });
});

describe('service reports', () => {
  it('customers report offers/providers, providers report jobs/customers', () => {
    expect(serviceReporterSide('OFFER')).toBe('CUSTOMER');
    expect(serviceReporterSide('PROVIDER')).toBe('CUSTOMER');
    expect(serviceReporterSide('JOB')).toBe('PROVIDER');
    expect(serviceReporterSide('CUSTOMER')).toBe('PROVIDER');
  });
});
