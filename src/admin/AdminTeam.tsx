import { useState } from 'react'
import { useLang } from '../thetia/i18n'
import { sections } from './adminContent'
import './studio.css'

const members = ['Abdalhadi', 'Haneen', 'May', 'Adan', 'Dana', 'Zain']
const teamKey = 'thetia.team.preview.v1'
const initial = {
  roles: [0, 0, 1, 1, 1, 1],
  active: members.map(() => true),
  access: sections.map((s) => [
    2,
    ['content', 'experience'].includes(s.key) ? 2 : ['overview', 'products', 'reports'].includes(s.key) ? 1 : 0,
    s.key === 'team' ? 0 : 1,
  ]),
}
type Team = typeof initial
function loadTeam(): Team {
  try {
    const data = JSON.parse(localStorage.getItem(teamKey) || 'null')
    const index = (v: number) => [0, 1, 2].includes(v)
    if (
      data &&
      data.roles.length === members.length &&
      data.roles.every(index) &&
      data.active.length === members.length &&
      data.active.every((x: unknown) => typeof x === 'boolean') &&
      data.access.length === sections.length &&
      data.access.every((row: number[]) => row.length === 3 && row.every(index))
    )
      return data
  } catch {
    /* Use the seeded team if the browser has no valid preview. */
  }
  return initial
}

export default function AdminTeam() {
  const { pick, lang } = useLang()
  const [saved, setSaved] = useState(loadTeam)
  const [team, setTeam] = useState(saved)
  const [person, setPerson] = useState(2)
  const [notice, setNotice] = useState('')
  const roles = [pick('إدارة', 'Admin'), pick('تحرير', 'Editor'), pick('مشاهدة', 'Viewer')]
  const levels = [pick('مخفي', 'Hidden'), pick('عرض', 'View'), pick('تعديل', 'Edit')]
  const groups = [pick('الفريق التقني', 'Technical'), pick('فريق التسويق', 'Marketing')]
  const dirty = JSON.stringify(team) !== JSON.stringify(saved)
  const change = (patch: Partial<Team>) => {
    setTeam({ ...team, ...patch })
    setNotice('')
  }
  const save = () => {
    try {
      localStorage.setItem(teamKey, JSON.stringify(team))
      setSaved(team)
      setNotice(pick('تم حفظ المحاكاة', 'Simulation saved'))
    } catch {
      setNotice(pick('تعذّر الحفظ المحلي', 'Browser storage unavailable'))
    }
  }
  const visible = sections
    .map((s, i) => ({ name: s[lang], level: team.access[i][team.roles[person]] }))
    .filter((s) => s.level)
  return (
    <div className="studio">
      <div className="st-bar">
        <span>
          {pick(
            'محاكاة محلية فقط. لا تتغير صلاحيات الدخول الفعلية.',
            'Local simulation only. Real account access stays unchanged.',
          )}
        </span>
        <button disabled={!dirty} onClick={() => change(saved)}>
          {pick('تراجع', 'Discard')}
        </button>
        <button className="st-dark" disabled={!dirty} onClick={save}>
          {pick('حفظ محلي', 'Save locally')}
        </button>
      </div>
      <div role="status">{notice || (dirty && pick('تغييرات غير محفوظة', 'Unsaved changes'))}</div>
      <div className="st-groups">
        {groups.map((group, g) => (
          <section className="st-panel" key={group}>
            <h2>
              {group} · {g ? 4 : 2}
            </h2>
            {members.map(
              (name, i) =>
                i < 2 === (g === 0) && (
                  <div className="st-person" key={name}>
                    <bdi>{name}</bdi>
                    <select
                      aria-label={name + pick(' الدور', ' role')}
                      value={team.roles[i]}
                      onChange={(e) => change({ roles: team.roles.map((r, j) => (i === j ? +e.target.value : r)) })}
                    >
                      {roles.map((role, j) => (
                        <option key={role} value={j}>
                          {role}
                        </option>
                      ))}
                    </select>
                    <button
                      aria-label={name + pick(' الحالة', ' status')}
                      aria-pressed={team.active[i]}
                      onClick={() => change({ active: team.active.map((v, j) => (i === j ? !v : v)) })}
                    >
                      {team.active[i] ? pick('نشط', 'Active') : pick('موقوف', 'Paused')}
                    </button>
                  </div>
                ),
            )}
          </section>
        ))}
      </div>
      <section className="st-panel">
        <div className="st-bar">
          <h2>{pick('معاينة القائمة باسم', 'Preview menu as')}</h2>
          <select
            aria-label={pick('عضو الفريق', 'Team member')}
            value={person}
            onChange={(e) => setPerson(+e.target.value)}
          >
            {members.map((m, i) => (
              <option key={m} value={i}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="st-tools" aria-live="polite">
          {!team.active[person]
            ? pick('الحساب موقوف', 'Account paused')
            : visible.length
              ? visible.map((s) => (
                  <span key={s.name}>
                    {s.name} · {levels[s.level]}
                  </span>
                ))
              : pick('لا توجد أقسام متاحة', 'No sections available')}
        </div>
      </section>
      <section className="st-panel">
        <h2>{pick('صلاحيات الأدوار', 'Role permissions')}</h2>
        <div className="st-scroll">
          <table>
            <thead>
              <tr>
                <th>{pick('القسم', 'Section')}</th>
                {roles.map((r) => (
                  <th key={r}>{r}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sections.map((s, i) => (
                <tr key={s.key}>
                  <th scope="row">{s[lang]}</th>
                  {roles.map((role, j) => (
                    <td key={role}>
                      <select
                        aria-label={s[lang] + ' · ' + role}
                        value={team.access[i][j]}
                        onChange={(e) =>
                          change({
                            access: team.access.map((row, k) =>
                              k === i ? row.map((v, l) => (l === j ? +e.target.value : v)) : row,
                            ),
                          })
                        }
                      >
                        {levels.map((level, n) => (
                          <option key={level} value={n}>
                            {level}
                          </option>
                        ))}
                      </select>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <button onClick={() => change(initial)}>
        {pick('استعادة الأدوار والحالات الافتراضية', 'Restore default roles and statuses')}
      </button>
    </div>
  )
}
