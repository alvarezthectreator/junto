import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import * as API from '../services/api';

const INTERESTS = [
  'Music',
  'Food',
  'Travel',
  'Fitness',
  'Movies',
  'Photography',
  'Art',
  'Books',
  'Gaming',
  'Nightlife',
  'Comedy',
  'Wellness',
];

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
};

function getInterestEmoji(interest: string) {
  return INTEREST_EMOJIS[interest] || '✨';
}

function getCurrentUserId(currentUser: any) {
  return currentUser?.id || API.getUserId() || '';
}

export function OnboardingInterests({
  currentUser,
  onBack,
  onComplete,
}: {
  currentUser?: any;
  onBack?: () => void;
  onComplete?: () => void;
}) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const userId = useMemo(() => getCurrentUserId(currentUser), [currentUser]);

  const toggleInterest = (interest: string) => {
    setError('');
    setSelected((current) => {
      if (current.includes(interest)) {
        return current.filter((item) => item !== interest);
      }

      if (current.length >= 3) {
        return current;
      }

      return [...current, interest];
    });
  };

  const handleNext = async () => {
    if (selected.length !== 3) {
      setError('Please pick exactly 3 interests.');
      return;
    }

    if (!userId) {
      setError('We could not find your account. Please sign in again.');
      return;
    }

    setLoading(true);
    try {
      await API.updateUserProfile(userId, { interests: selected });
      const storedRaw = sessionStorage.getItem('junto-current-user');
      if (storedRaw) {
        const stored = JSON.parse(storedRaw);
        sessionStorage.setItem('junto-current-user', JSON.stringify({
          ...stored,
          interests: selected,
        }));
      }

      onComplete?.();
    } catch (err: any) {
      setError(err.message || 'Failed to save your interests.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="interest-onboarding">
      <div className="interest-shell">
        <header className="interest-progress-row">
          <button
            type="button"
            onClick={onBack || (() => navigate('/signup-otp'))}
            className="interest-back"
            aria-label="Go back"
          >
            <ArrowLeft size={19} />
          </button>
          <div className="interest-progress-track" aria-label="Step 1 of 2">
            <div className="interest-progress-fill" />
          </div>
          <span className="interest-step-count">1/2</span>
        </header>

        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          className="interest-content"
        >
          <div className="interest-heading">
            <p className="interest-eyebrow">Make your feed yours</p>
            <h1>Choose 3 interests</h1>
            <p className="interest-description">
              Pick what you actually want to see first. You can change these anytime.
            </p>
          </div>

          <div className="interest-selection-count" aria-live="polite">
            <span>Pick three to personalize Discover</span>
            <strong>{selected.length}<span> / 3</span></strong>
          </div>

          <div className="interest-grid">
            {INTERESTS.map((interest, index) => {
              const active = selected.includes(interest);
              return (
                <motion.button
                  key={interest}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.035, duration: 0.24 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => toggleInterest(interest)}
                  aria-pressed={active}
                  className={`interest-tile${active ? ' is-selected' : ''}`}
                >
                  <span className="interest-emoji" aria-hidden="true">{getInterestEmoji(interest)}</span>
                  <span className="interest-name">{interest}</span>
                  <span className="interest-check" aria-hidden="true">
                    {active && <Check size={15} strokeWidth={2.5} />}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {error && <p className="interest-error" role="alert">{error}</p>}
        </motion.section>

        <footer className="interest-footer">
          <p>{selected.length === 3 ? 'Your picks are ready.' : `Select ${3 - selected.length} more to continue`}</p>
          <button
            type="button"
            onClick={handleNext}
            disabled={loading || selected.length !== 3}
            className="interest-continue"
          >
            {loading ? 'Saving...' : 'Continue'}
            {!loading && <ArrowRight size={17} />}
          </button>
        </footer>
      </div>

      <style>{`
        .interest-onboarding {
          min-height: 100vh;
          color: #fff;
          background:
            radial-gradient(circle at 80% 8%, rgba(247,196,79,.09), transparent 25%),
            radial-gradient(circle at 12% 90%, rgba(83,126,194,.11), transparent 30%),
            linear-gradient(145deg,#08142a 0%,#101d38 58%,#091426 100%);
          padding: 22px 24px max(20px, env(safe-area-inset-bottom));
        }
        .interest-shell {
          width: min(100%, 620px);
          min-height: calc(100vh - 42px);
          margin: 0 auto;
          display: flex;
          flex-direction: column;
        }
        .interest-progress-row { display:flex; align-items:center; gap:12px; margin-bottom: clamp(30px,7vh,62px); }
        .interest-back { width:38px; height:38px; border:1px solid rgba(176,194,225,.13); border-radius:50%; display:grid; place-items:center; color:#fff; background:rgba(255,255,255,.035); cursor:pointer; transition:transform .18s ease,border-color .18s ease; }
        .interest-back:hover { transform:translateX(-2px); border-color:rgba(247,196,79,.38); }
        .interest-progress-track { height:4px; flex:1; overflow:hidden; border-radius:999px; background:rgba(255,255,255,.09); }
        .interest-progress-fill { height:100%; width:50%; border-radius:999px; background:#f7c44f; }
        .interest-step-count { min-width:32px; text-align:right; color:rgba(255,255,255,.48); font-size:12px; }
        .interest-content { flex:1; }
        .interest-heading { margin-bottom:28px; }
        .interest-eyebrow { margin:0 0 8px; color:#f7c44f; font-size:11px; font-weight:750; text-transform:uppercase; }
        .interest-heading h1 { margin:0; color:#fff; font-size:clamp(30px,7vw,38px); line-height:1.08; }
        .interest-description { max-width:460px; margin:11px 0 0; color:rgba(255,255,255,.58); font-size:14px; line-height:1.6; }
        .interest-selection-count { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; color:rgba(255,255,255,.5); font-size:12px; }
        .interest-selection-count strong { color:#f7c44f; font-size:13px; font-variant-numeric:tabular-nums; }
        .interest-selection-count strong span { color:rgba(255,255,255,.4); font-weight:500; }
        .interest-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; }
        .interest-tile { min-height:74px; display:flex; align-items:center; gap:10px; position:relative; padding:12px; border:1px solid rgba(176,194,225,.12); border-radius:12px; color:rgba(255,255,255,.8); background:rgba(255,255,255,.035); text-align:left; cursor:pointer; transition:background .18s ease,border-color .18s ease,color .18s ease,transform .18s ease; }
        .interest-tile:hover { border-color:rgba(247,196,79,.36); background:rgba(255,255,255,.065); transform:translateY(-2px); }
        .interest-tile.is-selected { border-color:rgba(247,196,79,.72); color:#fff; background:rgba(247,196,79,.13); box-shadow:inset 0 0 0 1px rgba(247,196,79,.12); }
        .interest-emoji { font-size:20px; flex:none; }
        .interest-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; font-weight:650; }
        .interest-check { width:19px; height:19px; margin-left:auto; display:grid; flex:none; place-items:center; border:1px solid rgba(255,255,255,.18); border-radius:50%; color:#12203a; }
        .is-selected .interest-check { border-color:#f7c44f; background:#f7c44f; }
        .interest-error { margin:14px 0 0; color:#ff9c9c; font-size:13px; }
        .interest-footer { position:sticky; bottom:0; display:flex; align-items:center; justify-content:space-between; gap:14px; margin-top:28px; padding:16px 0 max(8px,env(safe-area-inset-bottom)); background:linear-gradient(180deg,rgba(9,20,39,0),rgba(9,20,39,.96) 28%); }
        .interest-footer p { margin:0; color:rgba(255,255,255,.48); font-size:12px; }
        .interest-continue { min-width:150px; height:48px; display:inline-flex; align-items:center; justify-content:center; gap:8px; border:0; border-radius:999px; color:#111827; background:linear-gradient(135deg,#f7d56f,#f7bd32); font-size:13px; font-weight:800; cursor:pointer; box-shadow:0 12px 30px rgba(247,196,79,.14); transition:transform .18s ease,box-shadow .18s ease,opacity .18s ease; }
        .interest-continue:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 16px 36px rgba(247,196,79,.22); }
        .interest-continue:disabled { opacity:.42; cursor:not-allowed; box-shadow:none; }
        @media (max-width:560px) {
          .interest-onboarding { padding-top:18px; padding-bottom:max(14px,env(safe-area-inset-bottom)); padding-left:16px !important; padding-right:16px !important; }
          .interest-shell { min-height:calc(100vh - 32px); }
          .interest-progress-row { margin-bottom:34px; }
          .interest-heading { margin-bottom:24px; }
          .interest-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; }
          .interest-tile { min-height:68px; padding:10px; }
          .interest-footer { margin-top:18px; }
          .interest-footer p { max-width:130px; line-height:1.4; }
          .interest-continue { min-width:138px; }
        }
      `}</style>
    </main>
  );
}
