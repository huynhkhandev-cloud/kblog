import { BrowserRouter, Route, Routes } from 'react-router'
import { AdminOnly, Shell } from './components/Shell'
import { Wallpaper } from './components/Wallpaper'
import { SessionProvider } from './hooks/useSession'
import { AuditPage } from './pages/AuditPage'
import { CommentsPage } from './pages/CommentsPage'
import { DashboardPage } from './pages/DashboardPage'
import { HomePage } from './pages/HomePage'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { PostDetailPage, PostsPage } from './pages/PostsPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsPage } from './pages/SettingsPage'
import { TaxonomyPage } from './pages/TaxonomyPage'
import { UsersPage } from './pages/UsersPage'

export default function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route path="login" element={<div className="glass-scope shell"><Wallpaper /><main className="shell-main"><LoginPage /></main></div>} />
          <Route index element={<LandingPage />} />
          <Route element={<Shell />}>
            <Route path="dashboard" element={<HomePage />} />
            <Route path="activity" element={<DashboardPage />} />
            <Route path="posts" element={<PostsPage />} />
            <Route path="posts/:id" element={<PostDetailPage />} />
            <Route path="comments" element={<CommentsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route element={<AdminOnly />}>
              <Route path="users/:id?" element={<UsersPage />} />
              <Route path="taxonomy/categories" element={<TaxonomyPage kind="category" />} />
              <Route path="taxonomy/tags" element={<TaxonomyPage kind="tag" />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="audit" element={<AuditPage />} />
            </Route>
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  )
}
