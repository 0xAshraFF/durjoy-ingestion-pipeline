import { LogoutButton } from '@/components/layout/logout-button'
import { NavLinks } from '@/components/layout/nav-links'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen bg-gray-950 text-gray-100">
      <aside className="w-60 border-r border-gray-800 flex flex-col">
        <div className="p-6 border-b border-gray-800">
          <h1 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Durjoy</h1>
          <p className="text-xs text-gray-600 mt-1">Ingestion Engine</p>
        </div>
        <NavLinks />
        <div className="p-4 border-t border-gray-800">
          <LogoutButton />
        </div>
      </aside>
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  )
}
