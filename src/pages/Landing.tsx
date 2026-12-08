import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Shield, MapPin, Loader, Eye, EyeOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { DottedSurface } from '../components/ui/dotted-surface';
import * as API from '../services/api';
import { appConfig } from '../config/appConfig';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityButtonOptions {
  theme: 'outline';
  size: 'large';
  text: 'continue_with';
  shape: 'rectangular';
  width: number;
  logo_alignment: 'left';
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (element: HTMLElement, options: GoogleIdentityButtonOptions) => void;
        };
      };
    };
  }
}

const COUNTRY_CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
const countryDisplayNames = new Intl.DisplayNames(['en'], { type: 'region' });
const COUNTRY_OPTIONS = COUNTRY_CODES
  .map((code) => ({ code, name: countryDisplayNames.of(code) || code }))
  .sort((a, b) => a.name.localeCompare(b.name));

function calculateAgeFromDob(dob: string) {
  if (!dob) return null;

  const birthDate = new Date(dob);
  if (Number.isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDelta = today.getMonth() - birthDate.getMonth();

  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
}

export function Landing({ onLogin, onSignupWithOTP }: { onLogin: (user: any, token: string) => void; onSignupWithOTP?: () => void }) {
  const [mode, setMode] = useState<'landing' | 'login' | 'signup'>('login');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  
  // Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  
  // Signup state
  const [signupUsername, setSignupUsername] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupDob, setSignupDob] = useState('');
  const [signupGender, setSignupGender] = useState('');
  const [signupCountry, setSignupCountry] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [googleCredential, setGoogleCredential] = useState('');
  const [googleProfileStep, setGoogleProfileStep] = useState<'country' | 'gender' | 'dob'>('country');
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const signupAge = calculateAgeFromDob(signupDob);
  const authMode: 'login' | 'signup' = mode === 'signup' ? 'signup' : 'login';

  useEffect(() => {
    const mount = googleButtonRef.current;
    if (authMode !== 'signup' || !appConfig.googleClientId || !mount) return;

    let cancelled = false;
    let script = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    const renderGoogleButton = () => {
      const googleId = window.google?.accounts?.id;
      if (cancelled || !googleId || !googleButtonRef.current) return;

      googleButtonRef.current.replaceChildren();
      googleId.initialize({
        client_id: appConfig.googleClientId,
        auto_select: false,
        callback: (response) => {
          if (!response.credential) {
            setError('Google sign-in did not return a credential. Please try again.');
            return;
          }

          setLoading(true);
          setError('');
          void API.signupWithGoogle(response.credential)
            .then((result) => {
              if (result.requires_profile) {
                setGoogleCredential(response.credential!);
                setSignupEmail(result.email || '');
                setGoogleProfileStep('country');
                setSignupCountry('');
                setSignupGender('');
                setSignupDob('');
                return;
              }
              if (!result.user || !result.session_token) {
                throw new Error('Google sign-in could not create a session.');
              }

              sessionStorage.setItem('displayName', result.user.display_name || result.user.username || '');
              onLogin(result.user, result.session_token);
              setMode('landing');
            })
            .catch((err: any) => setError(err.message || 'Google sign-in failed. Please try again.'))
            .finally(() => setLoading(false));
        },
      });
      googleId.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: Math.min(Math.max(googleButtonRef.current.clientWidth, 240), 420),
        logo_alignment: 'left',
      });
    };

    const handleScriptError = () => setError('Google sign-in could not load. Check your connection and try again.');
    if (window.google?.accounts?.id) {
      renderGoogleButton();
      return () => {
        cancelled = true;
      };
    }

    if (!script) {
      script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = 'true';
      document.head.appendChild(script);
    }
    script.addEventListener('load', renderGoogleButton);
    script.addEventListener('error', handleScriptError);

    return () => {
      cancelled = true;
      script?.removeEventListener('load', renderGoogleButton);
      script?.removeEventListener('error', handleScriptError);
    };
  }, [authMode, onLogin]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (!loginUsername || !loginPassword) {
        setError('Please enter username and password');
        setLoading(false);
        return;
      }

      const response = await API.login(loginUsername, loginPassword);
      sessionStorage.setItem('displayName', response.user.display_name || loginUsername);
      onLogin(response.user, response.session_token);
      setMode('landing');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please try again.');
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (googleCredential) {
      continueGoogleProfile();
      return;
    }

    if (!signupUsername || !signupEmail || !signupDob || !signupGender || !signupCountry || !signupPassword) {
      setError('Please fill in all fields');
      return;
    }

    if (!signupGender.trim()) {
      setError('Please select your gender');
      return;
    }

    if (!signupCountry) {
      setError('Please select your country');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail)) {
      setError('Please enter a valid email address');
      return;
    }

    if (signupPassword !== signupConfirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (signupPassword.length < 4) {
      setError('Password must be at least 4 characters');
      return;
    }

    const dobDate = new Date(signupDob);
    if (Number.isNaN(dobDate.getTime())) {
      setError('Please enter a valid date of birth');
      return;
    }

    const today = new Date();
    let age = today.getFullYear() - dobDate.getFullYear();
    const monthDelta = today.getMonth() - dobDate.getMonth();
    if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < dobDate.getDate())) {
      age--;
    }

    if (age < 18) {
      setError('You must be at least 18 years old to join Wantuu');
      return;
    }

    // Store signup data in sessionStorage
    sessionStorage.setItem('pendingSignup', JSON.stringify({
      username: signupUsername,
      email: signupEmail,
      password: signupPassword,
      dateOfBirth: signupDob,
      gender: signupGender,
      country: signupCountry
    }));
    
    // Navigate to OTP signup page
    onSignupWithOTP?.();
  };

  const continueGoogleProfile = () => {
    setError('');
    if (googleProfileStep === 'country') {
      if (!signupCountry) {
        setError('Please select your country to continue.');
        return;
      }
      setGoogleProfileStep('gender');
      return;
    }

    if (googleProfileStep === 'gender') {
      if (!signupGender) {
        setError('Please select your gender to continue.');
        return;
      }
      setGoogleProfileStep('dob');
      return;
    }

    const age = calculateAgeFromDob(signupDob);
    if (age === null) {
      setError('Please enter a valid date of birth.');
      return;
    }
    if (age < 18) {
      setError('You must be at least 18 years old to join Wantuu.');
      return;
    }

    sessionStorage.setItem('pendingGoogleSignup', JSON.stringify({
      googleCredential,
      email: signupEmail,
      dateOfBirth: signupDob,
      gender: signupGender,
      country: signupCountry,
    }));
    onSignupWithOTP?.();
  };

  return (
    <div style={{
      minHeight: '100vh',
      color: '#fff',
      overflowX: 'hidden',
      overflowY: 'auto',
      display: 'flex',
      flexDirection: 'column',
      position: 'relative'
    }}>
      <DottedSurface />
      
      <div style={{
        position: 'relative',
        zIndex: 10,
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh'
      }}>
        {/* Navigation */}
        <nav className="landing-nav" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'clamp(12px, 4vw, 24px) clamp(12px, 6vw, 24px)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(10,11,15,0.94)',
          backdropFilter: 'blur(18px)',
          position: 'sticky',
          top: 0,
          zIndex: 40
        }}>
          <div style={{
            fontSize: 'clamp(16px, 5vw, 20px)',
            fontWeight: '700',
            background: 'linear-gradient(135deg, #FCD34D, #F59E0B)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent'
          }}>
            Wantuu
          </div>
        </nav>

        {/* Content */}
        <div className="landing-content" style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 'clamp(20px, 4vw, 40px) clamp(12px, 5vw, 24px) clamp(28px, 6vw, 44px)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div className="landing-spotlight landing-spotlight-top" style={{
            position: 'absolute',
            top: '-120px',
            right: '-120px',
            width: '320px',
            height: '320px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255, 107, 107, 0.1), transparent 70%)',
            pointerEvents: 'none'
          }} />
          <div className="landing-spotlight landing-spotlight-bottom" style={{
            position: 'absolute',
            bottom: '-120px',
            left: '-120px',
            width: '300px',
            height: '300px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(245, 158, 11, 0.08), transparent 70%)',
            pointerEvents: 'none'
          }} />

          <div className="landing-shell" style={{
            width: '100%',
            maxWidth: '980px',
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.05fr) minmax(320px, 420px)',
            gap: 'clamp(20px, 4vw, 44px)',
            alignItems: 'center'
          }}>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="landing-hero"
              style={{
                position: 'relative',
                zIndex: 1,
                width: '100%',
                textAlign: 'left'
              }}
            >
              <div className="landing-hero-emoji" style={{ fontSize: '60px', marginBottom: '14px' }}>✨</div>
              <h1 style={{
                fontSize: 'clamp(32px, 6vw, 58px)',
                fontWeight: '700',
                marginBottom: '14px',
                lineHeight: '1.05',
                background: 'linear-gradient(135deg, #FCD34D, #F59E0B)',
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent'
              }}>
                Good People.<br />Good Times.
              </h1>
              <p style={{
                fontSize: 'clamp(14px, 2vw, 17px)',
                color: 'rgba(255,255,255,0.58)',
                marginBottom: '28px',
                maxWidth: '520px',
                lineHeight: '1.8'
              }}>
                Wantuu connects you with real people for real outings. No dating pressure. No financial surprises.
              </p>

              <div className="landing-badges" style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'clamp(8px, 2vw, 10px)',
                width: '100%',
                maxWidth: '420px'
              }}>
                {[
                  { icon: Check, text: 'All payments at the venue — never in advance' },
                  { icon: Shield, text: 'Every user has a public Reliability Score' },
                  { icon: MapPin, text: 'GPS check-in keeps both parties safe' }
                ].map((badge, i) => {
                  const IconComponent = badge.icon;
                  return (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 + i * 0.1 }}
                      className="landing-badge"
                      style={{
                        display: 'flex',
                        gap: 'clamp(8px, 3vw, 12px)',
                        alignItems: 'center',
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.08)',
                        borderRadius: '14px',
                        padding: 'clamp(8px, 2vw, 12px) clamp(10px, 3vw, 16px)',
                        textAlign: 'left'
                      }}
                    >
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 'clamp(28px, 8vw, 36px)',
                        height: 'clamp(28px, 8vw, 36px)',
                        borderRadius: '12px',
                        background: 'linear-gradient(135deg, #FCD34D, #F59E0B)',
                        flexShrink: 0
                      }}>
                        <IconComponent size={16} color="#fff" strokeWidth={2.5} />
                      </div>
                      <span style={{ fontSize: 'clamp(11px, 3vw, 13px)', color: 'rgba(255,255,255,0.6)' }}>{badge.text}</span>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="landing-auth"
              style={{
                background: '#111318',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '24px',
                padding: 'clamp(20px, 6vw, 32px) clamp(16px, 5vw, 28px)',
                width: '100%',
                maxWidth: '420px',
                boxShadow: '0 20px 60px rgba(0,0,0,0.8)',
                justifySelf: 'center'
              }}
            >
              <div className="landing-toggle-row" style={{
                display: 'flex',
                gap: '6px',
                marginBottom: '14px',
                padding: '4px',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '14px'
              }}>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: '11px',
                    border: 'none',
                    background: mode === 'login' ? 'linear-gradient(135deg, #FCD34D, #F59E0B)' : 'transparent',
                    color: mode === 'login' ? '#111318' : 'rgba(255,255,255,0.7)',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setMode('signup')}
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: '11px',
                    border: 'none',
                    background: mode === 'signup' ? 'linear-gradient(135deg, #FCD34D, #F59E0B)' : 'transparent',
                    color: mode === 'signup' ? '#111318' : 'rgba(255,255,255,0.7)',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Create Account
                </button>
              </div>

              <h2 style={{
                fontSize: 'clamp(18px, 6vw, 24px)',
                fontWeight: '700',
                marginBottom: '12px',
                background: 'linear-gradient(135deg, #fff, rgba(255,255,255,0.8))',
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent'
              }}>
                {authMode === 'login'
                  ? 'Welcome Back'
                  : googleCredential
                    ? googleProfileStep === 'country' ? 'Choose your country' : googleProfileStep === 'gender' ? 'Choose your gender' : 'Your birthday'
                    : 'Create Account'}
              </h2>
              <p style={{
                fontSize: 'clamp(12px, 3vw, 13px)',
                color: 'rgba(255,255,255,0.5)',
                marginBottom: '24px'
              }}>
                {authMode === 'login'
                  ? 'Log in with your username and password'
                  : googleCredential
                    ? googleProfileStep === 'country'
                      ? 'Choose where you are based to personalize your experience.'
                      : googleProfileStep === 'gender'
                        ? 'Choose the option that feels right for you.'
                        : 'You must be 18 or older to join Wantuu.'
                    : 'Sign up to start meeting good people'}
              </p>

              <form onSubmit={authMode === 'login' ? handleLogin : handleSignup} style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(10px, 3vw, 14px)' }}>
                {error && (
                  <div style={{
                    background: 'rgba(255, 68, 68, 0.1)',
                    border: '1px solid rgba(255, 68, 68, 0.3)',
                    color: '#FF6B6B',
                    padding: 'clamp(8px, 2vw, 12px)',
                    borderRadius: '8px',
                    fontSize: 'clamp(11px, 3vw, 13px)',
                    textAlign: 'center'
                  }}>
                    {error}
                  </div>
                )}

                {authMode === 'signup' && !googleCredential && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 4 }}>
                    {appConfig.googleClientId ? (
                      <div ref={googleButtonRef} style={{ display: 'flex', justifyContent: 'center', minHeight: 40 }} />
                    ) : (
                      <div style={{ textAlign: 'center', padding: '10px 12px', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>
                        Google sign-up needs an OAuth client ID to be configured.
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>
                      <span style={{ height: 1, flex: 1, background: 'rgba(255,255,255,0.1)' }} />
                      OR SIGN UP WITH EMAIL
                      <span style={{ height: 1, flex: 1, background: 'rgba(255,255,255,0.1)' }} />
                    </div>
                  </div>
                )}

                {authMode === 'signup' && googleCredential && (
                  <motion.div
                    key={googleProfileStep}
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25 }}
                    style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 4 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {googleProfileStep !== 'country' && (
                        <button
                          type="button"
                          aria-label="Previous signup step"
                          onClick={() => setGoogleProfileStep(googleProfileStep === 'dob' ? 'gender' : 'country')}
                          style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', borderRadius: '50%', border: '1px solid rgba(176,194,225,.14)', background: 'rgba(255,255,255,.04)', color: '#fff', cursor: 'pointer' }}
                        >
                          <ArrowLeft size={17} />
                        </button>
                      )}
                      <div style={{ height: 4, flex: 1, borderRadius: 999, overflow: 'hidden', background: 'rgba(255,255,255,.09)' }}>
                        <motion.div
                          animate={{ width: googleProfileStep === 'country' ? '33.33%' : googleProfileStep === 'gender' ? '66.66%' : '100%' }}
                          transition={{ duration: 0.3 }}
                          style={{ height: '100%', borderRadius: 999, background: '#F7C44F' }}
                        />
                      </div>
                      <span style={{ color: 'rgba(255,255,255,.48)', fontSize: 11, minWidth: 28, textAlign: 'right' }}>
                        {googleProfileStep === 'country' ? '1/3' : googleProfileStep === 'gender' ? '2/3' : '3/3'}
                      </span>
                    </div>

                    <div>
                      <h3 style={{ margin: '6px 0 7px', color: '#fff', fontSize: 22, lineHeight: 1.15 }}>
                        {googleProfileStep === 'country' ? 'Where are you based?' : googleProfileStep === 'gender' ? 'How do you identify?' : 'When is your birthday?'}
                      </h3>
                      <p style={{ margin: 0, color: 'rgba(255,255,255,.55)', fontSize: 13, lineHeight: 1.55 }}>
                        {googleProfileStep === 'country'
                          ? 'Choose your country to personalize your experience.'
                          : googleProfileStep === 'gender'
                            ? 'Choose the option that feels right for you.'
                            : 'You must be 18 or older to create a Wantuu account.'}
                      </p>
                    </div>

                    {googleProfileStep === 'country' && (
                      <select
                        aria-label="Country"
                        value={signupCountry}
                        onChange={(e) => setSignupCountry(e.target.value)}
                        style={{ width: '100%', minHeight: 50, padding: '0 14px', borderRadius: 12, border: '1px solid rgba(176,194,225,.14)', background: 'rgba(5,12,28,.72)', color: '#fff', fontSize: 14, outline: 'none' }}
                      >
                        <option value="">Select country</option>
                        {COUNTRY_OPTIONS.map((country) => <option key={country.code} value={country.name}>{country.name}</option>)}
                      </select>
                    )}

                    {googleProfileStep === 'gender' && (
                      <select
                        aria-label="Gender"
                        value={signupGender}
                        onChange={(e) => setSignupGender(e.target.value)}
                        style={{ width: '100%', minHeight: 50, padding: '0 14px', borderRadius: 12, border: '1px solid rgba(176,194,225,.14)', background: 'rgba(5,12,28,.72)', color: '#fff', fontSize: 14, outline: 'none' }}
                      >
                        <option value="">Select gender</option>
                        <option value="Woman">Woman</option>
                        <option value="Man">Man</option>
                        <option value="Non-binary">Non-binary</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    )}

                    {googleProfileStep === 'dob' && (
                      <div>
                        <input
                          aria-label="Date of birth"
                          type="date"
                          value={signupDob}
                          onChange={(e) => setSignupDob(e.target.value)}
                          style={{ width: '100%', minHeight: 50, boxSizing: 'border-box', padding: '0 14px', borderRadius: 12, border: '1px solid rgba(176,194,225,.14)', background: 'rgba(5,12,28,.72)', color: '#fff', fontSize: 14, outline: 'none' }}
                        />
                        <p style={{ color: 'rgba(255,255,255,.46)', fontSize: 11, margin: '7px 2px 0' }}>
                          {signupAge !== null ? `You are ${signupAge} years old.` : 'Your date of birth stays private.'}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={continueGoogleProfile}
                      style={{ width: '100%', minHeight: 48, border: 0, borderRadius: 999, background: 'linear-gradient(135deg,#F7D56F,#F7BD32)', color: '#111827', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 }}
                    >
                      {googleProfileStep === 'dob' ? 'Continue to email verification' : 'Continue'}
                      <ArrowRight size={17} />
                    </button>
                    <p style={{ margin: 0, textAlign: 'center', color: 'rgba(255,255,255,.38)', fontSize: 11 }}>
                      {signupEmail ? `Google account: ${signupEmail}` : 'Your details help keep Wantuu safe.'}
                    </p>
                  </motion.div>
                )}

                {/* Email (Signup only) */}
                {authMode === 'signup' && !googleCredential && (
                  <div>
                    <label style={{
                      fontSize: 'clamp(10px, 2vw, 11px)',
                      color: 'rgba(255,255,255,0.35)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      marginBottom: '6px',
                      display: 'block',
                      fontWeight: '600'
                    }}>
                      Email
                    </label>
                    <input
                      type="email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      readOnly={Boolean(googleCredential)}
                      placeholder="your@email.com"
                      style={{
                        width: '100%',
                        padding: 'clamp(10px, 2vw, 12px) clamp(10px, 2vw, 14px)',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(255,255,255,0.02)',
                        color: '#fff',
                        fontSize: 'clamp(13px, 3vw, 14px)',
                        transition: 'all 0.2s',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                      onFocus={(e) => {
                        (e.target as HTMLInputElement).style.borderColor = '#F59E0B';
                        (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.04)';
                      }}
                      onBlur={(e) => {
                        (e.target as HTMLInputElement).style.borderColor = 'rgba(255,255,255,0.1)';
                        (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.02)';
                      }}
                    />
                  </div>
                )}

                {/* Date of Birth (Signup only) */}
                {authMode === 'signup' && !googleCredential && (
                  <div>
                    <label style={{
                      fontSize: 'clamp(10px, 2vw, 11px)',
                      color: 'rgba(255,255,255,0.35)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      marginBottom: '6px',
                      display: 'block',
                      fontWeight: '600'
                    }}>
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={signupDob}
                      onChange={(e) => setSignupDob(e.target.value)}
                      style={{
                        width: '100%',
                        padding: 'clamp(10px, 2vw, 12px) clamp(10px, 2vw, 14px)',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(255,255,255,0.02)',
                        color: '#fff',
                        fontSize: 'clamp(13px, 3vw, 14px)',
                        transition: 'all 0.2s',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                      onFocus={(e) => {
                        (e.target as HTMLInputElement).style.borderColor = '#F59E0B';
                        (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.04)';
                      }}
                      onBlur={(e) => {
                        (e.target as HTMLInputElement).style.borderColor = 'rgba(255,255,255,0.1)';
                        (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.02)';
                      }}
                    />
                    <p style={{
                      marginTop: '6px',
                      fontSize: 'clamp(10px, 2.5vw, 12px)',
                      color: 'rgba(255,255,255,0.4)'
                    }}>
                      {signupAge !== null ? `You are ${signupAge} years old.` : 'Used to calculate your age and improve trust & safety.'}
                    </p>
                  </div>
                )}

                {/* Gender (Signup only) */}
                {authMode === 'signup' && !googleCredential && (
                  <div>
                    <label style={{
                      fontSize: 'clamp(10px, 2vw, 11px)',
                      color: 'rgba(255,255,255,0.35)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      marginBottom: '6px',
                      display: 'block',
                      fontWeight: '600'
                    }}>
                      Gender
                    </label>
                    <select
                      value={signupGender}
                      onChange={(e) => setSignupGender(e.target.value)}
                      style={{
                        width: '100%',
                        padding: 'clamp(10px, 2vw, 12px) clamp(10px, 2vw, 14px)',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(255,255,255,0.02)',
                        color: '#fff',
                        fontSize: 'clamp(13px, 3vw, 14px)',
                        transition: 'all 0.2s',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                      onFocus={(e) => {
                        (e.target as HTMLSelectElement).style.borderColor = '#F59E0B';
                        (e.target as HTMLSelectElement).style.background = 'rgba(255,255,255,0.04)';
                      }}
                      onBlur={(e) => {
                        (e.target as HTMLSelectElement).style.borderColor = 'rgba(255,255,255,0.1)';
                        (e.target as HTMLSelectElement).style.background = 'rgba(255,255,255,0.02)';
                      }}
                    >
                      <option value="">Select gender</option>
                      <option value="Woman">Woman</option>
                      <option value="Man">Man</option>
                      <option value="Non-binary">Non-binary</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                )}

                {/* Country (Signup only) */}
                {authMode === 'signup' && !googleCredential && (
                  <div>
                    <label style={{
                      fontSize: 'clamp(10px, 2vw, 11px)',
                      color: 'rgba(255,255,255,0.35)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      marginBottom: '6px',
                      display: 'block',
                      fontWeight: '600'
                    }}>
                      Country
                    </label>
                    <select
                      value={signupCountry}
                      onChange={(e) => setSignupCountry(e.target.value)}
                      style={{
                        width: '100%',
                        padding: 'clamp(10px, 2vw, 12px) clamp(10px, 2vw, 14px)',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(255,255,255,0.02)',
                        color: '#fff',
                        fontSize: 'clamp(13px, 3vw, 14px)',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    >
                      <option value="">Select country</option>
                      {COUNTRY_OPTIONS.map((country) => (
                        <option key={country.code} value={country.name}>{country.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Username */}
                {(authMode === 'login' || !googleCredential) && <div>
                  <label style={{
                    fontSize: 'clamp(10px, 2vw, 11px)',
                    color: 'rgba(255,255,255,0.35)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.6px',
                    marginBottom: '6px',
                    display: 'block',
                    fontWeight: '600'
                  }}>
                    Username
                  </label>
                  <input
                    type="text"
                    value={authMode === 'login' ? loginUsername : signupUsername}
                    onChange={(e) => {
                      if (authMode === 'login') setLoginUsername(e.target.value);
                      else setSignupUsername(e.target.value);
                    }}
                    placeholder="johndoe"
                    style={{
                      width: '100%',
                      padding: 'clamp(10px, 2vw, 12px) clamp(10px, 2vw, 14px)',
                      borderRadius: '10px',
                      border: '1px solid rgba(255,255,255,0.1)',
                      background: 'rgba(255,255,255,0.02)',
                      color: '#fff',
                      fontSize: 'clamp(13px, 3vw, 14px)',
                      transition: 'all 0.2s',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                    onFocus={(e) => {
                      (e.target as HTMLInputElement).style.borderColor = '#F59E0B';
                      (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.04)';
                    }}
                    onBlur={(e) => {
                      (e.target as HTMLInputElement).style.borderColor = 'rgba(255,255,255,0.1)';
                      (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.02)';
                    }}
                  />
                </div>}

                {/* Password */}
                {(authMode === 'login' || !googleCredential) && <div>
                  <label style={{
                    fontSize: 'clamp(10px, 2vw, 11px)',
                    color: 'rgba(255,255,255,0.35)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.6px',
                    marginBottom: '6px',
                    display: 'block',
                    fontWeight: '600'
                  }}>
                    Password
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={authMode === 'login' ? loginPassword : signupPassword}
                      onChange={(e) => {
                        if (authMode === 'login') setLoginPassword(e.target.value);
                        else setSignupPassword(e.target.value);
                      }}
                      placeholder="••••••••"
                      style={{
                        width: '100%',
                        padding: 'clamp(10px, 2vw, 12px) clamp(30px, 8vw, 40px) clamp(10px, 2vw, 12px) clamp(10px, 2vw, 14px)',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(255,255,255,0.02)',
                        color: '#fff',
                        fontSize: 'clamp(13px, 3vw, 14px)',
                        transition: 'all 0.2s',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                      onFocus={(e) => {
                        (e.target as HTMLInputElement).style.borderColor = '#F59E0B';
                        (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.04)';
                      }}
                      onBlur={(e) => {
                        (e.target as HTMLInputElement).style.borderColor = 'rgba(255,255,255,0.1)';
                        (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.02)';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      style={{
                        position: 'absolute',
                        right: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: 'rgba(255,255,255,0.5)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>}

                {/* Confirm Password (Signup only) */}
                {authMode === 'signup' && !googleCredential && (
                  <div>
                    <label style={{
                      fontSize: 'clamp(10px, 2vw, 11px)',
                      color: 'rgba(255,255,255,0.35)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      marginBottom: '6px',
                      display: 'block',
                      fontWeight: '600'
                    }}>
                      Confirm Password
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={signupConfirmPassword}
                      onChange={(e) => setSignupConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      style={{
                        width: '100%',
                        padding: 'clamp(10px, 2vw, 12px) clamp(10px, 2vw, 14px)',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(255,255,255,0.02)',
                        color: '#fff',
                        fontSize: 'clamp(13px, 3vw, 14px)',
                        transition: 'all 0.2s',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                      onFocus={(e) => {
                        (e.target as HTMLInputElement).style.borderColor = '#F59E0B';
                        (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.04)';
                      }}
                      onBlur={(e) => {
                        (e.target as HTMLInputElement).style.borderColor = 'rgba(255,255,255,0.1)';
                        (e.target as HTMLInputElement).style.background = 'rgba(255,255,255,0.02)';
                      }}
                    />
                  </div>
                )}

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    padding: 'clamp(11px, 3vw, 13px) clamp(15px, 4vw, 20px)',
                    borderRadius: '10px',
                    border: 'none',
                    background: loading ? 'rgba(245, 158, 11, 0.5)' : 'linear-gradient(135deg, #FCD34D, #F59E0B)',
                    color: '#fff',
                    fontWeight: '700',
                    fontSize: 'clamp(13px, 3vw, 15px)',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    marginTop: '8px'
                  }}
                  onMouseOver={(e) => {
                    if (!loading) {
                      (e.target as HTMLButtonElement).style.boxShadow = '0 8px 25px rgba(252,211,77,0.4)';
                      (e.target as HTMLButtonElement).style.transform = 'scale(1.02)';
                    }
                  }}
                  onMouseOut={(e) => {
                    if (!loading) {
                      (e.target as HTMLButtonElement).style.boxShadow = 'none';
                      (e.target as HTMLButtonElement).style.transform = 'scale(1)';
                    }
                  }}
                >
                  {loading && <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />}
                  {loading ? 'Processing...' : (authMode === 'login' ? 'Log In' : googleCredential ? 'Finish Google Sign-up' : 'Create Account')}
                </button>

                {authMode === 'login' && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                    <Link
                      to="/forgot-password"
                      style={{
                        color: '#F59E0B',
                        fontWeight: 700,
                        fontSize: '13px',
                        textDecoration: 'none'
                      }}
                    >
                      Forgot password?
                    </Link>
                  </div>
                )}

                {/* Toggle Auth Mode */}
                <p style={{
                  fontSize: 'clamp(12px, 3vw, 13px)',
                  color: 'rgba(255,255,255,0.5)',
                  textAlign: 'center',
                  marginTop: '12px'
                }}>
                  {authMode === 'login'
                    ? "Don't have an account? " 
                    : 'Already have an account? '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode(authMode === 'login' ? 'signup' : 'login');
                      setGoogleCredential('');
                      setError('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#F59E0B',
                      fontWeight: '700',
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}
                  >
                    {authMode === 'login' ? 'Sign Up' : 'Log In'}
                  </button>
                </p>
              </form>
            </motion.div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes wantuuFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        .landing-nav {
          background: rgba(9, 18, 35, 0.96) !important;
          border-bottom-color: rgba(150, 172, 210, 0.1) !important;
        }
        .landing-content {
          background:
            radial-gradient(circle at 78% 16%, rgba(247, 196, 79, 0.08), transparent 26%),
            radial-gradient(circle at 18% 82%, rgba(78, 116, 184, 0.12), transparent 30%),
            linear-gradient(145deg, #0a1428 0%, #101d38 58%, #091426 100%) !important;
        }
        .landing-auth {
          background: rgba(12, 23, 44, 0.96) !important;
          border: 1px solid rgba(176, 194, 225, 0.12) !important;
          border-radius: 20px !important;
          box-shadow: 0 24px 70px rgba(2, 8, 20, 0.55) !important;
          backdrop-filter: blur(20px);
        }
        .landing-toggle-row {
          background: rgba(4, 10, 24, 0.55) !important;
          border-color: rgba(176, 194, 225, 0.1) !important;
        }
        .landing-badge {
          background: rgba(255, 255, 255, 0.035) !important;
          border-color: rgba(176, 194, 225, 0.1) !important;
          transition: transform 220ms ease, border-color 220ms ease, background 220ms ease;
        }
        .landing-badge:hover {
          transform: translateX(6px);
          border-color: rgba(247, 196, 79, 0.28) !important;
          background: rgba(255, 255, 255, 0.055) !important;
        }
        .landing-hero-emoji {
          animation: wantuuFloat 4s ease-in-out infinite;
        }
        .landing-auth input,
        .landing-auth select {
          background: rgba(5, 12, 28, 0.72) !important;
          border-color: rgba(176, 194, 225, 0.14) !important;
          border-radius: 12px !important;
        }
        .landing-auth input:focus,
        .landing-auth select:focus {
          border-color: #F7C44F !important;
          box-shadow: 0 0 0 3px rgba(247, 196, 79, 0.1);
        }
        .landing-auth button[type='submit'] {
          border-radius: 999px !important;
          min-height: 48px;
          color: #111827 !important;
          box-shadow: 0 12px 32px rgba(247, 196, 79, 0.14);
          transition: transform 180ms ease, box-shadow 180ms ease !important;
        }
        .landing-auth button[type='submit']:hover:not(:disabled) {
          transform: translateY(-2px) !important;
          box-shadow: 0 16px 38px rgba(247, 196, 79, 0.24) !important;
        }
        @media (max-width: 760px) {
          .landing-nav {
            position: relative !important;
          }
          .landing-content {
            align-items: flex-start !important;
            padding-top: 28px !important;
          }
          .landing-auth {
            max-width: 520px !important;
            border-radius: 18px !important;
          }
          .landing-hero {
            text-align: center;
          }
          .landing-badges {
            margin-inline: auto;
          }
        }
      `}</style>
    </div>
  );
}
