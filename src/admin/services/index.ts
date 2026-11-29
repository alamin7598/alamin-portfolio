/**
 * Services & clients pages and settings sections (phase 1). The dashboard shell wires them (src/admin/Dashboard.tsx,
 * src/admin/settingsHub.tsx); see the comments on each component for its props.
 */
export { ServiceBookingsPage } from './ServiceBookings';
export { JobsPage } from './Jobs';
export { AmcPage } from './Amc';
export { ClientReviewsPage } from './ClientReviews';
export { ServiceHoursSection, ServiceTypesCard, JobStagesSection, AmcDefaultsSection } from './Settings';
export { QuotationJobButton, AmcRenewalRows } from './links';
export { ADMIN_GO_EVENT, adminGo, setServicesIntent } from './shared';
