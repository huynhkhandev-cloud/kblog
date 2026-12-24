import { Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { RequireAuth } from './components/RequireAuth'
import { SessionProvider } from './hooks/useSession'
import { I18nProvider, useI18n } from './lib/i18n'
import { ArticlePage } from './pages/ArticlePage'
import { AuthorPage } from './pages/AuthorPage'
import { ForgotPage, LoginPage, RegisterPage, ResetPage, VerifyPage } from './pages/AuthPages'
import { EditorPage } from './pages/EditorPage'
import { HomePage } from './pages/HomePage'
import { AccountPage, FollowManagePage, FollowingPage, SavedPage } from './pages/LibraryPages'
import { NotFoundPage } from './pages/NotFoundPage'
import { SearchPage } from './pages/SearchPage'
import { StudioPage } from './pages/StudioPage'
import { TermPage } from './pages/TermPage'

/** Switching language remounts the routes, so every page re-reads its strings and dates. */
function Pages() {
  const { language } = useI18n()
  return (
        <Routes key={language}>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="posts/:slug" element={<ArticlePage />} />
            <Route path="authors/:handle" element={<AuthorPage />} />
            <Route path="categories/:slug" element={<TermPage kind="category" />} />
            <Route path="tags/:slug" element={<TermPage kind="tag" />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="verify" element={<VerifyPage />} />
            <Route path="forgot" element={<ForgotPage />} />
            <Route path="reset" element={<ResetPage />} />
            <Route element={<RequireAuth />}>
              <Route path="account" element={<AccountPage />} />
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
