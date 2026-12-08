import React, { useState, useEffect, useRef } from 'react';
  import { motion, AnimatePresence } from 'framer-motion';
  import {
    Award,
    BadgeCheck,
    Briefcase,
    Calendar,
    Camera,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    AlertCircle,
    Download,
    Edit2,
    Eye,
    Flag,
    Globe,
    HelpCircle,
    Lock,
    LogOut,
    Loader,
    MapPin,
    MessageCircle,
    Mail,
    Moon,
    Phone,
    Plus,
    RefreshCcw,
    Settings,
    Share2,
    ShieldCheck,
    Star,
    Sun,
    Trash2,
    ThumbsUp,
    User,
    Video,
    X
  } from 'lucide-react';
  import { Sidebar } from '../components/Sidebar';
  import { appConfig } from '../config/appConfig';
  import * as API from '../services/api';
  import { resolveMediaUrl as resolveAvatarMediaUrl } from '../utils/avatar';
  import { compressImageDataUrl } from '../utils/imageCompression';

  interface ProfileProps {
    selectedUser?: any;
    onNavigate?: (page: string) => void;
    isLightMode?: boolean;
    onToggleLightMode?: () => void;
    setActiveNav?: (nav: string) => void;
    onCloseSidebar?: () => void;
    currentUser?: any;
    handleLogout?: () => void;
  startEditing?: boolean;
  setCurrentUser?: (user: any) => void;
}

  const DEFAULT_AVATAR =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="Avatar placeholder">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#2b2a3d"/>
            <stop offset="100%" stop-color="#151622"/>
          </linearGradient>
          <linearGradient id="hair" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#fcd34d"/>
          </linearGradient>
        </defs>
        <rect width="400" height="400" rx="48" fill="url(#bg)"/>
        <circle cx="200" cy="162" r="72" fill="#f6d2b8"/>
        <path d="M116 156c0-48 38-87 84-87s84 39 84 87c0 2-1 6-1 9-12-22-37-37-66-37-28 0-54 14-66 35-18 1-32 7-41 21-2-10-4-21-4-28Z" fill="#2a2438"/>
        <path d="M136 145c12-36 40-56 72-56 31 0 58 18 71 52-16-11-39-18-68-18-27 0-53 9-75 22Z" fill="url(#hair)"/>
        <circle cx="174" cy="161" r="8" fill="#3b2f2a"/>
        <circle cx="226" cy="161" r="8" fill="#3b2f2a"/>
        <path d="M172 188c9 10 20 15 28 15 10 0 19-4 28-13" fill="none" stroke="#c46a55" stroke-width="8" stroke-linecap="round"/>
        <path d="M122 336c14-52 46-79 78-79s64 26 78 79" fill="#f59e0b"/>
        <path d="M147 253c16 13 33 19 53 19 19 0 37-6 53-18l29 20c-18 30-43 46-82 46-38 0-65-17-82-47l29-20Z" fill="#f6d2b8"/>
      </svg>
    `);

  const INTEREST_EMOJIS: Record<string, string> = {
    Music: '🎵',
    Food: '🍜',
    Travel: '✈️',
    Fitness: '💪',
    Movies: '🎬',
    Photography: '📸',
    Art: '🎨',
    Books: '📚',
    Gaming: '🎮',
    Nightlife: '🌃',
    Comedy: '😂',
    Wellness: '🧘',
    Hiking: '🥾',
    Coffee: '☕',
  };

  const LOCATION_FLAGS: Record<string, string> = {
    Lagos: '🇳🇬',
    Abuja: '🇳🇬',
    'Port Harcourt': '🇳🇬',
    Ibadan: '🇳🇬',
    Kano: '🇳🇬',
    Enugu: '🇳🇬',
    Accra: '🇬🇭',
    Nairobi: '🇰🇪',
  };

  const REPORT_CATEGORIES = [
    'Asked me to send money in advance (anti-fraud violation)',
    'Did not show up',
    'Inappropriate behaviour',
    'Fake profile or impersonation',
    'Harassment or threatening messages',
    'Underage user',
    'Other',
  ];

  const STAR_LABELS = ['Poor', 'Not great', 'Okay', 'Good', 'Excellent'];

  const ALLOWED_PROFILE_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const ALLOWED_PROFILE_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
  const MAX_PROFILE_IMAGE_BYTES = 8 * 1024 * 1024;
  const MAX_PROFILE_VIDEO_BYTES = 3 * 1024 * 1024;
  const MIN_NAME_LENGTH = 2;
  const MIN_BIO_LENGTH = 40;
  const MAX_BIO_LENGTH = 280;
  const MAX_OCCUPATION_LENGTH = 80;
  const MAX_LOCATION_LENGTH = 80;
  const MAX_GENDER_LENGTH = 60;

  type VerificationChannel = 'email' | 'phone';
  type VerificationState = {
    verified: boolean;
    verifiedAt?: string | null;
    code?: string | null;
    loading: boolean;
  };
  type ProfileFieldErrors = Partial<Record<'name' | 'bio' | 'location' | 'occupation' | 'dob' | 'avatar' | 'email' | 'phone', string>>;

  function getInterestEmoji(interest: string) {
    return INTEREST_EMOJIS[interest] || '✨';
  }

  function getLocationFlag(location?: string) {
    if (!location) return '📍';
    const matched = Object.entries(LOCATION_FLAGS).find(([key]) => location.toLowerCase().includes(key.toLowerCase()));
    return matched?.[1] || '📍';
  }

  function isDefaultAvatar(src?: string) {
    return !src || src === DEFAULT_AVATAR;
  }

  function resolveMediaUrl(value?: string) {
    return resolveAvatarMediaUrl(value);
  }

  function getAgeFromDob(dob?: string) {
    if (!dob) {
      return null;
    }

    const birthDate = new Date(dob);
    if (Number.isNaN(birthDate.getTime())) {
      return null;
    }

    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDelta = today.getMonth() - birthDate.getMonth();

    if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }

    return age >= 0 ? age : null;
  }

  function getAvatarSrc(avatarImage?: string) {
    const resolved = resolveMediaUrl(avatarImage);
    return resolved || DEFAULT_AVATAR;
  }

  function readStoredCurrentUserSnapshot() {
    if (typeof window === 'undefined') {
      return {};
    }

    try {
      const storedUser = sessionStorage.getItem('junto-current-user');
      return storedUser ? JSON.parse(storedUser) : {};
    } catch {
      return {};
    }
  }

  function resolveFraudVerificationStatus(source?: any) {
    const status = String(source?.fraud_verification_status || source?.verification_status || source?.fraudStatus || '').toLowerCase();
    if (status === 'verified' || status === 'unverified' || status === 'pending') {
      return status;
    }
    return '';
  }

  function getProfileVerificationStatus(source?: any) {
    return resolveFraudVerificationStatus(source) || 'unverified';
  }

  function resolveEmailAddress(...sources: Array<any>) {
    for (const source of sources) {
      const email = String(source?.email || source?.contact_email || source?.email_address || '').trim();
      if (email) {
        return email;
      }
    }

    return '';
  }

  function isDataUrl(value?: string) {
    return typeof value === 'string' && value.startsWith('data:');
  }

  function isValidProfileImageSource(value?: string) {
    if (!value || !value.trim()) {
      return false;
    }

    const trimmed = value.trim();
    return (
      isDataUrl(trimmed) ||
      trimmed.startsWith('blob:') ||
      /^https?:\/\//i.test(trimmed) ||
      trimmed.startsWith('/uploads/') ||
      trimmed.startsWith('uploads/')
    );
  }

  function isLikelyVideoSource(value?: string) {
    if (!value || !value.trim()) {
      return false;
    }

    const trimmed = value.trim().toLowerCase();
    return (
      trimmed.startsWith('data:video/') ||
      trimmed.includes('/videos/') ||
      /\.(mp4|webm|mov)(\?|#|$)/i.test(trimmed)
    );
  }

  function normalizeGalleryPhotos(value?: string[]) {
    return Array.isArray(value) ? value.filter(Boolean).slice(0, 3) : [];
  }

  function getProfilePhotoPayload(avatarImage: string, photos: string[]) {
    return [avatarImage, ...normalizeGalleryPhotos(photos)].filter(Boolean);
  }

  function clampScore(value: number) {
    return Math.max(0, Math.min(100, Math.round(value)));
  }

  function normalizeProfileText(value: string, maxLength: number) {
    return value.trim().replace(/\s+/g, ' ').slice(0, maxLength);
  }

  function validateProfileDraft(profile: {
    name: string;
    bio: string;
    interests: string[];
    avatarImage: string;
    photos: string[];
    location: string;
    occupation: string;
    dob: string;
    genderIdentity: string;
  }) {
    const errors: ProfileFieldErrors = {};
    const name = profile.name.trim();
    const bio = profile.bio.trim();
    const location = profile.location.trim();
    const occupation = profile.occupation.trim();
    const genderIdentity = profile.genderIdentity.trim();
    const age = profile.dob ? getAgeFromDob(profile.dob) : null;

    if (name.length < MIN_NAME_LENGTH) {
      errors.name = 'Please enter a display name.';
    } else if (name.length > 60) {
      errors.name = 'Names should be 60 characters or less.';
    }

    if (bio.length < MIN_BIO_LENGTH) {
      errors.bio = `Your bio should be at least ${MIN_BIO_LENGTH} characters.`;
    } else if (bio.length > MAX_BIO_LENGTH) {
      errors.bio = `Your bio should be ${MAX_BIO_LENGTH} characters or less.`;
    }

    if (!isDefaultAvatar(profile.avatarImage)) {
      if (!isValidProfileImageSource(profile.avatarImage)) {
        errors.avatar = 'Use a valid profile image URL or upload a new image.';
      }
    } else {
      errors.avatar = 'Add a clear profile picture before saving.';
    }

    if (profile.photos.filter(Boolean).length > 3) {
      errors.avatar = 'Keep your gallery to 3 photos plus 1 intro video.';
    }

    if (location.length > MAX_LOCATION_LENGTH) {
      errors.location = `Location should be ${MAX_LOCATION_LENGTH} characters or less.`;
    }

    if (occupation.length > MAX_OCCUPATION_LENGTH) {
      errors.occupation = `Occupation should be ${MAX_OCCUPATION_LENGTH} characters or less.`;
    }

    if (genderIdentity.length > MAX_GENDER_LENGTH) {
      errors.occupation = 'Gender identity text is too long.';
    }

    if (profile.dob) {
      if (Number.isNaN(new Date(profile.dob).getTime())) {
        errors.dob = 'Please choose a valid birthdate.';
      } else if (age !== null && age < 18) {
        errors.dob = 'You must be at least 18 years old to use Junto.';
      }
    }

    if (profile.interests.length < 2) {
      errors.bio = errors.bio || 'Add at least 2 interests so your profile feels complete.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
    };
  }

  function getFirstErrorMessage(errors: ProfileFieldErrors) {
    const orderedKeys: (keyof ProfileFieldErrors)[] = ['name', 'avatar', 'bio', 'location', 'occupation', 'dob', 'email', 'phone'];
    for (const key of orderedKeys) {
      if (errors[key]) {
        return errors[key] as string;
      }
    }
    return '';
  }

  function calculateReliabilityScore(profile: {
    bio: string;
    interests: string[];
    photos: string[];
    avatarImage: string;
    introVideo: string;
    dob: string;
    occupation: string;
  }) {
    const completenessScore =
      (profile.bio.trim().length >= 80 ? 14 : profile.bio.trim().length >= 40 ? 8 : 0) +
      (profile.interests.length >= 4 ? 12 : profile.interests.length >= 2 ? 7 : 0) +
      (!isDefaultAvatar(profile.avatarImage) ? 10 : 0) +
      (profile.photos.length >= 2 ? 12 : profile.photos.length >= 1 ? 8 : 0) +
      (profile.introVideo ? 8 : 0) +
      (profile.dob ? 12 : 0) +
      (profile.occupation.trim() ? 6 : 0);

    const trustSignals =
      25 +
      (profile.bio.trim().length >= 80 ? 5 : 0) +
      (profile.interests.length >= 3 ? 5 : 0) +
      (!isDefaultAvatar(profile.avatarImage) ? 4 : 0) +
      (profile.photos.length >= 2 ? 4 : 0) +
      (profile.introVideo ? 5 : 0);

    return clampScore(Math.max(42, Math.min(98, completenessScore + trustSignals)));
  }

  function getProfileCompletion(profile: {
    name: string;
    bio: string;
    interests: string[];
    photos: string[];
    avatarImage: string;
    introVideo: string;
    dob: string;
    occupation: string;
    location: string;
  }) {
    const checklist = [
      { key: 'name', label: 'Name', done: profile.name.trim().length >= 2, weight: 12 },
      { key: 'bio', label: 'Bio', done: profile.bio.trim().length >= 40, weight: 16 },
      { key: 'avatar', label: 'Avatar', done: !isDefaultAvatar(profile.avatarImage), weight: 12 },
      { key: 'photos', label: 'Gallery', done: profile.photos.length >= 2, weight: 16 },
      { key: 'interests', label: 'Interests', done: profile.interests.length >= 3, weight: 12 },
      { key: 'location', label: 'Location', done: profile.location.trim().length >= 2, weight: 10 },
      { key: 'occupation', label: 'Occupation', done: profile.occupation.trim().length >= 2, weight: 8 },
      { key: 'dob', label: 'Birthdate', done: Boolean(profile.dob), weight: 10 },
      { key: 'introVideo', label: 'Intro video', done: Boolean(profile.introVideo), weight: 14 },
    ];

    const completion = checklist.reduce((total, item) => total + (item.done ? item.weight : 0), 0);
    return {
      completion: clampScore(completion),
      checklist,
    };
  }

  function pickServerReliabilityScore(profile: any): number | null {
    const candidate = [
      profile?.reliability_score,
      profile?.reliabilityScore,
      profile?.trust_score,
      profile?.profile_completion_score,
      profile?.profile_completion_percent,
    ].find((value) => typeof value === 'number' && Number.isFinite(value));

    return typeof candidate === 'number' ? clampScore(candidate) : null;
  }

  function pickProfileRating(profile: any): number | null {
    const candidate = [
      profile?.average_rating,
      profile?.avg_rating,
      profile?.rating,
      profile?.host_rating,
      profile?.profile_rating,
    ].find((value) => typeof value === 'number' && Number.isFinite(value));

    return typeof candidate === 'number' ? Math.max(0, Math.round(candidate * 10) / 10) : null;
  }

  function pickProfileReviewCount(profile: any): number | null {
    const candidate = [
      profile?.review_count,
      profile?.reviews,
      profile?.total_reviews,
      profile?.total_ratings,
      profile?.rating_count,
    ].find((value) => typeof value === 'number' && Number.isFinite(value));

    return typeof candidate === 'number' ? Math.max(0, Math.round(candidate)) : null;
  }

  function formatProfileRating(value: number) {
    return value === 0 ? '0' : value.toFixed(1).replace(/\.0$/, '');
  }

  function getAspectRatioValue(aspect: string): number {
    switch (aspect) {
      case 'portrait':
        return 4 / 5;
      case 'landscape':
        return 16 / 9;
      case 'story':
        return 9 / 16;
      default:
        return 1;
    }
  }

  async function loadImageFromDataUrl(dataUrl: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = dataUrl;
    });
  }

  async function editPhotoDataUrl(
    dataUrl: string,
    options: { aspectRatio: number; rotation: number; zoom: number }
  ) {
    if (!dataUrl) return dataUrl;

    const image = await loadImageFromDataUrl(dataUrl);
    const safeZoom = Math.max(1, options.zoom || 1);
    const rotation = ((options.rotation % 360) + 360) % 360;
    const radians = (rotation * Math.PI) / 180;

    const scaledWidth = image.width * safeZoom;
    const scaledHeight = image.height * safeZoom;
    const sin = Math.abs(Math.sin(radians));
    const cos = Math.abs(Math.cos(radians));
    const rotatedWidth = Math.max(1, Math.floor(scaledWidth * cos + scaledHeight * sin));
    const rotatedHeight = Math.max(1, Math.floor(scaledWidth * sin + scaledHeight * cos));

    const rotatedCanvas = document.createElement('canvas');
    rotatedCanvas.width = rotatedWidth;
    rotatedCanvas.height = rotatedHeight;

    const rotatedContext = rotatedCanvas.getContext('2d');
    if (!rotatedContext) {
      return dataUrl;
    }

    rotatedContext.translate(rotatedWidth / 2, rotatedHeight / 2);
    rotatedContext.rotate(radians);
    rotatedContext.drawImage(image, -scaledWidth / 2, -scaledHeight / 2, scaledWidth, scaledHeight);

    const targetAspect = options.aspectRatio || 1;
    let cropWidth = rotatedWidth;
    let cropHeight = Math.round(cropWidth / targetAspect);

    if (cropHeight > rotatedHeight) {
      cropHeight = rotatedHeight;
      cropWidth = Math.round(cropHeight * targetAspect);
    }

    cropWidth = Math.max(1, cropWidth);
    cropHeight = Math.max(1, cropHeight);

    const cropX = Math.max(0, Math.floor((rotatedWidth - cropWidth) / 2));
    const cropY = Math.max(0, Math.floor((rotatedHeight - cropHeight) / 2));

    const maxDimension = 1280;
    let outputWidth = cropWidth;
    let outputHeight = cropHeight;
    const largestDimension = Math.max(outputWidth, outputHeight);
    if (largestDimension > maxDimension) {
      const scale = maxDimension / largestDimension;
      outputWidth = Math.max(1, Math.round(outputWidth * scale));
      outputHeight = Math.max(1, Math.round(outputHeight * scale));
    }

    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = outputWidth;
    outputCanvas.height = outputHeight;

    const outputContext = outputCanvas.getContext('2d');
    if (!outputContext) {
      return dataUrl;
    }

    outputContext.drawImage(
      rotatedCanvas,
      cropX,
      cropY,
      cropWidth,
      cropHeight,
      0,
      0,
      outputWidth,
      outputHeight
    );

    return outputCanvas.toDataURL('image/jpeg', 0.9);
  }

  // --- PREMIUM REUSABLE SUB-COMPONENTS ---

  interface StatCardProps {
    value: string | number;
    label: string;
    icon: React.ReactNode;
    isLightMode: boolean;
  }

  const StatCard: React.FC<StatCardProps> = ({ value, label, icon, isLightMode }) => (
    <motion.div
      whileHover={{ y: -4, scale: 1.02 }}
      className={`relative overflow-hidden rounded-2xl border p-4 transition-all duration-300 ${
        isLightMode
          ? 'border-amber-900/10 bg-white shadow-[0_8px_30px_rgb(120,53,15,0.04)]'
          : 'border-[#28323E] bg-[#151C25] shadow-none'
      }`}
    >
      <div className="flex items-center justify-between">
        <span className={`text-2xl font-bold tracking-tight ${isLightMode ? 'text-amber-950' : 'text-white'}`}>
          {value}
        </span>
        <div className={`rounded-xl p-2 ${isLightMode ? 'bg-amber-100/80 text-amber-800' : 'bg-yellow-500/10 text-yellow-400'}`}>
          {icon}
        </div>
      </div>
      <p className={`mt-2 text-xs font-medium uppercase tracking-wider ${isLightMode ? 'text-amber-800/60' : 'text-gray-400'}`}>
        {label}
      </p>
    </motion.div>
  );

  interface WidgetCardProps {
    title: string;
    subtitle?: string;
    icon?: React.ReactNode;
    isLightMode: boolean;
    children: React.ReactNode;
    action?: React.ReactNode;
  }

  const WidgetCard: React.FC<WidgetCardProps> = ({ title, subtitle, icon, isLightMode, children, action }) => (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
      className={`relative rounded-3xl border p-5 sm:p-6 lg:p-8 transition-all duration-300 ${
        isLightMode
          ? 'border-amber-900/10 bg-white/90 shadow-[0_20px_50px_rgba(120,53,15,0.05)] backdrop-blur-md'
          : 'border-[#28323E] bg-[#151C25] shadow-none'
      }`}
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {icon && (
            <div className={`rounded-xl p-2.5 ${isLightMode ? 'bg-amber-50 text-amber-700' : 'bg-white/[0.03] text-yellow-400'}`}>
              {icon}
            </div>
          )}
          <div>
            <h3 className={`text-lg font-bold tracking-tight ${isLightMode ? 'text-amber-950' : 'text-white'}`}>
              {title}
            </h3>
            {subtitle && (
              <p className={`text-xs mt-0.5 ${isLightMode ? 'text-amber-800/60' : 'text-gray-400'}`}>
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {action && <div>{action}</div>}
      </div>
      {children}
    </motion.div>
  );

  type MediaViewerItem = {
    type: 'image' | 'video';
    src: string;
    label: string;
  };

  // --- MAIN PROFILE COMPONENT ---

  export const Profile: React.FC<ProfileProps> = ({
    selectedUser,
    onNavigate = () => {},
    isLightMode: appLightMode = false,
    setActiveNav = () => {},
    onCloseSidebar = () => {},
    currentUser,
    handleLogout,
    startEditing = false,
    setCurrentUser,
  }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [activeProfileTab, setActiveProfileTab] = useState<'details' | 'uploads'>('details');
    const [showMessage, setShowMessage] = useState('');
    const [newInterest, setNewInterest] = useState('');
    const [loading, setLoading] = useState(true);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [verificationModal, setVerificationModal] = useState<{
      channel: VerificationChannel;
      destination: string;
    } | null>(null);
    const [verificationCode, setVerificationCode] = useState('');
    const [verificationLoading, setVerificationLoading] = useState(false);
    const [verificationResendLoading, setVerificationResendLoading] = useState(false);
    const [verificationNotice, setVerificationNotice] = useState('');
    const [verificationError, setVerificationError] = useState('');
    const [verificationState, setVerificationState] = useState<Record<VerificationChannel, VerificationState>>({
      email: { verified: false, verifiedAt: null, code: null, loading: false },
      phone: { verified: false, verifiedAt: null, code: null, loading: false },
    });
    const [identityVerified, setIdentityVerified] = useState(false);
    const [identityScore, setIdentityScore] = useState<number | null>(null);
    const [identityRiskLevel, setIdentityRiskLevel] = useState('');
    const [identityStatusLoading, setIdentityStatusLoading] = useState(false);
    const [isSavingProfile, setIsSavingProfile] = useState(false);
    const [profileValidationError, setProfileValidationError] = useState('');
    const [mediaUploadError, setMediaUploadError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
    const [serverReliabilityScore, setServerReliabilityScore] = useState<number | null>(null);
    const [photoEditorOpen, setPhotoEditorOpen] = useState(false);
    const [photoEditorSource, setPhotoEditorSource] = useState('');
    const [photoEditorRotation, setPhotoEditorRotation] = useState(0);
    const [photoEditorZoom, setPhotoEditorZoom] = useState(1);
    const [photoEditorAspect, setPhotoEditorAspect] = useState('square');
    const [photoEditorBusy, setPhotoEditorBusy] = useState(false);
    const [profileCompletionProgress, setProfileCompletionProgress] = useState(0);
    const [photoUploadTarget, setPhotoUploadTarget] = useState<'avatar' | { type: 'gallery'; index: number } | null>(null);
    const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
    const [pendingVideoUrl, setPendingVideoUrl] = useState('');
    const [pendingVideoDuration, setPendingVideoDuration] = useState(0);
    const [pendingVideoStart, setPendingVideoStart] = useState(0);
    const [pendingVideoError, setPendingVideoError] = useState('');
    const [showVideoTrimModal, setShowVideoTrimModal] = useState(false);
    const [pendingVideoProcessing, setPendingVideoProcessing] = useState(false);
    const [hostedEventsCount, setHostedEventsCount] = useState<number | null>(null);
    const [mediaViewer, setMediaViewer] = useState<{
      open: boolean;
      items: MediaViewerItem[];
      index: number;
    }>({
      open: false,
      items: [],
      index: 0,
    });

    // ── Report & Rate state ──────────────────────────────────────────────────
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportCategory, setReportCategory] = useState('');
    const [reportSubmitting, setReportSubmitting] = useState(false);
    const [reportSubmitted, setReportSubmitted] = useState(false);

    const [showRateModal, setShowRateModal] = useState(false);
    const [rateValue, setRateValue] = useState(0);
    const [rateHover, setRateHover] = useState(0);
    const [rateReview, setRateReview] = useState('');
    const [rateSubmitting, setRateSubmitting] = useState(false);
    const [rateSubmitted, setRateSubmitted] = useState(false);
    // ────────────────────────────────────────────────────────────────────────

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const storedUserSnapshot = readStoredCurrentUserSnapshot();
    const initialIntroVideo =
    currentUser?.intro_video_url ||
    storedUserSnapshot.intro_video_url ||
    '';

    const openMediaViewer = (items: MediaViewerItem[], index: number) => {
      if (!items.length || index < 0 || index >= items.length) {
        return;
      }

      setMediaViewer({
        open: true,
        items,
        index,
      });
    };

    const closeMediaViewer = () => {
      setMediaViewer({
        open: false,
        items: [],
        index: 0,
      });
    };

    const showPreviousMedia = () => {
      setMediaViewer((current) => ({
        ...current,
        index: (current.index - 1 + current.items.length) % current.items.length,
      }));
    };

    const showNextMedia = () => {
      setMediaViewer((current) => ({
        ...current,
        index: (current.index + 1) % current.items.length,
      }));
    };

    const renderMediaViewer = () => {
      if (!mediaViewer.open || mediaViewer.items.length === 0) {
        return null;
      }

      const activeItem = mediaViewer.items[mediaViewer.index];

      return (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 px-4 py-8 backdrop-blur-md"
            onClick={closeMediaViewer}
          >
            <motion.div
              initial={{ scale: 0.96, y: 12, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.96, y: 12, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="relative w-full max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-[#0B0B0E] shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-yellow-400/80">
                    Media Viewer
                  </p>
                  <h3 className="mt-1 text-sm font-semibold text-white sm:text-base">
                    {activeItem.label}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {mediaViewer.items.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={showPreviousMedia}
                        className="rounded-full border border-white/10 bg-white/5 p-2 text-white transition hover:bg-white/10"
                        aria-label="Previous media"
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={showNextMedia}
                        className="rounded-full border border-white/10 bg-white/5 p-2 text-white transition hover:bg-white/10"
                        aria-label="Next media"
                      >
                        <ChevronRight size={18} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={closeMediaViewer}
                    className="rounded-full border border-white/10 bg-white/5 p-2 text-white transition hover:bg-white/10"
                    aria-label="Close viewer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="flex max-h-[78vh] items-center justify-center bg-black px-4 py-6 sm:px-6">
                {activeItem.type === 'video' ? (
                  <video
                    src={resolveMediaUrl(activeItem.src)}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-[72vh] w-full rounded-2xl bg-black object-contain"
                  />
                ) : (
                  <img
                    src={resolveMediaUrl(activeItem.src)}
                    alt={activeItem.label}
                    className="max-h-[72vh] w-full rounded-2xl object-contain"
                  />
                )}
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      );
    };
    
    const [profile, setProfile] = useState(() => {
      let initialName = 'Sarah Adeyemi';
      let initialProfileId = 'JTO-9201-NG';
      let initialDob = '';
      let initialGender = '';
      let initialOccupation = '';
      let initialEmail = '';
      let initialAvatar = DEFAULT_AVATAR;
      let initialPhotos: string[] = [];
      
      try {
        const userData = storedUserSnapshot;
        if (userData && typeof userData === 'object') {
          initialName = userData.username || userData.name || initialName;
          initialProfileId = userData.profile_id || initialProfileId;
          initialDob = userData.date_of_birth || '';
          initialGender = userData.gender || '';
          initialOccupation = userData.occupation || '';
          initialEmail = resolveEmailAddress(userData);
          initialAvatar = getAvatarSrc(
            userData.avatar_image ||
            userData.avatar_url ||
            userData.avatarImage ||
            (Array.isArray(userData.profile_photos) ? userData.profile_photos[0] : '') ||
            initialAvatar
          );
          initialPhotos = normalizeGalleryPhotos(Array.isArray(userData.profile_photos) ? userData.profile_photos.slice(1) : []);
        }
      } catch (e) {
        console.error('Failed to parse stored user:', e);
      }
      
      return {
        name: currentUser?.display_name || currentUser?.name || currentUser?.username || initialName,
        age: currentUser?.date_of_birth ? getAgeFromDob(currentUser.date_of_birth) : (initialDob ? getAgeFromDob(initialDob) : null),
        dob: currentUser?.date_of_birth || initialDob,
        genderIdentity: currentUser?.gender || initialGender,
        occupation: currentUser?.occupation || initialOccupation,
        bio: '',
        interests: [],
        reliabilityScore: 0,
        verificationStatus: getProfileVerificationStatus(currentUser) || getProfileVerificationStatus(storedUserSnapshot),
        isVerified: getProfileVerificationStatus(currentUser) === 'verified' || getProfileVerificationStatus(storedUserSnapshot) === 'verified',
        email: resolveEmailAddress(currentUser, storedUserSnapshot) || initialEmail,
        location: 'Lagos, Nigeria',
        profileId: currentUser?.profile_id || initialProfileId,
        rating: 0,
        reviewCount: 0,
        avatarImage: getAvatarSrc(
          currentUser?.avatar_image ||
          currentUser?.avatar_url ||
          currentUser?.avatarImage ||
          (Array.isArray(currentUser?.profile_photos) ? currentUser.profile_photos[0] : '') ||
          initialAvatar
        ),
        visibility: {
          dob: 'private',
          genderIdentity: 'private',
          occupation: 'public',
          bio: 'public',
          photos: 'public',
        },
        introVideo: initialIntroVideo,
        photos: normalizeGalleryPhotos(Array.isArray(currentUser?.profile_photos) ? currentUser.profile_photos.slice(1) : initialPhotos),
      };
    });

    const galleryMediaItems: MediaViewerItem[] = [
      ...profile.photos.map((src, index) => ({
        type: 'image' as const,
        src,
        label: `${profile.name} photo ${index + 1}`,
      })),
      ...(profile.introVideo
        ? [{
            type: 'video' as const,
            src: profile.introVideo,
            label: `${profile.name} intro video`,
          }]
        : []),
    ].filter((item) => Boolean(item.src));

    const [profileRefreshTick, setProfileRefreshTick] = useState(0);

    const isOwnProfile = !selectedUser;
    const isLightMode = appLightMode && !isOwnProfile;

    useEffect(() => {
      if (!currentUser?.id) {
        return;
      }

      const handleAdminStatusUpdate = (userId?: string) => {
        if (!userId || String(userId) !== String(currentUser.id)) {
          return;
        }

        setProfileRefreshTick((value) => value + 1);
      };

      const handleStorage = (event: StorageEvent) => {
        if (event.key !== 'junto-user-admin-status-updated' || !event.newValue) {
          return;
        }

        try {
          const parsed = JSON.parse(event.newValue);
          handleAdminStatusUpdate(parsed?.userId);
        } catch {
          // Ignore malformed payloads.
        }
      };

      const handleCustomUpdate = (event: Event) => {
        const payload = event instanceof CustomEvent ? event.detail : null;
        handleAdminStatusUpdate(payload?.userId);
      };

      window.addEventListener('storage', handleStorage);
      window.addEventListener('junto-user-admin-status-updated', handleCustomUpdate as EventListener);

      return () => {
        window.removeEventListener('storage', handleStorage);
        window.removeEventListener('junto-user-admin-status-updated', handleCustomUpdate as EventListener);
      };
    }, [currentUser?.id]);

    useEffect(() => {
      if (!isOwnProfile || !currentUser?.id) {
        return;
      }

      const refreshProfile = () => setProfileRefreshTick((value) => value + 1);
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          refreshProfile();
        }
      };

      window.addEventListener('focus', refreshProfile);
      document.addEventListener('visibilitychange', handleVisibilityChange);

      const intervalId = window.setInterval(refreshProfile, 30000);

      return () => {
        window.removeEventListener('focus', refreshProfile);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.clearInterval(intervalId);
      };
    }, [currentUser?.id, isOwnProfile]);

    useEffect(() => {
      if (currentUser && !selectedUser) {
        setProfile(prev => ({
          ...prev,
          name: currentUser.display_name || currentUser.name || currentUser.username || prev.name,
          profileId: currentUser.profile_id || prev.profileId,
          rating: pickProfileRating(currentUser) ?? prev.rating,
          reviewCount: pickProfileReviewCount(currentUser) ?? prev.reviewCount,
          avatarImage: getAvatarSrc(
            currentUser.avatar_image ||
            currentUser.avatar_url ||
            currentUser.avatarImage ||
            (Array.isArray(currentUser.profile_photos) ? currentUser.profile_photos[0] : '') ||
            prev.avatarImage
          ),
          photos: normalizeGalleryPhotos(Array.isArray(currentUser.profile_photos) ? currentUser.profile_photos.slice(1) : prev.photos),
          introVideo: currentUser.intro_video_url || prev.introVideo,
          verificationStatus: getProfileVerificationStatus(currentUser) || getProfileVerificationStatus(storedUserSnapshot),
          isVerified: getProfileVerificationStatus(currentUser) === 'verified' || getProfileVerificationStatus(storedUserSnapshot) === 'verified',
        }));
    }
    }, [currentUser, selectedUser]);

    useEffect(() => {
      if (startEditing && isOwnProfile) {
        setIsEditing(true);
      }
    }, [startEditing, isOwnProfile]);

    useEffect(() => {
      const fetchProfile = async () => {
        try {
          setLoading(true);
          if (currentUser?.id) {
            const userProfile = await API.getUserProfile(currentUser.id);
            const serverPhotos = Array.isArray(userProfile.profile_photos) ? userProfile.profile_photos : [];
            const nextServerReliabilityScore = pickServerReliabilityScore(userProfile);
            const nextProfileRating = pickProfileRating(userProfile) ?? pickProfileRating(currentUser) ?? pickProfileRating(storedUserSnapshot) ?? 0;
            const nextProfileReviewCount =
              pickProfileReviewCount(userProfile) ??
              pickProfileReviewCount(currentUser) ??
              pickProfileReviewCount(storedUserSnapshot) ??
              0;
            setProfile(prev => ({
              ...prev,
              name: userProfile.display_name || userProfile.full_name || userProfile.name || currentUser?.display_name || currentUser?.username || prev.name,
              age: userProfile.date_of_birth ? getAgeFromDob(userProfile.date_of_birth) : null,
              dob: userProfile.date_of_birth || prev.dob,
              email: resolveEmailAddress(userProfile, currentUser, storedUserSnapshot) || prev.email || '',
              bio: userProfile.bio || prev.bio,
              interests: userProfile.interests || prev.interests,
              genderIdentity: userProfile.gender || prev.genderIdentity,
              rating: nextProfileRating,
              reviewCount: nextProfileReviewCount,
              avatarImage: getAvatarSrc(
                userProfile.avatar_image ||
                  userProfile.avatar_url ||
                  userProfile.profile_photo ||
                  storedUserSnapshot.avatar_image ||
                  storedUserSnapshot.avatar_url ||
                  storedUserSnapshot.avatarImage ||
                  (Array.isArray(storedUserSnapshot.profile_photos) ? storedUserSnapshot.profile_photos[0] : '') ||
                  serverPhotos[0] ||
                  prev.avatarImage
              ),
              photos: serverPhotos.length > 0 ? normalizeGalleryPhotos(serverPhotos.slice(1)) : normalizeGalleryPhotos(Array.isArray(storedUserSnapshot.profile_photos) ? storedUserSnapshot.profile_photos.slice(1) : prev.photos),
              introVideo: userProfile.intro_video_url || currentUser?.intro_video_url || storedUserSnapshot.intro_video_url || prev.introVideo,
              location: userProfile.location || [userProfile.city, userProfile.country].filter(Boolean).join(', ') || prev.location,
              verificationStatus: getProfileVerificationStatus(userProfile) || getProfileVerificationStatus(currentUser),
              isVerified: getProfileVerificationStatus(userProfile) === 'verified' || getProfileVerificationStatus(currentUser) === 'verified',
              reliabilityScore: calculateReliabilityScore({
                bio: userProfile.bio || prev.bio,
                interests: userProfile.interests || prev.interests,
                photos: serverPhotos.length > 0 ? normalizeGalleryPhotos(serverPhotos.slice(1)) : normalizeGalleryPhotos(Array.isArray(storedUserSnapshot.profile_photos) ? storedUserSnapshot.profile_photos.slice(1) : prev.photos),
                avatarImage: getAvatarSrc(
                  userProfile.avatar_image ||
                  userProfile.avatar_url ||
                  userProfile.profile_photo ||
                  storedUserSnapshot.avatar_image ||
                  storedUserSnapshot.avatar_url ||
                  storedUserSnapshot.avatarImage ||
                  (Array.isArray(storedUserSnapshot.profile_photos) ? storedUserSnapshot.profile_photos[0] : '') ||
                  serverPhotos[0] ||
                  prev.avatarImage
                ),
                introVideo: userProfile.intro_video_url || currentUser?.intro_video_url || storedUserSnapshot.intro_video_url || prev.introVideo,
                dob: userProfile.date_of_birth || prev.dob,
                occupation: userProfile.occupation || prev.occupation,
              }),
            }));
          setServerReliabilityScore(nextServerReliabilityScore);
        }
        } catch (error) {
          console.error('Failed to fetch profile:', error);
        } finally {
          setLoading(false);
        }
      };

      if (isOwnProfile && currentUser?.id) {
        fetchProfile();
      }
    }, [currentUser?.id, isOwnProfile, profileRefreshTick]);

    useEffect(() => {
      if (selectedUser) {
        const rawAvatar = selectedUser.avatarImage || selectedUser.photo || selectedUser.avatar_image || selectedUser.avatar_url;
        const selectedAvatar = getAvatarSrc(
          rawAvatar && (rawAvatar.startsWith('http') || rawAvatar.startsWith('data:') || rawAvatar.startsWith('/uploads'))
            ? rawAvatar
            : undefined
        );
          setProfile(prev => ({
            ...prev,
            name: selectedUser.name || prev.name,
            age: selectedUser.age ?? null,
            email: resolveEmailAddress(selectedUser) || prev.email || '',
            bio: selectedUser.bio || `Hey! I'm ${selectedUser.name}. Let's connect!`,
            interests: selectedUser.interests || prev.interests,
            location: selectedUser.location || 'Lagos, Nigeria',
            rating: pickProfileRating(selectedUser) ?? prev.rating,
            reviewCount: pickProfileReviewCount(selectedUser) ?? prev.reviewCount,
            avatarImage: selectedAvatar,
            genderIdentity: selectedUser.gender || prev.genderIdentity,
            reliabilityScore: selectedUser.reliabilityScore || calculateReliabilityScore({
            bio: selectedUser.bio || prev.bio,
            interests: selectedUser.interests || prev.interests,
            photos: Array.isArray(selectedUser.profile_photos)
              ? normalizeGalleryPhotos(selectedUser.profile_photos)
              : [],
            avatarImage: selectedAvatar,
            introVideo: selectedUser.intro_video_url || '',
            dob: prev.dob,
            occupation: prev.occupation,
            }),
          verificationStatus: getProfileVerificationStatus(selectedUser) || (selectedUser.isVerified ? 'verified' : 'unverified'),
          isVerified: getProfileVerificationStatus(selectedUser) === 'verified' || Boolean(selectedUser.isVerified),
        }));
        setServerReliabilityScore(pickServerReliabilityScore(selectedUser));
        setLoading(false);
        setIsEditing(false);
      }
    }, [selectedUser]);

    useEffect(() => {
      if (isOwnProfile || !selectedUser?.id) {
        return;
      }

      let cancelled = false;

      const fetchPublicProfile = async () => {
        try {
          setLoading(true);
          const publicProfile = await API.getUserProfile(selectedUser.id);
          if (cancelled) {
            return;
          }

          const publicPhotos = Array.isArray(publicProfile.profile_photos) ? publicProfile.profile_photos : [];

          setProfile((prev) => ({
            ...prev,
            name: publicProfile.display_name || publicProfile.username || publicProfile.name || selectedUser.name || prev.name,
            age: publicProfile.date_of_birth ? getAgeFromDob(publicProfile.date_of_birth) : selectedUser.age ?? null,
            dob: publicProfile.date_of_birth || prev.dob,
            email: resolveEmailAddress(publicProfile, selectedUser) || prev.email || '',
            bio: publicProfile.bio || selectedUser.bio || prev.bio,
            interests: publicProfile.interests || selectedUser.interests || prev.interests,
            genderIdentity: publicProfile.gender || selectedUser.gender || prev.genderIdentity,
            rating: pickProfileRating(publicProfile) ?? pickProfileRating(selectedUser) ?? prev.rating,
            reviewCount: pickProfileReviewCount(publicProfile) ?? pickProfileReviewCount(selectedUser) ?? prev.reviewCount,
            avatarImage: getAvatarSrc(
              publicProfile.avatar_image ||
              publicProfile.avatar_url ||
              publicProfile.profile_photo ||
              selectedUser.avatar_image ||
              selectedUser.avatarImage ||
              selectedUser.avatar_url ||
              (publicPhotos.length > 0 ? publicPhotos[0] : '')
            ),
            photos: normalizeGalleryPhotos(publicPhotos.slice(1)),
            introVideo: publicProfile.intro_video_url || selectedUser.intro_video_url || '',
            location: publicProfile.location || publicProfile.city || selectedUser.location || selectedUser.city || prev.location,
            verificationStatus: getProfileVerificationStatus(publicProfile) || getProfileVerificationStatus(selectedUser),
            isVerified: getProfileVerificationStatus(publicProfile) === 'verified' || getProfileVerificationStatus(selectedUser) === 'verified' || Boolean(selectedUser.isVerified),
            reliabilityScore: calculateReliabilityScore({
              bio: publicProfile.bio || selectedUser.bio || prev.bio,
              interests: publicProfile.interests || selectedUser.interests || prev.interests,
              photos: normalizeGalleryPhotos(publicPhotos.slice(1)),
              avatarImage: getAvatarSrc(
                publicProfile.avatar_image ||
                publicProfile.avatar_url ||
                publicProfile.profile_photo ||
                selectedUser.avatar_image ||
                selectedUser.avatarImage ||
                selectedUser.avatar_url ||
                (publicPhotos.length > 0 ? publicPhotos[0] : '')
              ),
              introVideo: publicProfile.intro_video_url || selectedUser.intro_video_url || '',
              dob: publicProfile.date_of_birth || prev.dob,
              occupation: publicProfile.occupation || selectedUser.occupation || prev.occupation,
            }),
          }));

          setServerReliabilityScore(pickServerReliabilityScore(publicProfile) || pickServerReliabilityScore(selectedUser));
        } catch (error) {
          console.error('Failed to fetch public profile:', error);
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      };

      void fetchPublicProfile();

      return () => {
        cancelled = true;
      };
    }, [isOwnProfile, selectedUser?.id]);

    useEffect(() => {
      const fetchHostedEventsCount = async () => {
        if (!isOwnProfile || !currentUser?.id) {
          setHostedEventsCount(selectedUser?.eventsHosted ?? 0);
          return;
        }

        try {
          const response = await API.getHostEvents(currentUser.id);
          setHostedEventsCount(Array.isArray(response.events) ? response.events.length : 0);
        } catch (error) {
          console.error('Failed to load hosted events count:', error);
          setHostedEventsCount(0);
        }
      };

      fetchHostedEventsCount();
    }, [currentUser?.id, isOwnProfile, selectedUser?.eventsHosted]);

    useEffect(() => {
      const loadTrustSignals = async () => {
        if (!isOwnProfile || !currentUser?.id) {
          return;
        }

        setIdentityStatusLoading(true);
        try {
          const [emailStatus, phoneStatus, fraudStatus] = await Promise.all([
            API.checkVerificationStatus(currentUser.id, 'email').catch(() => null),
            API.checkVerificationStatus(currentUser.id, 'phone').catch(() => null),
            API.getUserFraudStatus(currentUser.id).catch(() => null),
          ]);

          setVerificationState({
            email: {
              verified:
                Boolean(emailStatus?.is_verified) ||
                Boolean(currentUser?.email_verified) ||
                currentUser?.verification_status === 'verified' ||
                Boolean(storedUserSnapshot?.email_verified) ||
                storedUserSnapshot?.verification_status === 'verified',
              verifiedAt: emailStatus?.verified_at || null,
              code: null,
              loading: false,
            },
            phone: {
              verified:
                Boolean(phoneStatus?.is_verified) ||
                Boolean(currentUser?.phone_verified) ||
                currentUser?.verification_status === 'verified',
              verifiedAt: phoneStatus?.verified_at || null,
              code: null,
              loading: false,
            },
          });

          if (fraudStatus?.fraud_status) {
            const status = fraudStatus.fraud_status;
            setIdentityScore(typeof status.identity_score === 'number' ? clampScore(status.identity_score) : null);
            setIdentityRiskLevel(String(status.risk_level || ''));
            setIdentityVerified(
              status.verification_status === 'verified' ||
              (typeof status.identity_score === 'number' && status.identity_score >= 75)
            );
          }
        } catch (error) {
          console.error('Failed to load trust signals:', error);
        } finally {
          setIdentityStatusLoading(false);
        }
      };

      void loadTrustSignals();
    }, [currentUser?.id, isOwnProfile]);

    const stats = {
      outings: 24,
      hosted: hostedEventsCount ?? 0,
    };
    const displayRating = formatProfileRating(profile.rating ?? 0);
    const displayReviewCount = profile.reviewCount ?? 0;
    const phoneVerified = Boolean(verificationState?.phone?.verified);
    const emailAddress = resolveEmailAddress(profile, currentUser, storedUserSnapshot);
    const emailVerified = Boolean(verificationState.email?.verified || currentUser?.email_verified || storedUserSnapshot?.email_verified);
    const idVerified = identityVerified;
    const computedReliabilityScore = calculateReliabilityScore(profile);
    const displayReliabilityScore = serverReliabilityScore ?? computedReliabilityScore;
    const profileCompletion = getProfileCompletion(profile);
    const displayAge = getAgeFromDob(profile.dob);

    useEffect(() => {
      setProfileCompletionProgress(profileCompletion.completion);
    }, [profileCompletion.completion]);

    const handleAddInterest = () => {
      const nextInterest = newInterest.trim();
      if (nextInterest && !profile.interests.some((interest) => interest.toLowerCase() === nextInterest.toLowerCase())) {
        setProfile({
          ...profile,
          interests: [...profile.interests, nextInterest].slice(0, 12)
        });
        setNewInterest('');
        setShowMessage('Interest added!');
        setTimeout(() => setShowMessage(''), 2000);
      }
    };

    const handleRemoveInterest = (interest: string) => {
      setProfile({
        ...profile,
        interests: profile.interests.filter(i => i !== interest)
      });
    };

    const resetPhotoEditor = () => {
      setPhotoEditorSource('');
      setPhotoEditorRotation(0);
      setPhotoEditorZoom(1);
      setPhotoEditorAspect('square');
      setPhotoEditorBusy(false);
      setPhotoUploadTarget(null);
    };

    const resetPendingVideo = () => {
      if (pendingVideoUrl) {
        URL.revokeObjectURL(pendingVideoUrl);
      }
      setPendingVideoFile(null);
      setPendingVideoUrl('');
      setPendingVideoDuration(0);
      setPendingVideoStart(0);
      setPendingVideoError('');
      setPendingVideoProcessing(false);
      setShowVideoTrimModal(false);
    };

    const blobToDataUrl = (blob: Blob) => {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    };

    const formatTime = (seconds: number) => {
      const rounded = Math.max(0, Math.min(seconds, seconds));
      const minutes = Math.floor(rounded / 60);
      const secs = Math.floor(rounded % 60);
      return `${minutes}:${secs.toString().padStart(2, '0')}`;
    };

    const trimVideoFile = async (file: File, startTime: number) => {
      const tempVideoUrl = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.src = tempVideoUrl;
      video.muted = true;
      video.playsInline = true;

      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Failed to load video for trimming.'));
      });

      const duration = video.duration || 0;
      const clipStart = Math.min(Math.max(0, startTime), Math.max(0, duration - 5));
      const clipEnd = Math.min(duration, clipStart + 5);
      video.currentTime = clipStart;

      await new Promise<void>((resolve, reject) => {
        video.onseeked = () => resolve();
        video.onerror = () => reject(new Error('Failed to seek video for trimming.'));
      });

      const stream = (video as any).captureStream?.();
      if (!stream) {
        URL.revokeObjectURL(tempVideoUrl);
        throw new Error('Your browser does not support video trimming via captureStream.');
      }

      const recordedChunks: BlobPart[] = [];
      const mimeType = 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      const stopPromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(recordedChunks, { type: mimeType }));
      });

      recorder.start();
      await video.play().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, (clipEnd - clipStart) * 1000));
      recorder.stop();
      video.pause();
      URL.revokeObjectURL(tempVideoUrl);

      return stopPromise;
    };

    const openPhotoEditorWithFile = (dataUrl: string, target: 'avatar' | { type: 'gallery'; index: number }) => {
      setPhotoEditorSource(dataUrl);
      setPhotoEditorRotation(0);
      setPhotoEditorZoom(1);
      setPhotoEditorAspect(target === 'avatar' ? 'square' : 'portrait');
      setPhotoEditorBusy(false);
      setPhotoEditorOpen(true);
    };

    const beginPhotoUpload = (target: 'avatar' | { type: 'gallery'; index: number }) => {
      if (typeof target === 'object' && target.type === 'gallery' && target.index >= 3) {
        beginVideoUpload();
        return;
      }

      setMediaUploadError('');
      setPhotoUploadTarget(target);
      fileInputRef.current?.click();
    };

    const beginVideoUpload = () => {
      setMediaUploadError('');
      videoInputRef.current?.click();
    };

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) {
        if (!ALLOWED_PROFILE_IMAGE_TYPES.includes(file.type.toLowerCase())) {
          setProfileValidationError('Please upload a JPG, PNG, or WebP image.');
          return;
        }

        if (file.size > MAX_PROFILE_IMAGE_BYTES) {
          setProfileValidationError('Images must be 8MB or smaller.');
          return;
        }

        const reader = new FileReader();
        reader.onload = async (event) => {
          const source = String(event.target?.result || '');
          if (!source) {
            setProfileValidationError('Could not read that photo. Please try again.');
            return;
          }
          openPhotoEditorWithFile(source, photoUploadTarget ?? 'avatar');
          setProfileValidationError('');
          setShowMessage('Photo added!');
          setTimeout(() => setShowMessage(''), 2000);
        };
        reader.readAsDataURL(file);
      }
    };

    const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) {
        return;
      }

      if (!ALLOWED_PROFILE_VIDEO_TYPES.includes(file.type.toLowerCase())) {
        setProfileValidationError('Please upload an MP4, WebM, or MOV video.');
        return;
      }

      if (file.size > MAX_PROFILE_VIDEO_BYTES) {
        setProfileValidationError('Videos must be 3 MB or smaller for reliable uploads.');
        return;
      }

      const url = URL.createObjectURL(file);
      setPendingVideoFile(file);
      setPendingVideoUrl(url);
      setPendingVideoError('');
      setPendingVideoProcessing(false);
      setShowVideoTrimModal(true);
    };

    const confirmVideoSelection = async () => {
      if (!pendingVideoFile) {
        setPendingVideoError('No video selected.');
        return;
      }

      setPendingVideoProcessing(true);
      setMediaUploadError('');
      try {
        const uploadFile = pendingVideoDuration > 5 ? await trimVideoFile(pendingVideoFile, pendingVideoStart) : pendingVideoFile;
        if (uploadFile.size > MAX_PROFILE_VIDEO_BYTES) {
          throw new Error('The trimmed video is larger than 3 MB. Choose a smaller video and try again.');
        }
        const dataUrl = await blobToDataUrl(uploadFile instanceof File ? uploadFile : uploadFile);
        const uploaded = await API.uploadMedia(dataUrl, {
          fileName: `profile-video-${Date.now()}.${uploadFile instanceof File ? (pendingVideoFile.type.includes('webm') ? 'webm' : pendingVideoFile.type.includes('quicktime') ? 'mov' : 'mp4') : 'webm'}`,
          mimeType: uploadFile instanceof File ? pendingVideoFile.type : 'video/webm',
          folder: 'profiles',
        });
        const storedUrl = uploaded.url;

        const nextPhotos = normalizeGalleryPhotos(profile.photos);
        setProfile((current) => ({
          ...current,
          photos: nextPhotos,
          introVideo: storedUrl,
          reliabilityScore: calculateReliabilityScore({
            ...current,
            photos: nextPhotos,
            introVideo: storedUrl,
          }),
        }));
        setProfileValidationError('');

        const persistedMedia = getProfilePhotoPayload(profile.avatarImage, nextPhotos);
        try {
          const storedUserRaw = sessionStorage.getItem('junto-current-user');
          const storedUser = storedUserRaw ? JSON.parse(storedUserRaw) : {};
          const nextStoredUser = {
            ...storedUser,
            profile_photos: persistedMedia,
            intro_video_url: storedUrl,
          };
          sessionStorage.setItem('junto-current-user', JSON.stringify(nextStoredUser));
          setCurrentUser?.(nextStoredUser);
        } catch (storageError) {
          console.error('Failed to persist intro video locally:', storageError);
        }

        const resolvedUserId = currentUser?.id || API.getUserId();
        let persistedToServer = false;
        if (resolvedUserId) {
          try {
            await API.updateUserProfile(resolvedUserId, {
              profile_photos: persistedMedia,
              intro_video_url: storedUrl,
            });
            persistedToServer = true;
          } catch (error) {
            console.error('[handleVideoUpload] Failed to persist intro video on the backend:', error);
            setMediaUploadError('Could not save this video to your profile. The server may be unavailable; try again later.');
          }
        } else {
          setMediaUploadError('Sign in again before saving profile media.');
        }

        if (persistedToServer) {
          setShowMessage('Intro video updated!');
          setTimeout(() => setShowMessage(''), 2000);
        }

        resetPendingVideo();
      } catch (error) {
        console.error('[confirmVideoSelection] error:', error);
        setPendingVideoError((error as Error).message || 'Failed to process this video.');
      } finally {
        setPendingVideoProcessing(false);
      }
    };

    const cancelVideoSelection = () => {
      resetPendingVideo();
    };

    const handlePendingVideoMetadata = (duration: number) => {
      setPendingVideoDuration(duration || 0);
      setPendingVideoStart(0);
    };

    const handleApplyPhotoEdit = async () => {
      if (!photoEditorSource) {
        setProfileValidationError('Select a photo first.');
        return;
      }

      setPhotoEditorBusy(true);
      setMediaUploadError('');
      try {
        const edited = await editPhotoDataUrl(photoEditorSource, {
          aspectRatio: getAspectRatioValue(photoEditorAspect),
          rotation: photoEditorRotation,
          zoom: photoEditorZoom,
        });
        const compressed = await compressImageDataUrl(edited, { maxDimension: 1280, quality: 0.84, maxBytes: 900000 });
        let storedUrl = compressed;
        try {
          const uploaded = await API.uploadMedia(compressed, {
            fileName: `profile-photo-${Date.now()}.jpg`,
            mimeType: 'image/jpeg',
            folder: 'profiles',
          });
          storedUrl = uploaded.url;
        } catch (uploadError) {
          console.warn('Falling back to local image data for profile photo:', uploadError);
        }
        const nextGallery = [...profile.photos];
        if (photoUploadTarget && typeof photoUploadTarget === 'object' && photoUploadTarget.type === 'gallery') {
          if (photoUploadTarget.index >= 3) {
            setProfileValidationError('The 4th media slot is reserved for your intro video.');
            return;
          }
          while (nextGallery.length <= photoUploadTarget.index) {
            nextGallery.push('');
          }
          nextGallery[photoUploadTarget.index] = storedUrl;
        }
        const nextProfile = {
          ...profile,
          avatarImage: photoUploadTarget === 'avatar' ? storedUrl : profile.avatarImage,
          photos: photoUploadTarget === 'avatar' ? profile.photos : nextGallery,
        };

        const persistedMedia = getProfilePhotoPayload(nextProfile.avatarImage, nextProfile.photos);
        setProfile({
          ...nextProfile,
          reliabilityScore: calculateReliabilityScore(nextProfile),
        });

        let storedUser: any = {};
        try {
          const storedUserRaw = sessionStorage.getItem('junto-current-user');
          storedUser = storedUserRaw ? JSON.parse(storedUserRaw) : {};
        } catch (storageError) {
          console.error('Failed to read stored user snapshot:', storageError);
        }

        const resolvedUserId =
          currentUser?.id ||
          storedUser?.id ||
          (typeof API.getUserId === 'function' ? API.getUserId() : undefined);

        try {
            sessionStorage.setItem(
            'junto-current-user',
            JSON.stringify({
              ...storedUser,
              id: storedUser.id || currentUser?.id,
              email: storedUser.email || currentUser?.email || profile.email || null,
              name: storedUser.name || currentUser?.name || currentUser?.username || profile.name,
              username: storedUser.username || currentUser?.username || currentUser?.name || profile.name,
              profile_id: storedUser.profile_id || currentUser?.profile_id || profile.profileId,
              profile_photos: persistedMedia,
              avatar_image: persistedMedia[0] || storedUser.avatar_image || null,
              avatar_url: persistedMedia[0] || storedUser.avatar_url || null,
              date_of_birth: storedUser.date_of_birth || currentUser?.date_of_birth || profile.dob || null,
            })
          );
          setCurrentUser?.({
            ...storedUser,
            id: storedUser.id || currentUser?.id,
            email: storedUser.email || currentUser?.email || profile.email || null,
            name: storedUser.name || currentUser?.name || currentUser?.username || profile.name,
            username: storedUser.username || currentUser?.username || currentUser?.name || profile.name,
            profile_id: storedUser.profile_id || currentUser?.profile_id || profile.profileId,
            profile_photos: persistedMedia,
            avatar_image: persistedMedia[0] || storedUser.avatar_image || null,
            avatar_url: persistedMedia[0] || storedUser.avatar_url || null,
            date_of_birth: storedUser.date_of_birth || currentUser?.date_of_birth || profile.dob || null,
          });
        } catch (storageError) {
          console.error('Failed to persist photo edit locally:', storageError);
        }

        let persistedToServer = false;
        if (resolvedUserId) {
          try {
            await API.updateUserProfile(resolvedUserId, {
              avatar_image: photoUploadTarget === 'avatar' ? (persistedMedia[0] || null) : undefined,
              profile_photos: persistedMedia,
            });
            persistedToServer = true;
          } catch (error) {
            console.error('[handleApplyPhotoEdit] Failed to persist photo edit on the backend:', error);
            setMediaUploadError('Could not save this photo to your profile. The server may be unavailable; try again later.');
          }
        } else {
          setMediaUploadError('Sign in again before saving profile media.');
        }

        setPhotoEditorOpen(false);
        resetPhotoEditor();
        if (persistedToServer) {
          setShowMessage('Photo updated!');
          setTimeout(() => setShowMessage(''), 2000);
        }
      } catch (error) {
        console.error('Failed to edit photo:', error);
        setProfileValidationError('Could not process that photo. Please try another image.');
      } finally {
        setPhotoEditorBusy(false);
      }
    };

    const getVerificationDestination = (channel: VerificationChannel) => {
      if (channel === 'email') {
        return String(
          currentUser?.email ||
          storedUserSnapshot.email ||
          storedUserSnapshot.contact_email ||
          ''
        ).trim();
      }

      return String(
        currentUser?.phone ||
        currentUser?.phone_number ||
        storedUserSnapshot.phone ||
        storedUserSnapshot.phone_number ||
        ''
      ).trim();
    };

    const openVerificationModal = async (channel: VerificationChannel) => {
      const resolvedUserId = currentUser?.id || API.getUserId();
      if (!resolvedUserId) {
        setVerificationError('Please sign in again before starting verification.');
        return;
      }

      const destination = getVerificationDestination(channel);
      if (!destination) {
        setVerificationError(`Add a ${channel === 'email' ? 'email address' : 'phone number'} to your account first.`);
        return;
      }

      setVerificationModal({ channel, destination });
      setVerificationCode('');
      setVerificationNotice('');
      setVerificationError('');
      setVerificationLoading(true);

      try {
        await API.sendVerificationCode({
          userId: resolvedUserId,
          verificationType: channel,
          ...(channel === 'email' ? { email: destination } : { phoneNumber: destination }),
        });
        setVerificationNotice(`We sent a 6-digit code to ${destination}.`);
      } catch (error: any) {
        setVerificationError(error?.message || `Could not send the ${channel} code.`);
      } finally {
        setVerificationLoading(false);
      }
    };

    const verifyVerificationCode = async () => {
      const resolvedUserId = currentUser?.id || API.getUserId();
      if (!resolvedUserId || !verificationModal) {
        setVerificationError('Verification is not ready right now.');
        return;
      }

      const code = verificationCode.trim();
      if (code.length !== 6) {
        setVerificationError('Enter the 6-digit verification code.');
        return;
      }

      setVerificationLoading(true);
      setVerificationError('');
      setVerificationNotice('');

      try {
        const response = await API.verifyVerificationCode({
          userId: resolvedUserId,
          verificationType: verificationModal.channel,
          code,
        });

        const updatedUser = {
          ...currentUser,
          email_verified: verificationModal.channel === 'email' ? true : currentUser?.email_verified,
          phone_verified: verificationModal.channel === 'phone' ? true : currentUser?.phone_verified,
          verification_status: 'verified',
        };

        setVerificationState((current) => ({
          ...current,
          [verificationModal.channel]: {
            verified: true,
            verifiedAt: response.verified_at || new Date().toISOString(),
            code: null,
            loading: false,
          },
        }));

        setCurrentUser?.(updatedUser);
        try {
          sessionStorage.setItem('junto-current-user', JSON.stringify(updatedUser));
        } catch (storageError) {
          console.warn('Unable to persist verified user state:', storageError);
        }

        setVerificationNotice(`${verificationModal.channel === 'email' ? 'Email' : 'Phone'} verified successfully.`);
        setVerificationModal(null);
        setVerificationCode('');
        setShowMessage('Verification complete.');
      } catch (error: any) {
        setVerificationError(error?.message || 'Verification failed.');
      } finally {
        setVerificationLoading(false);
      }
    };

    const resendVerificationCode = async () => {
      const resolvedUserId = currentUser?.id || API.getUserId();
      if (!resolvedUserId || !verificationModal) {
        setVerificationError('Verification is not ready right now.');
        return;
      }

      setVerificationResendLoading(true);
      setVerificationError('');
      setVerificationNotice('');

      try {
        await API.resendVerificationCode({
          userId: resolvedUserId,
          verificationType: verificationModal.channel,
        });
        setVerificationNotice('A new verification code has been sent.');
      } catch (error: any) {
        setVerificationError(error?.message || 'Could not resend the verification code.');
      } finally {
        setVerificationResendLoading(false);
      }
    };

    const handleSaveProfile = async () => {
      try {
        setProfileValidationError('');
        const normalizedProfile = {
          ...profile,
          name: normalizeProfileText(profile.name, 60),
          bio: normalizeProfileText(profile.bio, MAX_BIO_LENGTH),
          location: normalizeProfileText(profile.location, MAX_LOCATION_LENGTH),
          occupation: normalizeProfileText(profile.occupation, MAX_OCCUPATION_LENGTH),
          genderIdentity: normalizeProfileText(profile.genderIdentity, MAX_GENDER_LENGTH),
        };

        const validation = validateProfileDraft(normalizedProfile);
        const hasWarnings = Object.keys(validation.errors).length > 0;
        setFieldErrors({});
        if (hasWarnings) {
          setProfileValidationError('Some profile details could be improved, but your changes were saved.');
        }

        setIsSavingProfile(true);

        const nextReliabilityScore = calculateReliabilityScore(normalizedProfile);
        setProfile((current) => ({ ...current, reliabilityScore: nextReliabilityScore }));

        if (currentUser?.id) {
          const mediaToStore = getProfilePhotoPayload(normalizedProfile.avatarImage, normalizedProfile.photos);
          const storedMediaUrls: string[] = [];

          for (let index = 0; index < mediaToStore.length; index += 1) {
            const media = mediaToStore[index];
            if (!media) continue;

            if (!isDataUrl(media)) {
              storedMediaUrls.push(media);
              continue;
            }

            try {
              const uploaded = await API.uploadMedia(media, {
                fileName: index === 0 ? `avatar-${Date.now()}.jpg` : `gallery-${index}-${Date.now()}.jpg`,
                mimeType: 'image/jpeg',
                folder: 'profiles',
              });
              storedMediaUrls.push(uploaded.url);
            } catch (uploadError) {
              throw new Error(uploadError instanceof Error ? uploadError.message : 'Failed to upload profile media.');
            }
          }

          const updatedProfile = await API.updateUserProfile(currentUser.id, {
            display_name: normalizedProfile.name,
            bio: normalizedProfile.bio,
            city: normalizedProfile.location,
            gender: normalizedProfile.genderIdentity,
            occupation: normalizedProfile.occupation,
            interests: normalizedProfile.interests,
            avatar_image: storedMediaUrls[0] || undefined,
            profile_photos: storedMediaUrls,
            intro_video_url: normalizedProfile.introVideo || undefined,
            date_of_birth: normalizedProfile.dob || undefined,
          });

          setProfile((current) => ({
            ...current,
            name: updatedProfile.display_name || updatedProfile.full_name || updatedProfile.name || normalizedProfile.name || current.name,
            bio: updatedProfile.bio || current.bio,
            interests: updatedProfile.interests || current.interests,
            avatarImage: getAvatarSrc(updatedProfile.avatar_image || storedMediaUrls[0] || updatedProfile.profile_photos?.[0] || current.avatarImage),
            photos: Array.isArray(updatedProfile.profile_photos)
              ? normalizeGalleryPhotos(updatedProfile.profile_photos.slice(1))
              : storedMediaUrls.slice(1).length > 0
                ? normalizeGalleryPhotos(storedMediaUrls.slice(1))
                : current.photos,
            location: updatedProfile.location || updatedProfile.city || current.location,
            introVideo: updatedProfile.intro_video_url || current.introVideo,
            dob: updatedProfile.date_of_birth || current.dob,
            age: updatedProfile.date_of_birth ? getAgeFromDob(updatedProfile.date_of_birth) : null,
            genderIdentity: updatedProfile.gender || current.genderIdentity,
            occupation: updatedProfile.occupation || current.occupation,
            reliabilityScore: calculateReliabilityScore({
              bio: updatedProfile.bio || current.bio,
              interests: updatedProfile.interests || current.interests,
              photos: Array.isArray(updatedProfile.profile_photos)
                ? normalizeGalleryPhotos(updatedProfile.profile_photos.slice(1))
                : storedMediaUrls.slice(1).length > 0
                  ? normalizeGalleryPhotos(storedMediaUrls.slice(1))
                  : current.photos,
              avatarImage: getAvatarSrc(updatedProfile.avatar_image || storedMediaUrls[0] || updatedProfile.profile_photos?.[0] || current.avatarImage),
              introVideo: updatedProfile.intro_video_url || current.introVideo,
              dob: updatedProfile.date_of_birth || current.dob,
              occupation: updatedProfile.occupation || current.occupation,
            }),
          }));

        try {
          const storedUserRaw = sessionStorage.getItem('junto-current-user');
          const storedUser = storedUserRaw ? JSON.parse(storedUserRaw) : {};
          const nextStoredUser = {
            ...storedUser,
            name: normalizedProfile.name,
            username: storedUser.username || normalizedProfile.name,
            profile_id: currentUser.profile_id || storedUser.profile_id,
            profile_photos: storedMediaUrls,
            avatar_image: updatedProfile.avatar_image || storedMediaUrls[0] || storedUser.avatar_image || null,
            avatar_url: updatedProfile.avatar_url || updatedProfile.avatar_image || storedMediaUrls[0] || storedUser.avatar_url || null,
            intro_video_url: updatedProfile.intro_video_url || normalizedProfile.introVideo || storedUser.intro_video_url || null,
            date_of_birth: updatedProfile.date_of_birth || normalizedProfile.dob || storedUser.date_of_birth || null,
            gender: normalizedProfile.genderIdentity || storedUser.gender || null,
            occupation: normalizedProfile.occupation || storedUser.occupation || null,
            email: storedUser.email || currentUser.email || profile.email || null,
            phone: storedUser.phone || currentUser.phone || null,
          };
            sessionStorage.setItem('junto-current-user', JSON.stringify(nextStoredUser));
            setCurrentUser?.(nextStoredUser);
        } catch (storageError) {
            console.error('Failed to update stored user snapshot:', storageError);
          }
        }

        setShowMessage('Profile saved successfully!');
        setIsEditing(false);
        setProfileValidationError('');
        setFieldErrors({});
        setTimeout(() => setShowMessage(''), 2000);
      } catch (error) {
        console.error('Failed to save profile:', error);
        setProfileValidationError(error instanceof Error ? error.message : 'Failed to save profile. Please try again.');
        setTimeout(() => setShowMessage(''), 2500);
      } finally {
        setIsSavingProfile(false);
      }
    };

    const handleDeleteAccount = async () => {
      try {
        setIsDeleting(true);
        const userId = currentUser?.id || API.getUserId();
        
        if (!userId) {
          setShowMessage('Error: User ID not found');
          return;
        }

        await API.deleteUserAccount(userId);
        setShowMessage('Account deleted successfully');
        setTimeout(() => {
          handleLogout?.();
          onNavigate?.('landing');
        }, 1500);
      } catch (error) {
        console.error('Failed to delete account:', error);
        setShowMessage('Failed to delete account. Please try again.');
      } finally {
        setIsDeleting(false);
        setShowDeleteConfirm(false);
      }
    };

    // ── Report submit handler ──────────────────────────────────────────────
    const handleSubmitReport = async () => {
      if (!reportCategory) return;
      setReportSubmitting(true);
      try {
        // Call backend report API if available
        if (currentUser?.id && selectedUser?.id) {
          await API.reportUser?.(currentUser.id, selectedUser.id, reportCategory).catch(() => {});
        }
        await new Promise((r) => setTimeout(r, 800)); // UX delay
        setReportSubmitted(true);
      } finally {
        setReportSubmitting(false);
      }
    };

    // ── Rate submit handler ────────────────────────────────────────────────
    const handleSubmitRate = async () => {
      if (!rateValue) return;
      setRateSubmitting(true);
      try {
        if (currentUser?.id && selectedUser?.id) {
          await API.rateUser?.(currentUser.id, selectedUser.id, rateValue, rateReview).catch(() => {});
        }
        await new Promise((r) => setTimeout(r, 800));
        // Boost displayed reliability score by small amount for 4–5 stars
        if (rateValue >= 4) {
          setServerReliabilityScore((prev) =>
            prev !== null ? clampScore(prev + (rateValue === 5 ? 3 : 1)) : null
          );
        }
        setRateSubmitted(true);
      } finally {
        setRateSubmitting(false);
      }
    };
    // ────────────────────────────────────────────────────────────────────────

    const handleShareProfile = async () => {
      const profileUserId = currentUser?.id || selectedUser?.id;
      if (!profileUserId) {
        setShowMessage('Profile link is unavailable right now.');
        return;
      }

      const profileUrl = `${window.location.origin}/public-profile/${encodeURIComponent(profileUserId)}`;
      try {
        if (navigator.share) {
          await navigator.share({ title: `${profile.name}'s profile`, url: profileUrl });
        } else {
          await navigator.clipboard.writeText(profileUrl);
          setShowMessage('Profile link copied.');
        }
      } catch (error) {
        if ((error as Error)?.name !== 'AbortError') {
          setShowMessage('Could not share your profile link.');
        }
      }
    };

    const pageBg = isLightMode ? 'bg-[#FAF8F5] text-[#1E1915]' : 'bg-[#080C10] text-[#F4F6F8]';
    const inputStyle = isLightMode
      ? 'border-amber-900/10 bg-amber-50/50 text-amber-950 focus:border-amber-500 focus:bg-white'
      : 'border-[#2A3542] bg-[#101820] text-white focus:border-yellow-500 focus:bg-[#151C25]';
    const verificationStatus = getProfileVerificationStatus(profile);
    const verificationBadgeClass =
      verificationStatus === 'verified'
        ? 'border-green-500/20 bg-green-500/10 text-green-400'
        : verificationStatus === 'pending'
          ? 'border-yellow-500/20 bg-yellow-500/10 text-yellow-300'
          : 'border-yellow-500/20 bg-yellow-500/10 text-yellow-300';
    const verificationLabel =
      verificationStatus === 'verified'
        ? 'Verified'
        : verificationStatus === 'pending'
          ? 'Pending'
          : 'Unverified';

    // ═══════════════════════════════════════════════════════════════════════
    // PUBLIC PROFILE VIEW
    // ═══════════════════════════════════════════════════════════════════════
    if (!isOwnProfile) {
      const publicMediaItems = galleryMediaItems;

      return (
        <div className={`flex min-h-screen transition-colors duration-500 font-sans antialiased ${pageBg}`}>
          <div className="relative z-50">
            <Sidebar
              activeNav="Profile"
              setActiveNav={setActiveNav}
              onNavigate={onNavigate}
              onCloseSidebar={onCloseSidebar}
              handleLogout={handleLogout}
              onClearSelectedUser={() => {}}
            />
          </div>

          <main className="relative ml-0 flex-1 overflow-x-hidden min-h-screen pb-24">

            {/* ── Header ── */}
            <header className={`border-b px-6 py-6 sm:px-10 flex flex-wrap items-center justify-between gap-6 ${isLightMode ? 'border-amber-900/5 bg-white/40' : 'border-[#202B36] bg-[#080C10]/95'} backdrop-blur-md sticky top-0 z-40`}>
              <div>
                <span className={`text-[11px] font-bold uppercase tracking-[0.25em] ${isLightMode ? 'text-amber-800/70' : 'text-yellow-500/80'}`}>
                  Public Profile
                </span>
                <h1 className={`text-xl font-bold tracking-tight mt-0.5 ${isLightMode ? 'text-amber-950' : 'text-white'}`}>
                  {profile.name}
                </h1>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2.5">
                {/* Rate button */}
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => { setRateSubmitted(false); setRateValue(0); setRateReview(''); setShowRateModal(true); }}
                  className={`h-10 flex items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-all ${
                    isLightMode
                      ? 'border-amber-900/10 bg-white text-amber-950 hover:bg-amber-50'
                      : 'border-white/[0.08] bg-white/[0.03] text-gray-200 hover:bg-white/[0.06]'
                  }`}
                >
                  <Star size={14} className="text-yellow-400" />
                  <span>Rate</span>
                </motion.button>

                {/* Report button */}
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => { setReportSubmitted(false); setReportCategory(''); setShowReportModal(true); }}
                  className={`h-10 flex items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-all ${
                    isLightMode
                      ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                      : 'border-red-500/20 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                  }`}
                >
                  <Flag size={14} />
                  <span>Report</span>
                </motion.button>

                {/* Message button */}
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onNavigate?.('messages')}
                  className="h-10 flex items-center gap-2 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 px-5 text-xs font-bold text-black shadow-lg shadow-yellow-500/10 hover:brightness-105 transition-all"
                >
                  <MessageCircle size={14} />
                  <span>Message</span>
                </motion.button>
              </div>
            </header>

            <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-10 py-8 space-y-8">
              {/* Profile card */}
                <div className={`overflow-hidden rounded-3xl border ${isLightMode ? 'border-amber-900/10 bg-white shadow-[0_30px_70px_rgba(120,53,15,0.04)]' : 'border-[#28323E] bg-[#151C25] shadow-none'}`}>
                <div className={`relative h-40 sm:h-52 w-full overflow-hidden ${isLightMode ? 'bg-gradient-to-br from-amber-100 to-amber-200/40' : 'bg-gradient-to-br from-[#1F1C18] via-[#141419] to-[#0B0B0E]'}`}>
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.12),transparent_60%)]" />
                </div>

                <div className="relative px-6 pb-6 sm:pb-8">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 -mt-16 sm:-mt-20 mb-6">
                    <div className="relative inline-block">
                      <div className={`h-28 w-28 sm:h-36 sm:w-36 overflow-hidden rounded-2xl border-[4px] shadow-2xl ${isLightMode ? 'border-[#FAF8F5] bg-white' : 'border-[#080C10] bg-[#151C25]'}`}>
                        <img
                          src={getAvatarSrc(profile.avatarImage)}
                          alt={profile.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="max-w-2xl">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className={`text-2xl sm:text-3xl font-bold tracking-tight ${isLightMode ? 'text-amber-950' : 'text-white'}`}>
                        {profile.name}
                      </h2>
                      <div
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${verificationBadgeClass}`}
                      >
                        <ShieldCheck size={12} />
                        <span>{verificationLabel}</span>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-2 text-sm font-medium opacity-70">
                      <MapPin size={14} className="text-yellow-500" />
                      <span>{getLocationFlag(profile.location)} {profile.location}</span>
                    </div>

                    <p className={`mt-4 text-sm leading-relaxed ${isLightMode ? 'text-amber-900/80' : 'text-gray-300'}`}>
                      {profile.bio || `Hey! I'm ${profile.name}. Let's connect.`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatCard value={stats.hosted} label="Events Hosted" icon={<Award size={16} />} isLightMode={isLightMode} />
                <StatCard value={`★ ${displayRating}`} label={`${displayReviewCount} reviews`} icon={<Star size={16} />} isLightMode={isLightMode} />
                <StatCard value={`${displayReliabilityScore}%`} label="Reliability" icon={<ShieldCheck size={16} />} isLightMode={isLightMode} />
                <StatCard value={profile.interests.length} label="Interests" icon={<User size={16} />} isLightMode={isLightMode} />
              </div>

              {/* About */}
              <WidgetCard title="About" subtitle="What people need to know before reaching out" icon={<User size={18} />} isLightMode={isLightMode}>
                <div className="space-y-4">
                  <p className={`text-sm leading-relaxed ${isLightMode ? 'text-amber-900/80' : 'text-gray-300'}`}>
                    {profile.bio || 'No bio added yet.'}
                  </p>
                  {profile.interests.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {profile.interests.map((interest) => (
                        <span
                          key={interest}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                            isLightMode ? 'bg-amber-50 text-amber-950 border-amber-900/10' : 'bg-white/[0.02] text-gray-300 border-white/[0.05]'
                          }`}
                        >
                          {getInterestEmoji(interest)} {interest}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </WidgetCard>

              {/* Media */}
              {publicMediaItems.length > 0 && (
                <WidgetCard title="Media" subtitle="Shared images and intro video" icon={<Camera size={18} />} isLightMode={isLightMode}>
                  <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                    {publicMediaItems.map((item, index) => (
                      <button
                        key={`${profile.profileId}-media-${index}`}
                        type="button"
                        onClick={() => openMediaViewer(publicMediaItems, index)}
                        className={`group relative aspect-square overflow-hidden rounded-2xl border text-left transition-all focus:outline-none focus:ring-2 focus:ring-yellow-400/40 ${
                          isLightMode ? 'border-amber-900/10' : 'border-white/[0.08]'
                        }`}
                      >
                        {item.type === 'video' ? (
                          <>
                            <video
                              src={resolveMediaUrl(item.src)}
                              className="h-full w-full object-cover"
                              muted
                              playsInline
                              preload="metadata"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur">
                                <Video size={22} />
                              </span>
                            </div>
                          </>
                        ) : (
                          <img
                            src={resolveMediaUrl(item.src)}
                            alt={item.label}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                </WidgetCard>
              )}
            </div>

          {renderMediaViewer()}

          </main>

          {/* ══════════════════════════════════════════════════════════════════
              REPORT MODAL
          ══════════════════════════════════════════════════════════════════ */}
          <AnimatePresence>
            {showReportModal && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => !reportSubmitting && setShowReportModal(false)}
                  className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ scale: 0.95, opacity: 0, y: 12 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.95, opacity: 0, y: 12 }}
                  className={`fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border p-8 shadow-2xl ${
                    isLightMode ? 'border-amber-900/10 bg-white' : 'border-white/[0.07] bg-[#0F0F13]'
                  }`}
                >
                  {reportSubmitted ? (
                    <div className="flex flex-col items-center gap-4 py-4 text-center">
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20">
                        <CheckCircle2 size={32} className="text-green-400" />
                      </div>
                      <h3 className="text-lg font-bold">Report received</h3>
                      <p className={`text-sm leading-relaxed ${isLightMode ? 'text-amber-900/70' : 'text-gray-400'}`}>
                        Thank you for your report. Our team will review this within 24 hours. The reported user does not know they have been reported.
                      </p>
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setShowReportModal(false)}
                        className="mt-2 rounded-full bg-gradient-to-r from-yellow-400 to-amber-500 px-8 py-3 text-sm font-bold text-black"
                      >
                        Done
                      </motion.button>
                    </div>
                  ) : (
                    <>
                      {/* Header */}
                      <div className="mb-6 flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/15">
                            <Flag size={18} className="text-red-400" />
                          </div>
                          <div>
                            <h3 className="text-base font-bold">Report {profile.name}</h3>
                            <p className={`text-xs mt-0.5 ${isLightMode ? 'text-amber-900/60' : 'text-gray-500'}`}>
                              Select the reason that best fits
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => setShowReportModal(false)}
                          className="rounded-full p-1.5 text-gray-400 transition hover:bg-white/10"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      {/* Categories */}
                      <div className="space-y-2 mb-6">
                        {REPORT_CATEGORIES.map((cat) => (
                          <button
                            key={cat}
                            onClick={() => setReportCategory(cat)}
                            className={`w-full rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-all ${
                              reportCategory === cat
                                ? 'border-red-500/40 bg-red-500/15 text-red-300'
                                : isLightMode
                                  ? 'border-amber-900/10 bg-amber-50/50 text-amber-950 hover:bg-amber-100/60'
                                  : 'border-white/[0.06] bg-white/[0.02] text-gray-300 hover:bg-white/[0.05]'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>

                      {/* Anti-fraud note */}
                      <div className={`mb-5 rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                        isLightMode ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-yellow-500/20 bg-yellow-500/[0.06] text-yellow-300/80'
                      }`}>
                        ⚠️ Never send money to anyone before an event. All payments happen at the venue only.
                      </div>

                      {/* Actions */}
                      <div className="flex gap-3">
                        <button
                          onClick={() => setShowReportModal(false)}
                          disabled={reportSubmitting}
                          className={`flex-1 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all ${
                            isLightMode
                              ? 'border-amber-900/10 bg-amber-50 text-amber-950 hover:bg-amber-100'
                              : 'border-white/[0.08] bg-white/[0.03] text-white hover:bg-white/[0.06]'
                          } disabled:opacity-50`}
                        >
                          Cancel
                        </button>
                        <motion.button
                          whileTap={{ scale: 0.97 }}
                          onClick={handleSubmitReport}
                          disabled={!reportCategory || reportSubmitting}
                          className="flex-1 rounded-2xl bg-red-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                          {reportSubmitting ? (
                            <>
                              <Loader size={14} className="animate-spin" />
                              Submitting…
                            </>
                          ) : (
                            <>
                              <Flag size={14} />
                              Submit Report
                            </>
                          )}
                        </motion.button>
                      </div>
                    </>
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* ══════════════════════════════════════════════════════════════════
              RATE MODAL
          ══════════════════════════════════════════════════════════════════ */}
          <AnimatePresence>
            {showRateModal && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => !rateSubmitting && setShowRateModal(false)}
                  className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ scale: 0.95, opacity: 0, y: 12 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.95, opacity: 0, y: 12 }}
                  className={`fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border p-8 shadow-2xl ${
                    isLightMode ? 'border-amber-900/10 bg-white' : 'border-white/[0.07] bg-[#0F0F13]'
                  }`}
                >
                  {rateSubmitted ? (
                    <div className="flex flex-col items-center gap-4 py-4 text-center">
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-yellow-500/20">
                        <Star size={32} className="text-yellow-400 fill-yellow-400" />
                      </div>
                      <h3 className="text-lg font-bold">Rating submitted!</h3>
                      <p className={`text-sm leading-relaxed ${isLightMode ? 'text-amber-900/70' : 'text-gray-400'}`}>
                        Thanks for your feedback. Your rating helps build trust in the Junto community.
                      </p>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            size={20}
                            className={s <= rateValue ? 'text-yellow-400 fill-yellow-400' : 'text-gray-600'}
                          />
                        ))}
                      </div>
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setShowRateModal(false)}
                        className="mt-2 rounded-full bg-gradient-to-r from-yellow-400 to-amber-500 px-8 py-3 text-sm font-bold text-black"
                      >
                        Done
                      </motion.button>
                    </div>
                  ) : (
                    <>
                      {/* Header */}
                      <div className="mb-6 flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-yellow-500/15">
                            <Star size={18} className="text-yellow-400" />
                          </div>
                          <div>
                            <h3 className="text-base font-bold">Rate {profile.name}</h3>
                            <p className={`text-xs mt-0.5 ${isLightMode ? 'text-amber-900/60' : 'text-gray-500'}`}>
                              How was your experience?
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => setShowRateModal(false)}
                          className="rounded-full p-1.5 text-gray-400 transition hover:bg-white/10"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      {/* Star picker */}
                      <div className="mb-2 flex items-center justify-center gap-3">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <motion.button
                            key={star}
                            whileHover={{ scale: 1.25 }}
                            whileTap={{ scale: 0.9 }}
                            onMouseEnter={() => setRateHover(star)}
                            onMouseLeave={() => setRateHover(0)}
                            onClick={() => setRateValue(star)}
                            className="transition-transform"
                          >
                            <Star
                              size={36}
                              className={`transition-colors ${
                                star <= (rateHover || rateValue)
                                  ? 'text-yellow-400 fill-yellow-400'
                                  : isLightMode ? 'text-amber-200' : 'text-gray-600'
                              }`}
                            />
                          </motion.button>
                        ))}
                      </div>

                      {/* Star label */}
                      <p className={`mb-5 text-center text-sm font-semibold transition-colors ${
                        rateValue ? 'text-yellow-400' : isLightMode ? 'text-amber-900/40' : 'text-gray-600'
                      }`}>
                        {rateValue ? STAR_LABELS[rateValue - 1] : 'Tap a star to rate'}
                      </p>

                      {/* Optional review */}
                      <div className="mb-6">
                        <label className="block text-xs font-bold uppercase tracking-wider mb-2 opacity-60">
                          Write a review (optional)
                        </label>
                        <textarea
                          value={rateReview}
                          onChange={(e) => setRateReview(e.target.value)}
                          placeholder={`Share what it was like meeting ${profile.name}…`}
                          rows={3}
                          className={`w-full rounded-2xl border px-4 py-3 text-sm outline-none resize-none transition-all ${inputStyle}`}
                        />
                      </div>

                      {/* Reliability note */}
                      {rateValue >= 4 && (
                        <div className={`mb-5 rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                          isLightMode ? 'border-green-200 bg-green-50 text-green-800' : 'border-green-500/20 bg-green-500/[0.06] text-green-300/80'
                        }`}>
                          ⭐ A {rateValue}-star rating will give {profile.name} a small Reliability Score boost.
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex gap-3">
                        <button
                          onClick={() => setShowRateModal(false)}
                          disabled={rateSubmitting}
                          className={`flex-1 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all ${
                            isLightMode
                              ? 'border-amber-900/10 bg-amber-50 text-amber-950 hover:bg-amber-100'
                              : 'border-white/[0.08] bg-white/[0.03] text-white hover:bg-white/[0.06]'
                          } disabled:opacity-50`}
                        >
                          Skip
                        </button>
                        <motion.button
                          whileTap={{ scale: 0.97 }}
                          onClick={handleSubmitRate}
                          disabled={!rateValue || rateSubmitting}
                          className="flex-1 rounded-2xl bg-gradient-to-r from-yellow-400 to-amber-500 px-4 py-3 text-sm font-bold text-black transition hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                          {rateSubmitting ? (
                            <>
                              <Loader size={14} className="animate-spin" />
                              Submitting…
                            </>
                          ) : (
                            <>
                              <Star size={14} />
                              Submit Rating
                            </>
                          )}
                        </motion.button>
                      </div>
                    </>
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      );
    }

    // ═══════════════════════════════════════════════════════════════════════
    // OWN PROFILE VIEW (unchanged from original)
    // ═══════════════════════════════════════════════════════════════════════
    return (
      <div className={`flex min-h-screen transition-colors duration-500 font-sans antialiased ${pageBg}`}>
        <div className="relative z-50">
          <Sidebar
            activeNav="Profile"
            setActiveNav={setActiveNav}
            onNavigate={onNavigate}
            onCloseSidebar={onCloseSidebar}
            handleLogout={handleLogout}
          />
        </div>

        <main className="relative ml-0 flex-1 overflow-x-hidden min-h-screen pb-24">

          <AnimatePresence>
            {showMessage && (
              <motion.div
                initial={{ opacity: 0, y: -20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20, scale: 0.95 }}
                className="fixed top-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-neutral-900 px-5 py-3 text-sm font-medium text-white shadow-2xl border border-white/10 backdrop-blur-md"
              >
                <CheckCircle2 size={16} className="text-yellow-400" />
                <span>{showMessage}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <header className={`border-b px-6 py-6 sm:px-10 flex flex-wrap items-center justify-between gap-6 ${isLightMode ? 'border-amber-900/5 bg-white/40' : 'border-[#202B36] bg-[#080C10]/95'} backdrop-blur-md sticky top-0 z-40`}>
            <div>
              <h1 className={`text-xl font-bold tracking-tight ${isLightMode ? 'text-amber-950' : 'text-white'}`}>
                Profile
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate?.('settings')}
                aria-label="Settings"
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition-all ${
                  isLightMode ? 'border-amber-900/10 bg-white text-amber-950' : 'border-[#29333F] bg-[#1C2530] text-gray-200'
                }`}
              >
                <Settings size={17} />
              </motion.button>
            </div>
          </header>

          <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-8 px-4 py-8 sm:px-8 lg:px-12">
            <div className="space-y-8 min-w-0">
              
              {/* Profile billboard */}
              <div className={`relative overflow-hidden rounded-3xl border transition-all duration-300 ${
                isLightMode 
                  ? 'border-amber-900/10 bg-white shadow-[0_30px_70px_rgba(120,53,15,0.04)]' 
                  : 'border-[#28323E] bg-[#151C25] shadow-none'
              }`}>
                <div className="relative p-6 sm:p-8">
                  <div className="grid grid-cols-1 items-start gap-6 sm:grid-cols-[9rem_minmax(0,1fr)] lg:gap-10">
                    <div className="relative inline-block group">
                      {isEditing && (
                        <button
                          type="button"
                          onClick={() => beginPhotoUpload('avatar')}
                          className={`mb-3 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wider transition-all ${
                            isLightMode
                              ? 'border-amber-900/10 bg-amber-50 text-amber-950 hover:bg-amber-100'
                              : 'border-[#29333F] bg-[#1C2530] text-white hover:bg-[#232E3A]'
                          }`}
                        >
                          <Camera size={14} />
                          Upload profile picture
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openMediaViewer([
                          { type: 'image', src: profile.avatarImage, label: `${profile.name} profile photo` },
                          ...galleryMediaItems,
                        ], 0)}
                        aria-label="View profile photo"
                        className={`h-28 w-28 sm:h-36 sm:w-36 overflow-hidden rounded-full border-[4px] shadow-2xl transition-transform duration-300 group-hover:scale-[1.01] ${
                        isLightMode ? 'border-[#FAF8F5] bg-white' : 'border-[#080C10] bg-[#151C25]'
                      }`}>
                        <img
                          src={getAvatarSrc(profile.avatarImage)}
                          alt={profile.name}
                          className="h-full w-full object-cover"
                        />
                      </button>
                      {isEditing && (
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => beginPhotoUpload('avatar')}
                          className="absolute bottom-2 right-2 rounded-xl bg-yellow-500 p-2.5 text-black shadow-lg hover:bg-yellow-400 transition-all"
                        >
                          <Camera size={16} />
                        </motion.button>
                      )}
                    </div>
                  <div className="max-w-2xl">
                    {profileValidationError && (
                      <div className="mb-4 rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                        {profileValidationError}
                      </div>
                    )}

                    {isEditing ? (
                      <div className="space-y-4 max-w-xl">
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Full Name</label>
                          <input
                            type="text"
                            value={profile.name}
                            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                            className={`w-full rounded-xl border px-4 py-2.5 text-base font-semibold outline-none transition-all ${inputStyle}`}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Age</label>
                            <div className={`w-full rounded-xl border px-4 py-2.5 text-base font-semibold ${inputStyle} opacity-90`}>
                              {displayAge !== null ? `${displayAge} years old` : 'Not set'}
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Location</label>
                            <input
                              type="text"
                              value={profile.location}
                              onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                              className={`w-full rounded-xl border px-4 py-2.5 text-base font-semibold outline-none transition-all ${inputStyle}`}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Date of Birth</label>
                          <input
                            type="date"
                            value={profile.dob}
                            onChange={(e) => setProfile({ ...profile, dob: e.target.value })}
                            className={`w-full rounded-xl border px-4 py-2.5 text-base font-semibold outline-none transition-all ${inputStyle}`}
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className={`text-2xl sm:text-3xl font-bold tracking-tight ${isLightMode ? 'text-amber-950' : 'text-white'}`}>
                            {profile.name}, <span className="opacity-80">{displayAge ?? '—'}</span>
                          </h2>
                          <div
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${verificationBadgeClass}`}
                          >
                            <ShieldCheck size={12} />
                            <span>
                              {verificationStatus === 'verified'
                                ? 'Verified Connection'
                                : verificationStatus === 'pending'
                                  ? 'Pending Connection'
                                  : 'Unverified Connection'}
                            </span>
                          </div>
                        </div>

                        {currentUser?.username && (
                          <p className="mt-1 text-sm text-gray-400">@{currentUser.username}</p>
                        )}

                        <div className="mt-2 flex items-center gap-2 text-sm font-medium opacity-70">
                          <MapPin size={14} className="text-yellow-500" />
                          <span>{getLocationFlag(profile.location)} {profile.location}</span>
                        </div>

                        {profile.bio ? (
                          <p className={`mt-4 text-sm leading-relaxed ${isLightMode ? 'text-amber-900/80' : 'text-gray-300'}`}>
                            {profile.bio}
                          </p>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsEditing(true)}
                            className={`mt-4 rounded-full px-4 py-2 text-sm transition-colors ${isLightMode ? 'bg-amber-100 text-amber-950 hover:bg-amber-200' : 'bg-[#1b222c] text-gray-300 hover:bg-[#242d39]'}`}
                          >
                            Add a short bio
                          </button>
                        )}
                      </div>
                    )}

                    <div className="mt-6 flex flex-wrap gap-3">
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          if (isSavingProfile) return;
                          if (isEditing) {
                            void handleSaveProfile();
                            return;
                          }
                          setIsEditing(true);
                        }}
                        disabled={isSavingProfile}
                        className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-yellow-400 px-6 text-sm font-bold text-black transition hover:bg-yellow-300 disabled:opacity-60 sm:flex-none sm:min-w-48"
                      >
                        {isSavingProfile ? <Loader size={16} className="animate-spin" /> : <Edit2 size={16} />}
                        <span>{isSavingProfile ? 'Saving...' : isEditing ? 'Save profile' : 'Edit profile'}</span>
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        onClick={() => void handleShareProfile()}
                        className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full border px-6 text-sm font-semibold transition sm:flex-none sm:min-w-48 ${
                          isLightMode ? 'border-amber-900/15 bg-white text-amber-950 hover:bg-amber-50' : 'border-[#34404D] bg-transparent text-white hover:bg-[#1C2530]'
                        }`}
                      >
                        <Share2 size={16} />
                        <span>Share link</span>
                      </motion.button>
                      {isEditing && (
                        <button
                          type="button"
                          onClick={() => setShowDeleteConfirm(true)}
                          className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-red-500/30 px-5 text-sm font-semibold text-red-400 transition hover:bg-red-500/10"
                        >
                          <Trash2 size={15} />
                          <span>Delete account</span>
                        </button>
                      )}
                    </div>
                  </div>

                  </div>

                  {profile.interests.length > 0 && (
                    <div className={`mt-6 flex flex-wrap gap-2 border-t pt-5 ${isLightMode ? 'border-amber-900/5' : 'border-[#29333F]'}`}>
                    {profile.interests.map((trait) => (
                      <span
                        key={trait}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold tracking-wide ${
                          isLightMode
                            ? 'border-amber-900/5 bg-amber-50 text-amber-950'
                            : 'border-[#29333F] bg-[#1C2530] text-gray-200'
                        }`}
                      >
                        {trait}
                      </span>
                    ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className={`min-h-32 rounded-3xl border p-5 text-left transition-colors ${isLightMode ? 'border-amber-900/10 bg-white hover:bg-amber-50' : 'border-[#28323E] bg-[#151C25] hover:bg-[#1C2530]'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-200 text-emerald-950"><Award size={20} /></span>
                    <span className="text-lg font-bold tabular-nums">{profileCompletionProgress}%</span>
                  </div>
                  <p className="mt-4 font-bold">Profile progress</p>
                  <div className={`mt-2 h-2 overflow-hidden rounded-full ${isLightMode ? 'bg-amber-900/10' : 'bg-black/30'}`}>
                    <div className="h-full rounded-full bg-emerald-300 transition-[width]" style={{ width: `${profileCompletionProgress}%` }} />
                  </div>
                  <p className="mt-2 text-sm opacity-60">{profileCompletionProgress >= 80 ? 'Looking complete' : 'Add details to strengthen your profile'}</p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate?.('requests')}
                  className={`min-h-32 rounded-3xl border p-5 text-left transition-colors ${isLightMode ? 'border-amber-900/10 bg-white hover:bg-amber-50' : 'border-[#28323E] bg-[#151C25] hover:bg-[#1C2530]'}`}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-yellow-400 text-black"><Calendar size={20} /></span>
                  <p className="mt-4 text-2xl font-bold tabular-nums">{stats.hosted}</p>
                  <p className="font-bold">Events hosted</p>
                  <p className="mt-1 text-sm opacity-60">★ {displayRating} · {displayReviewCount} reviews</p>
                </button>

                <div className={`min-h-32 rounded-3xl border p-5 ${isLightMode ? 'border-amber-900/10 bg-white' : 'border-[#28323E] bg-[#151C25]'}`}>
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-500 text-white"><ShieldCheck size={20} /></span>
                  <p className="mt-4 text-2xl font-bold tabular-nums">{displayReliabilityScore}%</p>
                  <p className="font-bold">Reliability</p>
                  <p className="mt-1 text-sm opacity-60">{verificationLabel} profile</p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveProfileTab('uploads')}
                  className={`min-h-32 rounded-3xl border p-5 text-left transition-colors ${isLightMode ? 'border-amber-900/10 bg-white hover:bg-amber-50' : 'border-[#28323E] bg-[#151C25] hover:bg-[#1C2530]'}`}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-500 text-white"><Camera size={20} /></span>
                  <p className="mt-4 text-2xl font-bold tabular-nums">{galleryMediaItems.length + (isDefaultAvatar(profile.avatarImage) ? 0 : 1)}</p>
                  <p className="font-bold">Photos & video</p>
                  <p className="mt-1 text-sm opacity-60">View your uploaded media</p>
                </button>
              </div>

              <div className={`flex gap-8 border-b ${isLightMode ? 'border-amber-900/10' : 'border-white/[0.12]'}`} role="tablist" aria-label="Profile sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeProfileTab === 'details'}
                  onClick={() => setActiveProfileTab('details')}
                  className={`border-b-2 px-2 py-4 text-sm font-semibold transition-colors ${activeProfileTab === 'details' ? 'border-white text-white' : 'border-transparent text-gray-500 hover:text-gray-300'} ${isLightMode && activeProfileTab === 'details' ? 'text-amber-950' : ''}`}
                >
                  Details
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeProfileTab === 'uploads'}
                  onClick={() => setActiveProfileTab('uploads')}
                  className={`border-b-2 px-2 py-4 text-sm font-semibold transition-colors ${activeProfileTab === 'uploads' ? 'border-white text-white' : 'border-transparent text-gray-500 hover:text-gray-300'} ${isLightMode && activeProfileTab === 'uploads' ? 'text-amber-950' : ''}`}
                >
                  Photos & video
                </button>
              </div>

              {activeProfileTab === 'details' ? (
                <div className="space-y-8">

              {/* Identity Portfolio */}
              <WidgetCard title="Identity Portfolio" subtitle="Key identity attributes visible to community members" icon={<User size={18} />} isLightMode={isLightMode}>
                {isEditing ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Date of Birth</label>
                      <input
                        type="date"
                        value={profile.dob}
                        onChange={(e) => setProfile({ ...profile, dob: e.target.value })}
                        className={`w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition-all ${inputStyle}`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Gender Identity</label>
                      <input
                        type="text"
                        value={profile.genderIdentity}
                        onChange={(e) => setProfile({ ...profile, genderIdentity: e.target.value })}
                        className={`w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition-all ${inputStyle}`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Occupation</label>
                      <input
                        type="text"
                        value={profile.occupation}
                        onChange={(e) => setProfile({ ...profile, occupation: e.target.value })}
                        className={`w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition-all ${inputStyle}`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Birthdate Privacy</label>
                      <select
                        value={profile.visibility.dob}
                        onChange={(e) => setProfile({ ...profile, visibility: { ...profile.visibility, dob: e.target.value } })}
                        className={`w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition-all ${inputStyle}`}
                      >
                        <option value="public">Public</option>
                        <option value="private">Private</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Occupation Privacy</label>
                      <select
                        value={profile.visibility.occupation}
                        onChange={(e) => setProfile({ ...profile, visibility: { ...profile.visibility, occupation: e.target.value } })}
                        className={`w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition-all ${inputStyle}`}
                      >
                        <option value="public">Public</option>
                        <option value="private">Private</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                    {[
                      { label: 'Profile ID Token', value: profile.profileId, icon: <Lock size={12} />, meta: 'Secure internal reference' },
                      { label: 'Date of Birth', value: profile.dob, icon: <Calendar size={12} />, meta: `${profile.visibility.dob} view state` },
                      { label: 'Gender Alignment', value: profile.genderIdentity, icon: <User size={12} />, meta: `${profile.visibility.genderIdentity} visibility` },
                      { label: 'Current Profession', value: profile.occupation, icon: <Briefcase size={12} />, meta: `${profile.visibility.occupation} status` },
                      { label: 'Bio Feed Privacy', value: profile.visibility.bio, icon: <Eye size={12} />, meta: 'Feed global standard' },
                      { label: 'Media Authorization', value: profile.visibility.photos, icon: <Globe size={12} />, meta: 'Asset global scope' },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`rounded-2xl border p-4 flex flex-col justify-between transition-all ${
                          isLightMode ? 'border-amber-900/5 bg-amber-50/30' : 'border-[#29333F] bg-[#101820]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 opacity-50">
                            {item.icon}
                            <span className="text-[10px] font-bold uppercase tracking-wider">{item.label}</span>
                          </div>
                          <p className={`mt-2 text-sm font-bold ${isLightMode ? 'text-amber-950' : 'text-white'}`}>
                            {item.value}
                          </p>
                        </div>
                        <span className="mt-3 text-[11px] opacity-40 block">{item.meta}</span>
                      </div>
                    ))}
                  </div>
                )}
              </WidgetCard>

              {/* Bio & Interests */}
              <WidgetCard title="Personal Interests & Bio" subtitle="Contextual traits that describe you" icon={<Award size={18} />} isLightMode={isLightMode}>
                {isEditing ? (
                  <div className="space-y-5">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 opacity-60">Bio</label>
                      <textarea
                        value={profile.bio}
                        onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                        className={`w-full rounded-2xl border px-4 py-3 text-sm outline-none transition-all ${inputStyle}`}
                        rows={4}
                      />
                    </div>
                    
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-2 opacity-60">Manage Interests</label>
                      <div className="flex flex-wrap gap-2 mb-3">
                        {profile.interests.map((interest) => (
                          <span
                            key={interest}
                            className="inline-flex items-center gap-1 rounded-xl bg-yellow-500/10 border border-yellow-500/20 px-3 py-1.5 text-xs font-semibold text-yellow-500"
                          >
                            {getInterestEmoji(interest)} {interest}
                            <button onClick={() => handleRemoveInterest(interest)} className="hover:text-red-400 transition-all ml-1">
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                      
                      <div className="flex gap-2 max-w-sm">
                        <input
                          type="text"
                          placeholder="Add interest tag..."
                          value={newInterest}
                          onChange={(e) => setNewInterest(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleAddInterest();
                              e.preventDefault();
                            }
                          }}
                          className={`flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none transition-all ${inputStyle}`}
                        />
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          onClick={handleAddInterest}
                          className="rounded-xl bg-yellow-500 px-4 py-1.5 text-xs font-bold text-black shadow-md hover:bg-yellow-400 transition-all"
                        >
                          Add
                        </motion.button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
                    <div>
                      <p className={`text-sm leading-relaxed ${isLightMode ? 'text-amber-900/80' : 'text-gray-300'}`}>
                        {profile.bio}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className={`rounded-xl border px-3 py-1 text-xs font-medium ${isLightMode ? 'bg-amber-50 text-amber-950' : 'border-[#29333F] bg-[#1C2530] text-gray-200'}`}>
                          {profile.occupation}
                        </span>
                        <span className={`rounded-xl border px-3 py-1 text-xs font-medium ${isLightMode ? 'bg-amber-50 text-amber-950' : 'border-[#29333F] bg-[#1C2530] text-gray-200'}`}>
                          {profile.genderIdentity}
                        </span>
                      </div>
                    </div>

                    <div className={`rounded-2xl border p-4 ${isLightMode ? 'border-amber-900/5 bg-amber-50/20' : 'border-[#29333F] bg-[#101820]'}`}>
                      <span className="text-[10px] font-bold uppercase tracking-wider opacity-50 block mb-3">
                        Interests Matrix
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.interests.map((interest) => (
                          <span
                            key={interest}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                              isLightMode 
                                ? 'border-amber-600/10 bg-amber-100/50 text-amber-900' 
                                : 'border-yellow-500/10 bg-yellow-500/[0.04] text-yellow-400'
                            }`}
                          >
                            {getInterestEmoji(interest)} {interest}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </WidgetCard>

              {/* Verification & Safety */}
              <WidgetCard title="Verification & Safety" subtitle="Build trust with verified credentials" icon={<ShieldCheck size={18} />} isLightMode={isLightMode}>
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    {
                      key: 'email',
                      label: 'Email Verification',
                      icon: <Mail size={16} />,
                      verified: emailVerified,
                      value: emailAddress || 'No email on file',
                      actionLabel: emailVerified ? 'Resend email code' : 'Verify email',
                      action: () => void openVerificationModal('email'),
                    },
                    {
                      key: 'phone',
                      label: 'Phone Verification',
                      icon: <Phone size={16} />,
                      verified: Boolean(verificationState.phone?.verified),
                      value: currentUser?.phone || currentUser?.phone_number || storedUserSnapshot.phone || storedUserSnapshot.phone_number || 'No phone on file',
                      actionLabel: Boolean(verificationState.phone?.verified) ? 'Resend phone code' : 'Verify phone',
                      action: () => void openVerificationModal('phone'),
                    },
                  ].map((item) => (
                    <motion.div
                      key={item.key}
                      className={`rounded-2xl border p-4 transition-all ${
                        isLightMode ? 'border-amber-900/5 bg-amber-50/30' : 'border-[#29333F] bg-[#101820]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <div className={`rounded-lg p-2 ${item.verified ? 'bg-green-500/20 text-green-400' : 'bg-yellow-500/10 text-yellow-400'}`}>
                            {item.icon}
                          </div>
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wider opacity-60">{item.label}</p>
                            <p className={`mt-1 text-sm font-semibold ${item.verified ? 'text-green-400' : 'text-yellow-300'}`}>
                              {item.verified ? '✓ Verified' : 'Not verified'}
                            </p>
                          </div>
                        </div>
                      </div>
                      <p className="mt-3 text-xs leading-5 text-gray-400">{item.value}</p>
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={item.action}
                        className="mt-3 w-full rounded-lg border border-yellow-500/30 bg-yellow-500/15 px-3 py-2 text-xs font-bold text-yellow-300 transition-all hover:bg-yellow-500/25"
                      >
                        {item.actionLabel}
                      </motion.button>
                    </motion.div>
                  ))}

                  <motion.div className={`rounded-2xl border p-4 transition-all ${isLightMode ? 'border-amber-900/5 bg-amber-50/30' : 'border-[#29333F] bg-[#101820]'}`}>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`rounded-lg p-2 ${idVerified ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/10 text-gray-400'}`}>
                          <Award size={16} />
                        </div>
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider opacity-60">ID Verification</p>
                          <p className={`mt-1 text-sm font-semibold ${idVerified ? 'text-green-400' : 'text-gray-400'}`}>
                            {idVerified ? '✓ Verified' : 'Coming soon'}
                          </p>
                        </div>
                      </div>
                    </div>
                    <p className="mt-3 text-xs leading-5 text-gray-400">
                      Full KYC provider integration is still on the roadmap, but the code-based trust checks are now live.
                    </p>
                  </motion.div>
                </div>
              </WidgetCard>

                </div>
              ) : (
              <>
              {/* Media Gallery */}
              <WidgetCard title="Media Gallery" subtitle="Visual presentation of your lifestyle profile" icon={<Camera size={18} />} isLightMode={isLightMode}>
                {mediaUploadError && (
                  <p
                    role="alert"
                    className={`mb-4 rounded-xl border px-4 py-3 text-sm ${isLightMode ? 'border-red-300 bg-red-50 text-red-700' : 'border-red-500/20 bg-red-500/10 text-red-300'}`}
                  >
                    {mediaUploadError}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  {Array.from({ length: 4 }, (_, idx) => {
                    const isVideoSlot = idx === 3;
                    const photo = profile.photos[idx];
                    const hasPhoto = Boolean(photo);
                    const hasVideo = Boolean(profile.introVideo);
                    const mediaIndex = isVideoSlot ? profile.photos.filter(Boolean).length : idx;
                    return (
                      <motion.button
                        key={idx}
                        whileHover={{ scale: isEditing ? 1.02 : 1 }}
                        whileTap={{ scale: isEditing ? 0.98 : 1 }}
                        onClick={() => {
                          const canUpload = isOwnProfile && (isEditing || (isVideoSlot ? !hasVideo : !hasPhoto));
                          if (canUpload) {
                            if (isVideoSlot) {
                              beginVideoUpload();
                            } else {
                              beginPhotoUpload({ type: 'gallery', index: idx });
                            }
                            return;
                          }

                          if (isVideoSlot) {
                            if (hasVideo) {
                              openMediaViewer(galleryMediaItems, galleryMediaItems.length - 1);
                            }
                            return;
                          }

                          if (hasPhoto) {
                            openMediaViewer(galleryMediaItems, mediaIndex);
                          }
                        }}
                        className={`group relative aspect-square overflow-hidden rounded-2xl border transition-all ${
                          isLightMode ? 'border-amber-900/10' : 'border-white/[0.08]'
                        } ${isOwnProfile || hasPhoto || hasVideo ? 'cursor-pointer' : 'cursor-default'}`}
                        type="button"
                      >
                        {isVideoSlot ? (
                          hasVideo ? (
                            <>
                              <video
                                src={resolveMediaUrl(profile.introVideo)}
                                className="h-full w-full object-cover"
                                muted
                                playsInline
                                preload="metadata"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur">
                                  <Video size={22} />
                                </span>
                              </div>
                              {isEditing && (
                                <div className="absolute inset-0 flex items-end justify-end bg-gradient-to-t from-black/35 to-transparent p-3 opacity-0 transition-opacity group-hover:opacity-100">
                                  <span className="rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
                                    Replace video
                                  </span>
                                </div>
                              )}
                            </>
                          ) : (
                            <div className={`flex h-full w-full flex-col items-center justify-center rounded-2xl border border-dashed text-sm font-semibold transition-all ${
                              isLightMode
                                ? 'border-amber-900/20 bg-amber-50 text-amber-900 hover:bg-amber-100/60'
                                : 'border-[#29333F] bg-[#101820] text-gray-400 hover:bg-[#151C25]'
                            }`}>
                              <Video size={20} className="mb-1 text-yellow-500" />
                              <span>{isOwnProfile ? 'Add video' : 'Video required'}</span>
                            </div>
                          )
                        ) : hasPhoto ? (
                          <>
                            <img
                              src={resolveMediaUrl(photo)}
                              alt={`Gallery image ${idx + 1}`}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            {isEditing && (
                              <div className="absolute inset-0 flex items-end justify-end bg-gradient-to-t from-black/35 to-transparent p-3 opacity-0 transition-opacity group-hover:opacity-100">
                                <span className="rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
                                  Replace
                                </span>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className={`flex h-full w-full flex-col items-center justify-center rounded-2xl border border-dashed text-sm font-semibold transition-all ${
                            isLightMode
                              ? 'border-amber-900/20 bg-amber-50 text-amber-900 hover:bg-amber-100/60'
                                : 'border-[#29333F] bg-[#101820] text-gray-400 hover:bg-[#151C25]'
                          }`}>
                            <Plus size={20} className="mb-1 text-yellow-500" />
                            <span>{isOwnProfile ? 'Add photo' : 'Empty slot'}</span>
                          </div>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              </WidgetCard>
              </>
              )}
            </div>

            {renderMediaViewer()}

            <AnimatePresence>
              {showVideoTrimModal && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={cancelVideoSelection}
                    className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm"
                  />
                  <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className={`fixed left-1/2 top-1/2 z-[80] w-full max-w-2xl -translate-x-1/2 -translate-y-1/2 rounded-3xl border p-6 shadow-2xl ${isLightMode ? 'border-amber-900/10 bg-white' : 'border-[#28323E] bg-[#111820]'}`}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div>
                        <h3 className="text-lg font-bold">Select your 5-second clip</h3>
                        <p className="text-sm opacity-60">Choose the best 5 seconds of your intro video.</p>
                      </div>
                      <button
                        type="button"
                        onClick={cancelVideoSelection}
                        className="rounded-full border border-white/10 bg-white/5 p-2 text-white transition hover:bg-white/10"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="space-y-4">
                      <div className="rounded-3xl border border-[#29333F] bg-[#151C25] p-4">
                        {pendingVideoUrl ? (
                          <video
                            src={pendingVideoUrl}
                            className="w-full rounded-3xl bg-black"
                            controls
                            muted
                            playsInline
                            onLoadedMetadata={(event) => handlePendingVideoMetadata((event.target as HTMLVideoElement).duration)}
                          />
                        ) : (
                          <div className="flex h-40 items-center justify-center text-sm text-gray-400">Loading video preview...</div>
                        )}
                      </div>

                      {pendingVideoDuration > 0 && (
                        <div className="rounded-3xl border border-[#29333F] bg-[#151C25] p-4">
                          <div className="flex items-center justify-between text-sm text-gray-300 mb-3">
                            <span>Start at</span>
                            <span>{formatTime(pendingVideoStart)} - {formatTime(Math.min(pendingVideoStart + 5, pendingVideoDuration))}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0, pendingVideoDuration - 5)}
                            step={0.1}
                            value={pendingVideoStart}
                            onChange={(event) => setPendingVideoStart(Number(event.target.value))}
                            disabled={pendingVideoDuration <= 5}
                            className="w-full"
                          />
                          <div className="mt-2 text-xs text-gray-400">
                            {pendingVideoDuration <= 5
                              ? 'Video is less than 5 seconds, no trimming is required.'
                              : `Select a 5-second range from the ${formatTime(pendingVideoDuration)} video.`}
                          </div>
                        </div>
                      )}

                      {pendingVideoError && (
                        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                          {pendingVideoError}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        onClick={cancelVideoSelection}
                        className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/[0.08]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={confirmVideoSelection}
                        disabled={pendingVideoProcessing || !pendingVideoUrl}
                        className="rounded-lg bg-yellow-500 px-4 py-3 text-sm font-semibold text-black transition hover:bg-yellow-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {pendingVideoProcessing ? 'Processing...' : 'Use clip'}
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* Sidebar widgets */}
            <aside className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
              <div className={`rounded-3xl border p-5 sm:p-6 transition-all ${isLightMode ? 'border-amber-900/10 bg-white' : 'border-[#28323E] bg-[#151C25]'}`}>
                <div className="flex items-center gap-2 mb-4">
                  <CheckCircle2 size={16} className="text-green-400" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">Profile Completion</h4>
                </div>

                <div className="flex items-end justify-between mb-2">
                  <span className="text-3xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-green-400 to-yellow-400">
                    {profileCompletionProgress}%
                  </span>
                  <span className="text-xs font-medium opacity-60">{profileCompletionProgress >= 80 ? 'Strong profile' : 'Keep building'}</span>
                </div>

                <div className={`h-2 w-full rounded-full overflow-hidden mb-4 ${isLightMode ? 'bg-amber-900/5' : 'bg-white/[0.08]'}`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-green-400 to-yellow-400" style={{ width: `${profileCompletionProgress}%` }} />
                </div>

                <div className="space-y-2">
                  {profileCompletion.checklist.map((item) => (
                    <div key={item.key} className="flex items-center justify-between rounded-xl border border-[#29333F] bg-[#1C2530] px-3 py-2 text-xs">
                      <span className="opacity-70">{item.label}</span>
                      <span className={item.done ? 'text-green-400' : 'text-gray-500'}>{item.done ? 'Done' : 'Missing'}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`rounded-3xl border p-5 sm:p-6 transition-all ${isLightMode ? 'border-amber-900/10 bg-white' : 'border-[#28323E] bg-[#151C25]'}`}>
                <div className="flex items-center gap-2 mb-4">
                  <ShieldCheck size={16} className="text-yellow-500" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">Profile Status Score</h4>
                </div>
                
                <div className="flex items-end justify-between mb-2">
                  <span className="text-3xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-amber-500">
                    {displayReliabilityScore}%
                  </span>
                  <span className="text-xs font-medium opacity-60">
                    {serverReliabilityScore !== null ? 'Server-derived' : 'Estimated from profile'}
                  </span>
                </div>
                
                <div className={`h-2 w-full rounded-full overflow-hidden mb-4 ${isLightMode ? 'bg-amber-900/5' : 'bg-white/[0.08]'}`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-yellow-400 to-amber-500" style={{ width: `${displayReliabilityScore}%` }} />
                </div>
                
                <p className="text-xs opacity-60 leading-relaxed">
                  Your reliability score is tied to profile completeness and server-backed trust data when available.
                </p>
              </div>

            </aside>
          </div>

          {/* Photo Editor Modal */}
          <AnimatePresence>
            {photoEditorOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => !photoEditorBusy && (setPhotoEditorOpen(false), resetPhotoEditor())}
                  className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.98 }}
                  className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
                >
                  <div className={`flex w-full max-w-[920px] max-h-[calc(100vh-1.5rem)] flex-col overflow-hidden rounded-3xl border shadow-2xl sm:max-h-[calc(100vh-3rem)] ${
                    isLightMode ? 'border-amber-900/10 bg-white' : 'border-[#28323E] bg-[#111820]'
                  }`}>
                    <div className="flex items-start justify-between gap-4 border-b border-white/10 p-4 sm:p-6">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-yellow-500/80">Photo Editor</p>
                        <h3 className="mt-1 text-xl font-bold">Prep your new profile photo</h3>
                        <p className={`mt-1 text-sm ${isLightMode ? 'text-amber-900/60' : 'text-gray-400'}`}>
                          Rotate, zoom, and choose a framing style before we compress it.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => !photoEditorBusy && (setPhotoEditorOpen(false), resetPhotoEditor())}
                        className="rounded-full border border-white/10 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-gray-300 transition hover:bg-white/10"
                      >
                        Close
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                      <div className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
                        <div className="space-y-4">
                          <div className={`overflow-hidden rounded-3xl border ${isLightMode ? 'border-amber-900/10 bg-amber-50/30' : 'border-[#29333F] bg-[#151C25]'}`}>
                            <div className="mx-auto w-full max-w-[420px] p-3 sm:p-4">
                              <div className={`relative mx-auto overflow-hidden rounded-2xl border ${
                                photoEditorAspect === 'portrait' ? 'aspect-[4/5]' :
                                photoEditorAspect === 'landscape' ? 'aspect-[16/9]' :
                                photoEditorAspect === 'story' ? 'aspect-[9/16]' : 'aspect-square'
                              } ${isLightMode ? 'border-amber-900/10 bg-white' : 'border-white/10 bg-black/30'}`}>
                                <img
                                  src={photoEditorSource}
                                  alt="Photo preview"
                                  className="h-full w-full object-cover"
                                  style={{
                                    transform: `scale(${photoEditorZoom}) rotate(${photoEditorRotation}deg)`,
                                    transformOrigin: 'center center',
                                  }}
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <p className="mb-2 text-xs font-bold uppercase tracking-wider opacity-60">Framing</p>
                              <div className="grid grid-cols-2 gap-2">
                                {[
                                  { id: 'square', label: 'Square', hint: 'Default profile crop' },
                                  { id: 'portrait', label: 'Portrait', hint: '4:5 for more vertical space' },
                                  { id: 'landscape', label: 'Landscape', hint: '16:9 wide crop' },
                                  { id: 'story', label: 'Story', hint: '9:16 vertical framing' },
                                ].map((option) => (
                                  <button
                                    key={option.id}
                                    type="button"
                                    onClick={() => setPhotoEditorAspect(option.id)}
                                    className={`rounded-2xl border px-3 py-3 text-left transition-all ${
                                      photoEditorAspect === option.id
                                        ? 'border-yellow-500/40 bg-yellow-500/15 text-yellow-200'
                                        : isLightMode
                                          ? 'border-amber-900/10 bg-amber-50/50 text-amber-950 hover:bg-amber-100/60'
                                          : 'border-[#29333F] bg-[#1C2530] text-gray-200 hover:bg-[#232E3A]'
                                    }`}
                                  >
                                    <p className="text-sm font-bold">{option.label}</p>
                                    <p className="mt-1 text-[11px] opacity-60">{option.hint}</p>
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-3">
                              <div>
                                <p className="mb-2 text-xs font-bold uppercase tracking-wider opacity-60">Rotation</p>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setPhotoEditorRotation((current) => (current - 90 + 360) % 360)}
                                    className={`flex-1 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition-all ${
                                      isLightMode
                                        ? 'border-amber-900/10 bg-amber-50/50 text-amber-950 hover:bg-amber-100/60'
                                        : 'border-[#29333F] bg-[#1C2530] text-gray-200 hover:bg-[#232E3A]'
                                    }`}
                                  >
                                    Rotate left
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPhotoEditorRotation((current) => (current + 90) % 360)}
                                    className={`flex-1 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition-all ${
                                      isLightMode
                                        ? 'border-amber-900/10 bg-amber-50/50 text-amber-950 hover:bg-amber-100/60'
                                        : 'border-[#29333F] bg-[#1C2530] text-gray-200 hover:bg-[#232E3A]'
                                    }`}
                                  >
                                    Rotate right
                                  </button>
                                </div>
                              </div>

                              <div>
                                <div className="mb-2 flex items-center justify-between">
                                  <p className="text-xs font-bold uppercase tracking-wider opacity-60">Zoom</p>
                                  <span className="text-xs font-semibold text-yellow-400">{photoEditorZoom.toFixed(1)}x</span>
                                </div>
                                <input
                                  type="range"
                                  min="1"
                                  max="2"
                                  step="0.05"
                                  value={photoEditorZoom}
                                  onChange={(event) => setPhotoEditorZoom(Number(event.target.value))}
                                  className="w-full accent-yellow-500"
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#29333F] bg-[#151C25] p-4 sm:p-5">
                          <div className="space-y-3">
                            <p className="text-xs font-bold uppercase tracking-[0.2em] text-yellow-400/80">What happens next</p>
                            <div className="space-y-2 text-sm text-gray-300">
                              <p>1. We apply your framing and rotation.</p>
                              <p>2. The image is compressed for faster profile loading.</p>
                              <p>3. The edited photo is saved as your newest gallery image.</p>
                            </div>
                          </div>

                          <div className="flex flex-col gap-3 sm:flex-row">
                            <button
                              type="button"
                              onClick={() => !photoEditorBusy && (setPhotoEditorOpen(false), resetPhotoEditor())}
                              className={`flex-1 rounded-2xl border px-4 py-3 text-sm font-semibold transition-all ${
                                isLightMode
                                  ? 'border-amber-900/10 bg-amber-50 text-amber-950 hover:bg-amber-100'
                                  : 'border-white/[0.08] bg-white/[0.03] text-white hover:bg-white/[0.06]'
                              } ${photoEditorBusy ? 'opacity-60' : ''}`}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleApplyPhotoEdit}
                              disabled={photoEditorBusy}
                              className="flex-1 rounded-2xl bg-gradient-to-r from-yellow-400 to-amber-500 px-4 py-3 text-sm font-bold text-black transition-all hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
                            >
                              {photoEditorBusy ? 'Processing...' : 'Use this photo'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* Delete Account Modal */}
          <AnimatePresence>
            {showDeleteConfirm && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => !isDeleting && setShowDeleteConfirm(false)}
                  className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className={`fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border p-8 shadow-2xl ${
                    isLightMode ? 'border-amber-900/10 bg-white' : 'border-white/[0.05] bg-[#0B0B0E]'
                  }`}
                >
                  <div className="mb-6 flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/20">
                      <Trash2 size={20} className="text-red-500" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold">Delete Account?</h3>
                      <p className={`text-sm opacity-60 ${isLightMode ? 'text-amber-950' : 'text-gray-400'}`}>
                        This action cannot be undone
                      </p>
                    </div>
                  </div>

                  <div className={`mb-8 rounded-xl p-4 ${isLightMode ? 'bg-red-50 text-red-900' : 'bg-red-500/10 text-red-400'}`}>
                    <p className="text-sm font-medium">All your data will be permanently deleted, including:</p>
                    <ul className="mt-3 space-y-1 text-xs opacity-80">
                      <li>• Profile and personal information</li>
                      <li>• Events and applications</li>
                      <li>• Messages and conversations</li>
                      <li>• All account activity</li>
                    </ul>
                  </div>

                  <div className="flex gap-3">
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setShowDeleteConfirm(false)}
                      disabled={isDeleting}
                      className={`flex-1 rounded-lg border px-4 py-3 text-sm font-semibold transition-all ${
                        isLightMode
                          ? 'border-amber-900/10 bg-amber-50 text-amber-950 hover:bg-amber-100'
                          : 'border-[#29333F] bg-[#1C2530] text-white hover:bg-[#232E3A]'
                      } ${isDeleting ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      Cancel
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      onClick={handleDeleteAccount}
                      disabled={isDeleting}
                      className="flex-1 rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {isDeleting ? (
                        <><Loader size={14} className="animate-spin" /><span>Deleting...</span></>
                      ) : (
                        <><Trash2 size={14} /><span>Delete Account</span></>
                      )}
                    </motion.button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          {/* Verification Modal */}
          <AnimatePresence>
            {verificationModal && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => !(verificationLoading || verificationResendLoading) && setVerificationModal(null)}
                  className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
                />
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className={`fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border p-8 shadow-2xl ${
                    isLightMode ? 'border-amber-900/10 bg-white' : 'border-[#28323E] bg-[#111820]'
                  }`}
                >
                  <div className="mb-6 flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-yellow-500/20">
                      {verificationModal.channel === 'email' ? (
                        <Mail size={20} className="text-yellow-400" />
                      ) : (
                        <Phone size={20} className="text-yellow-400" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold">
                        Verify Your {verificationModal.channel === 'email' ? 'Email' : 'Phone'}
                      </h3>
                      <p className={`text-sm opacity-60 ${isLightMode ? 'text-amber-950' : 'text-gray-400'}`}>
                        Build trust by confirming the code we just sent.
                      </p>
                    </div>
                  </div>

                  <div className="mb-6 space-y-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-2 opacity-60">
                        {verificationModal.channel === 'email' ? 'Email Address' : 'Phone Number'}
                      </label>
                      <input
                        type={verificationModal.channel === 'email' ? 'email' : 'tel'}
                        value={verificationModal.destination}
                        disabled
                        placeholder={verificationModal.channel === 'email' ? 'name@example.com' : '+234 803 456 7890'}
                        className={`w-full rounded-lg border px-4 py-3 text-sm outline-none opacity-60 cursor-not-allowed ${
                          isLightMode ? 'border-amber-900/10 bg-amber-50' : 'border-[#29333F] bg-[#1C2530]'
                        }`}
                      />
                      <p className="text-[11px] text-gray-500 mt-1">From your registered account</p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-2 opacity-60">Verification Code</label>
                      <input
                        type="text"
                        value={verificationCode}
                        onChange={(e) => setVerificationCode(e.target.value.slice(0, 6))}
                        placeholder="000000"
                        maxLength={6}
                        className={`w-full rounded-lg border px-4 py-3 text-sm text-center tracking-[0.5em] font-mono outline-none transition-all ${
                          isLightMode
                            ? 'border-amber-600/20 focus:border-amber-600/50 bg-white'
                            : 'border-[#29333F] focus:border-yellow-500/50 bg-[#1C2530]'
                        }`}
                      />
                      <p className="text-[11px] text-gray-500 mt-1">
                        Check your {verificationModal.channel === 'email' ? 'inbox' : 'phone'} for a 6-digit code
                      </p>
                    </div>
                    {verificationNotice && (
                      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                        {verificationNotice}
                      </div>
                    )}
                    {verificationError && (
                      <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                        {verificationError}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-3">
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setVerificationModal(null)}
                      disabled={verificationLoading || verificationResendLoading}
                      className={`flex-1 rounded-lg border px-4 py-3 text-sm font-semibold transition-all ${
                        isLightMode
                          ? 'border-amber-900/10 bg-amber-50 text-amber-950 hover:bg-amber-100'
                          : 'border-[#29333F] bg-[#1C2530] text-white hover:bg-[#232E3A]'
                      } ${(verificationLoading || verificationResendLoading) ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      Cancel
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      onClick={resendVerificationCode}
                      disabled={verificationLoading || verificationResendLoading}
                      className="flex-1 rounded-lg border border-[#29333F] bg-[#1C2530] px-4 py-3 text-sm font-semibold text-white transition-all hover:bg-[#232E3A] disabled:cursor-not-allowed disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {verificationResendLoading ? (
                        <><Loader size={14} className="animate-spin" /><span>Resending...</span></>
                      ) : (
                        <><RefreshCcw size={14} /><span>Resend code</span></>
                      )}
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      onClick={verifyVerificationCode}
                      disabled={verificationLoading || verificationCode.length !== 6}
                      className="flex-1 rounded-lg bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {verificationLoading ? (
                        <><Loader size={14} className="animate-spin" /><span>Verifying...</span></>
                      ) : (
                        <><CheckCircle2 size={14} /><span>Verify</span></>
                      )}
                    </motion.button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handlePhotoUpload}
            accept="image/*"
            className="hidden"
          />
          <input
            type="file"
            ref={videoInputRef}
            onChange={handleVideoUpload}
            accept="video/mp4,video/webm,video/quicktime"
            className="hidden"
          />
        </main>
      </div>
    );
  };
