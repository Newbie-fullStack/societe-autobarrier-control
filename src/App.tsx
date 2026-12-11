/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { FactoryFilterProvider } from './context/FactoryFilterContext.tsx';
import { ThemeProvider, useTheme } from './context/ThemeContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { I18nProvider } from './i18n/I18nContext.tsx';
import { PublicLayout } from './components/public/PublicLayout.tsx';
import { AppShell } from './components/app/AppShell.tsx';
import type { Role } from './shared/types.ts';

// Public Pages
import { HomePage } from './pages/public/HomePage.tsx';
import { AboutPage, SectorsPage, ServicesPage } from './pages/public/AboutServicesSectorsPages.tsx';
import { ApplyPage, JobOffersPage } from './pages/public/JobsAndApplyPages.tsx';
import {
  ContactPage,
  EntreprisesPage,
  FaqPage,
  LegalPage,
  PrivacyPage,
} from './pages/public/CorporateContactLegalPages.tsx';
import { LoginPage } from './pages/public/LoginPage.tsx';

// Back-Office Pages
import { DashboardPage } from './pages/app/DashboardPage.tsx';
import { FactoriesPage } from './pages/app/FactoriesPage.tsx';
import { EmployeesPage } from './pages/app/EmployeesPage.tsx';
import { AssignmentsPage, SchedulesPage } from './pages/app/AssignmentsAndPlanningPages.tsx';
import {
  AttendancesPage,
  EvaluationsPage,
  IncidentsPage,
  LeavesPage,
} from './pages/app/AttendancesLeavesEvalIncidentsPages.tsx';
import { RecruitmentPage, StaffRequestsPage } from './pages/app/RecruitmentAndRequestsPages.tsx';
import {
  AuditLogsPage,
  BillingPage,
  ReportsPage,
  SettingsPage,
} from './pages/app/BillingReportsAuditSettingsPages.tsx';
import { EmployeePortalPage } from './pages/app/EmployeePortalPage.tsx';
import { InspectionScannerPage } from './pages/app/InspectionScannerPage.tsx';
import { PrivateScannerPortalPage } from './pages/app/PrivateScannerPortalPage.tsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  const { setRouteScope } = useTheme();

  useEffect(() => {
    window.scrollTo(0, 0);
    setRouteScope(pathname.startsWith('/app'));
  }, [pathname, setRouteScope]);

  return null;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  return <PublicLayout>{children}</PublicLayout>;
}

function AppRouteGuard({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: Role[];
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#070B12] text-sm font-mono text-zinc-400">
        Initialisation du poste de pilotage…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/connexion" replace />;
  }

  if (user.role === 'employee') {
    return <Navigate to="/employee" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/app" replace />;
  }

  return <AppShell>{children}</AppShell>;
}

function EmployeeRouteGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Chargement du portail salarié…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/connexion" replace />;
  }

  if (user.role !== 'employee') {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-6 text-center">
          <h1 className="font-display text-xl font-bold mb-2">Une erreur d’affichage est survenue</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 max-w-md">
            Revenez à l’accueil ou rechargez la page pour continuer.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="px-4 py-2 rounded-lg bg-[#0F2A44] dark:bg-orange-500 text-white text-sm font-semibold"
          >
            Réessayer
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <I18nProvider>
          <ToastProvider>
            <AuthProvider>
              <FactoryFilterProvider>
                <BrowserRouter>
              <ScrollToTop />
              <Routes>
                {/* Public Showcase & Lead Capture Routes */}
                <Route path="/" element={<PublicRoute><HomePage /></PublicRoute>} />
                <Route path="/a-propos" element={<PublicRoute><AboutPage /></PublicRoute>} />
                <Route path="/services" element={<PublicRoute><ServicesPage /></PublicRoute>} />
                <Route path="/secteurs" element={<PublicRoute><SectorsPage /></PublicRoute>} />
                <Route path="/offres" element={<PublicRoute><JobOffersPage /></PublicRoute>} />
                <Route path="/postuler" element={<PublicRoute><ApplyPage /></PublicRoute>} />
                <Route path="/entreprises" element={<PublicRoute><EntreprisesPage /></PublicRoute>} />
                <Route path="/contact" element={<PublicRoute><ContactPage /></PublicRoute>} />
                <Route path="/faq" element={<PublicRoute><FaqPage /></PublicRoute>} />
                <Route path="/mentions-legales" element={<PublicRoute><LegalPage /></PublicRoute>} />
                <Route path="/confidentialite" element={<PublicRoute><PrivacyPage /></PublicRoute>} />
                <Route path="/connexion" element={<PublicRoute><LoginPage /></PublicRoute>} />

                {/* Employee Self-Service Portal */}
                <Route
                  path="/employee"
                  element={
                    <EmployeeRouteGuard>
                      <EmployeePortalPage />
                    </EmployeeRouteGuard>
                  }
                />

                {/* Private Isolated Scan & Traceability Workstation */}
                <Route path="/scan" element={<PrivateScannerPortalPage />} />

                {/* Back-Office Operations & HR Routes */}
                <Route
                  path="/app"
                  element={
                    <AppRouteGuard>
                      <DashboardPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/factories"
                  element={
                    <AppRouteGuard>
                      <FactoriesPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/employees"
                  element={
                    <AppRouteGuard>
                      <EmployeesPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/assignments"
                  element={
                    <AppRouteGuard>
                      <AssignmentsPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/schedules"
                  element={
                    <AppRouteGuard>
                      <SchedulesPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/attendances"
                  element={
                    <AppRouteGuard>
                      <AttendancesPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/inspections"
                  element={
                    <AppRouteGuard>
                      <InspectionScannerPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/leaves"
                  element={
                    <AppRouteGuard roles={['super_admin', 'hr_manager', 'supervisor']}>
                      <LeavesPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/evaluations"
                  element={
                    <AppRouteGuard>
                      <EvaluationsPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/incidents"
                  element={
                    <AppRouteGuard>
                      <IncidentsPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/recruitment"
                  element={
                    <AppRouteGuard roles={['super_admin', 'hr_manager']}>
                      <RecruitmentPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/staff-requests"
                  element={
                    <AppRouteGuard roles={['super_admin', 'hr_manager', 'factory_manager']}>
                      <StaffRequestsPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/billing"
                  element={
                    <AppRouteGuard roles={['super_admin', 'hr_manager', 'factory_manager']}>
                      <BillingPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/reports"
                  element={
                    <AppRouteGuard roles={['super_admin', 'hr_manager']}>
                      <ReportsPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/audit-logs"
                  element={
                    <AppRouteGuard roles={['super_admin', 'hr_manager']}>
                      <AuditLogsPage />
                    </AppRouteGuard>
                  }
                />
                <Route
                  path="/app/settings"
                  element={
                    <AppRouteGuard roles={['super_admin', 'hr_manager']}>
                      <SettingsPage />
                    </AppRouteGuard>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
                </BrowserRouter>
              </FactoryFilterProvider>
            </AuthProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
    </AppErrorBoundary>
  );
}
