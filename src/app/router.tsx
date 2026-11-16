import { createBrowserRouter } from 'react-router-dom';
import { ComparePage } from '../features/compare/ComparePage';
import { DesignerPage } from '../features/designer/DesignerPage';
import { HomePage } from '../features/home/HomePage';
import { ReferencesPage } from '../features/references/ReferencesPage';
import { ReportPage } from '../features/report/ReportPage';
import { TemPage } from '../features/tem/TemPage';
import { UvVisPage } from '../features/uvvis/UvVisPage';
import { AppShell } from './AppShell';
import { RouteErrorPage } from './ErrorPage';
import { NotFoundPage } from './NotFoundPage';
export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <AppShell />,
      // If the shell itself fails, the message replaces it.
      errorElement: <RouteErrorPage />,
      children: [
        {
          // A page that fails shows a friendly message under the navigation, never a white screen.
          errorElement: <RouteErrorPage />,
          children: [
        { index: true, element: <HomePage /> },
        // Tool pages fill the viewport under the navigation (see AppShell and CLAUDE.md, UI layout rules).
        { path: 'designer', element: <DesignerPage />, handle: { tool: true } },
        {
          // Lazy: three.js and the scene load only when the reactor is opened.
          path: 'reactor',
          handle: { tool: true },
          lazy: async () => {
            const { ReactorPage } = await import('../features/reactor/ReactorPage');
            return { Component: ReactorPage };
          },
        },
        { path: 'uvvis', element: <UvVisPage />, handle: { tool: true } },
        { path: 'tem', element: <TemPage />, handle: { tool: true } },
        { path: 'compare', element: <ComparePage />, handle: { tool: true } },
        // The run report: an A4 sheet, scrolls like a document (not a tool page).
        { path: 'report', element: <ReportPage /> },
        { path: 'references', element: <ReferencesPage /> },
        // Hidden check page for the Mie engine: development builds only, not in the navigation.
        ...(import.meta.env.DEV
          ? [
              {
                path: 'dev/mie',
                lazy: async () => {
                  const { MieDevPage } = await import('../features/dev/MieDevPage');
                  return { Component: MieDevPage };
                },
              },
            ]
          : []),
        { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ],
  {
    future: {
      v7_relativeSplatPath: true,
      v7_fetcherPersist: true,
      v7_normalizeFormMethod: true,
      v7_partialHydration: true,
      v7_skipActionErrorRevalidation: true,
    },
  },
);
