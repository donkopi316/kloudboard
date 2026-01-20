"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  LayoutGrid,
  FileText,
  Calendar,
  Clipboard,
  FolderOpen,
  Wallet,
  MessageSquare,
  Users,
  Settings,
  MessageCircle,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  href: string;
  hasSubmenu?: boolean;
}

const navItems: NavItem[] = [
  { id: "home", label: "Home", icon: LayoutGrid, href: "/home" },
  { id: "content", label: "Content", icon: FileText, href: "/content", hasSubmenu: true },
  { id: "calendar", label: "Calendar", icon: Calendar, href: "/calendar" },
  { id: "board", label: "Board", icon: Clipboard, href: "/board" },
  { id: "assets", label: "Assets", icon: FolderOpen, href: "/assets" },
  { id: "economy", label: "Economy", icon: Wallet, href: "/economy", hasSubmenu: true },
  { id: "chat", label: "Chat", icon: MessageSquare, href: "/chat" },
  { id: "team", label: "Team", icon: Users, href: "/team" },
  { id: "settings", label: "Settings", icon: Settings, href: "/settings" },
];

interface SidebarNavigationProps {
  userName?: string;
  userEmail?: string;
  userInitials?: string;
  workspaceName?: string;
  workspaceLogo?: string;
}

export function SidebarNavigation({
  userName = "galypaz",
  userEmail = "galypaz@code-gmail.com",
  userInitials = "GA",
  workspaceName = "gitget",
  workspaceLogo = "/logo.png",
}: SidebarNavigationProps) {
  const [activeItem, setActiveItem] = useState("home");
  const [expandedItems, setExpandedItems] = useState<string[]>([]);

  const toggleSubmenu = (itemId: string) => {
    setExpandedItems((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId]
    );
  };

  return (
    <div className="sidebar-container">
      <div className="workspace-header">
        <div className="workspace-info">
          <div className="workspace-logo">
            <Image
              src={workspaceLogo}
              alt={workspaceName}
              width={24}
              height={24}
              className="logo-image"
            />
          </div>
          <span className="workspace-name">{workspaceName}</span>
        </div>
        <button className="workspace-toggle">
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      <nav className="nav-container">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          const isExpanded = expandedItems.includes(item.id);

          return (
            <div key={item.id}>
              <Link
                href={item.href}
                className={`nav-item ${isActive ? "active" : ""}`}
                onClick={(e) => {
                  if (item.hasSubmenu) {
                    e.preventDefault();
                    toggleSubmenu(item.id);
                  } else {
                    setActiveItem(item.id);
                  }
                }}
              >
                <Icon className="nav-icon" />
                <span className="nav-label">{item.label}</span>
                {item.hasSubmenu && (
                  <ChevronRight
                    className={`submenu-icon ${isExpanded ? "expanded" : ""}`}
                  />
                )}
              </Link>
            </div>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <button className="feedback-button">
          <MessageCircle className="nav-icon" />
          <span className="nav-label">Feedback</span>
        </button>

        <button className="user-profile">
          <div className="user-avatar">{userInitials}</div>
          <div className="user-info">
            <div className="user-name">{userName}</div>
            <div className="user-email">{userEmail}</div>
          </div>
          <ChevronDown className="h-4 w-4 text-gray-400" />
        </button>
      </div>

      <style jsx>{`
        .sidebar-container {
          width: 256px;
          height: 100vh;
          background: #f7f8fa;
          display: flex;
          flex-direction: column;
          border-right: 1px solid #e5e7eb;
        }

        .workspace-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 16px 12px 16px;
          border-bottom: 1px solid #e5e7eb;
        }

        .workspace-info {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .workspace-logo {
          width: 32px;
          height: 32px;
          background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .logo-image {
          object-fit: contain;
        }

        .workspace-name {
          font-size: 15px;
          font-weight: 600;
          color: #1f2937;
        }

        .workspace-toggle {
          padding: 4px;
          background: transparent;
          border: none;
          cursor: pointer;
          color: #9ca3af;
          transition: color 0.2s;
        }

        .workspace-toggle:hover {
          color: #6b7280;
        }

        .nav-container {
          flex: 1;
          padding: 8px;
          overflow-y: auto;
          overflow-x: hidden;
        }

        .nav-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 12px;
          margin-bottom: 2px;
          border-radius: 8px;
          text-decoration: none;
          color: #6b7280;
          font-size: 14px;
          font-weight: 500;
          transition: all 0.15s ease;
          cursor: pointer;
          position: relative;
        }

        .nav-item:hover {
          background: #e5e7eb;
          color: #374151;
        }

        .nav-item.active {
          background: #dbeafe;
          color: #2563eb;
        }

        .nav-item.active .nav-icon {
          color: #2563eb;
        }

        .nav-icon {
          width: 20px;
          height: 20px;
          flex-shrink: 0;
        }

        .nav-label {
          flex: 1;
        }

        .submenu-icon {
          width: 16px;
          height: 16px;
          transition: transform 0.2s;
          margin-left: auto;
        }

        .submenu-icon.expanded {
          transform: rotate(90deg);
        }

        .sidebar-bottom {
          padding: 8px;
          border-top: 1px solid #e5e7eb;
        }

        .feedback-button {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 100%;
          padding: 10px 12px;
          margin-bottom: 8px;
          border-radius: 8px;
          background: transparent;
          border: none;
          color: #6b7280;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.15s ease;
          text-align: left;
        }

        .feedback-button:hover {
          background: #e5e7eb;
          color: #374151;
        }

        .user-profile {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 10px 12px;
          border-radius: 8px;
          background: transparent;
          border: none;
          cursor: pointer;
          transition: all 0.15s ease;
          text-align: left;
        }

        .user-profile:hover {
          background: #e5e7eb;
        }

        .user-avatar {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          font-weight: 600;
          flex-shrink: 0;
        }

        .user-info {
          flex: 1;
          min-width: 0;
        }

        .user-name {
          font-size: 14px;
          font-weight: 600;
          color: #1f2937;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .user-email {
          font-size: 12px;
          color: #9ca3af;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .nav-container::-webkit-scrollbar {
          width: 6px;
        }

        .nav-container::-webkit-scrollbar-track {
          background: transparent;
        }

        .nav-container::-webkit-scrollbar-thumb {
          background: #d1d5db;
          border-radius: 3px;
        }

        .nav-container::-webkit-scrollbar-thumb:hover {
          background: #9ca3af;
        }
      `}</style>
    </div>
  );
}
