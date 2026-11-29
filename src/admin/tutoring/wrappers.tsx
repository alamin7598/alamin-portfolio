import React from 'react';
import { AppointmentsPage, ReviewsPage, TypesPage } from '../pages';
import { useT } from '../i18n';
import type { PageProps } from './shared';

/** Tutoring → Class bookings (PageId 'class-bookings'): the bookings list, tutoring session types only. */
export const ClassBookingsPage = ({ flash }: Pick<PageProps, 'flash'>) => {
  const t = useT();
  return <AppointmentsPage flash={flash} category="tutoring" title={t('Class bookings')} />;
};

/** Services → Service bookings (for the services agent): the same list, service session types only. */
export const ServiceBookingsPage = ({ flash }: Pick<PageProps, 'flash'>) => {
  const t = useT();
  return <AppointmentsPage flash={flash} category="service" title={t('Service bookings')} />;
};

/** Tutoring → Student reviews (PageId 'student-reviews'): reviews from students and parents. */
export const StudentReviewsPage = ({ doc, update, flash }: PageProps) => {
  const t = useT();
  return <ReviewsPage doc={doc} update={update} flash={flash} audience="student" title={t('Student reviews')} />;
};

/** Services → Client reviews (PageId 'client-reviews'): reviews from clients. */
export const ClientReviewsPage = ({ doc, update, flash }: PageProps) => {
  const t = useT();
  return <ReviewsPage doc={doc} update={update} flash={flash} audience="client" title={t('Client reviews')} />;
};

/** Settings → Tutoring → Class types: the session types of the tutoring side, with the category selector. */
export const TutoringClassTypesSection = ({ doc, update, flash }: PageProps) => <TypesPage doc={doc} update={update} flash={flash} category="tutoring" />;
