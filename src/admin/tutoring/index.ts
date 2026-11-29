/**
 * Tutoring module pages and settings sections (wired in src/admin/Dashboard.tsx and src/admin/settingsHub.tsx).
 * Every page takes the dashboard's usual props: { doc, update, flash, go? }.
 */
export { EnquiriesPage } from './EnquiriesPage';
export { StudentsPage } from './StudentsPage';
export { ProgramsPage } from './ProgramsPage';
export { ClassSchedulePage } from './ClassSchedulePage';
export { AttendancePage } from './AttendancePage';
export { FeesPage } from './FeesPage';
export { ClassBookingsPage, ServiceBookingsPage, StudentReviewsPage, ClientReviewsPage, TutoringClassTypesSection } from './wrappers';
export { EnrolmentSection, TeacherProfileSection, ClassTimesSection, FeeRulesSection, AttendanceSection, ProgramDefaultsSection, CertificatesSection } from './settings';
