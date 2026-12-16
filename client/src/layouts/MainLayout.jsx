import React from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from '../components/navbar'

const MainLayout = () => {
  const { pathname } = useLocation()

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100 flex">
      {/* Navigation Component (Desktop sidebar & Mobile top/bottom bar) */}
      <Navbar />

      {/* Main Content Area */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-0 pt-16 md:pt-0 min-h-screen">
        <div className={`${pathname === '/' ? 'max-w-6xl' : 'max-w-4xl'} mx-auto p-4 md:p-8`}>
          <Outlet />
        </div>
      </main>
    </div>
  )
}

export default MainLayout

