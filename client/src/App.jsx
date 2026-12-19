import React from 'react'
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom'
import MainLayout from './layouts/MainLayout'
import HomePage from './pages/HomePage'
import ExplorePage from './pages/ExplorePage'
import NoticePage from './pages/NoticePage'
import EventsPage from './pages/EventsPage'
import GroupsPage from './pages/GroupsPage'
import ProfilePage from './pages/ProfilePage'
import PublicProfilePage from './pages/PublicProfilePage'
import SettingsPage from './pages/SettingsPage'
import LoginPage from './pages/LoginPage'
import StudentVerificationPage from './pages/StudentVerificationPage'
import VerificationReviewPage from './pages/VerificationReviewPage'
import PostReportReviewPage from './pages/PostReportReviewPage'
import RequireAuth from './components/RequireAuth'
import RequireVerificationReviewer from './components/RequireVerificationReviewer'
import RouteProgressBar from './components/RouteProgressBar'
import RequireSuperAdmin from './components/RequireSuperAdmin'
import SuperAdminPage from './pages/SuperAdminPage'

const App = () => {
  return (  
    <BrowserRouter>
      <RouteProgressBar />
      <Routes>
        {/* Auth Route */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/reset-password" element={<LoginPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/verify-student" element={<StudentVerificationPage />} />
          <Route element={<RequireVerificationReviewer />}>
            <Route path="/admin/verification" element={<VerificationReviewPage />} />
            <Route path="/admin/post-reports" element={<PostReportReviewPage />} />
          </Route>
          <Route element={<RequireSuperAdmin />}>
            <Route path="/admin/super" element={<SuperAdminPage />} />
          </Route>

          {/* Main App Routes with Sidebar & Bottom Navigation Layout */}
          <Route element={<MainLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/notice" element={<NoticePage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/groups" element={<GroupsPage />} />
            <Route path="/groups/:slug" element={<GroupsPage />} />
            <Route path="/groups/:slug/posts/:postId/chat" element={<GroupsPage />} />
            <Route path="/friends" element={<Navigate to="/?friends=1" replace />} />
            <Route path="/discussion" element={<Navigate to="/groups" replace />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/profile/:userId" element={<PublicProfilePage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App


