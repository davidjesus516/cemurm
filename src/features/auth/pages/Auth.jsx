import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Check,
  Circle,
  Eye,
  EyeOff,
  Lock,
  LockKeyhole,
  Mail,
  Ticket,
  User,
  UserRound,
} from 'lucide-react'
import { useAuth } from '../../../app/providers/useAuth.jsx'
import { EMAIL_RE, getSession } from '../../../data/repositories/auth.js'
import { redeemInvite } from '../../../data/repositories/onboardingInvites.js'
import { setPendingInviteCode } from '../../onboarding/localFlags.js'

/* Tier 1 (nav, settings, dialogs, forms, auth). iOS reading of the form:
   a grouped inset card on the base background, 44 px controls, a capsule for
   the single primary action, and one hairline per boundary — never a border
   plus a shadow plus a separator on the same edge. */
/* 16 px on phones is not a type choice: iOS Safari zooms the whole page when a
   focused control computes below 16 px, and the zoom is sticky — the page stays
   scaled after blur. Desktop keeps the tighter 15 px. */
const fieldClass =
  'h-11 w-full rounded-cem-md border border-cem-hover/40 bg-cem-elevated/50 pl-11 pr-3.5 text-[16px] text-cem-text placeholder:text-cem-secondary outline-none transition-colors duration-150 focus:border-cem-secondary/70 focus:ring-2 focus:ring-cem-secondary/35 disabled:opacity-50 sm:text-[15px]'

/* Decorative leading glyph, iOS-style: 18 px, secondary, it tints with the
   field on focus. Hidden from the accessibility tree on purpose — the visible
   label already names the input, so an exposed icon would read it twice. */
const fieldIconClass =
  'pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-cem-secondary transition-colors duration-150 group-focus-within:text-cem-text'

/* One rose use for the invalid field: the border is the state, the message
   below carries the meaning. A second rose ring would push rule 02's dead-
   accent ratchet over its ceiling, and the ratchet is not raised for styling. */
const fieldErrorClass = 'border-cem-rose/60'

const labelClass = 'mb-1.5 block text-[13px] font-medium text-cem-secondary-elevated'

/* One rule table, so the checklist, the visual state and the validation message
   cannot drift apart. The two rows mirror exactly what validate() enforces —
   nothing is listed that would not actually block the submit.
   Icons carry the state as well as colour (filled check vs empty ring plus a
   screen-reader word), so a met rule is never announced by colour alone. */
const PASSWORD_RULES = [
  {
    id: 'length',
    label: 'At least 8 characters',
    test: (password) => password.length >= 8,
  },
  {
    id: 'match',
    label: 'Both passwords match',
    test: (password, confirm) => confirm.length > 0 && password === confirm,
  },
]

// eslint-disable-next-line react/prop-types -- internal helper, both props are strings owned by this form
function PasswordChecklist({ password, confirm }) {
  return (
    <div id="password-rules" className="mt-1">
      <p className="text-[12px] font-medium text-cem-secondary-elevated">
        Your password needs:
      </p>
      <ul className="mt-1 space-y-1">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(password, confirm)
          return (
            <li
              key={rule.id}
              className={`flex items-center gap-1.5 text-[12px] leading-snug ${
                met ? 'text-cem-text' : 'text-cem-secondary'
              }`}
            >
              {met ? (
                <Check aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.5} />
              ) : (
                <Circle aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.75} />
              )}
              <span>{rule.label}</span>
              <span className="sr-only">{met ? ' (met)' : ' (not met yet)'}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const segmentClass = (checked) =>
  `flex h-9 cursor-pointer items-center justify-center rounded-cem-sm text-[13px] font-medium transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cem-secondary/50 ${
    checked
      ? 'bg-cem-elevated text-cem-text shadow-sm'
      : 'text-cem-secondary hover:text-cem-text'
  }`

function Auth() {
  const { signIn, signUp } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from?.pathname || '/'

  // A visitor gate can deep-link straight into the sign-up half of the card.
  const [mode, setMode] = useState(location.state?.mode === 'signup' ? 'signup' : 'signin') // 'signin' | 'signup'
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    displayName: '',
    email: '',
    password: '',
    passwordConfirm: '',
    ageDeclaration: '', // '' | 'minor' | 'adult' (signup only)
    inviteCode: '', // optional org invite code (S2 onboarding)
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  // Per-field reveal state: a password manager's eye is per input, never global.
  const [revealed, setRevealed] = useState({})
  // Progressive disclosure: the invite code is optional, so it must not take a
  // row in a form every new account sees. Closed by default, announced by
  // aria-expanded, and once opened the typed value survives a collapse.
  const [showInvite, setShowInvite] = useState(false)

  const isSignUp = mode === 'signup'

  // The card is already mounted when the gate links to /auth with
  // `state.mode`, and a same-route navigation does not remount the page — so
  // the initial state alone would leave the visitor on Sign In after tapping
  // "Create an account", and on Sign Up after tapping "Sign in". React to both
  // directions, not only the signup one.
  useEffect(() => {
    const requested = location.state?.mode
    if (requested === 'signup' || requested === 'signin') setMode(requested)
  }, [location.state?.mode])

  function toggleReveal(name) {
    setRevealed((prev) => ({ ...prev, [name]: !prev[name] }))
  }

  function handleChange(event) {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => (prev[name] ? { ...prev, [name]: '' } : prev))
  }

  function switchMode(nextMode) {
    setMode(nextMode)
    setErrors({})
    setFormError('')
    setNotice('')
  }

  function validate() {
    const nextErrors = {}
    const email = form.email.trim()

    if (!email) {
      nextErrors.email = 'Email is required.'
    } else if (!EMAIL_RE.test(email)) {
      nextErrors.email = 'Enter a valid email address.'
    }

    if (isSignUp) {
      if (!form.firstName.trim()) nextErrors.firstName = 'First name is required.'
      if (!form.lastName.trim()) nextErrors.lastName = 'Last name is required.'
      if (!form.displayName.trim()) nextErrors.displayName = 'Display name is required.'
      if (!form.password) {
        nextErrors.password = 'Password is required.'
      } else if (form.password.length < 8) {
        nextErrors.password = 'Password must be at least 8 characters.'
      }
      if (form.passwordConfirm !== form.password) {
        nextErrors.passwordConfirm = 'Passwords do not match.'
      }
      if (!form.ageDeclaration) {
        nextErrors.ageDeclaration = 'Please tell us your age to continue.'
      }
    } else if (!form.password) {
      nextErrors.password = 'Password is required.'
    }

    return nextErrors
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validate()
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }
    setErrors({})
    setFormError('')
    setNotice('')
    setIsSubmitting(true)
    try {
      if (isSignUp) {
        const createdUser = await signUp({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          displayName: form.displayName.trim(),
          email: form.email.trim(),
          password: form.password,
          ageDeclaration: form.ageDeclaration,
        })
        // Hito 4: minors land on the guardian consent screen (the gate in
        // the protected layout renders it once they hit any app route). With
        // email confirmation (session-less signup) they can't reach it until
        // the email is confirmed — tell them instead.
        if (createdUser?.isMinor) {
          const session = await getSession()
          if (!session) {
            setNotice('Complete guardian consent after confirming your email.')
            return
          }
        }
        // S2: an invite code typed during registration joins the org. A
        // session-less signup (email confirmation) cannot redeem yet, so keep
        // the code for the setup step to pick up on first login.
        const inviteCode = form.inviteCode.trim()
        if (inviteCode) {
          setPendingInviteCode(inviteCode)
          if (await getSession()) {
            try {
              await redeemInvite(inviteCode)
              setPendingInviteCode('')
            } catch {
              // Setup will retry and show the generic error if it is truly bad.
            }
          }
        }
      } else {
        await signIn({ email: form.email.trim(), password: form.password })
      }
      navigate(from, { replace: true })
    } catch (error) {
      setFormError(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  function renderField(name, label, options = {}) {
    const {
      type = 'text',
      autoComplete,
      inputMode,
      icon: Icon,
      placeholder,
      hint,
      optional = false,
      describedByIds = [],
      enterKeyHint,
    } = options
    const hasError = Boolean(errors[name])
    const isPassword = type === 'password'
    const shown = isPassword && Boolean(revealed[name])
    const describedBy = [
      hint ? `${name}-hint` : null,
      hasError ? `${name}-error` : null,
      ...describedByIds,
    ]
      .filter(Boolean)
      .join(' ')
    return (
      <div>
        <label htmlFor={name} className={labelClass}>
          {label}
          {optional && (
            <span className="ml-1.5 font-normal text-cem-secondary">Optional</span>
          )}
        </label>
        <div className="group relative">
          {Icon && <Icon aria-hidden="true" className={fieldIconClass} strokeWidth={1.75} />}
          <input
            id={name}
            name={name}
            type={shown ? 'text' : type}
            autoComplete={autoComplete}
            inputMode={inputMode}
            autoCapitalize={type === 'email' || isPassword ? 'none' : undefined}
            autoCorrect={type === 'email' || isPassword ? 'off' : undefined}
            spellCheck={type === 'email' || isPassword ? false : undefined}
            enterKeyHint={enterKeyHint}
            placeholder={placeholder}
            required={!optional}
            aria-required={optional ? undefined : true}
            value={form[name]}
            onChange={handleChange}
            disabled={isSubmitting}
            aria-invalid={hasError}
            aria-describedby={describedBy || undefined}
            className={`${fieldClass} ${isPassword ? 'pr-12' : ''} ${hasError ? fieldErrorClass : ''}`}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => toggleReveal(name)}
              aria-label={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
              aria-pressed={shown}
              aria-controls={name}
              disabled={isSubmitting}
              className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-cem-md text-cem-secondary outline-none transition-colors duration-150 hover:text-cem-text focus-visible:ring-2 focus-visible:ring-cem-secondary/50 disabled:opacity-50"
            >
              {shown ? (
                <EyeOff aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
              ) : (
                <Eye aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
              )}
            </button>
          )}
        </div>
        {hint && (
          <p id={`${name}-hint`} className="mt-1.5 text-[12px] leading-snug text-cem-secondary">
            {hint}
          </p>
        )}
        {hasError && (
          <p id={`${name}-error`} className="mt-1.5 text-[12px] text-cem-rose">
            {errors[name]}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[420px] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 duration-200">
      <header className="px-1">
        <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-cem-text">
          {isSignUp ? 'Create Account' : 'Sign In'}
        </h1>
        <p className="mt-1.5 text-[15px] leading-snug text-cem-secondary">
          {isSignUp
            ? 'Join CEMURM to manage your repertoire and setlists.'
            : 'Welcome back — sign in to continue.'}
        </p>
      </header>

      <form
        noValidate
        onSubmit={handleSubmit}
        className="mt-6 space-y-4 rounded-cem-xl border border-cem-hover/30 bg-cem-surface p-6 shadow-lg shadow-cem-base/50 sm:p-7"
      >
        {isSignUp && (
          <p className="text-[12px] leading-snug text-cem-secondary">
            All fields are required unless marked optional.
          </p>
        )}

        {formError && (
          <p
            role="alert"
            className="rounded-cem-md bg-cem-rose/10 px-3.5 py-2.5 text-[13px] leading-snug text-cem-rose motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1"
          >
            {formError}
          </p>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-cem-md bg-cem-amber/10 px-3.5 py-2.5 text-[13px] leading-snug text-cem-amber motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1"
          >
            {notice}
          </p>
        )}

        {isSignUp && (
          <div className="grid grid-cols-2 gap-3">
            {renderField('firstName', 'First name', {
              autoComplete: 'given-name',
              icon: User,
              enterKeyHint: 'next',
            })}
            {renderField('lastName', 'Last name', {
              autoComplete: 'family-name',
              icon: User,
              enterKeyHint: 'next',
            })}
          </div>
        )}

        {isSignUp &&
          renderField('displayName', 'Display name', {
            autoComplete: 'nickname',
            icon: UserRound,
            hint: 'Shown to bandmates in setlists and comments.',
            enterKeyHint: 'next',
          })}

        {isSignUp && (
          <div>
            <span className={labelClass}>Are you under 18?</span>
            <div className="grid grid-cols-2 gap-1 rounded-cem-md bg-cem-base/60 p-1">
              <label className={segmentClass(form.ageDeclaration === 'minor')}>
                <input
                  type="radio"
                  name="ageDeclaration"
                  value="minor"
                  checked={form.ageDeclaration === 'minor'}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  className="sr-only"
                />
                Under 18
              </label>
              <label className={segmentClass(form.ageDeclaration === 'adult')}>
                <input
                  type="radio"
                  name="ageDeclaration"
                  value="adult"
                  checked={form.ageDeclaration === 'adult'}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  className="sr-only"
                />
                18 or older
              </label>
            </div>
            {form.ageDeclaration === 'minor' && (
              <p className="mt-1.5 text-[12px] text-cem-secondary">
                Guardian consent will be required.
              </p>
            )}
            {errors.ageDeclaration && (
              <p className="mt-1.5 text-[12px] text-cem-rose">{errors.ageDeclaration}</p>
            )}
          </div>
        )}

        {renderField('email', 'Email', {
          type: 'email',
          autoComplete: 'email',
          inputMode: 'email',
          icon: Mail,
          enterKeyHint: 'next',
        })}
        {renderField('password', 'Password', {
          type: 'password',
          autoComplete: isSignUp ? 'new-password' : 'current-password',
          icon: Lock,
          describedByIds: isSignUp ? ['password-rules'] : [],
          enterKeyHint: isSignUp ? 'next' : 'go',
        })}
        {isSignUp &&
          renderField('passwordConfirm', 'Confirm password', {
            type: 'password',
            autoComplete: 'new-password',
            icon: LockKeyhole,
            enterKeyHint: 'next',
          })}
        {isSignUp && (
          <PasswordChecklist password={form.password} confirm={form.passwordConfirm} />
        )}
        {isSignUp && (
          <div>
            <button
              type="button"
              onClick={() => setShowInvite((value) => !value)}
              aria-expanded={showInvite}
              aria-controls="invite-code-field"
              className="rounded-sm text-[13px] font-medium text-cem-amber outline-none transition-opacity duration-150 hover:opacity-80 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-surface"
            >
              {showInvite ? 'Hide invite code' : 'Have an invite code?'}
            </button>
            {showInvite && (
              <div id="invite-code-field" className="mt-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
                {renderField('inviteCode', 'Invite code', {
                  autoComplete: 'off',
                  icon: Ticket,
                  optional: true,
                  hint: 'Ask the organization owner for this code.',
                  enterKeyHint: 'go',
                })}
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="h-12 w-full rounded-full bg-cem-amber text-[15px] font-semibold text-cem-base outline-none transition-[transform,background-color] duration-150 ease-out hover:bg-cem-amber/90 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-surface active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          {isSubmitting
            ? isSignUp
              ? 'Creating account…'
              : 'Signing in…'
            : isSignUp
              ? 'Create Account'
              : 'Sign In'}
        </button>
      </form>

      <p className="mt-5 text-center text-[13px] text-cem-secondary">
        {isSignUp ? 'Already have an account? ' : 'New to CEMURM? '}
        <button
          type="button"
          onClick={() => switchMode(isSignUp ? 'signin' : 'signup')}
          className="rounded-sm font-semibold text-cem-amber outline-none transition-opacity duration-150 hover:opacity-80 focus-visible:ring-2 focus-visible:ring-cem-amber/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cem-base"
        >
          {isSignUp ? 'Sign in' : 'Create an account'}
        </button>
      </p>
    </div>
  )
}

export default Auth
