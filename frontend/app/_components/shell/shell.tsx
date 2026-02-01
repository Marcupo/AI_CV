import Link from 'next/link';
import { Icon } from 'lucide-react';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen">
      <Sidebar />
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  )
}

function Sidebar() {
  return (
    <nav className="w-64 border-r p-4">
      <div className="space-y-4">
        <AppLink href="/apps/profile" icon="archive" label="Profile Architect" isRecommended />
        <AppLink href="/apps/cv-generator" icon="file-text" label="CV Generator" />
        <AppLink href="/apps/job-hunter" icon="search" label="Job Hunter" />
        <AppLink href="/apps/templates" icon="layout" label="Template Studio" />
        <AppLink href="/apps/auditor" icon="shield" label="CV Auditor" />
      </div>
    </nav>
  )
}

function AppLink({ href, icon, label, isRecommended }: {
  href: string
  icon: string
  label: string
  isRecommended?: boolean
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 p-2 hover:bg-gray-100 rounded-lg"
    >
      <span className="w-5 h-5" aria-hidden="true" />
      <span>{label}</span>
      {isRecommended && (
        <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
          Recommended
        </span>
      )}
    </Link>
  )
}