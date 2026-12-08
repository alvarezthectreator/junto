import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  Bell,
  House,
  MessageCircle,
  ShieldAlert,
  Smile,
  Settings as SettingsIcon,
  User,
  Heart,
  UsersRound,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { getNotifications, getUserId } from '../services/api';
import { localActivityEventName, readLocalNotifications } from '../utils/localActivity';

interface SidebarProps {
  activeNav: string;
  onLogout?: () => void;
  handleLogout?: () => void;
  onNavigate?: (page: string) => void;
  setActiveNav?: (nav: string) => void;
  onCloseSidebar?: () => void;
  onClearSelectedUser?: () => void;
  isVisible?: boolean;
  variant?: 'default' | 'feed';
  mobileGlobal?: boolean;
}

export function Sidebar({ activeNav, onLogout, handleLogout, onNavigate, setActiveNav, onCloseSidebar, onClearSelectedUser, isVisible = true, variant = 'feed', mobileGlobal = false }: SidebarProps) {
  const navigate = useNavigate();
  const isFeedLayout = variant === 'feed';
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    let active = true;

    const syncUnreadNotifications = async () => {
      const userId = getUserId();
      const unreadById = new Map<string, boolean>();
      readLocalNotifications()
        .filter((notification) => !notification.recipientUserId || notification.recipientUserId === userId)
        .forEach((notification) => unreadById.set(String(notification.id), Boolean(notification.read)));

      if (userId) {
        try {
          const response = await getNotifications(userId);
          const serverNotifications = Array.isArray(response) ? response : (response as any)?.notifications || [];
          serverNotifications.forEach((notification: any, index: number) => {
            unreadById.set(String(notification.id || `server-${index}`), Boolean(notification.is_read ?? notification.read));
          });
        } catch {
          // Keep the locally available unread count if the API is unavailable.
        }
      }

      if (active) {
        setUnreadNotifications(Array.from(unreadById.values()).filter((isRead) => !isRead).length);
      }
    };

    const refresh = () => void syncUnreadNotifications();
    refresh();
    window.addEventListener(localActivityEventName, refresh as EventListener);
    const interval = window.setInterval(refresh, 30000);

    return () => {
      active = false;
      window.removeEventListener(localActivityEventName, refresh as EventListener);
      window.clearInterval(interval);
    };
  }, []);

  const handleNavigate = (page: string, navLabel: string) => {
    if (onNavigate) {
      if (page === 'profile') {
        onClearSelectedUser?.();
      }
      // Discover lives in the main shell, so normalize it back to the main page state.
      onNavigate(page === 'discover' ? 'main' : page);
      if (setActiveNav) {
        setActiveNav(navLabel);
      }
      onCloseSidebar?.();
    } else {
      navigate(`/${page}`);
    }
  };

  // Global sharing button removed; keep the bottom nav lightweight.

  return (
    <motion.div 
      className={`app-desktop-sidebar ${mobileGlobal ? 'app-global-mobile-nav' : ''} fixed inset-x-0 bottom-0 z-50 w-full border-t border-white/10 bg-[#0B1016]/95 px-1.5 pt-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-14px_48px_rgba(0,0,0,0.55)] backdrop-blur-xl md:px-4 md:py-3 md:pb-3 ${mobileGlobal ? 'md:hidden' : 'rounded-t-2xl'} ${isFeedLayout && !mobileGlobal ? 'md:inset-y-0 md:left-0 md:right-auto md:flex md:h-screen md:w-[76px] md:flex-col md:rounded-none md:border-r md:border-t-0 md:bg-[#0a0f12] md:px-2 md:py-4 md:pb-4 md:shadow-none' : ''}`}
      initial={{ y: 100, opacity: 0 }}
      animate={{ y: isVisible ? 0 : 100, opacity: isVisible ? 1 : 0 }}
      transition={{ type: 'spring', stiffness: 220, damping: 24 }}
      style={{ pointerEvents: isVisible ? 'auto' : 'none' }}
    >
      {isFeedLayout && (
        <button
          type="button"
          onClick={() => handleNavigate('discover', 'Discover')}
          className="mx-auto mb-4 hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition hover:bg-white/5 md:flex"
          aria-label="Gyvio home"
          title="Home"
        >
          <span className="relative flex h-9 w-9 items-center justify-center">
            <MessageCircle size={34} fill="#FFD700" className="text-[#FFD700]" />
            <Smile size={15} className="absolute top-[9px] text-black" strokeWidth={2.5} />
          </span>
        </button>
      )}

      <nav className={`flex w-full items-stretch justify-evenly gap-0 md:gap-3 md:max-w-7xl md:mx-auto ${isFeedLayout ? 'md:h-full md:w-full md:mx-0 md:max-w-none md:flex-col md:justify-start' : ''}`}>
        <div className={`flex w-full items-stretch justify-evenly gap-0 md:gap-4 md:flex-1 md:min-w-0 ${isFeedLayout ? 'md:mt-1 md:w-full md:flex-1 md:flex-col md:justify-start md:gap-2' : ''}`}>
          {/* Discover Section */}
          <NavItem
            icon={<House size={20} />}
            label="Discover"
            isActive={activeNav === 'Discover'}
            compact={isFeedLayout}
            onClick={() => handleNavigate('discover', 'Discover')}
          />
          
          <NavItem
            icon={<UsersRound size={20} />}
            label="Nearby"
            isActive={activeNav === 'Nearby'}
            compact={isFeedLayout}
            onClick={() => handleNavigate('nearby', 'Nearby')}
          />

          <NavItem
            icon={<ClipboardList size={18} />}
            label="Requests"
            isActive={activeNav === 'My Requests'}
            compact={isFeedLayout}
            onClick={() => handleNavigate('requests', 'My Requests')}
          />

          {/* Personal Section */}
          <NavItem
            icon={<MessageCircle size={18} />}
            label="Messages"
            isActive={activeNav === 'Messages'}
            compact={isFeedLayout}
            onClick={() => handleNavigate('messages', 'Messages')}
          />

          {isFeedLayout && (
            <NavItem
              icon={<Bell size={20} />}
              label="Notifications"
              badge={unreadNotifications > 0 ? String(Math.min(unreadNotifications, 9)) : undefined}
              isActive={activeNav === 'Notifications'}
              compact
              desktopOnly
              onClick={() => handleNavigate('notifications', 'Notifications')}
            />
          )}
          
          <NavItem
            icon={<ShieldAlert size={18} />}
            label="Safety"
            badge="2"
            isActive={activeNav === 'Safety'}
            compact={isFeedLayout}
            onClick={() => handleNavigate('safety', 'Safety')}
          />

          <NavItem
            icon={<User size={18} />}
            label="Profile"
            isActive={activeNav === 'Profile'}
            compact={isFeedLayout}
            onClick={() => handleNavigate('profile', 'Profile')}
          />

        </div>

        {isFeedLayout && (
          <div className="hidden md:flex md:w-full md:justify-start">
            <NavItem
              icon={<SettingsIcon size={20} />}
              label="Settings"
              isActive={activeNav === 'Settings'}
              compact
              onClick={() => handleNavigate('settings', 'Settings')}
            />
          </div>
        )}
      </nav>

      {/* Global "Share Wantuu" removed — sharing is available on event cards now */}
    </motion.div>
  );
}

function NavItem({
  icon,
  label,
  isActive,
  badge,
  compact = false,
  desktopOnly = false,
  onClick
}: {
  icon: React.ReactNode;
  label: string;
  isActive?: boolean;
  badge?: string;
  compact?: boolean;
  desktopOnly?: boolean;
  onClick: () => void;
}) {
  const [isHovered, setIsHovered] = React.useState(false);

  const iconVariants = compact ? {
    inactive: { scale: 1, rotate: 0 },
    active: { scale: 1, rotate: 0 },
    hover: { scale: 1.04, rotate: 0 },
  } : {
    inactive: { scale: 1, rotate: 0 },
    active: { 
      scale: 1.2, 
      rotate: [0, -8, 8, -8, 0],
      transition: { 
        rotate: { type: 'spring', stiffness: 200, damping: 10, duration: 0.6 },
        scale: { type: 'spring', stiffness: 300, damping: 15 }
      }
    },
    hover: { 
      scale: 1.15,
      rotate: [0, 3, -3, 3, 0],
      transition: { 
        rotate: { type: 'spring', stiffness: 150, damping: 8, duration: 0.5 },
        scale: { type: 'spring', stiffness: 250, damping: 12 }
      }
    }
  };

  const bgVariants = compact ? {
    inactive: { backgroundColor: 'rgba(255, 255, 255, 0)', boxShadow: 'none' },
    active: { backgroundColor: 'rgba(255, 255, 255, 0.075)', boxShadow: 'none' },
    hover: { backgroundColor: 'rgba(255, 255, 255, 0.045)', boxShadow: 'none' },
  } : {
    inactive: { 
      backgroundColor: 'rgba(255, 255, 255, 0)',
      boxShadow: 'none'
    },
    active: { 
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      boxShadow: '0 0 12px rgba(245, 158, 11, 0.2), inset 0 0 8px rgba(245, 158, 11, 0.1)'
    },
    hover: { 
      backgroundColor: 'rgba(255, 255, 255, 0.06)',
      boxShadow: '0 0 8px rgba(255, 255, 255, 0.1)'
    }
  };

  const textVariants = {
    inactive: { color: '#9CA3AF' },
    active: { color: '#FFFFFF' },
    hover: { color: '#FFFFFF' }
  };

  return (
    <motion.button
      onClick={onClick}
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => setIsHovered(false)}
      variants={bgVariants}
      animate={isActive ? 'active' : isHovered ? 'hover' : 'inactive'}
      transition={{ type: 'spring', stiffness: 200, damping: 20 }}
      className={`app-sidebar-item ${desktopOnly ? 'hidden md:flex' : ''} flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[9px] md:gap-1 md:px-2 md:py-2 md:text-xs md:flex-none font-semibold whitespace-nowrap backdrop-blur-sm border border-transparent relative group ${compact ? 'md:h-12 md:w-14 md:flex md:justify-center md:rounded-2xl md:px-0 md:py-0' : ''} ${
        isActive 
          ? 'border-[#F59E0B]/30' 
          : 'border-white/5'
      }`}
      title={label}
      whileTap={{ scale: 0.95 }}
    >
      {isActive && !compact && (
        <motion.div
          className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#F59E0B]/10 via-transparent to-[#A78BFA]/10 opacity-0"
          animate={{ opacity: [0.5, 0.2, 0.5] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
      )}

      {/* Icon with animation */}
      <motion.div
        variants={iconVariants}
        animate={isActive ? 'active' : isHovered ? 'hover' : 'inactive'}
        transition={{ type: 'spring', stiffness: 250, damping: 15 }}
        className={`relative z-10 ${compact ? 'md:[&>svg]:h-6 md:[&>svg]:w-6' : ''} ${
          isActive ? compact ? 'text-white' : 'text-white drop-shadow-[0_0_8px_rgba(245,158,11,0.4)]' : 'text-gray-300'
        }`}
      >
        {icon}
      </motion.div>

      {/* Text label with animation */}
      <motion.span
        variants={textVariants}
        animate={isActive ? 'active' : isHovered ? 'hover' : 'inactive'}
        transition={{ type: 'spring', stiffness: 200, damping: 15 }}
        className={`app-sidebar-label block leading-none relative z-10 font-semibold ${compact ? 'md:hidden' : ''}`}
      >
        {label}
      </motion.span>

      {/* Animated underline for active state */}
      {isActive && !compact && (
        <motion.div
          layoutId="nav-underline"
          className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 h-1 bg-gradient-to-r from-[#F59E0B] to-[#A78BFA] rounded-full"
          initial={{ width: 0 }}
          animate={{ width: '60%' }}
          exit={{ width: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        />
      )}

      {/* Badge with pop animation */}
      {badge && (
        <motion.span
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25, delay: 0.1 }}
          className={`absolute -top-1 -right-1 ${compact ? 'bg-rose-500 md:top-1 md:right-1' : 'bg-gradient-to-r from-[#F59E0B] to-[#FB923C] shadow-lg shadow-[#F59E0B]/50'} text-white text-[7px] md:text-[9px] font-bold w-3.5 md:w-4 h-3.5 md:h-4 rounded-full flex items-center justify-center`}
        >
          {badge}
        </motion.span>
      )}
    </motion.button>
  );
}
