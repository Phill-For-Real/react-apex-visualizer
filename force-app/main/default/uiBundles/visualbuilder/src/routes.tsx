import type { RouteObject } from 'react-router';
import AppLayout from './appLayout';
import NotFound from './pages/NotFound';
import AccountSearch from "./pages/AccountSearch";
import AccountObjectDetail from "./pages/AccountObjectDetailPage";
import ApexExplorerPage from './features/apex-explorer/pages/ApexExplorerPage';

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <ApexExplorerPage />,
        handle: { showInNavigation: true, label: "Home" }
      },
      {
        path: '*',
        element: <NotFound />
      },
      {
        path: "accounts/:recordId",
        element: <AccountObjectDetail />
      },
      {
        path: "accounts",
        element: <AccountSearch />
      }
    ]
  }
];
