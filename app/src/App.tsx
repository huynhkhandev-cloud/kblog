import { Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { AuthLayout } from './components/auth/AuthLayout'
import { RequireAuth } from './components/RequireAuth'
import { SessionProvider } from './hooks/useSession'
import { I18nProvider } from './lib/i18n'
import { ArticlePage } from './pages/ArticlePage'
import { AuthorPage } from './pages/AuthorPage'
import { ForgotPage, LoginPage, RegisterPage, ResetPage, VerifyPage } from './pages/AuthPages'
import { EditorPage } from './pages/EditorPage'
import { HomePage } from './pages/HomePage'
import { FollowManagePage, FollowingPage } from './pages/FollowingPage'
import { SavedPage } from './pages/SavedPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SearchPage } from './pages/SearchPage'
import { SettingsPage } from './pages/SettingsPage'
import { StudioPage } from './pages/StudioPage'
import { TermPage } from './pages/TermPage'

function Pages() {
  return (
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="posts/:slug" element={<ArticlePage />} />
            <Route path="authors/:handle" element={<AuthorPage />} />
            <Route path="people/:handle" element={<AuthorPage />} />
            <Route path="categories/:slug" element={<TermPage kind="category" />} />
            <Route path="tags/:slug" element={<TermPage kind="tag" />} />
            <Route element={<AuthLayout />}>
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="verify" element={<VerifyPage />} />
              <Route path="forgot" element={<ForgotPage />} />
              <Route path="reset" element={<ResetPage />} />
            </Route>
            <Route element={<RequireAuth />}>
              <Route path="account" element={<SettingsPage />} />
              <Route path="saved" element={<SavedPage />} />
              <Route path="following" element={<FollowingPage />} />
              <Route path="following/manage" element={<FollowManagePage />} />
            </Route>
            <Route element={<RequireAuth writer />}>
              <Route path="studio" element={<StudioPage />} />
              <Route path="studio/new" element={<EditorPage />} />
              <Route path="studio/:id" element={<EditorPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <SessionProvider>
        <Pages />
      </SessionProvider>
    </I18nProvider>
  )
}
