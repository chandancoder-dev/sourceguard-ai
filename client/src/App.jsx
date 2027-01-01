import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { NAV_ITEMS } from './config/navigation'
import { ArchiveSourceRecordPage } from './pages/ArchiveSourceRecordPage'
import { ArchivePage } from './pages/ArchivePage'
import { AssistantPage } from './pages/AssistantPage'
import { AuditLogsPage } from './pages/AuditLogsPage'
import { ConsentManagementPage } from './pages/ConsentManagementPage'
import { DashboardPage } from './pages/DashboardPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { SourceExplorerPage } from './pages/SourceExplorerPage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/archive/source/:sourceId"
            element={<ArchiveSourceRecordPage />}
          />
          {NAV_ITEMS.map((item) => (
            <Route
              key={item.key}
              path={item.path}
              element={
                item.key === 'dashboard' ? (
                  <DashboardPage />
                ) : item.key === 'archive' ? (
                  <ArchivePage />
                ) : item.key === 'sources' ? (
                  <SourceExplorerPage />
                ) : item.key === 'consent' ? (
                  <ConsentManagementPage />
                ) : item.key === 'assistant' ? (
                  <AssistantPage />
                ) : item.key === 'audit' ? (
                  <AuditLogsPage />
                ) : (
                  <PlaceholderPage item={item} />
                )
              }
            />
          ))}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
