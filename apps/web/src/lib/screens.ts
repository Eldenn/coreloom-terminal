import { FolderIcon, SettingsIcon, SquareTerminalIcon } from 'lucide-react'

/** The main screens, in the side bar and in the ⌘K palette. */
export const SCREENS = [
  { name: 'spaces', to: '/spaces', icon: SquareTerminalIcon },
  { name: 'repositories', to: '/repositories', icon: FolderIcon },
  { name: 'settings', to: '/settings', icon: SettingsIcon },
] as const
