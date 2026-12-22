import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react'
import {
  acceptInvite,
  getSettings,
  handleAuthCallback,
  login,
  logout,
  requestPasswordRecovery,
  signup,
  updateUser,
  type CallbackResult,
} from '@netlify/identity'
import {
  Bell,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Info,
  LayoutDashboard,
  ListChecks,
  LockKeyhole,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings2,
  ShieldCheck,
  UsersRound,
  X,
} from 'lucide-react'
import { performance, warningDetails } from '../academic/analytics'
import {
  lookup,
  roleLabel,
  type Actor,
  type Dataset,
  type Role,
  type Row,
  type Level,
  value,
} from '../academic/catalog'
import { demoAccounts, demoData } from '../academic/demo'
import { scopeDataset } from '../academic/scope'
import { AcademicOverview, type Page } from './AcademicOverview'
import { CourseDetails, RecordsPage, StudentDetails } from './AcademicRecords'
import { ReportsPage, WarningDetail, WarningsPage } from './AcademicReports'
import { Avatar, Dialog, Empty, Pill } from './AcademicUI'

const navigation = [
  {
    label: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'students', label: 'Students', icon: UsersRound },
      { id: 'courses', label: 'Courses', icon: BookOpen },
      { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
      { id: 'assessments', label: 'Assessments', icon: FileText },
      { id: 'results', label: 'Results', icon: GraduationCap },
    ],
  },
  {
    label: 'Student support',
    items: [
      { id: 'warnings', label: 'Early Warnings', icon: CircleAlert },
      { id: 'interventions', label: 'Interventions', icon: ListChecks },
      {
        id: 'reports',
        label: 'Reports & Analytics',
        icon: ChartNoAxesCombined,
      },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'administration', label: 'Administration', icon: Settings2 },
      { id: 'audit', label: 'Audit Log', icon: ShieldCheck },
    ],
  },
] as const
const allowed = (page: Page, role: Role) => {
  if (page === 'administration' || page === 'audit') return role === 'admin'
  if (page === 'interventions') return role !== 'teacher'
  return true
}
const defaultTerm = (data: Dataset) => {
  const newest = [...data.semesters].sort((a, b) =>
    value(b, 'startDate').localeCompare(value(a, 'startDate')),
  )
  return (
    (newest.find((term) => term.status === 'Active') ?? newest[0])?.id ?? ''
  )
}
type Workspace = { actor: Actor; data: Dataset }
type AuthMode = 'signin' | 'forgot' | 'register' | 'invite' | 'recovery'

function AuthDialog({
  initial,
  callback,
  onClose,
  onConnect,
  openTeam,
}: {
  initial: AuthMode
  callback?: CallbackResult
  onClose: () => void
  onConnect: () => Promise<void>
  openTeam: () => Promise<void>
}) {
  const [mode, setMode] = useState(initial)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [signupAllowed, setSignupAllowed] = useState(false)
  useEffect(() => {
    void getSettings()
      .then((settings) => setSignupAllowed(!settings.disableSignup))
      .catch(() => undefined)
  }, [])
  const headings: Record<AuthMode, [string, string]> = {
    signin: [
      'Sign in to the workspace',
      'Use your academic workspace account to access authorized records.',
    ],
    forgot: [
      'Reset your password',
      'Enter the email address associated with your account.',
    ],
    register: [
      'Create an account',
      'An administrator links your account to an academic role after confirmation.',
    ],
    invite: [
      'Accept your invitation',
      'Create a password for your academic workspace account.',
    ],
    recovery: [
      'Set a new password',
      'Choose a new password to finish account recovery.',
    ],
  }
  const [title, subtitle] = headings[mode]
  function switchMode(next: AuthMode) {
    setMode(next)
    setError('')
    setMessage('')
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setMessage('')
    setError('')
    const fields = new FormData(event.currentTarget)
    const email = String(fields.get('email') ?? '')
    const password = String(fields.get('password') ?? '')
    try {
      if (mode === 'forgot') {
        await requestPasswordRecovery(email)
        setMessage('If this email is registered, a reset link is on its way.')
        return
      }
      if (mode === 'register') {
        const registered = await signup(email, password, {
          full_name: String(fields.get('name') ?? ''),
        })
        if (!registered.confirmedAt) {
          setMessage('Check your email for a confirmation link, then sign in.')
          return
        }
      } else if (mode === 'invite' && callback?.token) {
        await acceptInvite(callback.token, password)
      } else if (mode === 'recovery') {
        await updateUser({ password })
      } else {
        await login(email, password)
      }
      await onConnect()
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : 'This request could not be completed.',
      )
    } finally {
      setPending(false)
    }
  }
  async function connectTeam() {
    setPending(true)
    setError('')
    try {
      await openTeam()
    } catch (issue) {
      setError(
        issue instanceof Error ? issue.message : 'Team access is unavailable.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <Dialog title={title} subtitle={subtitle} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <fieldset disabled={pending} className="auth-fields">
          {mode === 'register' && (
            <label>
              Full name
              <input name="name" required autoComplete="name" />
            </label>
          )}
          {!['invite', 'recovery'].includes(mode) && (
            <label>
              Email address
              <input type="email" name="email" required autoComplete="email" />
            </label>
          )}
          {mode !== 'forgot' && (
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength={mode === 'signin' ? undefined : 8}
                autoComplete={
                  mode === 'signin' ? 'current-password' : 'new-password'
                }
              />
            </label>
          )}
        </fieldset>
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary full" disabled={pending}>
          {pending
            ? 'Please wait…'
            : {
                signin: 'Sign in',
                forgot: 'Send reset link',
                register: 'Create account',
                invite: 'Accept invitation',
                recovery: 'Save new password',
              }[mode]}
        </button>
        <div className="auth-links">
          {mode === 'signin' ? (
            <>
              <button type="button" onClick={() => switchMode('forgot')}>
                Forgot password?
              </button>
              {signupAllowed && (
                <button type="button" onClick={() => switchMode('register')}>
                  Create an account
                </button>
              )}
            </>
          ) : (
            ['forgot', 'register'].includes(mode) && (
              <button type="button" onClick={() => switchMode('signin')}>
                Back to sign in
              </button>
            )
          )}
        </div>
        {mode === 'signin' && (
          <button
            type="button"
            className="button secondary full"
            disabled={pending}
            onClick={() => void connectTeam()}
          >
            <ShieldCheck size={16} /> Open as project administrator
          </button>
        )}
      </form>
    </Dialog>
  )
}

export function AcademicApp() {
  const [page, setPage] = useState<Page>('overview')
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [role, setRole] = useState<Role>('admin')
  const [termId, setTermId] = useState('term-3')
  const [warningId, setWarningId] = useState<string | null>(null)
  const [student, setStudent] = useState<Row | null>(null)
  const [course, setCourse] = useState<Row | null>(null)
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [callback, setCallback] = useState<CallbackResult>()
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [globalError, setGlobalError] = useState('')
  const [seeding, setSeeding] = useState(false)
  const actor = workspace?.actor ?? demoAccounts[role]
  const live = !!workspace
  const data = useMemo(
    () => workspace?.data ?? scopeDataset(demoData, demoAccounts[role]),
    [workspace, role],
  )
  const rows = useMemo(() => performance(data), [data])
  const recent = useMemo(
    () =>
      warningDetails(data, termId).filter(
        ({ warning }) => warning.status !== 'Resolved',
      ),
    [data, termId],
  )
  const term = lookup(data.semesters, termId)
  const pageLabel =
    navigation
      .flatMap((group) => [...group.items])
      .find((item) => item.id === page)?.label ?? 'Overview'
  const termOptions = [...data.semesters].sort((a, b) =>
    value(b, 'startDate').localeCompare(value(a, 'startDate')),
  )
  const currentPage = allowed(page, actor.role) ? page : 'overview'
  const openWarnings = recent.length
  const demoRole = roleLabel[actor.role]

  const go = useCallback((next: Page) => {
    setPage(next)
    setSidebarOpen(false)
    setMenuOpen(false)
    setSearchOpen(false)
    const url = new URL(window.location.href)
    if (next === 'overview') url.searchParams.delete('view')
    else url.searchParams.set('view', next)
    if (url.href !== window.location.href)
      window.history.pushState(null, '', url)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  const fetchWorkspace = useCallback(async () => {
    const response = await fetch('/api/academic', { cache: 'no-store' })
    const payload: Workspace & { error?: string } = await response.json()
    if (!response.ok)
      throw new Error(payload.error || 'The workspace could not be opened.')
    return payload
  }, [])
  const connect = useCallback(async () => {
    const payload = await fetchWorkspace()
    setWorkspace(payload)
    setTermId(defaultTerm(payload.data))
    setAuthMode(null)
    setNotice(`Signed in as ${roleLabel[payload.actor.role].toLowerCase()}.`)
    setGlobalError('')
    window.sessionStorage.setItem('apews-live', '1')
  }, [fetchWorkspace])
  async function save(command: Record<string, unknown>) {
    const response = await fetch('/api/academic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    })
    const result = await response.json()
    if (!response.ok)
      throw new Error(result.error || 'The change could not be saved.')
    try {
      const updated = await fetchWorkspace()
      setWorkspace(updated)
      setTermId((previous) =>
        previous && updated.data.semesters.some((item) => item.id === previous)
          ? previous
          : defaultTerm(updated.data),
      )
      setNotice(result.message)
    } catch {
      setNotice(result.message)
      setGlobalError(
        'The change was saved. Reload the workspace to see the updated records.',
      )
    }
  }
  async function seed() {
    setSeeding(true)
    setGlobalError('')
    try {
      await save({ operation: 'seed' })
    } catch (issue) {
      setGlobalError(
        issue instanceof Error
          ? issue.message
          : 'Sample records could not be loaded.',
      )
    } finally {
      setSeeding(false)
    }
  }
  async function signOut() {
    try {
      if (actor.via === 'identity') await logout()
    } catch {
      setGlobalError('Sign-out could not be completed. Try again.')
      return
    }
    setWorkspace(null)
    setRole('admin')
    setTermId('term-3')
    setMenuOpen(false)
    setWarningId(null)
    setStudent(null)
    setCourse(null)
    setNotice('Sample workspace opened.')
    window.sessionStorage.removeItem('apews-live')
    go('overview')
  }
  useEffect(() => {
    function locationPage() {
      const next = new URL(window.location.href).searchParams.get('view')
      if (
        next &&
        navigation.some((group) => group.items.some((item) => item.id === next))
      )
        setPage(next as Page)
      else setPage('overview')
    }
    locationPage()
    window.addEventListener('popstate', locationPage)
    let active = true
    async function restore() {
      try {
        const params = new URLSearchParams(window.location.hash.slice(1))
        if (
          [
            'confirmation_token',
            'recovery_token',
            'invite_token',
            'email_change_token',
            'access_token',
          ].some((key) => params.has(key))
        ) {
          const result = await handleAuthCallback()
          if (!active) return
          if (result?.type === 'invite' || result?.type === 'recovery') {
            setCallback(result)
            setAuthMode(result.type)
            return
          }
          if (result?.user) {
            await connect()
            return
          }
        }
        if (window.sessionStorage.getItem('apews-live') === '1') await connect()
      } catch (issue) {
        if (active) {
          window.sessionStorage.removeItem('apews-live')
          setGlobalError(
            issue instanceof Error
              ? issue.message
              : 'The workspace session could not be restored.',
          )
        }
      }
    }
    void restore()
    return () => {
      active = false
      window.removeEventListener('popstate', locationPage)
    }
  }, [connect])
  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((previous) => !previous)
        setQuery('')
      }
      if (event.key === 'Escape') {
        setMenuOpen(false)
        setSidebarOpen(false)
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(''), 4800)
    return () => window.clearTimeout(id)
  }, [notice])

  const normalizedQuery = query.toLowerCase().trim()
  const matches = (parts: unknown[]) =>
    parts.some((part) =>
      String(part ?? '')
        .toLowerCase()
        .includes(normalizedQuery),
    )
  function selectRole(next: Role) {
    setRole(next)
    setTermId('term-3')
    setMenuOpen(false)
    if (!allowed(page, next)) go('overview')
  }
  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <a
          href="/"
          className="brand"
          onClick={(event) => {
            event.preventDefault()
            go('overview')
          }}
        >
          <span className="brand-mark">
            <GraduationCap size={26} strokeWidth={1.9} />
          </span>
          <span>
            <strong>IUB APEWS</strong>
            <small>Academic Support System</small>
          </span>
        </a>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map((group) => {
            const visible = group.items.filter((item) =>
              allowed(item.id, actor.role),
            )
            if (!visible.length) return null
            return (
              <div className="nav-group" key={group.label}>
                <h2>{group.label}</h2>
                {visible.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    className={`nav-item ${id === currentPage ? 'active' : ''}`}
                    aria-current={id === currentPage ? 'page' : undefined}
                    onClick={() => go(id)}
                  >
                    <Icon size={18} strokeWidth={1.85} />
                    <span>
                      {actor.role === 'student' && id === 'warnings'
                        ? 'My Alerts'
                        : label}
                    </span>
                    {id === 'warnings' && openWarnings > 0 && (
                      <b className="nav-count">{openWarnings}</b>
                    )}
                  </button>
                ))}
              </div>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="side-access">
            <div className="access-label">
              <span />
              {live ? 'Academic workspace' : 'Sample workspace'}
            </div>
            {live ? (
              <button onClick={() => void signOut()}>
                <LogOut size={16} />{' '}
                {actor.via === 'team' ? 'Back to sample' : 'Sign out'}
              </button>
            ) : (
              <button onClick={() => setAuthMode('signin')}>
                <LockKeyhole size={16} /> Open live workspace
              </button>
            )}
          </div>
          <small>Academic Affairs · IUB</small>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="top-left">
            <button
              className="icon-button menu-toggle"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>
            <button
              className="global-search"
              onClick={() => {
                setQuery('')
                setSearchOpen(true)
              }}
            >
              <Search size={18} />
              <span>Search students, courses…</span>
              <kbd>Ctrl K</kbd>
            </button>
          </div>
          <div className="top-actions">
            <label className="term-select">
              <CalendarDays size={17} />
              <select
                aria-label="Academic semester"
                value={termId}
                onChange={(event) => setTermId(event.target.value)}
              >
                <option value="">All semesters</option>
                {termOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
            <button
              className="icon-button notification"
              aria-label={`${openWarnings} open warnings`}
              onClick={() => go('warnings')}
            >
              <Bell size={19} />
              {openWarnings > 0 && <i />}
            </button>
            <div className="top-divider" />
            <div className="profile-control">
              <button
                className="profile-button"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((previous) => !previous)}
              >
                <Avatar name={actor.name} />
                <span>
                  <strong>{actor.name}</strong>
                  <small>{demoRole}</small>
                </span>
                <ChevronDown size={14} />
              </button>
              {menuOpen && (
                <>
                  <button
                    className="profile-dismiss"
                    onClick={() => setMenuOpen(false)}
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                  <div className="profile-menu">
                    {!live ? (
                      <>
                        <p>Preview as</p>
                        {(Object.keys(roleLabel) as Role[]).map((key) => (
                          <button onClick={() => selectRole(key)} key={key}>
                            {roleLabel[key]}
                            {role === key && <Check size={15} />}
                          </button>
                        ))}
                        <button
                          className="profile-menu-end"
                          onClick={() => {
                            setMenuOpen(false)
                            setAuthMode('signin')
                          }}
                        >
                          <LogIn size={15} /> Sign in
                        </button>
                      </>
                    ) : (
                      <>
                        <p>{demoRole}</p>
                        <button onClick={() => void signOut()}>
                          <LogOut size={16} />{' '}
                          {actor.via === 'team' ? 'Back to sample' : 'Sign out'}
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="main-content" id="main-content">
          <div className="workspace-line">
            <div>
              <span>Workspace</span>
              <ChevronDown size={13} />
              <strong>{pageLabel}</strong>
            </div>
            {!live && (
              <span
                className="sample-indicator"
                title="Sample records use fictional students and academic data"
              >
                <Info size={14} /> Synthetic data
              </span>
            )}
          </div>
          {globalError && (
            <div className="notice error" role="alert">
              {globalError}
              <button
                className="icon-button"
                aria-label="Dismiss"
                onClick={() => setGlobalError('')}
              >
                <X size={15} />
              </button>
            </div>
          )}
          {live &&
            actor.role === 'admin' &&
            !data.students.length &&
            !data.courses.length &&
            currentPage === 'overview' && (
              <div className="notice setup-notice">
                <div>
                  <strong>Set up the academic workspace</strong>
                  <p>
                    Start with faculties, departments and semesters, or load
                    fictional records for a hands-on demonstration.
                  </p>
                </div>
                <button
                  className="button secondary"
                  onClick={() => go('administration')}
                >
                  Set up records
                </button>
                <button
                  className="button primary"
                  disabled={seeding}
                  onClick={() => void seed()}
                >
                  {seeding ? 'Loading sample data…' : 'Load sample data'}
                </button>
              </div>
            )}
          {currentPage === 'overview' ? (
            <AcademicOverview
              data={data}
              rows={rows}
              term={term}
              actor={actor}
              demo={!live}
              navigate={go}
              onWarning={setWarningId}
            />
          ) : currentPage === 'warnings' ? (
            <WarningsPage
              data={data}
              actor={actor}
              demo={!live}
              termId={termId}
              onWarning={setWarningId}
              onSave={save}
            />
          ) : currentPage === 'reports' ? (
            <ReportsPage
              data={data}
              rows={rows}
              term={term}
              demo={!live}
              actor={actor}
            />
          ) : (
            <RecordsPage
              key={currentPage + actor.role + Number(live)}
              page={currentPage}
              data={data}
              actor={actor}
              demo={!live}
              termId={termId}
              onSave={save}
              onStudent={setStudent}
              onCourse={setCourse}
              rows={rows}
            />
          )}
          <footer className="main-footer">
            <span>IUB Academic Performance & Early Warning System</span>
            <span>Academic decision support</span>
          </footer>
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          <span>
            <Check size={17} />
          </span>
          {notice}
          <button
            aria-label="Dismiss notification"
            className="icon-button"
            onClick={() => setNotice('')}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {student && (
        <StudentDetails
          student={student}
          data={data}
          rows={rows}
          termId={termId}
          onClose={() => setStudent(null)}
        />
      )}
      {course && (
        <CourseDetails
          course={course}
          data={data}
          rows={rows}
          termId={termId}
          onClose={() => setCourse(null)}
        />
      )}
      {warningId && (
        <WarningDetail
          key={warningId}
          id={warningId}
          data={data}
          rows={rows}
          actor={actor}
          demo={!live}
          onClose={() => setWarningId(null)}
          onSave={save}
        />
      )}
      {authMode && (
        <AuthDialog
          key={authMode}
          initial={authMode}
          callback={callback}
          onClose={() => setAuthMode(null)}
          onConnect={connect}
          openTeam={connect}
        />
      )}
      {searchOpen && (
        <Dialog
          title="Search the workspace"
          onClose={() => setSearchOpen(false)}
        >
          <div className="form">
            <label className="input-search global-search-input">
              <Search size={19} />
              <input
                autoFocus
                aria-label="Search students, courses, and warnings"
                value={query}
                placeholder="Search students, courses, and warnings…"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            {normalizedQuery ? (
              <div className="search-results">
                {data.students
                  .filter((row) => matches([row.name, row.rollNo]))
                  .slice(0, 5)
                  .map((row) => (
                    <button
                      key={row.id}
                      onClick={() => {
                        setSearchOpen(false)
                        setStudent(row)
                      }}
                    >
                      <Avatar name={value(row, 'name')} />
                      <span>
                        <strong>{row.name}</strong>
                        <small>{row.rollNo}</small>
                      </span>
                    </button>
                  ))}
                {data.courses
                  .filter((row) => matches([row.name, row.code]))
                  .slice(0, 4)
                  .map((row) => (
                    <button
                      key={row.id}
                      onClick={() => {
                        setSearchOpen(false)
                        setCourse(row)
                      }}
                    >
                      <BookOpen size={19} />
                      <span>
                        <strong>{row.name}</strong>
                        <small>{row.code}</small>
                      </span>
                    </button>
                  ))}
                {recent
                  .filter((entry) =>
                    matches([
                      entry.student.name,
                      entry.student.rollNo,
                      entry.course.code,
                      entry.warning.message,
                    ]),
                  )
                  .slice(0, 4)
                  .map(({ warning, student: person, course }) => (
                    <button
                      key={warning.id}
                      onClick={() => {
                        setSearchOpen(false)
                        setWarningId(warning.id)
                      }}
                    >
                      <CircleAlert size={18} />
                      <span>
                        <strong>
                          {person.name} · {course.code}
                        </strong>
                        <small>Early warning</small>
                      </span>
                      <Pill value={warning.severity as Level} />
                    </button>
                  ))}
                {!data.students.some((row) =>
                  matches([row.name, row.rollNo]),
                ) &&
                  !data.courses.some((row) => matches([row.name, row.code])) &&
                  !recent.some((entry) =>
                    matches([
                      entry.student.name,
                      entry.student.rollNo,
                      entry.course.code,
                      entry.warning.message,
                    ]),
                  ) && (
                    <Empty
                      title="No matching records"
                      text="Try a student name, roll number, or course code."
                    />
                  )}
              </div>
            ) : (
              <p className="form-hint">
                Find students by name or roll number, or courses by name or
                code.
              </p>
            )}
          </div>
        </Dialog>
      )}
    </div>
  )
}
