'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Upload, DollarSign } from 'lucide-react'

const navItems = [
  { href: '/batches', label: 'Batches', icon: LayoutDashboard },
  { href: '/upload', label: 'Upload', icon: Upload },
  { href: '/costs', label: 'Costs', icon: DollarSign },
]

export function NavLinks() {
  const pathname = usePathname()
  return (
    <nav className="flex-1 p-4 space-y-1">
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href !== '/upload' && href !== '/costs' && pathname.startsWith(href))
        return (
          <Link key={href} href={href}
            className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
              active ? 'bg-gray-800 text-gray-100' : 'text-gray-400 hover:text-gray-100 hover:bg-gray-800'
            }`}>
            <Icon size={16} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
